import { useState, useEffect } from 'react'
import axios from 'axios'

interface StockOverviewProps {
  filePath: string
}

interface StockStats {
  total: number
  zeroStock: number
  expired: number
  valid: number
}

type LoadingState = 'idle' | 'loading' | 'success' | 'error'

export default function StockOverview({ filePath }: StockOverviewProps) {
  const [loading, setLoading] = useState<LoadingState>('idle')
  const [stats, setStats] = useState<StockStats | null>(null)
  const [errorMessage, setErrorMessage] = useState<string>('')

  useEffect(() => {
    if (!filePath) return

    const fetchStock = async () => {
      setLoading('loading')
      setErrorMessage('')

      try {
        const response = await axios.get('/api/stock', {
          params: { file: filePath },
          timeout: 30000
        })

        if (response.data.success && response.data.stats) {
          const stockStats: StockStats = response.data.stats
          setStats(stockStats)
          setLoading('success')
        } else {
          throw new Error('返回数据格式异常')
        }
      } catch (error) {
        const message = axios.isAxiosError(error)
          ? error.response?.data?.error || error.message
          : '获取药房库存失败'
        setErrorMessage(message)
        setLoading('error')
      }
    }

    fetchStock()
  }, [filePath])

  const getLoadingContent = () => (
    <div className="flex items-center gap-2 text-gray-500">
      <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
      </svg>
      <span className="text-sm">加载中...</span>
    </div>
  )

  const getErrorContent = () => (
    <div className="text-red-500 text-sm">
      <span className="font-medium">错误:</span> {errorMessage}
    </div>
  )

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold mb-4 text-gray-800">药房库存概览</h3>

      {loading === 'loading' && getLoadingContent()}
      {loading === 'error' && getErrorContent()}

      {loading === 'success' && stats && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-blue-50 rounded-lg p-4">
              <p className="text-sm text-blue-600 mb-1">库存药品总数</p>
              <p className="text-2xl font-bold text-blue-700">{stats.total}</p>
            </div>
            <div className="bg-orange-50 rounded-lg p-4">
              <p className="text-sm text-orange-600 mb-1">零库存药品数</p>
              <p className="text-2xl font-bold text-orange-700">{stats.zeroStock}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-green-50 rounded-lg p-4">
              <p className="text-sm text-green-600 mb-1">有效库存</p>
              <p className="text-2xl font-bold text-green-700">{stats.valid}</p>
            </div>
            <div className="bg-red-50 rounded-lg p-4">
              <p className="text-sm text-red-600 mb-1">已过期药品</p>
              <p className="text-2xl font-bold text-red-700">{stats.expired}</p>
            </div>
          </div>

          <div className="bg-gray-50 rounded-lg p-4">
            <div className="flex justify-between items-center mb-2">
              <p className="text-sm text-gray-600">库存正常率</p>
              <p className="text-lg font-semibold text-gray-700">
                {stats.total > 0 ? Math.round(((stats.total - stats.zeroStock - stats.expired) / stats.total) * 100) : 0}%
              </p>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-green-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${stats.total > 0 ? ((stats.total - stats.zeroStock - stats.expired) / stats.total) * 100 : 0}%` }}
              />
            </div>
          </div>

          <div className="text-xs text-gray-400 mt-2">
            <p>文件: {filePath}</p>
          </div>
        </div>
      )}

      {loading === 'idle' && (
        <p className="text-gray-400 text-sm">请上传药房库存文件</p>
      )}
    </div>
  )
}
