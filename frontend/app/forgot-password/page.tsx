import type { Metadata } from "next"
import { PasswordForm } from "@/components/password-form"

export const metadata: Metadata = { title: "Recover your account | MedPrompt+" }
export default function ForgotPassword() {
  return <PasswordForm />
}
