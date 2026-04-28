import type { ReactNode } from 'react'

interface LayoutProps {
  children: ReactNode
}

export default function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {children}
    </div>
  )
}

interface HeaderProps {
  title: string
  onRefresh?: () => void
}

export function Header({ title, onRefresh }: HeaderProps) {
  return (
    <header className="bg-blue-600 text-white shadow-lg flex-shrink-0">
      <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">{title}</h1>
        {onRefresh && (
          <button
            onClick={onRefresh}
            className="px-4 py-2 bg-blue-500 hover:bg-blue-400 rounded transition"
          >
            刷新
          </button>
        )}
      </div>
    </header>
  )
}

interface MainContentProps {
  children: ReactNode
}

export function MainContent({ children }: MainContentProps) {
  return (
    <main className="max-w-7xl mx-auto px-4 py-6 flex-1">
      {children}
    </main>
  )
}

interface ThreeColumnGridProps {
  leftColumn: ReactNode
  middleColumn: ReactNode
  rightColumn: ReactNode
}

export function ThreeColumnGrid({ leftColumn, middleColumn, rightColumn }: ThreeColumnGridProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="space-y-6">{leftColumn}</div>
      <div className="space-y-6">{middleColumn}</div>
      <div className="space-y-6">{rightColumn}</div>
    </div>
  )
}

interface FooterProps {
  text?: string
}

export function Footer({ text }: FooterProps) {
  return (
    <footer className="mt-auto py-4 text-center text-gray-500 text-sm flex-shrink-0">
      <p>{text || '国谈药双通道保障联动检测器'}</p>
    </footer>
  )
}