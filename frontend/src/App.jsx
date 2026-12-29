import { useState, useEffect, useCallback } from 'react'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import OverviewPage from './components/OverviewPage'
import UploadPage from './components/UploadPage'
import DocumentsPage from './components/DocumentsPage'
import TransactionsPage from './components/TransactionsPage'
import ExpenseAnalysisPage from './components/ExpenseAnalysisPage'
import AnomalyDetectionPage from './components/AnomalyDetectionPage'
import ReportsPage from './components/ReportsPage'
import { checkHealth, getAnalytics, getTransactions, getAnomalies } from './services/api'

export default function App() {
  const [activePage, setActivePage] = useState('overview')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [apiStatus, setApiStatus] = useState('checking')
  const [currencies, setCurrencies] = useState([])
  const [activeCurrency, setActiveCurrency] = useState('')
  const [analytics, setAnalytics] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [anomalies, setAnomalies] = useState([])

  const refreshBackendData = useCallback(async (preferredCurrency = '') => {
    try {
      const health = await checkHealth()
      setApiStatus(health?.status === 'ok' ? 'connected' : 'offline')
      if (health?.has_processed_data) {
        const anaRes = await getAnalytics(preferredCurrency)
        const resolvedCur = anaRes.active_currency || ''
        setCurrencies(anaRes.currencies || [])
        setActiveCurrency(resolvedCur)
        setAnalytics(anaRes)

        const [txnRes, anomRes] = await Promise.all([
          getTransactions(resolvedCur ? { currency: resolvedCur } : {}),
          getAnomalies(resolvedCur),
        ])
        setTransactions(txnRes.transactions || [])
        setAnomalies(anomRes.anomalies || [])
      } else {
        setCurrencies([])
        setActiveCurrency('')
        setAnalytics(null)
        setTransactions([])
        setAnomalies([])
      }
    } catch {
      setApiStatus('offline')
    }
  }, [])

  useEffect(() => {
    refreshBackendData(activeCurrency)
  }, [activeCurrency, refreshBackendData])

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activePage={activePage}
          onOpenMobile={() => setMobileOpen(true)}
          onNavigateUpload={() => setActivePage('upload')}
          apiStatus={apiStatus}
          currencies={currencies}
          activeCurrency={activeCurrency}
          onSelectCurrency={(cur) => setActiveCurrency(cur)}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activePage === 'overview' && (
            <OverviewPage
              summaryData={analytics?.summary}
              categoryData={analytics?.category_expenses}
              monthlyData={analytics?.monthly_expenses}
              activeCurrency={activeCurrency}
              currencies={currencies}
              onNavigateUpload={() => setActivePage('upload')}
            />
          )}

          {activePage === 'upload' && (
            <UploadPage
              onImportSuccess={(importedCur) => refreshBackendData(importedCur || activeCurrency)}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'documents' && (
            <DocumentsPage onNavigateUpload={() => setActivePage('upload')} />
          )}

          {activePage === 'transactions' && (
            <TransactionsPage
              transactions={transactions}
              activeCurrency={activeCurrency}
              onNavigateUpload={() => setActivePage('upload')}
            />
          )}

          {activePage === 'analysis' && (
            <ExpenseAnalysisPage
              summary={analytics?.summary}
              categoryData={analytics?.category_expenses}
              monthlyData={analytics?.monthly_expenses}
              onNavigateUpload={() => setActivePage('upload')}
            />
          )}

          {activePage === 'anomalies' && (
            <AnomalyDetectionPage
              anomalies={anomalies}
              summary={analytics?.summary}
              onNavigateUpload={() => setActivePage('upload')}
            />
          )}

          {activePage === 'reports' && (
            <ReportsPage
              summary={analytics?.summary}
              activeCurrency={activeCurrency}
              onNavigateUpload={() => setActivePage('upload')}
            />
          )}
        </main>
      </div>
    </div>
  )
}
