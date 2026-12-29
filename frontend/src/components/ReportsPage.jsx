import { FileSpreadsheet, Download, FileText } from 'lucide-react'
import { getReportCsvUrl } from '../services/api'

const REPORT_CARDS = [
  {
    type: 'transactions',
    title: 'Extracted Transactions CSV',
    description: 'Complete list of extracted records, predicted expense categories, and anomaly flags.',
    filename: 'transactions.csv',
  },
  {
    type: 'summary',
    title: 'Financial Summary CSV',
    description: 'Aggregate income, expenses, net savings, average transaction amount, and unusual count.',
    filename: 'summary.csv',
  },
  {
    type: 'categories',
    title: 'Category Expenses CSV',
    description: 'Expense totals and transaction counts grouped by predicted category.',
    filename: 'category_expenses.csv',
  },
  {
    type: 'monthly',
    title: 'Monthly Expenses CSV',
    description: 'Monthly income, expenses, and transaction counts by YYYY-MM period.',
    filename: 'monthly_expenses.csv',
  },
]

export default function ReportsPage({ summary, activeCurrency = '', onNavigateUpload }) {
  if (!summary) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs">
        <p className="text-base font-semibold text-slate-900">No Reports Available</p>
        <p className="text-sm text-slate-500 mt-1">
          Upload and process a document first to generate downloadable CSV reports.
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
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Downloadable Reports</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Generated from <strong>{summary.source_file}</strong> ({summary.total_transactions} transactions)
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg">
          <FileText className="w-3.5 h-3.5" />
          Backend format: CSV
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {REPORT_CARDS.map((card) => (
          <div
            key={card.type}
            className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{card.description}</p>
              </div>
            </div>

            <div className="flex justify-end">
              <a
                href={getReportCsvUrl(card.type, activeCurrency)}
                download={card.filename}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download {card.filename}
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
