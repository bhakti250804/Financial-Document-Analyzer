import os
import re
import joblib
import numpy as np
import pandas as pd
import cv2
import pymupdf
import easyocr

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, "models")

MONTH_NAMES = (
    r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
)
DATE_SEARCH_PATTERN = re.compile(
    rf"^(?:"
    rf"(?P<d1>\d{{1,2}}[/-]\d{{1,2}}(?:[/-]\d{{2,4}})?)"
    rf"|(?P<d2>\d{{4}}-\d{{2}}-\d{{2}})"
    rf"|(?P<d3>\d{{1,2}}\.\d{{1,2}}\.\d{{2,4}})"
    rf"|(?P<d4>\d{{1,2}}\s+{MONTH_NAMES}(?:\s+\d{{2,4}})?)"
    rf"|(?P<d5>{MONTH_NAMES}\s+\d{{1,2}}(?:,?\s+\d{{2,4}})?)"
    rf")(?:\s+(?P<rest>.+))?$",
    re.IGNORECASE,
)

REF_PATTERN = re.compile(r"^[A-Z0-9]{10,}$")
HEADER_SKIP_PHRASES = (
    "previous balance",
    "brought forward",
    "bright forward",
    "carried forward",
    "opening balance",
    "closing balance",
    "statement between",
    "date type description",
    "paid in paid out",
    "any branch",
    "registered office",
)

_MODELS_CACHE = {}


def get_models():
    """Load and cache trained ML models and EasyOCR reader once."""
    if not _MODELS_CACHE:
        _MODELS_CACHE["ocr_reader"] = easyocr.Reader(
            ["en"],
            gpu=False,
            model_storage_directory=os.path.join(MODELS_DIR, "easyocr"),
        )
        _MODELS_CACHE["clf_model"] = joblib.load(os.path.join(MODELS_DIR, "expense_classifier.joblib"))
        _MODELS_CACHE["tfidf_vec"] = joblib.load(os.path.join(MODELS_DIR, "tfidf_vectorizer.joblib"))
        _MODELS_CACHE["iso_model"] = joblib.load(os.path.join(MODELS_DIR, "anomaly_detector.joblib"))
        _MODELS_CACHE["iso_scaler"] = joblib.load(os.path.join(MODELS_DIR, "anomaly_scaler.joblib"))
        _MODELS_CACHE["iso_meta"] = joblib.load(os.path.join(MODELS_DIR, "anomaly_meta.joblib"))
    return _MODELS_CACHE


def normalize_ocr_amount(raw_text):
    """
    Carefully normalize unambiguous OCR amount strings without guessing.
    Returns (float_value_or_None, status) where status is 'ok', 'ambiguous', or 'not_amount'.
    """
    s = str(raw_text).strip()
    if not s:
        return None, "not_amount"

    # Strip known currency prefixes and CR/DR suffixes
    core = re.sub(r"^(?:[£₹$]|Rs\.?|INR|GBP|USD)\s*", "", s, flags=re.IGNORECASE)
    core = re.sub(r"\s*(?:CR|DR)$", "", core, flags=re.IGNORECASE).strip()

    # Must start with optional sign and digit, and contain at least one digit
    if not re.match(r"^[-+]?\d", core):
        return None, "not_amount"

    # Standard format: 1,234.56 or 450.00 or 20000.00
    if re.match(r"^[-+]?\d{1,3}(?:,\d{3})+\.\d{2}$", core) or re.match(r"^[-+]?\d+\.\d{2}$", core):
        return abs(float(core.replace(",", ""))), "ok"

    # Safe OCR space in thousands: '2 461.55' -> '2461.55'
    if re.match(r"^[-+]?\d{1,3}(?:\s\d{3})+\.\d{2}$", core):
        return abs(float(core.replace(" ", ""))), "ok"

    # Safe OCR space before 2-digit cents: '100 00' -> '100.00', '150 00' -> '150.00'
    m_space_cents = re.match(r"^([-+]?\d{1,3}(?:[,\s]\d{3})*|\d+)\s(\d{2})$", core)
    if m_space_cents:
        whole = re.sub(r"[,\s]", "", m_space_cents.group(1))
        cents = m_space_cents.group(2)
        return abs(float(f"{whole}.{cents}")), "ok"

    # Safe OCR dot-as-thousands-separator: '20.000.00' -> '20000.00', '1.200.00' -> '1200.00'
    if re.match(r"^[-+]?\d{1,3}(?:\.\d{3})+\.\d{2}$", core):
        parts = core.lstrip("+-").split(".")
        val_str = "".join(parts[:-1]) + "." + parts[-1]
        return abs(float(val_str)), "ok"

    # Safe OCR 'O'/'C' in trailing zero of decimal: '55.C0' -> '55.00'
    m_co = re.match(r"^([-+]?\d[\d,]*)\.([0-9][COo]|[COo][0-9]|[COo]{2})$", core)
    if m_co:
        whole = m_co.group(1).replace(",", "")
        dec = re.sub(r"[COo]", "0", m_co.group(2))
        return abs(float(f"{whole}.{dec}")), "ok"

    # Detect clearly intended but corrupted/ambiguous numbers (e.g. '1,00o,00', '403.,35', '65,23 17')
    if re.search(r"\d+[.,\s]+[oOcC0-9]{2,}$", core) and any(ch in core for ch in (".", ",")):
        return None, "ambiguous"

    return None, "not_amount"


