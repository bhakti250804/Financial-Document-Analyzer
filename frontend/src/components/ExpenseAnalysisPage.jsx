import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { Award, Calculator, TrendingUp, TrendingDown } from 'lucide-react'
import KpiCard from './KpiCard'

export default function ExpenseAnalysisPage({ summary, categoryData = [], monthlyData = [], onNavigateUpload }) {
  if (!summary) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs">
        <p className="text-base font-semibold text-slate-900">No Expense Analysis Yet</p>
        <p className="text-sm text-slate-500 mt-1">
          Upload a financial document to generate category-wise and monthly expense analytics.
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

  const incomeVsExpense = [
    { name: 'Income', amount: summary.total_income || 0 },
    { name: 'Expenses', amount: summary.total_expenses || 0 },
  ]

  return (
    <div className="space-y-6">
      {/* KPI Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Highest Expense Category"
          value={summary.highest_expense_category || 'None'}
          subtitle="Top spending category"
          icon={Award}
          accent="blue"
        />
        <KpiCard
          title="Average Transaction"
          value={Number(summary.average_transaction_amount || 0).toFixed(2)}
          subtitle="Mean amount per record"
          icon={Calculator}
          accent="slate"
        />
        <KpiCard
          title="Total Income"
          value={Number(summary.total_income || 0).toFixed(2)}
          subtitle="Credit inflows"
          icon={TrendingUp}
          accent="emerald"
        />
        <KpiCard
          title="Total Expenses"
          value={Number(summary.total_expenses || 0).toFixed(2)}
          subtitle="Debit outflows"
          icon={TrendingDown}
          accent="rose"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900">Category-wise Expenses</h3>
          <p className="text-xs text-slate-500 mb-4">Total spend by ML-predicted category</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 10, right: 16, left: 8, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="total_expense" name="Total Expense" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900">Income vs Expense</h3>
          <p className="text-xs text-slate-500 mb-4">Overall credit vs debit comparison</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incomeVsExpense} margin={{ top: 10, right: 16, left: 8, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="amount" name="Amount" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Monthly Spending */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900">Monthly Spending Trend</h3>
        <p className="text-xs text-slate-500 mb-4">Monthly income vs expenses across extracted statement periods</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthlyData} margin={{ top: 10, right: 16, left: 8, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="year_month" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="monthly_income" name="Monthly Income" stroke="#10b981" strokeWidth={2} />
              <Line type="monotone" dataKey="monthly_expenses" name="Monthly Expenses" stroke="#2563eb" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Category Breakdown</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3 text-right">Transactions</th>
                <th className="px-5 py-3 text-right">Total Expense</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categoryData.map((c) => (
                <tr key={c.category}>
                  <td className="px-5 py-3 font-medium text-slate-900">{c.category}</td>
                  <td className="px-5 py-3 text-right text-slate-600">{c.transaction_count}</td>
                  <td className="px-5 py-3 text-right font-semibold text-slate-900">
                    {Number(c.total_expense || 0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
