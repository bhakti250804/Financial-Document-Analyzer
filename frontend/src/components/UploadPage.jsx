import { useState, useRef, useEffect } from 'react'
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  X,
  CheckSquare,
} from 'lucide-react'
import { uploadDocument, confirmDocumentImport } from '../services/api'

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png']
const MAX_SIZE_BYTES = 10 * 1024 * 1024

export default function UploadPage({ onImportSuccess, onNavigate }) {
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [progress, setProgress] = useState(0)
  const [errorMsg, setErrorMsg] = useState('')
  const [stagedData, setStagedData] = useState(null)
  const [selectedRows, setSelectedRows] = useState([])
  const [importResult, setImportResult] = useState(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function validateAndSetFile(file) {
    setErrorMsg('')
    setStagedData(null)
    setImportResult(null)
    if (!file) return

    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setSelectedFile(null)
      setPreviewUrl(null)
      setErrorMsg(`Unsupported file type "${ext}". Please upload a PDF, JPG, or PNG document.`)
      return
    }
    if (file.size === 0) {
      setSelectedFile(null)
      setPreviewUrl(null)
      setErrorMsg('The selected file is empty.')
      return
    }
    if (file.size > MAX_SIZE_BYTES) {
      setSelectedFile(null)
      setPreviewUrl(null)
      setErrorMsg('File size exceeds the 10 MB limit.')
      return
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setSelectedFile(file)
    if (file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file))
    } else {
      setPreviewUrl(null)
    }
  }

  function handleDrop(e) {
    e.preventDefault()
    setIsDragging(false)
    validateAndSetFile(e.dataTransfer.files?.[0])
  }

  async function handleExtract() {
    if (!selectedFile) return
    setUploading(true)
    setProgress(0)
    setErrorMsg('')
    setStagedData(null)
    setImportResult(null)

    try {
      const data = await uploadDocument(selectedFile, (evt) => {
        if (evt.total) setProgress(Math.round((evt.loaded * 100) / evt.total))
      })
      setStagedData(data)
      // Pre-select validated, non-duplicate rows; leave potential duplicates & needs_review unchecked for user review
      const preSelected = (data.staged_transactions || [])
        .filter((t) => t.validation_status === 'validated' && !t.is_potential_duplicate)
        .map((t) => t.row_idx)
      setSelectedRows(preSelected)
    } catch (err) {
      setErrorMsg(
        err.response?.data?.detail ||
          err.message ||
          'Failed to extract document. Please ensure the FastAPI backend is running.'
      )
    } finally {
      setUploading(false)
    }
  }

  function toggleRow(rowIdx) {
    setSelectedRows((prev) =>
      prev.includes(rowIdx) ? prev.filter((id) => id !== rowIdx) : [...prev, rowIdx]
    )
  }

  async function handleConfirmImport() {
    if (!stagedData?.doc_id) return
    setConfirming(true)
    setErrorMsg('')
    try {
      const res = await confirmDocumentImport(stagedData.doc_id, selectedRows)
      setImportResult(res)
      if (onImportSuccess) await onImportSuccess(stagedData.summary?.currency)
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to confirm import.')
    } finally {
      setConfirming(false)
    }
  }

  function clearFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setSelectedFile(null)
    setPreviewUrl(null)
    setErrorMsg('')
    setStagedData(null)
    setImportResult(null)
    setSelectedRows([])
    setProgress(0)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const summary = stagedData?.summary
  const dupInfo = stagedData?.duplicate_info

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Upload Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Upload & Extract Financial Document</h2>
        <p className="text-sm text-slate-500 mt-1">
          Step 1: Upload a PDF, JPG, or PNG statement. Step 2: Review extracted transactions, reconciliation, and duplicates before importing to the cumulative ledger.
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`mt-5 border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-blue-500 bg-blue-50'
              : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => validateAndSetFile(e.target.files?.[0])}
            className="hidden"
          />
          <div className="mx-auto w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-slate-900">
            Drag and drop your bank statement here, or <span className="text-blue-600">browse</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Supports PDF, JPG, PNG up to 10 MB</p>
        </div>

        {selectedFile && (
          <div className="mt-5 border border-slate-200 rounded-xl p-4 bg-slate-50">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-600 shrink-0">
                  {selectedFile.type.startsWith('image/') ? (
                    <ImageIcon className="w-5 h-5" />
                  ) : (
                    <FileText className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{selectedFile.name}</p>
                  <p className="text-xs text-slate-500">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                </div>
              </div>
              {!uploading && !confirming && (
                <button
                  type="button"
                  onClick={clearFile}
                  className="p-1.5 text-slate-400 hover:text-slate-700"
                  aria-label="Remove file"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {previewUrl && (
              <div className="mt-4 border border-slate-200 rounded-lg overflow-hidden bg-white max-h-64 flex items-center justify-center">
                <img src={previewUrl} alt="Document preview" className="max-h-64 object-contain" />
              </div>
            )}

            {uploading && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-medium text-blue-700">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {progress < 100
                      ? `Uploading (${progress}%)...`
                      : 'Running OCR, validation, classification & duplicate checks...'}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-600 transition-all duration-200" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={uploading || confirming}
                onClick={handleExtract}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-sm font-medium transition-colors"
              >
                {uploading ? 'Extracting...' : 'Extract & Preview'}
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 flex items-start gap-3 text-sm">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Upload / Extraction Error</p>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}
      </div>

      {/* Staged Preview & Confirmation Panel */}
      {stagedData && !importResult && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Transaction Preview & Validation ({summary.currency})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Period: {summary.statement_period} · Validated: {summary.validated_transactions}/{summary.total_transactions} · Needs Review: {summary.needs_review_count}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                Income: {summary.total_income} {summary.currency}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-medium">
                Expenses: {summary.total_expenses} {summary.currency}
              </span>
            </div>
          </div>

          {/* Warnings */}
          {dupInfo?.is_duplicate_document && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Duplicate Document Detected (SHA-256 Match)</p>
                <p className="mt-0.5">
                  This exact file matches previously imported document(s):{' '}
                  <strong>{dupInfo.duplicate_document_names.join(', ')}</strong>. Potential duplicate transactions are unchecked below.
                </p>
              </div>
            </div>
          )}

          {dupInfo?.has_period_overlap && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Overlapping Statement Period Detected</p>
                <p className="mt-0.5">
                  Statement dates overlap with: {dupInfo.overlapping_documents.join('; ')}. Review flagged rows before confirming import.
                </p>
              </div>
            </div>
          )}

          {summary.reconciliation_status !== 'Matched' && (
            <div className="bg-slate-100 border border-slate-300 text-slate-800 rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm">
              <AlertCircle className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Reconciliation: {summary.reconciliation_status}</p>
                <p className="mt-0.5">{summary.reconciliation_note}</p>
              </div>
            </div>
          )}

          {/* Staged Transactions Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="bg-slate-900 text-slate-100 sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5">Import</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Description</th>
                    <th className="px-3 py-2.5 text-right">Debit</th>
                    <th className="px-3 py-2.5 text-right">Credit</th>
                    <th className="px-3 py-2.5 text-right">Balance</th>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stagedData.staged_transactions.map((row) => {
                    const isNeedsReview = row.validation_status !== 'validated'
                    const isChecked = selectedRows.includes(row.row_idx)
                    return (
                      <tr
                        key={row.row_idx}
                        className={
                          isNeedsReview
                            ? 'bg-rose-50/50'
                            : row.is_potential_duplicate
                            ? 'bg-amber-50/50'
                            : 'hover:bg-slate-50'
                        }
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            disabled={isNeedsReview}
                            checked={isChecked}
                            onChange={() => toggleRow(row.row_idx)}
                            className="rounded border-slate-300 text-blue-600"
                          />
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{row.date}</td>
                        <td className="px-3 py-2.5 max-w-xs truncate" title={row.raw_ocr_text || row.description}>
                          {row.description}
                        </td>
                        <td className="px-3 py-2.5 text-right text-rose-600 font-medium">
                          {row.debit_amount > 0 ? Number(row.debit_amount).toFixed(2) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-emerald-600 font-medium">
                          {row.credit_amount > 0 ? Number(row.credit_amount).toFixed(2) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          {row.balance_amount != null ? Number(row.balance_amount).toFixed(2) : '—'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{row.category}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap space-x-1">
                          {isNeedsReview ? (
                            <span className="px-2 py-0.5 rounded-full text-xs bg-rose-100 text-rose-700 font-medium">
                              needs_review
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-700 font-medium">
                              validated
                            </span>
                          )}
                          {row.is_potential_duplicate && (
                            <span className="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800 font-medium">
                              Potential Duplicate
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3">
            <p className="text-xs text-slate-500">
              Selected {selectedRows.length} validated transaction(s) for cumulative ledger import.
            </p>
            <button
              type="button"
              disabled={confirming}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white text-sm font-medium"
            >
              <CheckSquare className="w-4 h-4" />
              {confirming ? 'Importing...' : 'Confirm & Import to Ledger'}
            </button>
          </div>
        </div>
      )}

      {/* Confirmed Import Result */}
      {importResult && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-5 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Imported to Cumulative Ledger</p>
              <p className="text-xs text-emerald-800 mt-0.5">
                Added <strong>{importResult.imported_count}</strong> validated transaction(s) to the persistent ledger.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('overview')}
              className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            >
              View Cumulative Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="px-3.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-xs font-medium hover:bg-emerald-100"
            >
              Inspect Document Analysis
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
