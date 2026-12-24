"use client"

import type { ReactNode } from "react"
import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import * as Dialog from "@radix-ui/react-dialog"
import {
  Activity,
  FileText,
  LayoutDashboard,
  LineChart,
  Menu,
  MessagesSquare,
  Moon,
  Sun,
  Loader2,
  LogOut,
  ArrowUpRight,
  HelpCircle,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Brand } from "@/components/brand"
import { useAuth } from "@/components/auth-provider"

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/assessment", label: "Assessment", icon: Activity },
  { href: "/ai-chat", label: "AI Chat", icon: MessagesSquare },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/visualization", label: "Visualization", icon: LineChart },
]

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()

  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = pathname === href
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-foreground font-semibold text-background shadow-lift"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon className={cn("h-[18px] w-[18px]", active && "text-blue-400 dark:text-blue-700")} aria-hidden="true" />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  const isDark = mounted && resolvedTheme === "dark"
  const label = isDark ? "Switch to light theme" : "Switch to dark theme"

  return (
    <Button
      variant="outline"
      size="icon"
      className={className}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={label}
      title={label}
    >
      {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  )
}

function Disclaimer() {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      For information only. Not a substitute for professional medical advice.
    </p>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const { user, status, refresh, signOut } = useAuth()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState("")
  const isPublic = ["/", "/signin", "/signup", "/forgot-password", "/reset-password"].includes(pathname)

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)")
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false) }
    desktop.addEventListener("change", closeOnDesktop)
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [])
  useEffect(() => {
    if (!isPublic && status === "anonymous") router.replace(`/signin?next=${encodeURIComponent(pathname)}`)
  }, [isPublic, status, pathname, router])

  const logout = async () => {
    setSigningOut(true)
    setSignOutError("")
    try {
      await signOut()
      router.replace("/")
    } catch {
      setSignOutError("Could not sign out. Please try again.")
    } finally {
      setSigningOut(false)
    }
  }

  if (isPublic) return <>{children}</>
  if (status === "error")
    return (
      <main id="main-content" tabIndex={-1} className="grid min-h-dvh place-items-center p-6 focus:outline-none">
        <div className="max-w-sm space-y-4 text-center">
          <Brand />
          <h1 className="text-xl font-semibold">We couldn’t connect to your workspace</h1>
          <p className="text-sm text-muted-foreground">
            Check your internet connection and Supabase configuration, then try again.
          </p>
          <Button
            onClick={() => {
              void refresh()
            }}
          >
            Try again
          </Button>
          <Link href="/" className="block text-sm text-primary underline">
            Back to home
          </Link>
        </div>
      </main>
    )
  if (status !== "authenticated" || !user)
    return (
      <main id="main-content" tabIndex={-1} className="grid min-h-dvh place-items-center focus:outline-none" aria-label="Loading your workspace" role="status">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          Opening your workspace…
        </div>
      </main>
    )

  const account = (
    <div className="shrink-0 space-y-2 rounded-2xl border bg-card p-3 shadow-soft">
      <div className="flex items-center gap-2.5 px-1">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">
          {user.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
      </div>
      <Button variant="ghost" size="sm" className="w-full justify-start rounded-xl" onClick={logout} disabled={signingOut}>
        {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />} {signingOut ? "Signing out…" : "Sign out"}
      </Button>
      {signOutError && (
        <p role="alert" className="text-xs text-destructive">
          {signOutError}
        </p>
      )}
    </div>
  )

  return (
    <div className="workspace-canvas min-h-dvh">
      <aside aria-label="Workspace sidebar" className="fixed inset-y-3 left-3 z-30 hidden w-[264px] flex-col gap-3 overflow-y-auto rounded-[1.75rem] border bg-muted/90 px-4 py-3 shadow-soft backdrop-blur-xl lg:flex">
        <div className="shrink-0 px-1">
          <Brand href="/" />
        </div>
        <div className="flex-1">
          <p className="mb-2 px-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Your workspace</p>
          <NavLinks />
          <Link href="/#faq" className="mt-2 flex min-h-11 items-center gap-3 rounded-xl border bg-card px-3.5 text-sm font-medium text-primary shadow-soft hover:bg-accent"><HelpCircle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />Help & FAQs<ArrowUpRight className="ml-auto h-4 w-4 shrink-0" aria-hidden="true" /></Link>
        </div>
        {account}
        <div className="shrink-0 border-t pt-2">
          <Disclaimer />
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-card/90 px-4 backdrop-blur-xl sm:px-6 lg:ml-72 lg:px-8">
        <div className="lg:hidden"><Brand href="/" /></div>
        <div className="hidden min-w-0 items-center gap-3 text-sm lg:flex"><span className="text-muted-foreground">Workspace</span><span aria-hidden="true" className="text-border">/</span><span className="font-medium">{navItems.find(item => item.href === pathname)?.label || "MedPrompt+"}</span></div>
        <div className="flex items-center gap-2">
          <Link href="/#faq" className="hidden min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:text-primary sm:inline-flex"><HelpCircle className="h-4 w-4" aria-hidden="true" />Help & FAQs</Link>
          <ThemeToggle />
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild>
              <Button variant="outline" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 animate-fade-in bg-black/50" />
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-y-3 left-3 z-50 flex w-72 max-w-[85vw] animate-slide-in flex-col gap-4 overflow-y-auto rounded-[1.75rem] border bg-card p-4 shadow-lift focus:outline-none"
              >
                <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                <div className="flex items-center justify-between">
                  <Brand href="/" />
                  <Dialog.Close asChild>
                    <Button variant="ghost" size="icon" aria-label="Close menu">
                      <X />
                    </Button>
                  </Dialog.Close>
                </div>
                <div className="mt-2 flex-1">
                  <NavLinks onNavigate={() => setOpen(false)} />
                  <Link href="/#faq" className="mt-4 flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-primary"><HelpCircle className="h-4 w-4" aria-hidden="true" />Help & FAQs</Link>
                </div>
                {account}
                <div className="border-t pt-4">
                  <Disclaimer />
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="min-w-0 focus:outline-none lg:pl-72">{children}</main>
    </div>
  )
}
