import { Suspense } from "react"
import type { Metadata } from "next"
import { AuthForm } from "@/components/auth-form"

export const metadata: Metadata = { title: "Create an account | MedPrompt+" }

export default function SignUp() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-dvh place-items-center" role="status">
          Loading sign up…
        </main>
      }
    >
      <AuthForm mode="signup" />
    </Suspense>
  )
}
