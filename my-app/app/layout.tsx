import type { Metadata } from 'next'
import './globals.css'
import { CacheLogo } from '../components/cache-logo'

export const metadata: Metadata = {
  title: 'Cache Lab | Memory simulator',
  description: '',
  generator: '',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body>
        <div className="splash" role="status" aria-label="Loading Cache Lab">
          <CacheLogo />
          <div className="wordmark">Cache <span>Lab</span></div>
          <div className="loading-track" />
        </div>
        {children}
      </body>
    </html>
  )
}
