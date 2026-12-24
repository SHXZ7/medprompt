"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  HeartPulse,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Activity,
  FileText,
  MessagesSquare,
} from "lucide-react"
import { Brand } from "@/components/brand"
import { safeNextPath, useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { ThemeToggle } from "@/components/app-shell"

function AuthHelp({ className, security = false }: { className?: string; security?: boolean }) {
  return (
    <div className={className}>
      <Link href="/#faq" className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary underline-offset-4 hover:underline">Need a hand? Browse the FAQs<ArrowRight className="ml-2 h-3.5 w-3.5" aria-hidden="true" /></Link>
      <p className="mx-auto max-w-sm text-xs leading-6 text-muted-foreground">Local prototype. Use sample or de-identified health information.</p>
      {security && <p className="mt-2 flex items-center gap-1.5 text-xs leading-6 text-muted-foreground"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />Account access powered by Supabase.</p>}
    </div>
  )
}

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const signup = mode === "signup"
  const router = useRouter()
  const params = useSearchParams()
  const next = safeNextPath(params.get("next"))
  const { status, authenticate } = useAuth()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [confirmationSent, setConfirmationSent] = useState(false)
  const [invalidField, setInvalidField] = useState<string | null>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (error) {
      if (invalidField) document.getElementById(invalidField)?.focus()
      else errorRef.current?.focus()
    }
  }, [error, invalidField])

  useEffect(() => { if (confirmationSent) headingRef.current?.focus() }, [confirmationSent])

  const fail = (message: string, field: string) => { setInvalidField(field); setError(message) }
  const descriptionFor = (field: string, hint?: string) => [hint, invalidField === field ? "auth-error" : null].filter(Boolean).join(" ") || undefined

  useEffect(() => {
    if (status === "authenticated") router.replace(next)
  }, [status, next, router])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setError("")
    setInvalidField(null)
    if (signup && name.trim().length < 2) return fail("Please enter a name with at least two characters.", "name")
    if (signup && password.length < 12) return fail("Choose a password with at least 12 characters.", "password")
    if (signup && password !== confirmation)
      return fail("Your passwords don’t match. Please check them and try again.", "confirm-password")
    if (signup && !accepted) return fail("Please acknowledge the medical information notice to continue.", "acknowledgement")
    setBusy(true)
    try {
      const result = await authenticate(mode, {
        email: email.trim(),
        password,
        next,
        ...(signup ? { name: name.trim() } : {}),
      })
      if (result.requiresConfirmation) {
        setConfirmationSent(true)
        setPassword("")
        setConfirmation("")
        return
      }
      router.replace(next)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Couldn’t connect to the server. Check your connection and try again."
          : err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.",
      )
    } finally {
      setBusy(false)
    }
  }

  const otherPath = `/${signup ? "signin" : "signup"}?next=${encodeURIComponent(next)}`

  return (
    <main id="main-content" tabIndex={-1} className="auth-layout min-h-dvh bg-background focus:outline-none lg:p-3">
      <div className="grid min-h-dvh gap-3 lg:min-h-[calc(100dvh-1.5rem)] lg:grid-cols-[1fr_1fr]">
        <aside aria-label="About your workspace" className="auth-aside dot-grid relative hidden flex-col overflow-hidden rounded-[2rem] border bg-muted/60 p-10 lg:flex xl:p-14">
          <Brand />
          <div className="auth-story relative z-10 my-auto py-12">
            <h2 className="text-[clamp(2.5rem,4.5vw,4.5rem)] font-bold leading-[1.04] tracking-[-0.055em]">
              Your health.<br />
              <span className="text-muted-foreground">In perspective.</span>
            </h2>
            <p className="mt-6 max-w-sm text-base leading-8 text-muted-foreground">
              A thoughtful space to understand your numbers, ask questions, and feel more informed about your health.
            </p>
            <div className="auth-benefits tactile-card relative mt-9 max-w-sm rounded-3xl p-5 sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-3 border-b pb-4"><div aria-hidden="true" className="browser-dots"><span className="bg-red-400" /><span className="bg-amber-400" /><span className="bg-emerald-400" /></div><span className="text-[11px] font-medium text-muted-foreground">One connected workspace</span></div>
              <ul className="space-y-5">
                {[
                  { icon: Activity, title: "Understand your numbers", text: "Health metrics, with more context." },
                  { icon: FileText, title: "Make sense of a report", text: "Medical terms, in everyday language." },
                  { icon: MessagesSquare, title: "Ask your next question", text: "A conversation to help you learn." },
                ].map(({ icon: Icon, title, text }) => <li key={title} className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/[0.07] text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span><div><p className="text-sm font-semibold">{title}</p><p className="mt-0.5 text-xs leading-6 text-muted-foreground">{text}</p></div></li>)}
              </ul>
            </div>
          </div>
          <div className="auth-aside-footer relative z-10">
          <div className="flex items-start gap-2 text-xs leading-6 text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p>
              A companion for understanding.
              <br />
              Never a substitute for your care team.
            </p>
          </div>
          <AuthHelp className="auth-desktop-help hidden" security />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-64 -right-64 h-[640px] w-[640px] rounded-full border border-border"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-48 -right-48 h-[500px] w-[500px] rounded-full border border-border"
          />
        </aside>

        <section aria-label={signup ? "Create your account" : "Sign in to your account"} className="auth-panel flex flex-col gap-8 px-5 py-6 sm:px-10 lg:px-8 xl:px-14">
          <div className="flex items-center justify-between gap-4">
            <Brand className="lg:hidden" />
            <Link
              href="/"
              className="hidden min-h-11 items-center gap-2 rounded-md py-2 text-sm text-muted-foreground hover:text-primary lg:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to home
            </Link>
            <ThemeToggle className="rounded-full border-primary/15 bg-card/80" />
          </div>
          <div className="auth-card tactile-card mx-auto flex w-full max-w-[460px] flex-col justify-center rounded-[2rem] p-5 sm:my-auto sm:p-8">
            <div className="auth-eyebrow mb-5 flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lift">{signup ? <HeartPulse className="h-5 w-5" aria-hidden="true" /> : <Lock className="h-5 w-5" aria-hidden="true" />}</span>
              <span className="text-xs font-medium text-muted-foreground">Your personal health workspace</span>
            </div>
            <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-bold tracking-[-0.045em] focus:outline-none sm:text-[2.5rem]">
              {confirmationSent ? "Check your inbox." : signup ? "Make yourself at home." : "Welcome back."}
            </h1>
            <p className="auth-intro mb-7 mt-3 text-sm leading-6 text-muted-foreground">
              {confirmationSent
                ? "One small step before we open your workspace."
                : signup
                  ? "Create an account for your personal health workspace."
                  : "Sign in to your MedPrompt+ workspace. Your tools are right where you left them."}
            </p>

            {!signup && params.get("error") === "confirmation" && (
              <p
                role="alert"
                className="mb-5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm leading-6 text-destructive"
              >
                This email link expired or was opened in a different browser. Try signing in if you’ve confirmed your
                email, or request a new recovery link.
              </p>
            )}
            {!signup && params.get("updated") === "1" && (
              <p
                role="status"
                className="mb-5 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-primary"
              >
                Your password has been updated. Sign in with your new password.
              </p>
            )}
            {confirmationSent ? (
              <div className="space-y-5">
                <div className="rounded-2xl border border-primary/15 bg-primary/5 p-5">
                  <Mail className="mb-3 h-6 w-6 text-primary" />
                  <p className="text-sm leading-7">
                    Check <strong className="break-all">{email.trim()}</strong> for a confirmation link. Open it in this
                    browser to finish creating your account.
                  </p>
                  <p className="mt-3 text-xs leading-6 text-muted-foreground">
                    If it hasn’t arrived, check your spam folder. Already registered? You can sign in instead.
                  </p>
                </div>
                <Button asChild className="h-11 w-full rounded-xl">
                  <Link href={otherPath}>
                    Back to sign in
                    <ArrowRight />
                  </Link>
                </Button>
                <button
                  onClick={() => setConfirmationSent(false)}
                  className="min-h-11 w-full rounded-md text-sm text-primary underline underline-offset-4"
                >
                  Use a different email address
                </button>
              </div>
            ) : (
              <form
                onSubmit={submit}
                className={cn("auth-form space-y-5", signup && "auth-form--signup")}
                aria-label={signup ? "Create account" : "Sign in"}
                aria-busy={busy}
                onChange={() => { if (error) { setError(""); setInvalidField(null) } }}
              >
                {signup && (
                  <div className="auth-field min-w-0 space-y-2">
                    <Label htmlFor="name">Your name</Label>
                    <Input
                      id="name"
                      name="name"
                      autoComplete="name"
                      placeholder="Alex Morgan"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      minLength={2}
                      maxLength={80}
                      required
                      disabled={busy}
                      aria-invalid={invalidField === "name" || undefined}
                      aria-describedby={descriptionFor("name")}
                    />
                  </div>
                )}
                <div className="auth-field min-w-0 space-y-2">
                  <Label htmlFor="email">Email address</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    maxLength={254}
                    required
                    disabled={busy}
                    aria-invalid={invalidField === "email" || undefined}
                    aria-describedby={descriptionFor("email")}
                  />
                </div>
                <div className="auth-field min-w-0 space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={signup ? "new-password" : "current-password"}
                      placeholder={signup ? "At least 12 characters" : "Enter your password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      minLength={signup ? 12 : 1}
                      maxLength={128}
                      required
                      disabled={busy}
                      aria-invalid={invalidField === "password" || undefined}
                      aria-describedby={descriptionFor("password", signup ? "password-guidance" : undefined)}
                      className="pr-12"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      aria-controls={signup ? "password confirm-password" : "password"}
                      disabled={busy}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {signup && (
                  <>
                    <div className="auth-field min-w-0 space-y-2">
                      <Label htmlFor="confirm-password">Confirm password</Label>
                      <Input
                        id="confirm-password"
                        name="confirmPassword"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="One more time"
                        value={confirmation}
                        onChange={(event) => setConfirmation(event.target.value)}
                        maxLength={128}
                        required
                        disabled={busy}
                        aria-invalid={invalidField === "confirm-password" || undefined}
                        aria-describedby={descriptionFor("confirm-password")}
                      />
                    </div>
                    <p
                      id="password-guidance"
                      className={cn(
                        "auth-full-width flex items-start gap-1.5 text-xs leading-6",
                        password.length >= 12 ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {password.length >= 12 && <Check className="mt-1.5 h-3 w-3 shrink-0" aria-hidden="true" />}
                      Use 12–128 characters. A longer passphrase works well.
                    </p>
                    <div className="auth-notice auth-full-width rounded-xl bg-muted/60 p-3">
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 text-xs leading-6 text-muted-foreground">
                      <input
                        id="acknowledgement"
                        type="checkbox"
                        name="acknowledgement"
                        checked={accepted}
                        onChange={(event) => setAccepted(event.target.checked)}
                        required
                        disabled={busy}
                        aria-invalid={invalidField === "acknowledgement" || undefined}
                        aria-describedby={descriptionFor("acknowledgement")}
                        className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[hsl(var(--primary))]"
                      />
                      <span>
                        I understand MedPrompt+ provides educational information, not medical advice.
                      </span>
                    </label>
                    <Link href="/#privacy" className="ml-8 inline-flex min-h-8 items-center rounded text-xs font-medium text-primary underline underline-offset-2">Read about privacy & care<ArrowRight className="ml-1.5 h-3 w-3" aria-hidden="true" /></Link>
                    </div>
                  </>
                )}
                {error && (
                  <div
                    role="alert"
                    id="auth-error"
                    ref={errorRef}
                    tabIndex={-1}
                    className="auth-full-width rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm leading-6 text-destructive"
                  >
                    {error}
                  </div>
                )}
                {!signup && (
                  <div className="text-right">
                    <Link href="/forgot-password" className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary hover:underline">
                      Forgot your password?
                    </Link>
                  </div>
                )}
                <Button type="submit" disabled={busy || status === "authenticated"} className="auth-full-width h-12 w-full rounded-full">
                  {busy ? (
                    <>
                      <Loader2 className="animate-spin" />
                      {signup ? "Creating your account…" : "Signing you in…"}
                    </>
                  ) : (
                    <>
                      {signup ? "Create your account" : "Sign in"}
                      <ArrowRight />
                    </>
                  )}
                </Button>
              </form>
            )}
            {!confirmationSent && <p className="auth-switch mt-6 flex flex-wrap items-center justify-center gap-x-1.5 border-t pt-4 text-sm text-muted-foreground">{signup ? "Already have an account?" : "New to MedPrompt+?"}<Link href={otherPath} className="inline-flex min-h-11 items-center rounded-md font-semibold text-primary underline-offset-4 hover:underline">{signup ? "Sign in" : "Create an account"}<ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" /></Link></p>}
            <p className="auth-security mt-3 flex items-center justify-center gap-1.5 text-center text-xs leading-6 text-muted-foreground">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Account access powered by Supabase.
            </p>
          </div>
          <AuthHelp className="auth-panel-help text-center" />
        </section>
      </div>
    </main>
  )
}
