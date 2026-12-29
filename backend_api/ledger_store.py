import hashlib
import os
import shutil
import tempfile
import uuid
from datetime import datetime, timezone

import pandas as pd

from backend_api.pipeline_runner import BASE_DIR, normalize_statement_dates, run_pipeline

LEDGER_DIR = os.path.join(BASE_DIR, "data", "processed", "ledger")
STAGED_DIR = os.path.join(LEDGER_DIR, "staged")
BACKUP_DIR = os.path.join(LEDGER_DIR, "backups")
DOCUMENTS_CSV = os.path.join(LEDGER_DIR, "documents.csv")
TRANSACTIONS_LEDGER_CSV = os.path.join(LEDGER_DIR, "transactions_ledger.csv")

DOC_COLUMNS = [
    "doc_id",
    "file_hash",
    "filename",
    "upload_timestamp",
    "currency",
    "statement_period",
    "period_start",
    "period_end",
    "opening_balance",
    "stated_closing_balance",
    "expected_closing_balance",
    "reconciliation_status",
    "reconciliation_note",
    "total_extracted",
    "validated_count",
    "needs_review_count",
    "imported_count",
    "import_status",
    "ocr_status",
]

LEDGER_COLUMNS = [
    "txn_id",
    "doc_id",
    "source_file",
    "currency",
    "date",
    "raw_ocr_text",
    "description",
    "merchant",
    "debit_amount",
    "credit_amount",
    "balance_amount",
    "transaction_type",
    "amount",
    "category",
    "anomaly_flag",
    "anomaly_score",
    "year_month",
    "validation_status",
    "imported_at",
]


def ensure_ledger_dirs():
    os.makedirs(LEDGER_DIR, exist_ok=True)
    os.makedirs(STAGED_DIR, exist_ok=True)
    os.makedirs(BACKUP_DIR, exist_ok=True)


def atomic_write_csv(df, target_path):
    """Safely write a DataFrame to CSV using a temp file + os.replace and keep a .bak backup."""
    ensure_ledger_dirs()
    target_dir = os.path.dirname(target_path)
    if os.path.exists(target_path):
        bak_name = f"{os.path.basename(target_path)}.bak"
        shutil.copy2(target_path, os.path.join(BACKUP_DIR, bak_name))

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="", dir=target_dir, delete=False, suffix=".tmp"
        ) as tmp:
            df.to_csv(tmp, index=False)
            tmp_path = tmp.name
        os.replace(tmp_path, target_path)
    except Exception:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise


def compute_sha256(content_bytes):
    return hashlib.sha256(content_bytes).hexdigest()


def load_documents_df():
    if not os.path.exists(DOCUMENTS_CSV):
        return pd.DataFrame(columns=DOC_COLUMNS)
    df = pd.read_csv(DOCUMENTS_CSV)
    for col in DOC_COLUMNS:
        if col not in df.columns:
            df[col] = None
    return df


def load_ledger_df():
    if not os.path.exists(TRANSACTIONS_LEDGER_CSV):
        return pd.DataFrame(columns=LEDGER_COLUMNS)
    df = pd.read_csv(TRANSACTIONS_LEDGER_CSV)
    for col in LEDGER_COLUMNS:
        if col not in df.columns:
            df[col] = None
    return df


def _txn_key(row):
    return (
        str(row.get("date", "")).strip(),
        str(row.get("description", "")).strip().lower(),
        round(float(row.get("amount", 0.0) or 0.0), 2),
        str(row.get("transaction_type", "")).strip().lower(),
        str(row.get("currency", "UNKNOWN")).strip().upper(),
    )


