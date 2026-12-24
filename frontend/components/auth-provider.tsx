"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { apiError, apiFetch } from "@/lib/api"

interface User {
  exampleReadings?: boolean
  geminiVoice?: boolean
  id: string
  name: string
  email: string
}

type Status = "loading" | "authenticated" | "anonymous" | "error"
interface AuthContextValue {
  user: User | null
  status: Status
  refresh: () => Promise<void>
  authenticate: (
    mode: "signin" | "signup",
    data: { email: string; password: string; name?: string; next?: string },
  ) => Promise<{ requiresConfirmation?: boolean }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function notifyOtherTabs() {
  try {
    localStorage.setItem("medprompt:auth-change", String(Date.now()))
  } catch {
    /* Storage is optional; cookies manage the session. */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<Status>("loading")
  const version = useRef(0)
  const invalidatePendingRequests = useCallback(() => {
    ++version.current
  }, [])

  const refresh = useCallback(async () => {
    const requestVersion = ++version.current
    try {
      const response = await apiFetch("/auth/me")
      const data = response.ok ? await response.json() : null
      if (requestVersion !== version.current) return
      if (response.ok) {
        setUser(data.user)
        setStatus("authenticated")
      } else if (response.status === 401) {
        setUser(null)
        setStatus("anonymous")
      } else {
        setStatus("error")
      }
    } catch {
      if (requestVersion === version.current) setStatus("error")
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onStorage = (event: StorageEvent) => {
      if (event.key === "medprompt:auth-change") void refresh()
    }
    const onUnauthorized = () => {
      ++version.current
      setUser(null)
      setStatus("anonymous")
    }
    const onFocus = () => {
      void refresh()
    }
    window.addEventListener("storage", onStorage)
    window.addEventListener("focus", onFocus)
    window.addEventListener("medprompt:unauthorized", onUnauthorized)
    return () => {
      invalidatePendingRequests()
      window.removeEventListener("storage", onStorage)
      window.removeEventListener("focus", onFocus)
      window.removeEventListener("medprompt:unauthorized", onUnauthorized)
    }
  }, [refresh, invalidatePendingRequests])

  const authenticate: AuthContextValue["authenticate"] = async (mode, data) => {
    const response = await apiFetch(`/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
    if (!response.ok) throw new Error(await apiError(response, "Unable to continue. Please try again."))
    const result = await response.json()
    if (result.requiresConfirmation) return { requiresConfirmation: true }
    ++version.current
    setUser(result.user)
    setStatus("authenticated")
    notifyOtherTabs()
    return {}
  }

  const signOut = async () => {
    const response = await apiFetch("/auth/signout", { method: "POST" })
    if (!response.ok) throw new Error(await apiError(response, "Unable to sign out. Please try again."))
    ++version.current
    setUser(null)
    setStatus("anonymous")
    notifyOtherTabs()
  }

  return (
    <AuthContext.Provider value={{ user, status, refresh, authenticate, signOut }}>{children}</AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used inside AuthProvider")
  return context
}

export function safeNextPath(value: string | null): string {
  return value && /^\/(dashboard|assessment|ai-chat|documents|visualization)$/.test(value) ? value : "/dashboard"
}
