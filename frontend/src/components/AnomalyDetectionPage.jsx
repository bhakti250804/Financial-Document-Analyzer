import { AlertTriangle, ShieldCheck, Info } from 'lucide-react'

export default function AnomalyDetectionPage({ anomalies = [], summary, onNavigateUpload }) {
  if (!summary) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs">
        <p className="text-base font-semibold text-slate-900">No Anomaly Analysis Yet</p>
        <p className="text-sm text-slate-500 mt-1">
          Upload a financial document to run Isolation Forest outlier detection.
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

  return (
    <div className="space-y-6">
      {/* Disclaimer Banner */}
      <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 flex items-start gap-3 text-sm">
        <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Statistical Outlier Notice</p>
          <p className="text-xs sm:text-sm text-amber-800 mt-0.5">
            Transactions flagged below are <strong>potentially unusual</strong> patterns identified by Isolation Forest based on amount, category, and frequency. They are <strong>not</strong> confirmed fraud.
          </p>
        </div>
      </div>

      {/* Status Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-lg flex items-center justify-center ${
              anomalies.length > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            {anomalies.length > 0 ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {anomalies.length > 0
                ? `${anomalies.length} Potentially Unusual Transaction(s) Flagged`
                : 'No Unusual Transactions Detected'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Scanned {summary.total_transactions} transactions from {summary.source_file}.
            </p>
          </div>
        </div>
      </div>

      {/* Table of Unusual Transactions */}
      {anomalies.length > 0 && (
        <div className="bg-white border border-amber-200 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-900 text-slate-100 text-xs uppercase tracking-wider">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Anomaly Score</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {anomalies.map((row, idx) => (
                  <tr key={`${row.date}-${idx}`} className="bg-amber-50/40 hover:bg-amber-50">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">{row.date}</td>
                    <td className="px-4 py-3 text-slate-900 max-w-sm truncate" title={row.description}>
                      {row.description}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                        {row.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-semibold text-slate-900">
                      {Number(row.amount || 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right text-xs text-slate-600">
                      {row.anomaly_score}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 border border-amber-200">
                        <AlertTriangle className="w-3 h-3" />
                        Potentially Unusual
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
