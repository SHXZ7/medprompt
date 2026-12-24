import { Suspense } from "react"
import type { Metadata } from "next"
import { AuthForm } from "@/components/auth-form"

export const metadata: Metadata = { title: "Sign in | MedPrompt+" }

export default function SignIn() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-dvh place-items-center" role="status">
          Loading sign in…
        </main>
      }
    >
      <AuthForm mode="signin" />
    </Suspense>
  )
}
