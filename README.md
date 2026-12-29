# AI-Based Financial Document Understanding and Intelligent Expense Analysis System

An end-to-end AI/ML financial document processing and expense analytics platform built with **Python**, **Jupyter Notebooks**, **EasyOCR**, **Scikit-learn**, **FastAPI**, and **React + Vite + Tailwind CSS**.

---

## Features

- **Multi-Format Document Ingestion**: Supports digital PDFs, scanned PDFs, JPG, and PNG bank statements (`PyMuPDF` + `OpenCV` + `EasyOCR` in CPU mode).
- **Column-Aware Extraction & Validation**: Extracts dates, descriptions, merchants, debits, credits, and running balances; flags uncertain OCR rows as `needs_review` instead of guessing; runs balance reconciliation (`Opening Balance + Total Credits - Total Debits`).
- **ML Expense Classification**: Classifies debit transactions into 9 categories (`Food`, `Shopping`, `Transport`, `Healthcare`, `Education`, `Rent`, `Utilities`, `Entertainment`, `Other`) using **TF-IDF** + **Logistic Regression**.
- **Anomaly Detection**: Flags *potentially unusual* debit transactions using **Isolation Forest** (never labeled as confirmed fraud).
- **Cumulative Ledger & Duplicate Protection**:
  - Two-step workflow: `Upload & Preview` → `User Confirmation` → `Cumulative Ledger Import`.
  - SHA-256 document-level duplicate detection, overlapping statement period warnings, and transaction-level potential duplicate flags.
  - Safe atomic CSV writes with `.bak` backups under `data/processed/ledger/backups/`.
  - Strict per-currency separation (`INR`, `USD`, `GBP`).
- **Interactive React Dashboard**: Overview KPIs & Recharts visualizations, Document Upload & Review, Individual Document Analysis, Searchable/Filterable Transactions, Expense Analysis, Anomaly Detection, and CSV Report Downloads.

---

## Project Structure

```text
NLP_cv/
├── 00_environment_setup.ipynb              # Virtual environment & library verification
├── 01_dataset_understanding.ipynb          # Dataset cleaning, labelling & 80/20 split
├── 02_pdf_and_opencv_preprocessing.ipynb   # PyMuPDF & OpenCV preprocessing
├── 03_ocr_text_extraction.ipynb            # EasyOCR extraction & confidence inspection
├── 04_financial_information_extraction.ipynb # Regex & Pandas transaction extraction
├── 05_expense_classification.ipynb         # TF-IDF + Logistic Regression training & eval
├── 06_anomaly_detection.ipynb              # Isolation Forest outlier detection
├── 07_financial_analytics.ipynb            # Pandas-only financial analytics
├── 08_backend_integration.ipynb            # End-to-end backend notebook pipeline
├── notebooks_backup/                       # Backups of original notebooks
├── backend_api/
│   ├── main.py                             # FastAPI application & REST endpoints
│   ├── pipeline_runner.py                  # OCR, extraction, ML & reconciliation runner
│   └── ledger_store.py                     # Atomic CSV ledger, backups & duplicate checks
├── frontend/                               # React + Vite + Tailwind CSS + Recharts UI
│   ├── src/
│   │   ├── App.jsx
│   │   ├── services/api.js
│   │   └── components/
│   │       ├── Sidebar.jsx
│   │       ├── Header.jsx
│   │       ├── KpiCard.jsx
│   │       ├── OverviewPage.jsx
│   │       ├── OverviewCharts.jsx
│   │       ├── UploadPage.jsx
│   │       ├── DocumentsPage.jsx
│   │       ├── TransactionsPage.jsx
│   │       ├── ExpenseAnalysisPage.jsx
│   │       ├── AnomalyDetectionPage.jsx
│   │       └── ReportsPage.jsx
│   └── package.json
├── models/                                 # Saved EasyOCR, Joblib ML & scaler artifacts
├── data/                                   # Raw datasets, sample files & processed CSVs
└── requirements.txt
```

---

## Setup & Installation

### 1. Python Backend Environment
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 2. React Frontend Environment
```powershell
cd frontend
npm install
cd ..
```

---

## Running the Application

1. **Start the FastAPI Backend** (from the project root):
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn backend_api.main:app --reload --port 8000
   ```
2. **Start the React Frontend** (in a second terminal):
   ```powershell
   cd frontend
   npm run dev
   ```
3. Open **http://localhost:5173** in your browser.

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Backend health, loaded models & ledger status |
| `POST` | `/api/upload` | Upload PDF/JPG/PNG, run OCR/ML, stage & check duplicates |
| `POST` | `/api/documents/{doc_id}/confirm` | Confirm & import selected validated rows into ledger |
| `GET` | `/api/documents` | List all uploaded documents |
| `GET` | `/api/documents/{doc_id}` | Individual document analysis & transactions |
| `GET` | `/api/transactions` | Query cumulative ledger transactions (with filters) |
| `GET` | `/api/analytics` | Cumulative per-currency summary, category & monthly data |
| `GET` | `/api/anomalies` | Retrieve potentially unusual transactions |
| `GET` | `/api/reports/csv` | Download `transactions`, `summary`, `categories`, or `monthly` CSV |
