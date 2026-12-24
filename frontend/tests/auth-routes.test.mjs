// Exercise the real route handlers with a mocked auth provider; never send email.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import vm from "node:vm"
import { fileURLToPath } from "node:url"
import ts from "typescript"
import nextServer from "next/server.js"

const { NextRequest } = nextServer
const dirname = path.dirname(fileURLToPath(import.meta.url))

const origin = "http://localhost:3001"
const user = { id: "test-user", email: "test@example.com", user_metadata: { name: "Test User" } }

function handlers(overrides = {}, configured = true, filename = "app/api/auth/[action]/route.ts") {
  const auth = {
    getUser: async () => ({ data: { user }, error: null }),
    signUp: async () => ({ data: { user, session: null }, error: null }),
    signInWithPassword: async () => ({ data: { user, session: { access_token: "private" } }, error: null }),
    signOut: async () => ({ error: null }),
    resetPasswordForEmail: async () => ({ error: null }),
    updateUser: async () => ({ data: { user }, error: null }),
    exchangeCodeForSession: async () => ({ data: {}, error: null }),
    ...overrides,
  }
  const helper = {
    supabaseConfigured: () => configured,
    supabaseServer: async () => ({ auth }),
    siteOrigin: (request) => request.nextUrl.origin,
    sameOrigin: (request) => request.headers.get("origin") === request.nextUrl.origin,
    publicUser: (value) => ({ id: value.id, email: value.email, name: value.user_metadata.name }),
  }
  const source = fs.readFileSync(path.join(dirname, "..", filename), "utf8")
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  vm.runInNewContext(
    compiled,
    {
      exports,
      require: (name) => {
        if (name === "@/lib/supabase-server") return helper
        if (name === "next/server") return nextServer
        throw new Error(`Unexpected import: ${name}`)
      },
      URL,
    },
    { filename },
  )
  return exports
}

