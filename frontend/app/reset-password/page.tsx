import type { Metadata } from "next"
import { PasswordForm } from "@/components/password-form"

export const metadata: Metadata = { title: "Reset password | MedPrompt+" }
export default function ResetPassword() {
  return <PasswordForm reset />
}
