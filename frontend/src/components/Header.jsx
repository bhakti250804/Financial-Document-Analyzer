import { Menu, UploadCloud } from 'lucide-react'

const PAGE_TITLES = {
  overview: 'Overview Dashboard',
  upload: 'Document Upload & Review',
  documents: 'Document Analysis',
  transactions: 'Cumulative Transactions',
  analysis: 'Expense Analysis',
  anomalies: 'Anomaly Detection',
  reports: 'Reports & Exports',
}

export default function Header({
  activePage,
  onOpenMobile,
  onNavigateUpload,
  apiStatus,
  currencies = [],
  activeCurrency,
  onSelectCurrency,
}) {
  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          aria-label="Open navigation"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-semibold text-slate-900">
          {PAGE_TITLES[activePage] || 'Financial Analytics'}
        </h1>
      </div>

      <div className="flex items-center gap-3">
        {currencies.length > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="hidden md:inline text-xs text-slate-500">Currency:</span>
            <select
              value={activeCurrency || currencies[0]}
              onChange={(e) => onSelectCurrency(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              aria-label="Select currency"
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        <span
          className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
            apiStatus === 'connected'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-amber-50 text-amber-700 border border-amber-200'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              apiStatus === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          {apiStatus === 'connected' ? 'Backend Connected' : 'Backend Offline'}
        </span>

        <button
          type="button"
          onClick={onNavigateUpload}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors shadow-xs"
        >
          <UploadCloud className="w-4 h-4" />
          <span className="hidden sm:inline">Upload Document</span>
        </button>
      </div>
    </header>
  )
}
