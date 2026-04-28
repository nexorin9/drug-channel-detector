import { useState } from 'react'
import type { GapRecord } from '../../../src/shared/types'

interface GapTableProps {
  gaps: GapRecord[]
  selectedIds: string[]
  onSelectionChange: (ids: string[]) => void
  onGenerateNotice: (gapIds: string[], useLlm?: boolean) => void
  useLlm: boolean
  onUseLlmChange: (useLlm: boolean) => void
}

export default function GapTable({
  gaps,
  selectedIds,
  onSelectionChange,
  onGenerateNotice,
  useLlm,
  onUseLlmChange
}: GapTableProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null)

  const handleCheckboxChange = (id: string) => {
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter(i => i !== id))
    } else {
      onSelectionChange([...selectedIds, id])
    }
  }

  const handleSelectAll = () => {
    if (selectedIds.length === gaps.length) {
      onSelectionChange([])
    } else {
      onSelectionChange(gaps.map(g => g.id))
    }
  }

  const handleGenerateNotice = async (id: string) => {
    setLoadingId(id)
    try {
      onGenerateNotice([id], useLlm)
    } finally {
      setLoadingId(null)
    }
  }

  const handleGenerateSelected = async () => {
    if (selectedIds.length === 0) return
    setLoadingId('selected')
    try {
      onGenerateNotice(selectedIds, useLlm)
    } finally {
      setLoadingId(null)
    }
  }

  const getStockStatusDisplay = (status: string) => {
    if (status === 'ZERO_STOCK') return '零库存'
    if (status === 'LOW_STOCK') return '库存不足'
    return status
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold text-gray-800">异常清单</h3>
        <div className="flex gap-2 items-center">
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={useLlm}
              onChange={(e) => onUseLlmChange(e.target.checked)}
              className="w-4 h-4"
            />
            <span>使用 LLM 增强</span>
          </label>
          {selectedIds.length > 0 && (
            <>
              <span className="text-sm text-gray-500">
                已选择 {selectedIds.length} 项
              </span>
              <button
                onClick={handleGenerateSelected}
                disabled={loadingId !== null}
                className="px-3 py-1 bg-blue-500 text-white text-sm rounded hover:bg-blue-600 disabled:opacity-50"
              >
                {loadingId === 'selected' ? '生成中...' : '生成告知函'}
              </button>
            </>
          )}
        </div>
      </div>
      <table className="w-full">
        <thead>
          <tr className="border-b bg-gray-50">
            <th className="text-left py-2 w-10">
              <input
                type="checkbox"
                checked={selectedIds.length === gaps.length && gaps.length > 0}
                onChange={handleSelectAll}
                className="w-4 h-4"
              />
            </th>
            <th className="text-left py-2">药品名称</th>
            <th className="text-left py-2">编码</th>
            <th className="text-left py-2">库存状态</th>
            <th className="text-left py-2">处方数</th>
            <th className="text-left py-2">操作</th>
          </tr>
        </thead>
        <tbody>
          {gaps.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-8 text-center text-gray-500">
                暂无异常记录
              </td>
            </tr>
          ) : (
            gaps.map((gap) => (
              <tr key={gap.id} className="border-b hover:bg-gray-50">
                <td className="py-2">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(gap.id)}
                    onChange={() => handleCheckboxChange(gap.id)}
                    className="w-4 h-4"
                  />
                </td>
                <td className="py-2">{gap.drugName}</td>
                <td className="py-2">{gap.drugCode}</td>
                <td className="py-2">
                  <span className={`px-2 py-1 rounded text-xs ${
                    gap.stockStatus === 'ZERO_STOCK'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-yellow-100 text-yellow-700'
                  }`}>
                    {getStockStatusDisplay(gap.stockStatus)}
                  </span>
                </td>
                <td className="py-2">{gap.relatedPrescriptionCount}</td>
                <td className="py-2">
                  <button
                    onClick={() => handleGenerateNotice(gap.id)}
                    disabled={loadingId !== null}
                    className="text-blue-500 hover:text-blue-700 disabled:opacity-50 text-sm"
                  >
                    {loadingId === gap.id ? '生成中...' : '生成告知函'}
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}