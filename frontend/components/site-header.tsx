"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import * as Dialog from "@radix-ui/react-dialog"
import { ArrowRight, HelpCircle, LayoutGrid, Menu, Play, X } from "lucide-react"
import { Brand } from "@/components/brand"
import { ThemeToggle } from "@/components/app-shell"
import { Button } from "@/components/ui/button"

const links = [
  { href: "/#features", label: "The toolkit", description: "Explore your health tools", icon: LayoutGrid },
  { href: "/#the-preview", label: "Demo", description: "Take a quick look around", icon: Play },
  { href: "/#faq", label: "FAQs", description: "Answers before you begin", icon: HelpCircle },
]

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)")
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false) }
    desktop.addEventListener("change", closeOnDesktop)
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [])

  return (
    <header className="sticky top-3 z-40 mx-auto mt-3 w-[calc(100%-1.5rem)] max-w-7xl rounded-3xl border border-border/80 bg-card/95 shadow-soft backdrop-blur-xl supports-[backdrop-filter]:bg-card/70 sm:top-4 sm:mt-4 sm:w-[calc(100%-3rem)] sm:rounded-full">
      <div className="flex h-[68px] items-center justify-between gap-3 px-3 sm:h-[72px] sm:px-6 lg:px-8">
        <Brand />
        <nav aria-label="Main navigation" className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex">
          {links.map(link => <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center rounded-lg px-1 transition-colors hover:text-primary">{link.label}</Link>)}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-3">
          <ThemeToggle className="border-transparent bg-transparent" />
          {!signedIn && <Link href="/signin" className="hidden min-h-11 items-center rounded-lg px-2 text-sm font-semibold hover:text-primary md:inline-flex">Sign in</Link>}
          <Button asChild className="hidden rounded-full bg-foreground px-4 text-background shadow-lift hover:bg-foreground/85 sm:inline-flex md:hidden lg:inline-flex">
            <Link href={signedIn ? "/dashboard" : "/signup"}>{signedIn ? "Your workspace" : "Get started"}<span className="grid h-6 w-6 place-items-center rounded-full bg-background text-foreground"><ArrowRight aria-hidden="true" /></span></Link>
          </Button>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild><Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation"><Menu aria-hidden="true" /></Button></Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-md data-[state=open]:animate-in data-[state=open]:fade-in-0 dark:bg-black/60" />
              <Dialog.Content className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto max-h-[calc(100dvh-max(0.75rem,env(safe-area-inset-top))-max(0.75rem,env(safe-area-inset-bottom)))] max-w-[420px] overflow-y-auto overscroll-contain rounded-[1.75rem] border bg-card p-4 shadow-[0_24px_80px_-20px_hsl(var(--foreground)/0.35)] duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-top-2 min-[400px]:p-5 sm:left-auto sm:right-4 sm:w-[400px]">
                <div className="flex items-center justify-between gap-3">
                  <Brand onClick={() => setOpen(false)} />
                  <Dialog.Close asChild><Button variant="ghost" size="icon" className="shrink-0 rounded-full border bg-muted/60" aria-label="Close navigation"><X aria-hidden="true" /></Button></Dialog.Close>
                </div>
                <Dialog.Title className="sr-only">Explore MedPrompt</Dialog.Title>
                <Dialog.Description className="sr-only">Explore the toolkit, try the demo, or find answers to common questions.</Dialog.Description>
                <nav aria-label="Mobile navigation" className="mt-5 grid gap-2">
                  {links.map(({ href, label, description, icon: Icon }) => (
                    <Dialog.Close asChild key={href}>
                      <Link href={href} aria-label={label} className="group flex min-h-14 items-center gap-3 rounded-2xl border border-transparent bg-muted/65 px-3 py-2 transition-colors hover:border-primary/20 hover:bg-primary/5">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border bg-card text-primary shadow-soft"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-5">{label}</span><span className="block text-xs leading-5 text-muted-foreground">{description}</span></span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
                      </Link>
                    </Dialog.Close>
                  ))}
                </nav>
                <div className="mt-4 grid gap-2 border-t pt-3">
                  <Dialog.Close asChild><Button asChild className="min-h-12 w-full justify-between pl-5 pr-2.5"><Link href={signedIn ? "/dashboard" : "/signup"}>{signedIn ? "Open your workspace" : "Create your account"}<span className="grid h-8 w-8 place-items-center rounded-full bg-primary-foreground text-primary"><ArrowRight aria-hidden="true" /></span></Link></Button></Dialog.Close>
                  {!signedIn && <Dialog.Close asChild><Button asChild variant="outline" className="w-full border-border"><Link href="/signin">Sign in</Link></Button></Dialog.Close>}
                </div>
                <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">For understanding. Not a diagnosis.</p>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  )
}
