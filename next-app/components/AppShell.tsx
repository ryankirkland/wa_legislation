'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useAuth } from './AuthProvider'

function NavItem({ href, label }: { href: string; label: string }) {
  const pathname = usePathname()
  const active = pathname === href || (href !== '/' && pathname.startsWith(href))
  return (
    <Link href={href} className={active ? 'active' : undefined}>
      {label}
    </Link>
  )
}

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
              <NavItem href="/" label="Home" />
              <NavItem href="/search" label="Search" />
              <NavItem href="/bills" label="Bills" />
              <NavItem href="/legislators" label="Legislators" />
              <NavItem href="/committees" label="Committees" />
              <NavItem href="/feeds/governor" label="Governor Feed" />
              <NavItem href="/feeds/introduced" label="Introduced Feed" />
              <NavItem href="/following" label="Following" />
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
    </div>
  )
}
