interface NoticePreviewProps {
  html: string
}

export default function NoticePreview({ html }: NoticePreviewProps) {
  const handlePrint = () => {
    window.print()
  }

  return (
    <>
      <style>{`
        @media print {
          header, footer, .grid > div:first-child,
          .grid > div:nth-child(2) {
            display: none !important;
          }
          .grid > div:last-child {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          body {
            background: white !important;
          }
          .notice-print-area {
            padding: 20px !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
        }
        @media screen {
          .notice-print-area {
            display: block;
          }
        }
      `}</style>
      <div className="bg-white rounded-lg shadow p-6 notice-print-area">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-gray-800">告知函预览</h3>
          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition"
          >
            打印
          </button>
        </div>
        <div
          className="border p-4 min-h-[200px]"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </>
  )
}