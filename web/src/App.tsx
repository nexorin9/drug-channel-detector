import { useState } from 'react'
import Layout, { Header, MainContent, ThreeColumnGrid, Footer } from './components/Layout'
import FileUploader from './components/FileUploader'
import DrugListOverview from './components/DrugListOverview'
import StockOverview from './components/StockOverview'
import DetectionPanel from './components/DetectionPanel'
import GapTable from './components/GapTable'
import NoticePreview from './components/NoticePreview'
import type { GapRecord, DetectionSummary } from '../../src/shared/types'

function App() {
  const [drugListFile, setDrugListFile] = useState<string>('')
  const [stockFile, setStockFile] = useState<string>('')
  const [prescriptionFile, setPrescriptionFile] = useState<string>('')
  const [gaps, setGaps] = useState<GapRecord[]>([])
  const [_summary, setSummary] = useState<DetectionSummary | null>(null)
  const [selectedGapIds, setSelectedGapIds] = useState<string[]>([])
  const [noticeHtml, setNoticeHtml] = useState<string>('')
  const [useLlm, setUseLlm] = useState<boolean>(false)

  const handleFileUploaded = (type: 'drugList' | 'stock' | 'prescription', filePath: string) => {
    if (type === 'drugList') setDrugListFile(filePath)
    if (type === 'stock') setStockFile(filePath)
    if (type === 'prescription') setPrescriptionFile(filePath)
  }

  const handleDetectionComplete = (detectedGaps: GapRecord[], detectedSummary: DetectionSummary) => {
    setGaps(detectedGaps)
    setSummary(detectedSummary)
    setSelectedGapIds([])
    setNoticeHtml('')
  }

  const handleGenerateNotice = async (gapIds: string[], useLlmNotice = false) => {
    if (gapIds.length === 0) return
    try {
      const endpoint = useLlmNotice ? '/api/notice-llm' : '/api/notice'
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gapIds, useLlm: useLlmNotice })
      })
      const data = await response.json()
      if (data.html) {
        setNoticeHtml(data.html)
      }
    } catch (error) {
      console.error('生成告知函失败:', error)
    }
  }

  const leftColumn = (
    <>
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4 text-gray-800">数据文件上传</h2>
        <div className="space-y-4">
          <FileUploader
            label="医保目录"
            accept=".xlsx,.xls,.csv"
            onFileUploaded={(path) => handleFileUploaded('drugList', path)}
          />
          <FileUploader
            label="药房库存"
            accept=".csv"
            onFileUploaded={(path) => handleFileUploaded('stock', path)}
          />
          <FileUploader
            label="处方明细"
            accept=".json,.csv"
            onFileUploaded={(path) => handleFileUploaded('prescription', path)}
          />
        </div>
      </div>

      {drugListFile && <DrugListOverview filePath={drugListFile} />}
      {stockFile && <StockOverview filePath={stockFile} />}
    </>
  )

  const middleColumn = (
    <>
      <DetectionPanel
        drugListFile={drugListFile}
        stockFile={stockFile}
        prescriptionFile={prescriptionFile}
        onDetectionComplete={handleDetectionComplete}
      />

      {gaps.length > 0 && (
        <GapTable
          gaps={gaps}
          selectedIds={selectedGapIds}
          onSelectionChange={setSelectedGapIds}
          onGenerateNotice={handleGenerateNotice}
          useLlm={useLlm}
          onUseLlmChange={setUseLlm}
        />
      )}
    </>
  )

  const rightColumn = (
    <>
      {noticeHtml && (
        <NoticePreview html={noticeHtml} />
      )}
    </>
  )

  return (
    <Layout>
      <Header
        title="国谈药双通道保障联动检测器"
        onRefresh={() => window.location.reload()}
      />
      <MainContent>
        <ThreeColumnGrid
          leftColumn={leftColumn}
          middleColumn={middleColumn}
          rightColumn={rightColumn}
        />
      </MainContent>
      <Footer text="国谈药双通道保障联动检测器 - 交叉比对医保目录、药房库存与处方明细" />
    </Layout>
  )
}

export default App