def detect_currency(text_blob):
    """Detect primary currency from document text."""
    t = str(text_blob)
    if "£" in t or re.search(r"\bGBP\b", t, re.IGNORECASE):
        return "GBP"
    if "₹" in t or re.search(r"\b(?:INR|Rs\.?)\b", t) or "UPI/" in t.upper():
        return "INR"
    if "$" in t or re.search(r"\bUSD\b", t, re.IGNORECASE):
        return "USD"
    # US/UK/IN fallback hints
    if re.search(r"\b(?:RIDGELAND|MADISON|BRANDON|JACKSON)\s+MS\b", t, re.IGNORECASE):
        return "USD"
    if re.search(r"\b(?:HMRC|DVLA|BACS|CHQ|ROYAL BANK OF SCOTLAND)\b", t, re.IGNORECASE):
        return "GBP"
    return "UNKNOWN"


def extract_merchant(description):
    desc = str(description).strip()
    if not desc:
        return "Unknown"
    if "/" in desc:
        for part in [p.strip() for p in desc.split("/") if p.strip()]:
            if part.upper() not in {"UPI", "POS", "IMPS", "NEFT", "RTGS", "ATM"}:
                return part.title()
    cleaned = re.sub(r"#\d+.*$", "", desc)
    cleaned = re.sub(r"\b\d{3}-\d{3}-\d{4}\b.*$", "", cleaned)
    cleaned = re.sub(r"\b\d{5,}\b.*$", "", cleaned)
    cleaned = re.sub(r"\s+[A-Z]{2}$", "", cleaned.strip()).strip(" -,")
    return cleaned if cleaned else desc


def clean_description(text):
    text = re.sub(r"[^a-z\s]", " ", str(text).lower())
    return re.sub(r"\s+", " ", text).strip()


def normalize_statement_dates(date_series, default_year=2022):
    def _fix(val):
        s = str(val).strip()
        if re.match(r"^\d{1,2}[/-]\d{1,2}$", s):
            return f"{s}/{default_year}"
        if re.match(r"^\d{1,2}\s+[A-Za-z]+$", s):
            return f"{s} {default_year}"
        return s

    fixed = date_series.apply(_fix)
    return pd.to_datetime(fixed, format="mixed", dayfirst=True, errors="coerce")


