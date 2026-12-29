import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api'

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
})

export async function checkHealth() {
  const res = await apiClient.get('/health')
  return res.data
}

export async function uploadDocument(file, onUploadProgress) {
  const formData = new FormData()
  formData.append('file', file)
  const res = await apiClient.post('/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  })
  return res.data
}

export async function confirmDocumentImport(docId, selectedRowIndices) {
  const res = await apiClient.post(`/documents/${encodeURIComponent(docId)}/confirm`, {
    selected_row_indices: selectedRowIndices,
  })
  return res.data
}

export async function getDocuments() {
  const res = await apiClient.get('/documents')
  return res.data
}

export async function getDocumentDetail(docId) {
  const res = await apiClient.get(`/documents/${encodeURIComponent(docId)}`)
  return res.data
}

export async function getTransactions(params = {}) {
  const res = await apiClient.get('/transactions', { params })
  return res.data
}

export async function getAnalytics(currency = '') {
  const res = await apiClient.get('/analytics', { params: currency ? { currency } : {} })
  return res.data
}

export async function getAnomalies(currency = '') {
  const res = await apiClient.get('/anomalies', { params: currency ? { currency } : {} })
  return res.data
}

export function getReportCsvUrl(reportType = 'transactions', currency = '') {
  const curParam = currency ? `&currency=${encodeURIComponent(currency)}` : ''
  return `${API_BASE_URL}/reports/csv?type=${encodeURIComponent(reportType)}${curParam}`
}

export default apiClient
