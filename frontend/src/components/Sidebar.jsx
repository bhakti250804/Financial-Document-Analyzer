import {
  LayoutDashboard,
  UploadCloud,
  FileStack,
  ArrowLeftRight,
  PieChart,
  AlertTriangle,
  FileDown,
  ShieldCheck,
  X,
} from 'lucide-react'

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'upload', label: 'Document Upload', icon: UploadCloud },
  { id: 'documents', label: 'Documents', icon: FileStack },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'analysis', label: 'Expense Analysis', icon: PieChart },
  { id: 'anomalies', label: 'Anomaly Detection', icon: AlertTriangle },
  { id: 'reports', label: 'Reports', icon: FileDown },
]

export default function Sidebar({ activePage, onSelectPage, mobileOpen, onCloseMobile }) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">FinDoc AI</p>
              <p className="text-[11px] text-slate-400">Expense Intelligence</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activePage === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectPage(item.id)
                  onCloseMobile()
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400">
          <p className="font-medium text-slate-300">Python + FastAPI Backend</p>
          <p className="mt-0.5">EasyOCR · TF-IDF · Isolation Forest</p>
        </div>
      </aside>
    </>
  )
}
