'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useAuth } from './AuthProvider'
import { AskAI } from './AskAI'

// ── Inline SVG icons ───────────────────────────────────────────────────────────

function IconHome() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 6.5L8 2l6 4.5V14a.5.5 0 0 1-.5.5h-3.75V10h-3.5v4.5H2.5A.5.5 0 0 1 2 14V6.5z"/>
    </svg>
  )
}

function IconSearch() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6.5" cy="6.5" r="4.5"/>
      <line x1="10" y1="10" x2="14" y2="14"/>
    </svg>
  )
}

function IconBills() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="1.5" width="9" height="12" rx="1"/>
      <path d="M5 5h4M5 7.5h4M5 10h2"/>
      <path d="M11 4.5l3 1-3 1"/>
    </svg>
  )
}

function IconLegislators() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="5" r="2.5"/>
      <path d="M1 14c0-2.76 2.24-5 5-5s5 2.24 5 5"/>
      <circle cx="12" cy="5" r="2" strokeWidth="1.4"/>
      <path d="M12 9c1.66 0 3 1.34 3 3" strokeWidth="1.4"/>
    </svg>
  )
}

function IconCommittees() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="1" y="9" width="4" height="5.5"/>
      <rect x="6" y="5" width="4" height="9.5"/>
      <rect x="11" y="1.5" width="4" height="13"/>
    </svg>
  )
}

function IconGovernor() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12c2-1 4-1 6 0s4 1 4 0V4c-2 1-4 1-6 0S3 3 3 4v8z"/>
      <line x1="6" y1="6" x2="10" y2="6"/>
      <line x1="6" y1="8.5" x2="9" y2="8.5"/>
    </svg>
  )
}

function IconFeed() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="1.5" y="2" width="13" height="4" rx="0.5"/>
      <rect x="1.5" y="8" width="13" height="4" rx="0.5"/>
      <line x1="1.5" y1="14" x2="8" y2="14"/>
    </svg>
  )
}

function IconFollowing() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 2h10a.5.5 0 0 1 .5.5V14L8 11.5 2.5 14V2.5A.5.5 0 0 1 3 2z"/>
    </svg>
  )
}

function IconBell() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 2a4 4 0 0 0-4 4v3l-1.5 2.5h11L12 9V6a4 4 0 0 0-4-4z"/>
      <path d="M6.5 13.5a1.5 1.5 0 0 0 3 0"/>
    </svg>
  )
}

function IconAppointments() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="5" r="3"/>
      <path d="M2 14c0-3.31 2.69-6 6-6s6 2.69 6 6"/>
      <path d="M11.5 9.5l1.5 1.5 2.5-2.5" strokeWidth="1.4"/>
    </svg>
  )
}

// ── Nav item ───────────────────────────────────────────────────────────────────

function NavItem({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  const pathname = usePathname()
  const active = pathname === href || (href !== '/' && pathname.startsWith(href))
  return (
    <Link href={href} className={active ? 'active' : undefined}>
      <span className="nav-icon" aria-hidden="true">{icon}</span>
      {label}
    </Link>
  )
}

// ── App shell ──────────────────────────────────────────────────────────────────

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { user, logout } = useAuth()
  const isHome = pathname === '/'

  return (
    <div className={`app-shell ${isHome ? 'app-shell-home' : 'app-shell-sidebar'}`}>
      {isHome ? (
        <>
          <div className="home-auth-strip">
            <span className="home-wordmark"><Link href="/">Local Lens</Link></span>
          </div>
          <main className="content content-home">{children}</main>
        </>
      ) : (
        <>
          <aside className="site-sidebar">
            <div className="sidebar-brand">
              <Link href="/">Local Lens</Link>
            </div>
            <nav className="nav nav-sidebar">
              <NavItem href="/" label="Home" icon={<IconHome />} />
              <NavItem href="/search" label="Search" icon={<IconSearch />} />
              <NavItem href="/bills" label="Bills" icon={<IconBills />} />
              <NavItem href="/appointments" label="Appointments" icon={<IconAppointments />} />
              <NavItem href="/legislators" label="Legislators" icon={<IconLegislators />} />
              <NavItem href="/committees" label="Committees" icon={<IconCommittees />} />
              <span className="nav-section-label">Feeds</span>
              <NavItem href="/feeds/governor" label="Governor Feed" icon={<IconGovernor />} />
              <NavItem href="/feeds/introduced" label="Introduced Feed" icon={<IconFeed />} />
              <NavItem href="/following" label="Following" icon={<IconFollowing />} />
              <NavItem href="/notifications" label="Notifications" icon={<IconBell />} />
            </nav>
            <div className="sidebar-footer">
              <div className="auth-box auth-box-sidebar">
                {user ? (
                  <>
                    <span>{user.email}</span>
                    <button onClick={() => { void logout() }}>Logout</button>
                  </>
                ) : (
                  <>
                    <Link href="/login">Login</Link>
                    <Link href="/signup">Sign up</Link>
                  </>
                )}
              </div>
            </div>
          </aside>
          <main className="content content-with-sidebar">{children}</main>
        </>
      )}
      <AskAI />
    </div>
  )
}
