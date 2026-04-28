import { useState } from 'react'
import axios from 'axios'
import type { GapRecord, DetectionSummary } from '../../../src/shared/types'

interface DetectionPanelProps {
  drugListFile: string
  stockFile: string
  prescriptionFile: string
  onDetectionComplete: (gaps: GapRecord[], summary: DetectionSummary) => void
}

interface DetectResponse {
  success: boolean
  gaps: GapRecord[]
  summary: {
    totalDrugs: number
    gapCount: number
    prescriptionCount: number
    doubleChannelCount: number
  }
  duration: number
}

export default function DetectionPanel({
  drugListFile,
  stockFile,
  prescriptionFile,
  onDetectionComplete
}: DetectionPanelProps) {
  const [isDetecting, setIsDetecting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const canDetect = drugListFile && stockFile && prescriptionFile

  const handleDetect = async () => {
    if (!canDetect) return

    setIsDetecting(true)
    setProgress(0)
    setError(null)

    // Simulate progress since detection can be fast
    const progressInterval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) return prev
        return prev + Math.random() * 15
      })
    }, 200)

    try {
      const response = await axios.post<DetectResponse>('/api/detect', {
        drugListFile,
        stockFile,
        prescriptionFile,
      })

      clearInterval(progressInterval)
      setProgress(100)

      if (response.data.success) {
        onDetectionComplete(response.data.gaps, response.data.summary)
      } else {
        setError('检测返回失败')
      }
    } catch (err) {
      clearInterval(progressInterval)
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || err.message)
      } else {
        setError('检测过程中发生未知错误')
      }
    } finally {
      setIsDetecting(false)
    }
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold mb-4 text-gray-800">检测控制</h3>

      {/* Progress bar */}
      {isDetecting && (
        <div className="mb-4">
          <div className="flex justify-between text-sm text-gray-600 mb-1">
            <span>检测中...</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-600 text-sm">
          {error}
        </div>
      )}

      <button
        onClick={handleDetect}
        disabled={!canDetect || isDetecting}
        className={`px-6 py-3 rounded font-medium transition ${
          canDetect && !isDetecting
            ? 'bg-green-500 text-white hover:bg-green-600'
            : 'bg-gray-300 text-gray-500 cursor-not-allowed'
        }`}
      >
        {isDetecting ? '检测中...' : '开始检测'}
      </button>

      {!canDetect && !isDetecting && (
        <p className="text-gray-500 text-sm mt-2">请先上传所有数据文件</p>
      )}
    </div>
  )
}