function post(route, action, body, requestOrigin = origin) {
  return route.POST(
    new NextRequest(`${origin}/api/auth/${action}`, {
      method: "POST",
      headers: { Origin: requestOrigin, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    { params: Promise.resolve({ action }) },
  )
}

test("signup requires email confirmation when Supabase does not issue a session", async () => {
  let submitted
  const route = handlers({
    signUp: async (data) => {
      submitted = data
      return { data: { user, session: null }, error: null }
    },
  })
  const response = await post(route, "signup", {
    name: "  Test   User  ",
    email: " TEST@example.com ",
    password: "a-long-test-password",
    next: "https://untrusted.example",
  })
  assert.equal(response.status, 201)
  assert.deepEqual(await response.json(), { requiresConfirmation: true, email: "test@example.com" })
  assert.equal(submitted.options.data.name, "Test User")
  assert.equal(submitted.options.emailRedirectTo, `${origin}/auth/callback?next=%2Fdashboard`)
})

test("signup email delivery failure is not reported as success", async () => {
  const route = handlers({
    signUp: async () => ({
      data: {},
      error: {
        code: "email_address_not_authorized",
        message: "Email address not authorized",
        status: 400,
      },
    }),
  })
  const response = await post(route, "signup", {
    name: "Test User",
    email: user.email,
    password: "a-long-test-password",
  })
  assert.equal(response.status, 400)
  assert.match((await response.json()).detail, /Email delivery is not configured/)
})

test("signin returns only public account details, never tokens", async () => {
  const response = await post(handlers(), "signin", { email: user.email, password: "a-long-test-password" })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("cache-control"), "no-store")
  assert.deepEqual(await response.json(), { user: { id: user.id, email: user.email, name: "Test User" } })
})

test("unconfirmed accounts receive actionable signin feedback", async () => {
  const route = handlers({
    signInWithPassword: async () => ({ data: {}, error: { code: "email_not_confirmed", status: 400 } }),
  })
  const response = await post(route, "signin", { email: user.email, password: "a-long-test-password" })
  assert.equal(response.status, 401)
  assert.match((await response.json()).detail, /confirm your email/)
})

test("invalid account payloads are rejected before calling Supabase", async () => {
  const route = handlers({
    signUp: () => {
      throw new Error("must not call provider")
    },
  })
  for (const body of [null, [], "text"]) assert.equal((await post(route, "signup", body)).status, 400)
  for (const body of [
    { name: "X", email: user.email, password: "a-long-test-password" },
    { name: "Test", email: "invalid", password: "a-long-test-password" },
    { name: "Test", email: user.email, password: "short" },
  ])
    assert.equal((await post(route, "signup", body)).status, 422)
})

test("cross-origin auth mutations are rejected", async () => {
  assert.equal((await post(handlers(), "signout", undefined, "https://untrusted.example")).status, 403)
})

test("unconfigured auth fails with an explicit setup error", async () => {
  assert.equal((await post(handlers({}, false), "signin", { email: user.email, password: "password" })).status, 503)
})

test("signout requests local session revocation", async () => {
  let scope
  const route = handlers({
    signOut: async (options) => {
      scope = options.scope
      return { error: null }
    },
  })
  assert.equal((await post(route, "signout")).status, 204)
  assert.equal(scope, "local")
})

test("recovery uses this app's callback and hides account existence", async () => {
  let submitted
  const route = handlers({
    resetPasswordForEmail: async (...args) => {
      submitted = args
      return { error: null }
    },
  })
  const response = await post(route, "recover", { email: user.email })
  assert.deepEqual(await response.json(), { sent: true })
  assert.equal(submitted[1].redirectTo, `${origin}/auth/callback?next=/reset-password`)
})

test("an expired recovery session cannot update a password", async () => {
  const route = handlers({
    getUser: async () => ({ data: { user: null }, error: null }),
    updateUser: () => {
      throw new Error("must not update user")
    },
  })
  assert.equal((await post(route, "password", { password: "a-long-test-password" })).status, 401)
})

test("password update validates confirmation session then signs out", async () => {
  const calls = []
  const route = handlers({
    updateUser: async (data) => {
      calls.push(data.password)
      return { error: null }
    },
    signOut: async () => {
      calls.push("signout")
      return { error: null }
    },
  })
  assert.equal((await post(route, "password", { password: "a-long-test-password" })).status, 200)
  assert.deepEqual(calls, ["a-long-test-password", "signout"])
})

test("confirmation callback exchanges a code before redirecting to the workspace", async () => {
  let code
  const route = handlers(
    {
      exchangeCodeForSession: async (value) => {
        code = value
        return { error: null }
      },
    },
    true,
    "app/auth/callback/route.ts",
  )
  const response = await route.GET(new NextRequest(`${origin}/auth/callback?code=test-code&next=/assessment`))
  assert.equal(code, "test-code")
  assert.equal(response.headers.get("location"), `${origin}/assessment`)
})

test("invalid confirmation link returns actionable error", async () => {
  const route = handlers(
    { exchangeCodeForSession: async () => ({ error: { message: "Expired" } }) },
    true,
    "app/auth/callback/route.ts",
  )
  const response = await route.GET(new NextRequest(`${origin}/auth/callback?code=expired`))
  assert.equal(response.headers.get("location"), `${origin}/signin?error=confirmation`)
})


test("HTTPS deployment uses the configured public origin for browser writes", () => {
  const source = fs.readFileSync(path.join(dirname, "../lib/supabase-server.ts"), "utf8")
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const helper = {}
  const env = { MEDPROMPT_PUBLIC_ORIGIN: "https://medprompt.example.com" }
  vm.runInNewContext(code, { exports: helper, require: () => ({}), process: { env }, URL })
  const req = new NextRequest("http://127.0.0.1:3101/api/auth/signin", { headers: { origin: env.MEDPROMPT_PUBLIC_ORIGIN } })
  assert.equal(helper.sameOrigin(req), true)
  assert.equal(helper.siteOrigin(req), env.MEDPROMPT_PUBLIC_ORIGIN)
  env.MEDPROMPT_PUBLIC_ORIGIN = "https://other.example.com"
  assert.equal(helper.sameOrigin(req), false)
  env.MEDPROMPT_PUBLIC_ORIGIN = "http://medprompt.example.com"
  assert.throws(() => helper.siteOrigin(req), /Invalid public origin/)
  delete env.MEDPROMPT_PUBLIC_ORIGIN
  assert.equal(helper.siteOrigin(req), req.nextUrl.origin)
})
