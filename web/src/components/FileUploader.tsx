import { useState, useRef, DragEvent } from 'react'

interface FileUploaderProps {
  label: string
  accept: string
  onFileUploaded: (filePath: string) => void
}

type UploadStatus = 'idle' | 'uploading' | 'success' | 'error'

export default function FileUploader({ label, accept, onFileUploaded }: FileUploaderProps) {
  const [status, setStatus] = useState<UploadStatus>('idle')
  const [fileName, setFileName] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const acceptedTypes = accept.split(',').map(t => t.trim())

  const validateFile = (file: File): boolean => {
    const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase()
    const isValid = acceptedTypes.some(acceptType => {
      const acceptExt = acceptType.trim().toLowerCase()
      return fileExtension === acceptExt || file.name.toLowerCase().endsWith(acceptExt)
    })

    if (!isValid) {
      setErrorMessage(`文件类型不符，请上传 ${accept} 格式的文件`)
      return false
    }
    return true
  }

  const handleFile = (file: File) => {
    if (!validateFile(file)) {
      setStatus('error')
      return
    }

    setFileName(file.name)
    setStatus('uploading')
    setErrorMessage('')

    // Simulate upload delay, then return file name as path
    // In production, this would POST to an upload endpoint
    setTimeout(() => {
      setStatus('success')
      // Pass file name as path - the backend API expects file paths/names
      onFileUploaded(file.name)
    }, 500)
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      handleFile(file)
    }
  }

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    const files = e.dataTransfer.files
    if (files.length > 0) {
      handleFile(files[0])
    }
  }

  const handleClick = () => {
    fileInputRef.current?.click()
  }

  const getStatusIcon = () => {
    switch (status) {
      case 'uploading':
        return (
          <svg className="animate-spin h-5 w-5 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        )
      case 'success':
        return <span className="text-green-500 text-lg">✓</span>
      case 'error':
        return <span className="text-red-500 text-lg">✗</span>
      default:
        return null
    }
  }

  const getStatusText = () => {
    switch (status) {
      case 'uploading':
        return '上传中...'
      case 'success':
        return '已上传'
      case 'error':
        return errorMessage
      default:
        return ''
    }
  }

  return (
    <div
      className={`
        border-2 border-dashed rounded-lg p-4 transition-all cursor-pointer
        ${isDragging
          ? 'border-blue-400 bg-blue-50'
          : status === 'error'
            ? 'border-red-300 bg-red-50'
            : status === 'success'
              ? 'border-green-300 bg-green-50'
              : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'
        }
      `}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onClick={status === 'idle' || status === 'error' ? handleClick : undefined}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        onChange={handleFileSelect}
        className="hidden"
      />

      <div className="flex items-center justify-between">
        <div className="flex-1">
          <p className="text-gray-700 font-medium">{label}</p>
          {fileName && (
            <p className="text-sm text-gray-500 mt-1 truncate">{fileName}</p>
          )}
          {status !== 'idle' && (
            <p className={`text-sm mt-1 ${status === 'error' ? 'text-red-500' : 'text-gray-500'}`}>
              {getStatusText()}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {getStatusIcon()}
          {status === 'idle' && (
            <button className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition text-sm">
              选择文件
            </button>
          )}
          {status === 'success' && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setStatus('idle')
                setFileName('')
                if (fileInputRef.current) fileInputRef.current.value = ''
              }}
              className="px-3 py-1 text-sm text-gray-500 hover:text-gray-700 underline"
            >
              重新上传
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-gray-400 mt-2">
        支持格式: {accept}
      </p>
    </div>
  )
}
