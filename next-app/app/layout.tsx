import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import { AppShell } from '@/components/AppShell'
import { AuthProvider } from '@/components/AuthProvider'

export const metadata: Metadata = {
  title: {
    default: 'WA Leg Tracker',
    template: '%s | WA Leg Tracker',
  },
  description: 'Track Washington state legislation, sponsors, and activity.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  )
}
