import os
from typing import List, Optional

import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from backend_api.ledger_store import (
    STAGED_DIR,
    build_analytics_from_df,
    confirm_document_import,
    ensure_ledger_dirs,
    load_documents_df,
    load_ledger_df,
    stage_document_upload,
)
from backend_api.pipeline_runner import get_models

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB

app = FastAPI(
    title="AI Financial Document Understanding API",
    description="Thin FastAPI layer exposing OCR extraction, ML classification, anomaly detection, and cumulative ledger.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ConfirmImportRequest(BaseModel):
    selected_row_indices: Optional[List[int]] = None


def _df_to_json_records(df):
    if df.empty:
        return []
    clean = df.astype(object).where(pd.notnull(df), None)
    return clean.to_dict(orient="records")


@app.get("/api/health")
def health_check():
    ensure_ledger_dirs()
    models = get_models()
    ledger_df = load_ledger_df()
    docs_df = load_documents_df()
    return {
        "status": "ok",
        "models_loaded": list(models.keys()),
        "has_processed_data": len(ledger_df) > 0,
        "ledger_transaction_count": int(len(ledger_df)),
        "document_count": int(len(docs_df)),
    }


@app.post("/api/upload")
async def upload_document(file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed types: PDF, JPG, PNG.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 10 MB size limit.")

    try:
        staged = stage_document_upload(file.filename, content)
        if staged is None:
            raise HTTPException(
                status_code=422,
                detail="No structured financial transactions could be extracted. Please upload a clearer/higher-resolution bank statement (or digital PDF) with visible dates, descriptions, and amounts.",
            )
        return {
            "status": "pending_confirmation",
            "message": "Document extracted and staged for review. Confirm import to add validated transactions to the cumulative ledger.",
            **staged,
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Processing failed: {exc}") from exc


@app.post("/api/documents/{doc_id}/confirm")
def confirm_import(doc_id: str, body: ConfirmImportRequest):
    try:
        res = confirm_document_import(doc_id, body.selected_row_indices)
        return {"status": "imported", **res}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Import failed: {exc}") from exc


@app.get("/api/documents")
def list_documents():
    docs_df = load_documents_df()
    if not docs_df.empty:
        docs_df = docs_df.sort_values("upload_timestamp", ascending=False)
    return {"count": int(len(docs_df)), "documents": _df_to_json_records(docs_df)}


@app.get("/api/documents/{doc_id}")
def get_document_detail(doc_id: str):
    docs_df = load_documents_df()
    doc_match = docs_df[docs_df["doc_id"] == doc_id]
    if doc_match.empty:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")

    doc_info = _df_to_json_records(doc_match)[0]
    ledger_df = load_ledger_df()
    doc_ledger = ledger_df[ledger_df["doc_id"] == doc_id]

    if not doc_ledger.empty:
        txns = _df_to_json_records(doc_ledger)
        analytics = build_analytics_from_df(
            doc_ledger,
            currency_label=str(doc_info.get("currency") or "UNKNOWN"),
            source_label=str(doc_info.get("filename") or doc_id),
        )
    else:
        staged_path = os.path.join(STAGED_DIR, doc_id, "transactions.csv")
        staged_df = pd.read_csv(staged_path) if os.path.exists(staged_path) else pd.DataFrame()
        txns = _df_to_json_records(staged_df)
        valid_staged = staged_df[staged_df["validation_status"] == "validated"] if not staged_df.empty else staged_df
        analytics = build_analytics_from_df(
            valid_staged,
            currency_label=str(doc_info.get("currency") or "UNKNOWN"),
            source_label=str(doc_info.get("filename") or doc_id),
        )

    return {
        "document": doc_info,
        "analytics": analytics,
        "transactions": txns,
    }


@app.get("/api/transactions")
def get_transactions(
    search: str = Query(default=""),
    category: str = Query(default=""),
    transaction_type: str = Query(default=""),
    currency: str = Query(default=""),
    doc_id: str = Query(default=""),
):
    df = load_ledger_df()
    if not df.empty:
        if doc_id:
            df = df[df["doc_id"] == doc_id]
        if currency:
            df = df[df["currency"].astype(str).str.upper() == currency.upper()]
        if category:
            df = df[df["category"].astype(str).str.lower() == category.lower()]
        if transaction_type:
            df = df[df["transaction_type"].astype(str).str.lower() == transaction_type.lower()]
        if search:
            q = search.lower()
            mask = (
                df["description"].astype(str).str.lower().str.contains(q, na=False)
                | df["merchant"].astype(str).str.lower().str.contains(q, na=False)
            )
            df = df[mask]
    records = _df_to_json_records(df)
    return {"count": len(records), "transactions": records}


@app.get("/api/analytics")
def get_analytics(currency: str = Query(default="")):
    df = load_ledger_df()
    if df.empty:
        return {
            "currencies": [],
            "active_currency": None,
            "by_currency": {},
            "summary": None,
            "category_expenses": [],
            "monthly_expenses": [],
        }

    currencies = sorted(df["currency"].dropna().astype(str).unique().tolist())
    by_currency = {}
    for cur in currencies:
        sub = df[df["currency"].astype(str) == cur]
        by_currency[cur] = build_analytics_from_df(
            sub,
            currency_label=cur,
            source_label=f"Cumulative Ledger ({cur})",
        )

    active = currency.upper() if currency and currency.upper() in by_currency else currencies[0]
    active_data = by_currency[active]

    return {
        "currencies": currencies,
        "active_currency": active,
        "by_currency": by_currency,
        "summary": active_data["summary"],
        "category_expenses": active_data["category_expenses"],
        "monthly_expenses": active_data["monthly_expenses"],
    }


@app.get("/api/anomalies")
def get_anomalies(currency: str = Query(default="")):
    df = load_ledger_df()
    if df.empty:
        return {
            "count": 0,
            "note": "Flagged transactions are potentially unusual statistical outliers, not confirmed fraud.",
            "anomalies": [],
        }
    unusual = df[df["anomaly_flag"] == "Unusual"]
    if currency:
        unusual = unusual[unusual["currency"].astype(str).str.upper() == currency.upper()]
    records = _df_to_json_records(unusual)
    return {
        "count": len(records),
        "note": "Flagged transactions are potentially unusual statistical outliers, not confirmed fraud.",
        "anomalies": records,
    }


@app.get("/api/reports/csv")
def download_csv_report(
    type: str = Query(default="transactions", pattern="^(transactions|summary|categories|monthly)$"),
    currency: str = Query(default=""),
):
    df = load_ledger_df()
    if df.empty:
        raise HTTPException(status_code=404, detail="No imported ledger data available yet.")

    if currency:
        df = df[df["currency"].astype(str).str.upper() == currency.upper()]
        if df.empty:
            raise HTTPException(status_code=404, detail=f"No transactions found for currency '{currency}'.")

    if type == "transactions":
        csv_text = df.to_csv(index=False)
        filename = f"transactions_{currency or 'all'}.csv"
    else:
        cur_label = currency.upper() if currency else (df["currency"].iloc[0] if df["currency"].nunique() == 1 else "MULTI")
        ana = build_analytics_from_df(df, currency_label=cur_label)
        if type == "summary":
            csv_text = pd.DataFrame([ana["summary"]]).to_csv(index=False)
            filename = f"summary_{cur_label}.csv"
        elif type == "categories":
            csv_text = pd.DataFrame(ana["category_expenses"]).to_csv(index=False)
            filename = f"category_expenses_{cur_label}.csv"
        else:
            csv_text = pd.DataFrame(ana["monthly_expenses"]).to_csv(index=False)
            filename = f"monthly_expenses_{cur_label}.csv"

    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
