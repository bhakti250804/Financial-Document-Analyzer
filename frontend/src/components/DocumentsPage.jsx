import { useState, useEffect } from 'react'
import { FileText, AlertCircle, CheckCircle2 } from 'lucide-react'
import { getDocuments, getDocumentDetail } from '../services/api'

export default function DocumentsPage({ onNavigateUpload }) {
  const [documents, setDocuments] = useState([])
  const [selectedDocId, setSelectedDocId] = useState('')
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadList() {
      setLoading(true)
      try {
        const res = await getDocuments()
        const docs = res.documents || []
        setDocuments(docs)
        if (docs.length > 0) {
          setSelectedDocId(docs[0].doc_id)
        }
      } finally {
        setLoading(false)
      }
    }
    loadList()
  }, [])

  useEffect(() => {
    if (!selectedDocId) return
    async function loadDetail() {
      try {
        const res = await getDocumentDetail(selectedDocId)
        setDetail(res)
      } catch {
        setDetail(null)
      }
    }
    loadDetail()
  }, [selectedDocId])

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        Loading uploaded documents...
      </div>
    )
  }

  if (!documents.length) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs">
        <p className="text-base font-semibold text-slate-900">No Uploaded Documents Yet</p>
        <p className="text-sm text-slate-500 mt-1">
          Upload a financial document to inspect its OCR status, reconciliation, and transactions.
        </p>
        <button
          type="button"
          onClick={onNavigateUpload}
          className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
        >
          Upload Document
        </button>
      </div>
    )
  }

  const docInfo = detail?.document
  const docSummary = detail?.analytics?.summary
  const docTxns = detail?.transactions || []

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left: Document List */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-semibold text-slate-900">Uploaded Documents ({documents.length})</h2>
        </div>
        <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
          {documents.map((d) => {
            const active = d.doc_id === selectedDocId
            return (
              <button
                key={d.doc_id}
                type="button"
                onClick={() => setSelectedDocId(d.doc_id)}
                className={`w-full text-left px-4 py-3.5 transition-colors ${
                  active ? 'bg-blue-50 border-l-4 border-blue-600' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    <p className="text-sm font-medium text-slate-900 truncate">{d.filename}</p>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {d.currency}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{d.upload_timestamp}</p>
                <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded-full font-medium ${
                      d.import_status === 'imported'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {d.import_status}
                  </span>
                  <span className="text-slate-500">
                    {d.imported_count}/{d.total_extracted} imported
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Right: Individual Document Analysis */}
      <div className="lg:col-span-2 space-y-5">
        {docInfo && (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{docInfo.filename}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Uploaded: {docInfo.upload_timestamp} · Period: {docInfo.statement_period} · OCR: {docInfo.ocr_status}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                  {docInfo.currency}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                  <p className="text-slate-500">Doc Income</p>
                  <p className="text-sm font-bold text-emerald-700 mt-0.5">
                    {docSummary ? `${docSummary.total_income} ${docInfo.currency}` : '0.00'}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                  <p className="text-slate-500">Doc Expenses</p>
                  <p className="text-sm font-bold text-rose-600 mt-0.5">
                    {docSummary ? `${docSummary.total_expenses} ${docInfo.currency}` : '0.00'}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                  <p className="text-slate-500">Net Difference</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {docSummary ? `${docSummary.net_savings} ${docInfo.currency}` : '0.00'}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                  <p className="text-slate-500">Extracted / Needs Review</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {docInfo.total_extracted} / {docInfo.needs_review_count}
                  </p>
                </div>
              </div>

              <div
                className={`rounded-xl p-3.5 text-xs flex items-start gap-2.5 border ${
                  docInfo.reconciliation_status === 'Matched'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {docInfo.reconciliation_status === 'Matched' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">Reconciliation: {docInfo.reconciliation_status}</p>
                  <p className="mt-0.5">{docInfo.reconciliation_note}</p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <h4 className="text-sm font-semibold text-slate-900">
                  Document Transactions ({docTxns.length})
                </h4>
              </div>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead className="bg-slate-900 text-slate-100 sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Description</th>
                      <th className="px-3 py-2.5 text-right">Debit</th>
                      <th className="px-3 py-2.5 text-right">Credit</th>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {docTxns.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="px-3 py-2 whitespace-nowrap">{row.date}</td>
                        <td className="px-3 py-2 max-w-xs truncate" title={row.raw_ocr_text || row.description}>
                          {row.description}
                        </td>
                        <td className="px-3 py-2 text-right text-rose-600 font-medium">
                          {row.debit_amount > 0 ? Number(row.debit_amount).toFixed(2) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right text-emerald-600 font-medium">
                          {row.credit_amount > 0 ? Number(row.credit_amount).toFixed(2) : '—'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.category}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              row.validation_status === 'validated'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {row.validation_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