def prepare_image_for_ocr(img_rgb):
    """Upscale low-resolution images so EasyOCR reads small digits more reliably."""
    h, w = img_rgb.shape[:2]
    if w < 1000:
        scale = 1200.0 / w
        img_rgb = cv2.resize(img_rgb, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    return img_rgb


def ocr_detections_with_bbox(ocr_reader, img_rgb):
    """Run EasyOCR and return detections with bounding-box coordinates."""
    img_prepped = prepare_image_for_ocr(img_rgb)
    raw = ocr_reader.readtext(img_prepped, detail=1)
    detections = []
    for bbox, text, conf in raw:
        clean_t = str(text).strip()
        if not clean_t:
            continue
        xs = [pt[0] for pt in bbox]
        ys = [pt[1] for pt in bbox]
        detections.append({
            "text": clean_t,
            "x_min": float(min(xs)),
            "x_max": float(max(xs)),
            "x_center": float(sum(xs) / 4.0),
            "y_center": float(sum(ys) / 4.0),
            "conf": float(conf),
        })
    return detections


def group_detections_into_rows(detections, y_tol=14.0):
    """Group bounding-box detections into horizontal table rows sorted left-to-right."""
    if not detections:
        return []
    sorted_dets = sorted(detections, key=lambda d: (d["y_center"], d["x_min"]))
    rows = []
    current_row = [sorted_dets[0]]
    current_y = sorted_dets[0]["y_center"]

    for det in sorted_dets[1:]:
        if abs(det["y_center"] - current_y) <= y_tol:
            current_row.append(det)
            current_y = sum(d["y_center"] for d in current_row) / len(current_row)
        else:
            rows.append(sorted(current_row, key=lambda d: d["x_min"]))
            current_row = [det]
            current_y = det["y_center"]
    if current_row:
        rows.append(sorted(current_row, key=lambda d: d["x_min"]))
    return rows


def detect_column_anchors(rows):
    """Detect x-centers of Paid In / Credit, Paid Out / Debit, and Balance columns from header rows."""
    anchors = {"credit_x": None, "debit_x": None, "balance_x": None}
    for row in rows[:20]:
        for det in row:
            low = det["text"].lower()
            if any(k in low for k in ("paid in", "credit", "credits", "deposit")):
                anchors["credit_x"] = det["x_center"]
            elif any(k in low for k in ("paid out", "debit", "charges", "withdrawal")):
                anchors["debit_x"] = det["x_center"]
            elif "balance" in low and "previous" not in low and "opening" not in low:
                anchors["balance_x"] = det["x_center"]
        if anchors["balance_x"] is not None and (anchors["credit_x"] is not None or anchors["debit_x"] is not None):
            break
    return anchors


def _nearest_column(x_center, anchors):
    candidates = {k: v for k, v in anchors.items() if v is not None}
    if not candidates:
        return None
    best_key = min(candidates.keys(), key=lambda k: abs(candidates[k] - x_center))
    return best_key


def parse_digital_lines(text):
    line_regex = re.compile(
        r"^(\d{2}/\d{2}/\d{4})\s+(.+?)\s+(\d+(?:,\d{3})*\.\d{2})\s+(\d+(?:,\d{3})*\.\d{2})\s+(\d+(?:,\d{3})*\.\d{2})$"
    )
    records = []
    for raw_line in text.splitlines():
        line = raw_line.strip()
        m = line_regex.match(line)
        if m:
            d_str, desc, deb_s, cred_s, bal_s = m.groups()
            deb_v, _ = normalize_ocr_amount(deb_s)
            cred_v, _ = normalize_ocr_amount(cred_s)
            bal_v, _ = normalize_ocr_amount(bal_s)
            records.append({
                "date": d_str,
                "raw_ocr_text": line,
                "description": desc.strip(),
                "merchant": extract_merchant(desc),
                "debit_amount": deb_v or 0.0,
                "credit_amount": cred_v or 0.0,
                "balance_amount": bal_v,
                "transaction_type": "debit" if (deb_v or 0.0) > 0 else "credit",
                "validation_status": "validated",
            })
    return pd.DataFrame(records)


def parse_ocr_detections(detections):
    """
    Column-aware & row-aware parser for EasyOCR detections.
    Never falls back to using running balance as a debit/credit amount.
    """
    if not detections:
        return pd.DataFrame(), None, None

    rows = group_detections_into_rows(detections)
    anchors = detect_column_anchors(rows)
    has_column_anchors = anchors["balance_x"] is not None and (
        anchors["credit_x"] is not None or anchors["debit_x"] is not None
    )

    opening_balance = None
    stated_closing_balance = None
    records = []
    prev_bal = None

    for row in rows:
        row_text = " ".join(d["text"] for d in row).strip()
        row_lower = row_text.lower()

        # Capture opening / closing balance from summary lines if present, then skip header lines
        if "previous balance" in row_lower or "opening balance" in row_lower or "brought forward" in row_lower or "bright forward" in row_lower:
            for d in row:
                val, st = normalize_ocr_amount(d["text"])
                if st == "ok" and opening_balance is None:
                    opening_balance = val
                    prev_bal = val
            continue
        if "closing balance" in row_lower or "new balance" in row_lower:
            for d in row:
                val, st = normalize_ocr_amount(d["text"])
                if st == "ok":
                    stated_closing_balance = val
            continue
        if any(phrase in row_lower for phrase in HEADER_SKIP_PHRASES):
            continue

        # Check if row starts with a date
        first_match = DATE_SEARCH_PATTERN.match(row[0]["text"])
        if not first_match:
            continue

        date_str = (
            first_match.group("d1")
            or first_match.group("d2")
            or first_match.group("d3")
            or first_match.group("d4")
            or first_match.group("d5")
        )

        desc_parts = []
        if first_match.group("rest"):
            desc_parts.append(first_match.group("rest").strip())

        parsed_amounts = []  # list of (val, col_guess, x_center, raw_text)
        ambiguous_tokens = []

        for det in row[1:]:
            tok = det["text"]
            val, st = normalize_ocr_amount(tok)
            if st == "ok":
                col = _nearest_column(det["x_center"], anchors) if has_column_anchors else None
                parsed_amounts.append((val, col, det["x_center"], tok))
            elif st == "ambiguous":
                ambiguous_tokens.append(tok)
            elif REF_PATTERN.match(tok):
                continue
            else:
                desc_parts.append(tok)

        desc = " ".join(desc_parts).strip()

        # Opening balance-only row (date + single balance, no description)
        if len(parsed_amounts) == 1 and not desc and not ambiguous_tokens:
            if opening_balance is None:
                opening_balance = parsed_amounts[0][0]
            prev_bal = parsed_amounts[0][0]
            continue

        if not desc:
            desc = "Bank Transaction"

        debit_val = 0.0
        credit_val = 0.0
        bal_val = None
        txn_type = "debit"
        val_status = "validated"

        if ambiguous_tokens:
            val_status = "needs_review"

        if has_column_anchors:
            for val, col, _, _ in parsed_amounts:
                if col == "balance_x":
                    bal_val = val
                elif col == "credit_x":
                    credit_val = val
                    txn_type = "credit"
                elif col == "debit_x":
                    debit_val = val
                    txn_type = "debit"

            # Never use balance as debit/credit
            if debit_val == 0.0 and credit_val == 0.0:
                val_status = "needs_review"
        else:
            # No header anchors: require >= 2 distinct amounts (txn_amount, running_balance)
            if len(parsed_amounts) >= 2:
                txn_amt = parsed_amounts[0][0]
                bal_val = parsed_amounts[-1][0]
                if prev_bal is not None and bal_val >= prev_bal:
                    txn_type = "credit"
                    credit_val = txn_amt
                else:
                    txn_type = "debit"
                    debit_val = txn_amt
            elif len(parsed_amounts) == 1:
                # Uncertain whether the single number is an amount or a running balance -> mark needs_review
                val_status = "needs_review"
                bal_val = parsed_amounts[0][0]
            else:
                val_status = "needs_review"

        if bal_val is not None:
            prev_bal = bal_val
            stated_closing_balance = bal_val

        records.append({
            "date": date_str,
            "raw_ocr_text": row_text,
            "description": desc,
            "merchant": extract_merchant(desc),
            "debit_amount": round(debit_val, 2),
            "credit_amount": round(credit_val, 2),
            "balance_amount": round(bal_val, 2) if bal_val is not None else None,
            "transaction_type": txn_type,
            "validation_status": val_status,
        })

    return pd.DataFrame(records), opening_balance, stated_closing_balance


def compute_reconciliation(txn_df, opening_balance, stated_closing_balance):
    """
    Reconcile: Expected Closing Balance = Opening Balance + Total Credits - Total Debits.
    Preserves original extracted values and flags discrepancies for review.
    """
    validated_df = txn_df[txn_df["validation_status"] == "validated"] if not txn_df.empty else txn_df
    total_credits = round(float(validated_df["credit_amount"].sum()), 2) if not validated_df.empty else 0.0
    total_debits = round(float(validated_df["debit_amount"].sum()), 2) if not validated_df.empty else 0.0
    needs_review_count = int((txn_df["validation_status"] == "needs_review").sum()) if not txn_df.empty else 0

    if opening_balance is not None and stated_closing_balance is not None:
        expected_closing = round(opening_balance + total_credits - total_debits, 2)
        diff = round(abs(expected_closing - stated_closing_balance), 2)
        if diff <= 0.05 and needs_review_count == 0:
            status = "Matched"
            note = "Opening balance + Credits - Debits matches stated closing balance."
        else:
            status = "Discrepancy - Review Required"
            note = (
                f"Expected closing balance ({expected_closing:.2f}) differs from stated closing balance "
                f"({stated_closing_balance:.2f}) by {diff:.2f}. {needs_review_count} row(s) marked needs_review."
            )
    else:
        expected_closing = None
        if needs_review_count > 0:
            status = "Review Required"
            note = f"{needs_review_count} row(s) have uncertain OCR amounts/columns and require manual review."
        else:
            status = "Not Reconciled (No Opening/Closing Balance Stated)"
            note = "Opening or closing balance was not explicitly stated in the document."

    return {
        "opening_balance": opening_balance,
        "stated_closing_balance": stated_closing_balance,
        "expected_closing_balance": expected_closing,
        "reconciliation_status": status,
        "reconciliation_note": note,
        "needs_review_count": needs_review_count,
    }


def run_pipeline(file_path, output_dir, source_filename=None):
    """Execute extraction, classification, anomaly detection, and reconciliation into output_dir."""
    os.makedirs(output_dir, exist_ok=True)
    models = get_models()
    ocr_reader = models["ocr_reader"]
    clf_model = models["clf_model"]
    tfidf_vec = models["tfidf_vec"]
    iso_model = models["iso_model"]
    iso_scaler = models["iso_scaler"]
    iso_meta = models["iso_meta"]

    ext = os.path.splitext(file_path)[1].lower()
    frames = []
    raw_text_chunks = []
    opening_bal = None
    closing_bal = None

    if ext == ".pdf":
        doc = pymupdf.open(file_path)
        for page in doc:
            text = page.get_text().strip()
            if len(text) >= 30:
                raw_text_chunks.append(text)
                df_p = parse_digital_lines(text)
            else:
                pix = page.get_pixmap(dpi=150)
                img_rgb = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                if pix.n == 4:
                    img_rgb = cv2.cvtColor(img_rgb, cv2.COLOR_RGBA2RGB)
                elif pix.n == 1:
                    img_rgb = cv2.cvtColor(img_rgb, cv2.COLOR_GRAY2RGB)
                dets = ocr_detections_with_bbox(ocr_reader, img_rgb)
                raw_text_chunks.append("\n".join(d["text"] for d in dets))
                df_p, op_b, cl_b = parse_ocr_detections(dets)
                if opening_bal is None:
                    opening_bal = op_b
                if cl_b is not None:
                    closing_bal = cl_b
            if not df_p.empty:
                frames.append(df_p)
        doc.close()
    elif ext in {".jpg", ".jpeg", ".png"}:
        img_bgr = cv2.imread(file_path)
        if img_bgr is None:
            raise ValueError("Unable to decode image file.")
        img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
        dets = ocr_detections_with_bbox(ocr_reader, img_rgb)
        raw_text_chunks.append("\n".join(d["text"] for d in dets))
        df_p, opening_bal, closing_bal = parse_ocr_detections(dets)
        if not df_p.empty:
            frames.append(df_p)
    else:
        raise ValueError(f"Unsupported file format: {ext}")

    # Save raw OCR output for audit
    raw_ocr_blob = "\n\n".join(raw_text_chunks)
    with open(os.path.join(output_dir, "raw_ocr.txt"), "w", encoding="utf-8") as f:
        f.write(raw_ocr_blob)

    txn_df = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame()
    if txn_df.empty:
        return None

    currency = detect_currency(raw_ocr_blob)
    txn_df["currency"] = currency
    txn_df["amount"] = np.where(txn_df["debit_amount"] > 0, txn_df["debit_amount"], txn_df["credit_amount"])

    # Classification (debits only; credits labeled Income/Credit)
    cleaned_texts = txn_df["description"].apply(clean_description)
    raw_cats = clf_model.predict(tfidf_vec.transform(cleaned_texts))
    txn_df["category"] = np.where(
        txn_df["transaction_type"] == "credit",
        "Income/Credit",
        np.where(cleaned_texts.str.len() == 0, "Other", raw_cats),
    )

    # Anomaly detection on validated debits
    txn_df["anomaly_flag"] = "Normal"
    txn_df["anomaly_score"] = 0.0
    debit_mask = (txn_df["transaction_type"] == "debit") & (txn_df["validation_status"] == "validated")
    if debit_mask.sum() > 0:
        deb = txn_df.loc[debit_mask].copy()
        deb["category_id"] = deb["category"].map(iso_meta["cat_to_id"]).fillna(0)
        deb["cat_median_amount"] = deb["category"].map(iso_meta["cat_medians"]).fillna(1000.0).clip(lower=1.0)
        deb["log_amount"] = np.log1p(deb["amount"])
        deb["amount_to_cat_median"] = np.log1p(deb["amount"] / deb["cat_median_amount"])
        deb["daily_txn_count"] = deb.groupby("date")["amount"].transform("count")
        X_a = iso_scaler.transform(deb[iso_meta["feature_cols"]])
        txn_df.loc[debit_mask, "anomaly_flag"] = np.where(iso_model.predict(X_a) == -1, "Unusual", "Normal")
        txn_df.loc[debit_mask, "anomaly_score"] = np.round(iso_model.decision_function(X_a), 4)

    parsed_dates = normalize_statement_dates(txn_df["date"])
    txn_df["year_month"] = parsed_dates.dt.to_period("M").astype(str)

    reconciliation = compute_reconciliation(txn_df, opening_bal, closing_bal)

    validated_df = txn_df[txn_df["validation_status"] == "validated"]
    total_income = round(float(validated_df["credit_amount"].sum()), 2) if not validated_df.empty else 0.0
    total_expenses = round(float(validated_df["debit_amount"].sum()), 2) if not validated_df.empty else 0.0
    net_savings = round(total_income - total_expenses, 2)

    valid_dates = parsed_dates.dropna()
    statement_period = (
        f"{valid_dates.min().strftime('%Y-%m-%d')} to {valid_dates.max().strftime('%Y-%m-%d')}"
        if not valid_dates.empty
        else "Unknown"
    )

    deb_only = validated_df[validated_df["transaction_type"] == "debit"]
    cat_df = (
        deb_only.groupby("category", as_index=False)
        .agg(total_expense=("amount", "sum"), transaction_count=("amount", "count"))
        .sort_values("total_expense", ascending=False)
    )
    monthly_df = validated_df.groupby("year_month", as_index=False).agg(
        monthly_income=("credit_amount", "sum"),
        monthly_expenses=("debit_amount", "sum"),
        transaction_count=("amount", "count"),
    )

    summary = {
        "source_file": source_filename or os.path.basename(file_path),
        "currency": currency,
        "statement_period": statement_period,
        "total_transactions": int(len(txn_df)),
        "validated_transactions": int(len(validated_df)),
        "needs_review_count": reconciliation["needs_review_count"],
        "total_income": total_income,
        "total_expenses": total_expenses,
        "net_savings": net_savings,
        "average_transaction_amount": round(float(validated_df["amount"].mean()), 2) if not validated_df.empty else 0.0,
        "highest_expense_category": str(cat_df.iloc[0]["category"]) if not cat_df.empty else "None",
        "unusual_transaction_count": int((validated_df["anomaly_flag"] == "Unusual").sum()) if not validated_df.empty else 0,
        **reconciliation,
    }

    txn_df.to_csv(os.path.join(output_dir, "transactions.csv"), index=False)
    pd.DataFrame([summary]).to_csv(os.path.join(output_dir, "summary.csv"), index=False)
    cat_df.to_csv(os.path.join(output_dir, "category_expenses.csv"), index=False)
    monthly_df.to_csv(os.path.join(output_dir, "monthly_expenses.csv"), index=False)
    return summary
