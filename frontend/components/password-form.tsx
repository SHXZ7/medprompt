"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Lock } from "lucide-react"
import { Brand } from "@/components/brand"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiError, apiFetch } from "@/lib/api"
import { ThemeToggle } from "@/components/app-shell"

export function PasswordForm({ reset = false }: { reset?: boolean }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")
  const [mismatch, setMismatch] = useState(false)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { refresh } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (error) {
      if (mismatch) document.getElementById("confirm-new-password")?.focus()
      else errorRef.current?.focus()
    }
  }, [error, mismatch])
  useEffect(() => { if (sent) headingRef.current?.focus() }, [sent])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError("")
    setMismatch(false)
    if (reset && password !== confirmation) { setMismatch(true); return setError("Your passwords don’t match.") }
    setBusy(true)
    try {
      const response = await apiFetch(`/auth/${reset ? "password" : "recover"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reset ? { password } : { email }),
      })
      if (!response.ok) throw new Error(await apiError(response, "Unable to continue. Please try again."))
      if (reset) {
        await refresh()
        router.replace("/signin?updated=1")
      } else setSent(true)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Could not connect. Please try again."
          : err instanceof Error
            ? err.message
            : "Something went wrong.",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="dot-grid flex min-h-dvh flex-col bg-background px-5 py-8 focus:outline-none">
      <div className="mx-auto mb-8 flex w-full max-w-6xl items-center justify-between gap-4">
        <Brand />
        <ThemeToggle className="rounded-full border-primary/15" />
      </div>
      <div className="tactile-card mx-auto my-auto w-full max-w-md rounded-[2rem] p-6 sm:p-8">
        <span className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lift">
          {sent ? <CheckCircle2 /> : <Lock />}
        </span>
        <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-bold tracking-[-0.04em] focus:outline-none">
          {sent ? "Check your inbox." : reset ? "A fresh start." : "Let’s get you back in."}
        </h1>
        <p className="mb-7 mt-3 text-sm leading-7 text-muted-foreground">
          {sent
            ? "If there’s an account with that email, you’ll receive a password recovery link. Open it in this browser; check spam if it doesn’t arrive."
            : reset
              ? "Choose a new password with at least 12 characters."
              : "Enter your account email and we’ll send you a recovery link."}
        </p>
        {!sent && (
          <form onSubmit={submit} className="space-y-5" aria-label={reset ? "Reset password" : "Recover account"} aria-busy={busy} onChange={() => { if (error) { setError(""); setMismatch(false) } }}>
            {reset ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="new-password">New password</Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={busy}
                    aria-describedby="new-password-hint"
                    className="h-11"
                  />
                  <p id="new-password-hint" className="text-xs leading-6 text-muted-foreground">Use 12–128 characters. Spaces and password managers are welcome.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-new-password">Confirm new password</Label>
                  <Input
                    id="confirm-new-password"
                    type="password"
                    autoComplete="new-password"
                    maxLength={128}
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                    required
                    disabled={busy}
                    aria-invalid={mismatch || undefined}
                    aria-describedby={mismatch ? "password-error" : undefined}
                    className="h-11"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="recovery-email">Email address</Label>
                <Input
                  id="recovery-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={busy}
                  className="h-11"
                />
              </div>
            )}
            {error && (
              <p
                role="alert"
                id="password-error"
                ref={errorRef}
                tabIndex={-1}
                className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm leading-6 text-destructive"
              >
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="h-12 w-full rounded-full">
              {busy ? <Loader2 className="animate-spin" /> : null}
              {reset ? "Update password" : "Send recovery link"}
              <ArrowRight />
            </Button>
          </form>
        )}
        <Link href="/signin" className="mt-5 flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium text-primary">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>
      </div>
    </main>
  )
}