def stage_document_upload(filename, content_bytes):
    """
    Save original uploaded file, run extraction pipeline into staged/<doc_id>/,
    detect document/period/transaction duplicates, and register pending document.
    """
    ensure_ledger_dirs()
    doc_id = uuid.uuid4().hex[:12]
    ext = os.path.splitext(filename)[1].lower()
    stage_dir = os.path.join(STAGED_DIR, doc_id)
    os.makedirs(stage_dir, exist_ok=True)

    original_path = os.path.join(stage_dir, f"original{ext}")
    with open(original_path, "wb") as f:
        f.write(content_bytes)

    file_hash = compute_sha256(content_bytes)
    upload_ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    summary = run_pipeline(original_path, stage_dir, source_filename=filename)
    if summary is None:
        return None

    staged_txns_path = os.path.join(stage_dir, "transactions.csv")
    staged_df = pd.read_csv(staged_txns_path)
    staged_df["row_idx"] = range(len(staged_df))

    # Parse period start/end
    parsed_dates = normalize_statement_dates(staged_df["date"]).dropna()
    period_start = parsed_dates.min().strftime("%Y-%m-%d") if not parsed_dates.empty else ""
    period_end = parsed_dates.max().strftime("%Y-%m-%d") if not parsed_dates.empty else ""

    # Check document-level duplicates & overlapping periods against imported docs
    docs_df = load_documents_df()
    imported_docs = docs_df[docs_df["import_status"] == "imported"]

    dup_docs = imported_docs[imported_docs["file_hash"] == file_hash]
    is_duplicate_doc = len(dup_docs) > 0
    dup_doc_names = dup_docs["filename"].tolist() if is_duplicate_doc else []

    overlapping_docs = []
    if period_start and period_end and not imported_docs.empty:
        for _, drow in imported_docs.iterrows():
            s2 = str(drow.get("period_start") or "")
            e2 = str(drow.get("period_end") or "")
            if s2 and e2 and (period_start <= e2 and period_end >= s2):
                overlapping_docs.append(f"{drow['filename']} ({s2} to {e2})")

    # Check transaction-level potential duplicates against existing ledger (never auto-reject!)
    ledger_df = load_ledger_df()
    existing_keys = set()
    if not ledger_df.empty:
        for _, lrow in ledger_df.iterrows():
            existing_keys.add(_txn_key(lrow))

    pot_dups = []
    for _, srow in staged_df.iterrows():
        pot_dups.append(_txn_key(srow) in existing_keys)
    staged_df["is_potential_duplicate"] = pot_dups
    atomic_write_csv(staged_df, staged_txns_path)

    # Register in documents.csv as pending_confirmation
    new_doc_row = {
        "doc_id": doc_id,
        "file_hash": file_hash,
        "filename": filename,
        "upload_timestamp": upload_ts,
        "currency": summary["currency"],
        "statement_period": summary["statement_period"],
        "period_start": period_start,
        "period_end": period_end,
        "opening_balance": summary["opening_balance"],
        "stated_closing_balance": summary["stated_closing_balance"],
        "expected_closing_balance": summary["expected_closing_balance"],
        "reconciliation_status": summary["reconciliation_status"],
        "reconciliation_note": summary["reconciliation_note"],
        "total_extracted": summary["total_transactions"],
        "validated_count": summary["validated_transactions"],
        "needs_review_count": summary["needs_review_count"],
        "imported_count": 0,
        "import_status": "pending_confirmation",
        "ocr_status": "completed",
    }
    docs_df = pd.concat([docs_df, pd.DataFrame([new_doc_row])], ignore_index=True)
    atomic_write_csv(docs_df, DOCUMENTS_CSV)

    staged_records = staged_df.astype(object).where(pd.notnull(staged_df), None).to_dict(orient="records")
    duplicate_info = {
        "is_duplicate_document": is_duplicate_doc,
        "duplicate_document_names": dup_doc_names,
        "has_period_overlap": len(overlapping_docs) > 0,
        "overlapping_documents": overlapping_docs,
        "potential_duplicate_txn_count": int(sum(pot_dups)),
    }

    return {
        "doc_id": doc_id,
        "summary": summary,
        "duplicate_info": duplicate_info,
        "staged_transactions": staged_records,
    }


