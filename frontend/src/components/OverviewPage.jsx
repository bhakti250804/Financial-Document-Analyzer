import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  AlertTriangle,
  UploadCloud,
} from 'lucide-react'
import KpiCard from './KpiCard'
import OverviewCharts from './OverviewCharts'

function formatAmount(val, currency) {
  const num = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val || 0)
  return currency && currency !== 'UNKNOWN' ? `${num} ${currency}` : num
}

export default function OverviewPage({
  summaryData,
  categoryData = [],
  monthlyData = [],
  activeCurrency,
  currencies = [],
  onNavigateUpload,
}) {
  if (!summaryData) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs max-w-xl mx-auto mt-6">
        <div className="mx-auto w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
          <UploadCloud className="w-6 h-6" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">No Imported Ledger Data Yet</h2>
        <p className="text-sm text-slate-500 mt-1.5">
          Upload a financial document (PDF, JPG, or PNG), review the extracted transactions, and confirm import to populate the cumulative dashboard.
        </p>
        <button
          type="button"
          onClick={onNavigateUpload}
          className="mt-5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
        >
          Upload Document
        </button>
      </div>
    )
  }

  const cur = activeCurrency || summaryData.currency

  return (
    <div className="space-y-6">
      {currencies.length > 1 && (
        <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-xl px-4 py-2.5 text-xs sm:text-sm">
          Showing cumulative totals for <strong>{cur}</strong> only. Multiple currencies detected ({currencies.join(', ')}) and kept strictly separate.
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <KpiCard
          title="Total Income"
          value={formatAmount(summaryData.total_income, cur)}
          subtitle={`Cumulative (${cur})`}
          icon={TrendingUp}
          accent="emerald"
        />
        <KpiCard
          title="Total Expenses"
          value={formatAmount(summaryData.total_expenses, cur)}
          subtitle={`Cumulative (${cur})`}
          icon={TrendingDown}
          accent="blue"
        />
        <KpiCard
          title="Net Savings"
          value={formatAmount(summaryData.net_savings, cur)}
          subtitle="Income minus expenses"
          icon={Wallet}
          accent="slate"
        />
        <KpiCard
          title="Total Transactions"
          value={summaryData.total_transactions ?? 0}
          subtitle={`Imported (${cur})`}
          icon={Receipt}
          accent="blue"
        />
        <KpiCard
          title="Unusual Transactions"
          value={summaryData.unusual_transaction_count ?? 0}
          subtitle="Potentially unusual alerts"
          icon={AlertTriangle}
          accent="amber"
        />
      </div>

      <OverviewCharts
        summary={summaryData}
        categoryData={categoryData}
        monthlyData={monthlyData}
      />
    </div>
  )
}
