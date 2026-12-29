import { useState, useMemo } from 'react'
import { Search, Download, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { getReportCsvUrl } from '../services/api'

const PAGE_SIZE = 10

export default function TransactionsPage({ transactions = [], activeCurrency = '', onNavigateUpload }) {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [typeFilter, setTypeFilter] = useState('All')
  const [sortKey, setSortKey] = useState('date')
  const [sortAsc, setSortAsc] = useState(true)
  const [page, setPage] = useState(1)

  const categories = useMemo(() => {
    const unique = new Set(transactions.map((t) => t.category).filter(Boolean))
    return ['All', ...Array.from(unique).sort()]
  }, [transactions])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return transactions
      .filter((t) => {
        if (categoryFilter !== 'All' && t.category !== categoryFilter) return false
        if (typeFilter !== 'All' && t.transaction_type !== typeFilter) return false
        if (q) {
          const desc = String(t.description || '').toLowerCase()
          const merch = String(t.merchant || '').toLowerCase()
          if (!desc.includes(q) && !merch.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => {
        const valA = a[sortKey] ?? ''
        const valB = b[sortKey] ?? ''
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortAsc ? valA - valB : valB - valA
        }
        return sortAsc
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA))
      })
  }, [transactions, search, categoryFilter, typeFilter, sortKey, sortAsc])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function handleSort(key) {
    if (sortKey === key) {
      setSortAsc(!sortAsc)
    } else {
      setSortKey(key)
      setSortAsc(true)
    }
  }

  if (!transactions.length) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs">
        <p className="text-base font-semibold text-slate-900">No Transactions Available</p>
        <p className="text-sm text-slate-500 mt-1">
          Upload a bank statement in PDF, JPG, or PNG format to extract and classify transactions.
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
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search description or merchant..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value)
              setPage(1)
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                Category: {c}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value)
              setPage(1)
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="All">Type: All</option>
            <option value="debit">Debit</option>
            <option value="credit">Credit</option>
          </select>
        </div>

        <a
          href={getReportCsvUrl('transactions', activeCurrency)}
          download="transactions.csv"
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </a>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-900 text-slate-100 text-xs uppercase tracking-wider">
                <th className="px-4 py-3 cursor-pointer" onClick={() => handleSort('date')}>
                  <span className="inline-flex items-center gap-1">
                    Date <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Merchant</th>
                <th className="px-4 py-3 text-right cursor-pointer" onClick={() => handleSort('debit_amount')}>
                  <span className="inline-flex items-center gap-1">
                    Debit <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th className="px-4 py-3 text-right cursor-pointer" onClick={() => handleSort('credit_amount')}>
                  <span className="inline-flex items-center gap-1">
                    Credit <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => handleSort('category')}>
                  <span className="inline-flex items-center gap-1">
                    Predicted Category <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageRows.map((row, idx) => (
                <tr key={`${row.date}-${idx}`} className="hover:bg-slate-50">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-700">{row.date}</td>
                  <td className="px-4 py-3 text-slate-900 max-w-xs truncate" title={row.description}>
                    {row.description}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-700">{row.merchant}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-rose-600">
                    {row.debit_amount > 0 ? Number(row.debit_amount).toFixed(2) : '—'}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-emerald-600">
                    {row.credit_amount > 0 ? Number(row.credit_amount).toFixed(2) : '—'}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right text-slate-700">
                    {row.balance_amount != null ? Number(row.balance_amount).toFixed(2) : '—'}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                        row.transaction_type === 'credit'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {row.transaction_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                      {row.category}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>
            Showing {pageRows.length} of {filtered.length} matching transactions
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