def confirm_document_import(doc_id, selected_row_indices=None):
    """
    Import validated, user-confirmed transactions from staged/<doc_id>/transactions.csv
    into the persistent cumulative transactions_ledger.csv.
    """
    docs_df = load_documents_df()
    match_idx = docs_df.index[docs_df["doc_id"] == doc_id].tolist()
    if not match_idx:
        raise KeyError(f"Document '{doc_id}' not found.")

    stage_dir = os.path.join(STAGED_DIR, doc_id)
    staged_path = os.path.join(stage_dir, "transactions.csv")
    if not os.path.exists(staged_path):
        raise FileNotFoundError(f"Staged transactions missing for '{doc_id}'.")

    staged_df = pd.read_csv(staged_path)
    if selected_row_indices is not None:
        staged_df = staged_df[staged_df["row_idx"].isin(selected_row_indices)].copy()

    # Only validated transactions may enter the cumulative ledger
    valid_df = staged_df[staged_df["validation_status"] == "validated"].copy()
    imported_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    source_file = str(docs_df.loc[match_idx[0], "filename"])

    if not valid_df.empty:
        valid_df["txn_id"] = [f"{doc_id}_{int(r)}" for r in valid_df["row_idx"]]
        valid_df["doc_id"] = doc_id
        valid_df["source_file"] = source_file
        valid_df["imported_at"] = imported_at
        for col in LEDGER_COLUMNS:
            if col not in valid_df.columns:
                valid_df[col] = None
        to_append = valid_df[LEDGER_COLUMNS]

        ledger_df = load_ledger_df()
        # Prevent re-importing the exact same txn_id from the same doc_id if confirmed twice
        if not ledger_df.empty:
            existing_ids = set(ledger_df["txn_id"].astype(str).tolist())
            to_append = to_append[~to_append["txn_id"].astype(str).isin(existing_ids)]
        updated_ledger = pd.concat([ledger_df, to_append], ignore_index=True)
        atomic_write_csv(updated_ledger, TRANSACTIONS_LEDGER_CSV)
        imported_count = int(len(to_append))
    else:
        imported_count = 0

    docs_df.loc[match_idx[0], "imported_count"] = int(docs_df.loc[match_idx[0], "imported_count"] or 0) + imported_count
    docs_df.loc[match_idx[0], "import_status"] = "imported" if imported_count > 0 else "imported_empty"
    atomic_write_csv(docs_df, DOCUMENTS_CSV)

    return {
        "doc_id": doc_id,
        "imported_count": imported_count,
        "skipped_unvalidated": int((staged_df["validation_status"] != "validated").sum()),
    }


def build_analytics_from_df(df, currency_label="ALL", source_label="Cumulative Ledger"):
    """Compute summary, category_expenses, and monthly_expenses for a single-currency DataFrame."""
    if df.empty:
        return {
            "summary": None,
            "category_expenses": [],
            "monthly_expenses": [],
        }

    total_income = round(float(df["credit_amount"].sum()), 2)
    total_expenses = round(float(df["debit_amount"].sum()), 2)
    net_savings = round(total_income - total_expenses, 2)
    avg_txn = round(float(df["amount"].mean()), 2)
    unusual_cnt = int((df["anomaly_flag"] == "Unusual").sum())

    deb = df[df["transaction_type"] == "debit"]
    if not deb.empty:
        cat_df = (
            deb.groupby("category", as_index=False)
            .agg(total_expense=("amount", "sum"), transaction_count=("amount", "count"))
            .sort_values("total_expense", ascending=False)
        )
        highest_cat = str(cat_df.iloc[0]["category"])
        cat_records = cat_df.to_dict(orient="records")
    else:
        highest_cat = "None"
        cat_records = []

    monthly_df = (
        df.groupby("year_month", as_index=False)
        .agg(
            monthly_income=("credit_amount", "sum"),
            monthly_expenses=("debit_amount", "sum"),
            transaction_count=("amount", "count"),
        )
        .sort_values("year_month")
    )
    monthly_records = monthly_df.to_dict(orient="records")

    summary = {
        "source_file": source_label,
        "currency": currency_label,
        "total_transactions": int(len(df)),
        "total_income": total_income,
        "total_expenses": total_expenses,
        "net_savings": net_savings,
        "average_transaction_amount": avg_txn,
        "highest_expense_category": highest_cat,
        "unusual_transaction_count": unusual_cnt,
    }
    return {
        "summary": summary,
        "category_expenses": cat_records,
        "monthly_expenses": monthly_records,
    }
