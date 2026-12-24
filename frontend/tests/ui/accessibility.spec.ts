import { test, expect, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { assess, sampleReport } from "../../lib/assessment"
import { groupFindings } from "../../lib/panels"

const publicPages = ["/", "/signin", "/signup", "/forgot-password", "/reset-password"]
const tools = ["/dashboard", "/assessment", "/ai-chat", "/documents", "/visualization"]
const sampleUser = { id: "ui-test-only", email: "sample@example.com", name: "Alex Morgan" }

async function prepare(page: Page, authenticated = false, dark = false, exampleReadings = false) {
  await page.addInitScript(theme => localStorage.setItem("theme", theme), dark ? "dark" : "light")
  await page.route("**/api/auth/me", route => route.fulfill({
    status: authenticated ? 200 : 401,
    json: authenticated ? { user: { ...sampleUser, exampleReadings } } : { detail: "Please sign in." },
  }))
  let readings: { id: string }[] = []
  const chats = new Map<string, { id: string }>()
  await page.route("**/api/chats*", route => {
    const req = route.request()
    const id = new URL(req.url()).searchParams.get("id")
    if (!id) return route.fulfill({ json: Array.from(chats.values()) })
    if (req.method() === "PUT") chats.set(id, req.postDataJSON())
    if (req.method() === "DELETE") chats.delete(id)
    return route.fulfill({ json: chats.get(id) || {} })
  })
  await page.route("**/api/chat", route => route.fulfill({ contentType: "text/plain", body: "This is a sample answer for interface testing, not medical guidance." }))
  await page.route("**/api/documents", route => route.fulfill({ json: [] }))
  await page.route("**/api/readings", route => {
    const req = route.request()
    if (req.method() === "GET") return route.fulfill({ json: readings })
    const row = req.postDataJSON()
    readings = readings.filter(r => r.id !== row.id)
    if (req.method() !== "DELETE") readings.push(row)
    return route.fulfill({ json: row })
  })
  await page.route("**/api/backend/**", async route => {
    const url = route.request().url()
    if (url.includes("/visualize/")) {
      const metric = url.endsWith("bmi") ? "bmi" : "glucose"
      const body = route.request().method() === "POST" ? route.request().postDataJSON() : null
      return route.fulfill({ status: 200, json: { chart: JSON.stringify({ data: [{ type: "scatter", x: body?.timestamps || ["2025-06-20", "2025-06-21", "2025-06-22"], y: body?.[metric] || [110, 120, 135] }] }) } })
    }
    if (url.includes("/parse-pdf")) return route.fulfill({ status: 200, json: { summary: "A sample report explanation. Review the original report with your clinician." } })
    if (url.includes("/parse-image")) return route.fulfill({ status: 200, json: { raw_text: "Sample text from an image.", ai_explanation: "A sample image explanation." } })
    if (url.includes("/openrouter/")) return route.fulfill({ status: 200, json: { response: "This is a sample answer for interface testing, not medical guidance." } })
    return route.fulfill({ status: 200, json: { tip: "Use sample data while exploring this prototype.", source: "Demo" } })
  })
}

async function audit(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).analyze()
  expect(results.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => ({ target: n.target, issue: n.failureSummary })) }))).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect(page.locator("main")).toHaveCount(1)
}

for (const width of [375, 1440]) {
  for (const pathname of publicPages) {
    test(`public ${pathname} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 })
      await prepare(page)
      await page.goto(pathname)
      await expect(page.locator("h1")).toBeVisible()
      await audit(page)
    })
  }
  for (const pathname of tools) {
    test(`workspace ${pathname} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 })
      await prepare(page, true)
      await page.goto(pathname)
      await expect(page.locator("h1")).toBeVisible()
      await audit(page)
    })
  }
}

test("homepage and account screens retain contrast in dark mode", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await prepare(page, false, true)
  for (const pathname of publicPages) {
    await page.goto(pathname)
    await expect(page.locator("html")).toHaveClass(/dark/)
    await audit(page)
  }
})

test("workspace screens retain contrast in dark mode", async ({ page }) => {
  await prepare(page, true, true)
  for (const pathname of tools) {
    await page.goto(pathname)
    await expect(page.locator("h1")).toBeVisible()
    await expect(page.locator("html")).toHaveClass(/dark/)
    await audit(page)
  }
})

test("mobile navigation traps focus, closes on Escape, and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await prepare(page)
  await page.goto("/")
  const trigger = page.getByRole("button", { name: "Open navigation" })
  await trigger.click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  for (let index = 0; index < 12; index++) {
    await page.keyboard.press("Tab")
    expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true)
  }
  await audit(page)
  await page.keyboard.press("Escape")
  await expect(dialog).not.toBeVisible()
  await expect(trigger).toBeFocused()
})

test("mobile menu fits small screens and closes after choosing a destination", async ({ page }) => {
  await prepare(page)
  for (const [width, height] of [[320, 568], [375, 667], [430, 932]]) {
    await page.setViewportSize({ width, height })
    await page.goto("/")
    await page.getByRole("button", { name: "Open navigation" }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const surface = await dialog.evaluate(element => ({
      height: element.clientHeight,
      contentHeight: element.scrollHeight,
      width: element.clientWidth,
      contentWidth: element.scrollWidth,
    }))
    expect(surface.contentHeight).toBeLessThanOrEqual(surface.height)
    expect(surface.contentWidth).toBeLessThanOrEqual(surface.width)
    for (const name of ["The toolkit", "Demo", "FAQs", "Create your account", "Sign in"]) {
      await expect(dialog.getByRole("link", { name, exact: true })).toBeInViewport({ ratio: 1 })
    }
    await dialog.getByRole("link", { name: "Demo", exact: true }).click()
    await expect(dialog).not.toBeVisible()
    await expect(page).toHaveURL(/\/#the-preview$/)
  }
})

test("mobile menu retains contrast in dark mode and supports signed-in accounts", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await prepare(page, true, true)
  await page.goto("/")
  await expect(page.locator("html")).toHaveClass(/dark/)
  await page.getByRole("button", { name: "Open navigation" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole("link", { name: "Open your workspace", exact: true })).toHaveAttribute("href", "/dashboard")
  await expect(dialog.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0)
  await audit(page)
  await dialog.getByRole("link", { name: "MedPrompt home", exact: true }).click()
  await expect(dialog).not.toBeVisible()
})

test("floating header stays inset, translucent, and visible when scrolling", async ({ page }) => {
  await prepare(page)
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/")
    const header = page.getByRole("banner")
    await expect(header).toBeVisible()
    await expect(page.getByText("A little clarity goes a long way", { exact: true })).toHaveCount(0)
    const surface = await header.evaluate(element => {
      const style = getComputedStyle(element)
      const box = element.getBoundingClientRect()
      return { inset: box.left, width: box.width, radius: parseFloat(style.borderTopLeftRadius), background: style.backgroundColor }
    })
    expect(surface.inset).toBeGreaterThan(0)
    expect(surface.width).toBeLessThan(width)
    expect(surface.radius).toBeGreaterThanOrEqual(24)
    expect(surface.background).toMatch(/^rgba\(.+, 0\.7\)$/)
    await page.evaluate(() => window.scrollTo(0, 600))
    const top = await header.evaluate(element => element.getBoundingClientRect().top)
    expect(top).toBeGreaterThanOrEqual(0)
    expect(top).toBeLessThanOrEqual(16)
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth)).toBe("none")
  }
})

test("Demo navigation replaces the removed how-it-works section link", async ({ page }) => {
  await prepare(page)
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/")
    await expect(page.locator("h1")).toBeVisible()
    await expect(page.locator("#how-it-works")).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "A little input. A whole new perspective." })).toHaveCount(0)
    await expect(page.getByRole("link", { name: "How it works", exact: true })).toHaveCount(0)
    await expect(page.locator("#the-preview")).toHaveCount(1)
    if (width < 768) {
      await page.getByRole("button", { name: "Open navigation" }).click()
      await expect(page.getByRole("dialog")).toBeVisible()
      await expect(page.getByRole("link", { name: "How it works", exact: true })).toHaveCount(0)
      await expect(page.getByRole("navigation", { name: "Mobile navigation", exact: true }).getByRole("link", { name: "Demo", exact: true })).toHaveAttribute("href", "/#the-preview")
      await page.keyboard.press("Escape")
    } else {
      await expect(page.getByRole("navigation", { name: "Main navigation", exact: true }).getByRole("link", { name: "Demo", exact: true })).toHaveAttribute("href", "/#the-preview")
    }
  }
})

test("skip link and preview work without a mouse", async ({ page }) => {
  await prepare(page)
  await page.goto("/")
  await page.keyboard.press("Tab")
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.locator("main")).toBeFocused()
  await page.getByRole("tab", { name: "Overview", exact: true }).focus()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByRole("tab", { name: "Documents", exact: true })).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("End")
  await expect(page.getByRole("tab", { name: "Assistant", exact: true })).toBeFocused()
  await page.keyboard.press("Home")
  const slider = page.getByRole("slider")
  await slider.focus()
  await page.keyboard.press("ArrowRight")
  await expect(slider).toHaveValue("99")
  await page.getByRole("button", { name: "Increase sample glucose" }).click()
  await expect(slider).toHaveValue("100")
})

test("account screens fit laptop windows without clipping or scrolling", async ({ page }) => {
  await prepare(page)
  for (const [width, height] of [[1024, 650], [1280, 650], [1366, 768], [1536, 730], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    for (const pathname of ["/signup", "/signin"]) {
      await page.goto(pathname)
      await expect(page.locator("h1")).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const layout = await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        width: document.documentElement.scrollWidth,
        overflow: getComputedStyle(document.documentElement).overflowY,
        bodyOverflow: getComputedStyle(document.body).overflowY,
      }))
      expect(layout.height, `${pathname} at ${width}×${height}`).toBeLessThanOrEqual(height)
      expect(layout.width).toBeLessThanOrEqual(width)
      expect(layout.overflow).not.toMatch(/hidden|clip/)
      expect(layout.bodyOverflow).not.toMatch(/hidden|clip/)
      await expect(page.getByRole("button", { name: pathname === "/signup" ? "Create your account" : "Sign in", exact: true })).toBeInViewport({ ratio: 1 })
      await expect(page.getByRole("link", { name: "Need a hand? Browse the FAQs" })).toBeInViewport({ ratio: 1 })
    }
  }
})

test("signup field pairs align on laptops and stack on mobile", async ({ page }) => {
  await prepare(page)
  for (const width of [1024, 1280, 1366, 1536, 375]) {
    await page.setViewportSize({ width, height: 768 })
    await page.goto("/signup")
    await expect(page.locator("h1")).toBeVisible()
    const fields = await page.locator(".auth-field").evaluateAll(elements => elements.map(element => {
      const field = element.getBoundingClientRect()
      const input = element.querySelector("input")!.getBoundingClientRect()
      return { labelTop: field.top, inputTop: input.top, inputLeft: input.left, inputHeight: input.height }
    }))
    for (const field of fields) expect(field.inputHeight).toBeGreaterThanOrEqual(44)
    if (width >= 1024) {
      for (const [first, second] of [[0, 1], [2, 3]]) {
        expect(Math.abs(fields[first].labelTop - fields[second].labelTop)).toBeLessThanOrEqual(1)
        expect(Math.abs(fields[first].inputTop - fields[second].inputTop)).toBeLessThanOrEqual(1)
      }
    } else {
      expect(fields[1].inputTop).toBeGreaterThan(fields[0].inputTop)
      expect(fields[1].inputLeft).toBe(fields[0].inputLeft)
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(768)
    }
  }
})

test("password mismatch is described, marked invalid, and focused", async ({ page }) => {
  await prepare(page)
  await page.goto("/signup")
  await page.getByLabel("Your name").fill("Alex Morgan")
  await page.getByLabel("Email address", { exact: true }).fill("sample@example.com")
  await page.getByLabel("Password", { exact: true }).fill("sample-passphrase-only")
  const confirmation = page.getByLabel("Confirm password")
  await confirmation.fill("different-passphrase")
  await page.getByRole("checkbox").check()
  await page.getByRole("button", { name: "Create your account", exact: true }).click()
  await expect(confirmation).toBeFocused()
  await expect(confirmation).toHaveAttribute("aria-invalid", "true")
  await expect(confirmation).toHaveAttribute("aria-describedby", "auth-error")
  await expect(page.locator("#auth-error")).toContainText("passwords don’t match")
})

test("documents compare matching tests by measurement date without another AI request", async ({ page }) => {
  await prepare(page, true, true)
  await page.setViewportSize({ width: 375, height: 950 })
  const items = ["2026-09-10", "2026-10-10", "2026-10-01"].map((measured, i) => ({
    id: `id-${i}`, name: `report-${i}.png`, measured, created: `2026-11-0${3-i}T10:00:00Z`, count: 6, type: "image/png",
  }))
  const row = (name: string, value: string, unit: string, range = "") => ({ name, value, unit, range, page: 1, source: `${name}: ${value} ${unit}`, flag: "" })
  const findings = [row("Fasting glucose", "95", "mg/dL", "70-99"), row("BP", "120/82", "mmHg"), row("HbA1c", "5.7", "%"), row("Weight", "55", "kg"), row("LDL", "<50", "mg/dL"), row("Iron", "15", "mg/dL")]
  const previous = [row("Glucose (fasting)", "112", "mg/dL", "70-99"), row("Blood pressure", "130/80", "mmHg"), row("Hemoglobin A1c", "5.6", "%"), row("Weight", "122", "lb"), row("LDL", "60", "mg/dL"), row("Iron", "17", "mg/dL"), row("Iron", "19", "mg/dL")]
  const requests: string[] = []
  await page.route("**/api/documents*", route => {
    const req = route.request()
    requests.push(req.method())
    const url = new URL(req.url())
    if (!url.search) return route.fulfill({ json: items })
    if (url.searchParams.get("view") === "comparison") return route.fulfill({ json: { findings: url.searchParams.get("id") === "id-2" ? previous : [row("Random glucose", "12", "mmol/L")] } })
    return route.fulfill({ json: { item: items[1], original: "YWJj", report: { measured: items[1].measured, summary: "Test", warning: "", findings } } })
  })
  await page.goto("/documents")
  await page.getByRole("button", { name: /^report-1/ }).click()
  const selector = page.getByLabel("Compare this report with")
  await expect(selector).toHaveValue("id-2")
  await expect(selector.locator('option[value="id-1"]')).toHaveCount(0)
  for (const text of ["3 of 6 results compared", "-17", "Systolic -10", "Diastolic +2", "+0.1", "Different or missing units", "No exact numeric pair", "Repeated test name"]) await expect(page.getByText(text, { exact: true })).toBeVisible()
  await expect(page.getByText(/Entered reference range/)).toBeVisible()
  await audit(page)
  await selector.selectOption("id-0")
  await expect(page.getByText("No directly comparable results")).toBeVisible()
  await expect(page.getByText(/Entered reference range/)).toHaveCount(0)
  expect(requests.every(method => method === "GET")).toBeTruthy()
})

test("documents save, reopen without analysis, search, delete and allow opting out", async ({ page }) => {
  await prepare(page, true)
  const item = { id: "test", name: "my-test.png", type: "image/png", created: new Date().toISOString(), count: 0 }
  const report = { summary: "Example summary", findings: [], warning: "" }
  let stored = false
  let analyses = 0
  await page.route("**/api/documents*", route => {
    const req = route.request()
    if (req.method() === "POST") {
      analyses++
      stored = req.postDataBuffer()?.toString().includes('name="save"') || false
      return route.fulfill({ json: { ...report, saved: stored ? item : null } })
    }
    if (req.method() === "DELETE") { stored = false; return route.fulfill({ json: { id: item.id } }) }
    if (req.url().includes("?id=")) return route.fulfill({ json: { report, item, original: "YWJj" } })
    return route.fulfill({ json: stored ? [item] : [] })
  })
  const upload = async () => {
    await page.getByLabel("Drop a report or photo here").setInputFiles({ name: item.name, mimeType: item.type, buffer: Buffer.from("abc") })
    await page.getByRole("button", { name: "Analyze report" }).click()
  }
  await page.goto("/documents")
  await upload()
  await expect(page.getByText("Saved in report history")).toBeVisible()
  await page.reload()
  const search = page.getByLabel("Search report names")
  await search.fill("other")
  await expect(page.getByText("No matching reports.")).toBeVisible()
  await search.fill("MY-TEST")
  await page.getByRole("button", { name: /^my-test/ }).click()
  await expect(page.getByText(report.summary)).toBeVisible()
  expect(analyses).toBe(1)
  const download = page.waitForEvent("download")
  await page.getByText("Download original").click()
  expect((await download).suggestedFilename()).toBe(item.name)
  await page.getByRole("button", { name: "Report history" }).click()
  await page.getByLabel("Delete my-test.png").click()
  await audit(page)
  await page.getByRole("button", { name: "Delete report" }).click()
  await expect(page.getByText("Your saved reports will appear here.")).toBeVisible()
  await page.getByLabel(/Save to report history/).uncheck()
  await upload()
  await expect(page.getByText(/History off/)).toBeVisible()
  expect(stored).toBe(false)
})

test("documents recover from failed scans and clear the previous review", async ({ page }) => {
  await prepare(page, true, true)
  await page.setViewportSize({ width: 375, height: 900 })
  let attempts = 0
  await page.route("**/api/documents", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] })
    if (++attempts === 1) return route.fulfill({ status: 422, json: { detail: "Try a clearer scan." } })
    if (attempts === 2) return route.fulfill({ json: { summary: "Sample narrative", findings: [], warning: "" } })
    return route.fulfill({ json: { answer: "No results listed.", source: "Results pending", page: 1 } })
  })
  await page.goto("/documents")
  const upload = page.getByLabel("Drop a report or photo here")
  await upload.setInputFiles({ name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) })
  await expect(page.getByText(/non-empty file/)).toBeVisible()
  await upload.setInputFiles({ name: "scan.png", mimeType: "image/png", buffer: Buffer.from("mock image") })
  const analyze = page.getByRole("button", { name: "Analyze report" })
  await analyze.click()
  await expect(page.getByText("Try a clearer scan.")).toBeVisible()
  await analyze.click()
  await page.getByLabel("Question about this report").fill("Any results?")
  await page.getByRole("button", { name: "Ask question" }).click()
  await expect(page.getByText(/Results pending/)).toBeVisible()
  await audit(page)
  await page.getByRole("button", { name: "New report" }).click()
  await expect(page.getByText("Sample narrative")).toHaveCount(0)
  await expect(analyze).toBeDisabled()
  await audit(page)
})

test("document upload, review, questions and chat answers remain accessible", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await prepare(page, true)
  await page.route("**/api/documents", route => route.request().method() === "GET" ? route.fulfill({ json: [] }) : route.fulfill({ json: { summary: "A sample report explanation.", findings: [
    { name: "Fasting glucose", value: "112", unit: "mg/dL", range: "70-99", source: "Fasting glucose 112 mg/dL", page: 1, flag: "High" },
    { name: "Glucose", value: "5", unit: "mmol/L", range: "", source: "Glucose 5 mmol/L", page: 2, flag: "" },
  ] } }))
  await page.route("**/api/backend/openrouter/ask", route => route.fulfill({ json: { response: JSON.stringify({ answer: "Your fasting result was 112 mg/dL.", lines: [1] }) } }))
  await page.goto("/documents")
  await page.getByLabel("Drop a report or photo here").setInputFiles({ name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from("Sample PDF for mocked UI test") })
  await page.getByRole("button", { name: "Analyze report" }).click()
  await expect(page.getByText("A sample report explanation.", { exact: false })).toBeVisible()
  await audit(page)
  await page.locator("summary").filter({hasText: "5 mmol/L"}).click()
  await expect(page.getByRole("button", { name: "Save reading" })).toHaveCount(0)
  await page.locator("summary").filter({hasText: "112 mg/dL"}).click()
  await page.getByLabel("Measured on").fill("2026-01-01T12:00")
  await expect(page.getByLabel("Meal timing")).toHaveValue("Fasting")
  await audit(page)
  await page.getByRole("button", { name: "Save reading" }).click()
  await expect(page.getByText("Saved to Health Trends")).toBeVisible()
  await page.getByLabel("Question about this report").fill("What was my fasting result?")
  await page.getByRole("button", { name: "Ask question" }).click()
  await expect(page.getByText("Your fasting result was 112 mg/dL.")).toBeVisible()
  await audit(page)
  await page.goto("/ai-chat")
  await page.getByLabel("Your message", { exact: true }).fill("A sample question")
  await page.getByRole("button", { name: "Send message" }).click()
  await expect(page.getByRole("log")).toContainText("This is a sample answer")
  await audit(page)
  await page.getByRole("button", { name: "Chat history" }).click()
  await expect(page.getByRole("dialog")).toContainText("A sample question")
  await audit(page)
})

for (const viewport of [{ width: 1366, height: 768 }, { width: 375, height: 667 }]) {
  test(`AI Chat model picker fits and supports keyboard selection at ${viewport.width}px`, async ({ page }) => {
    await prepare(page, true, viewport.width < 400)
    await page.setViewportSize(viewport)
    await page.goto("/ai-chat")
    const picker = page.getByRole("button", { name: /^AI model:/ })
    await picker.focus()
    await page.keyboard.press("ArrowDown")
    const menu = page.getByRole("menu")
    const groq = menu.getByRole("menuitemradio", { name: /Groq/ })
    const gemini = menu.getByRole("menuitemradio", { name: /Gemini/ })
    await expect(groq).toBeFocused()
    await expect(groq).toHaveAttribute("aria-checked", "true")
    await expect(gemini).toHaveAttribute("aria-checked", "false")
    const bounds = await menu.boundingBox()
    expect(bounds).not.toBeNull()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.y).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width)
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height)
    await audit(page)
    await page.keyboard.press("ArrowDown")
    await expect(gemini).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(picker).toHaveAccessibleName(/Gemini/)
    await expect(picker).toBeFocused()
    await picker.click()
    await expect(gemini).toHaveAttribute("aria-checked", "true")
    await page.keyboard.press("Escape")
    await expect(menu).toBeHidden()
    await expect(picker).toBeFocused()
  })
}

test("AI Chat previews only the selected assessment score and asks before a model change", async ({page}) => {
  await prepare(page, true)
  await page.route("**/api/backend/ml/predict", route => route.fulfill({ json: { risk_score: 0.37 } }))
  const requests: { model: string; context: string; history: unknown[] }[] = []
  await page.route("**/api/chat", route => {
    requests.push(route.request().postDataJSON())
    return route.fulfill({ body: "Test reply" })
  })
  await page.goto("/assessment")
  await page.getByRole("link", { name: /Advanced/ }).click()
  for (const [name, value] of Object.entries({ Age: "42", BMI: "24", Glucose: "107", BloodPressure: "72", Pregnancies: "0", SkinThickness: "21", Insulin: "85", DiabetesPedigreeFunction: "0.351" })) await page.locator(`#${name}`).fill(value)
  await page.getByText("Predict risk score", {exact:true}).click()
  await page.getByText("Preview score in AI Chat").click()
  await expect(page.getByText(/Attached · MedPrompt diabetes/)).toBeVisible()
  expect(requests).toHaveLength(0)
  await page.getByLabel("Send message").click()
  await expect(page.getByRole("log")).toContainText("Test reply")
  expect(requests[0].context).toContain("0.37")
  expect(requests[0].context).not.toContain("107")
  const model = page.getByRole("button", { name: /^AI model:/ })
  const gemini = page.getByRole("menuitemradio", { name: /Gemini/ })
  await model.click()
  page.once("dialog", dialog => dialog.dismiss())
  await gemini.click()
  await expect(model).toHaveAccessibleName(/Groq/)
  await model.click()
  page.once("dialog", dialog => dialog.accept())
  await gemini.click()
  await expect(model).toHaveAccessibleName(/Gemini/)
  await page.getByLabel("Your message").fill("Explain more")
  await page.getByLabel("Send message").click()
  await expect.poll(() => requests.length).toBe(2)
  expect(requests[1].model).toBe("gemini")
  expect(requests[1].history).toHaveLength(1)
})

test("AI Chat transcribes after silence, waits for send, and keeps interrupted drafts", async ({page}) => {
  await prepare(page, true)
  await page.route("**/api/auth/me", route => route.fulfill({ json: { user: { ...sampleUser, geminiVoice: true } } }))
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext()
      const output = audio.createMediaStreamDestination()
      const tone = audio.createOscillator()
      tone.connect(output); tone.start(); tone.stop(audio.currentTime + 0.7)
      return output.stream
    }
  })
  let sent = 0
  await page.route("**/api/voice-reading?mode=chat", route => route.fulfill({json:{phrase:"What is A1C?"}}))
  await page.route("**/api/chat", route => {
    sent++
    if (sent === 1) return
    return route.fulfill({body:"An example answer"})
  })
  await page.goto("/ai-chat")
  await page.getByLabel("Dictate message").click()
  await expect(page.locator('[data-speaking="true"]')).toBeVisible()
  const message = page.getByLabel("Your message")
  await expect(message).toHaveValue("What is A1C?")
  expect(sent).toBe(0)
  await message.press("Enter")
  await expect.poll(() => sent).toBe(1)
  await page.getByLabel("Stop reply").click()
  await expect(message).toHaveValue("What is A1C?")
  await message.press("Enter")
  await expect(page.getByRole("link", { name:"Hemoglobin A1C test" })).toBeVisible()
  await message.fill("I have severe chest pain")
  await expect(page.getByText(/call your local emergency number/)).toBeVisible()
})

test("AI Chat previews readings and extracts a report without saving or sending automatically", async ({page}) => {
  await prepare(page, true)
  await page.route("**/api/readings", route => route.fulfill({json: [105,112].map((value,i)=>({metric:"glucose",measured_at:`2025-12-0${2-i}T10:00`,value,diastolic:null,context:"Fasting",id:String(i)}))}))
  let sent = false
  page.on("request", r => { if (r.url().endsWith("/api/chat")) sent = true })
  await page.route("**/api/documents", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] })
    expect(route.request().postDataBuffer()?.toString()).not.toContain('name="save"')
    return route.fulfill({json: {summary:"Uploaded summary",findings:[]}})
  })
  await page.goto("/ai-chat")
  await page.getByText("Explore my trends").click()
  await page.getByLabel("Range",{exact:true}).selectOption("0")
  await expect(page.getByText(/First to latest change: -7/)).toBeVisible()
  await page.getByText("Attach to message").click()
  await page.getByLabel("Remove context").click()
  await page.getByRole("button",{name:"Add context"}).click()
  await page.getByRole("button",{name:"Upload",exact:true}).click()
  await page.getByLabel("Choose a report").setInputFiles({name:"sample.pdf",mimeType:"application/pdf",buffer:Buffer.from("example")})
  await page.getByText("Extract with Gemini").click()
  await expect(page.getByText(/Uploaded summary/)).toBeVisible()
  await page.getByText("Attach to message").click()
  expect(sent).toBe(false)
})

test("AI Chat supports provider choice, explicit context, editing, history and temporary chats", async ({page}) => {
  await prepare(page, true, true)
  await page.setViewportSize({width:375, height:850})
  const sent: { model: string; context: string; question: string; history: unknown[] }[] = []
  await page.route("**/api/chat", route => {
    sent.push(route.request().postDataJSON())
    return route.fulfill({body:`Reply ${sent.length}`})
  })
  await page.route("**/api/documents*", route => route.fulfill({json: route.request().url().includes("?id=") ? {summary:"Test summary",findings:[{page:1,source:"Blood glucose 105 mg/dL"}]} : [{id:"test",name:"Report.pdf",created:"2026-01-01"}]}))
  await page.goto("/ai-chat")
  const button = (name:string) => page.getByRole("button",{name,exact:true})
  const message = page.getByLabel("Your message")
  await page.getByRole("button", { name: /^AI model:/ }).click()
  await page.getByRole("menuitemradio", { name: /Gemini/ }).click()
  await button("Explain a report").click()
  await page.getByLabel(/Report.pdf/).check()
  await expect(page.getByRole("dialog")).toContainText("105 mg/dL")
  await audit(page)
  await button("Attach to message").click()
  expect(sent).toHaveLength(0)
  await message.fill("Explain glucose")
  await button("Send message").click()
  await expect(page.getByRole("log")).toContainText("Reply 1")
  expect(sent[0].model).toBe("gemini")
  expect(sent[0].context).toContain("105 mg/dL")
  await button("Edit").click()
  await message.fill("Check glucose")
  await button("Send message").click()
  await expect(page.getByRole("log")).toContainText("Reply 2")
  expect(sent[1].history).toHaveLength(0)
  await button("Regenerate").click()
  await expect(page.getByRole("log")).toContainText("Reply 3")
  await button("Chat history").click()
  await page.getByRole("button",{name:/Rename Explain/}).click()
  await page.getByLabel("Chat title",{exact:true}).fill("Renamed")
  await button("Save title").click()
  await button("Pin Renamed").click()
  await expect(button("Pin Renamed")).toHaveAttribute("aria-pressed","true")
  await page.reload()
  await button("Chat history").click()
  await page.getByRole("button",{name:/^Renamed/}).click()
  await expect(page.getByRole("log")).toContainText("Reply 3")
  await button("Chat history").click()
  await button("Delete Renamed").click()
  await button("Delete chat").click()
  await button("Close").click()
  await page.getByLabel("Temporary chat").check()
  await message.fill("Weight 72 kg")
  await message.press("Enter")
  await expect(button("Save to Health Trends")).toBeVisible()
  await audit(page)
  await button("Save to Health Trends").click()
  await expect(page.getByText("Saved to Health Trends")).toBeVisible()
  await button("Chat history").click()
  await expect(page.getByText("No saved chats yet.")).toBeVisible()
})

test("chart data, reading controls, and download are keyboard accessible", async ({ page }) => {
  await prepare(page, true, false, true)
  const chartRequests: string[] = []
  page.on("request", request => {
    if (request.url().includes("/ml/visualize/")) chartRequests.push(request.method())
  })
  await page.goto("/visualization")
  const points = page.locator(".js-plotly-plot .scatterlayer .point")
  await expect(points).toHaveCount(5)
  await page.getByRole("button", { name: "7D", exact: true }).click()
  await expect(points).toHaveCount(3)
  await page.getByRole("button", { name: "Back to my history" }).click()
  await expect(points).toHaveCount(0)
  await page.getByRole("button", { name: "Add reading" }).press("Enter")
  await page.getByLabel("Date and time").fill("2025-06-23T09:00")
  await page.getByLabel("Glucose (mg/dL)").fill("125")
  await page.getByRole("dialog").getByRole("combobox", { name: "Meal timing" }).selectOption("Fasting")
  await page.getByRole("button", { name: "Save reading" }).click()
  await expect(points).toHaveCount(1)
  await expect(page.getByText("125 mg/dL", { exact: true })).toBeVisible()
  expect(chartRequests).toEqual([])
  await audit(page)
  await expect(page.locator(".js-plotly-plot").first()).toBeVisible()
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download Glucose chart" }).click()
  expect((await download).suggestedFilename()).toBe("medprompt-glucose.png")
  await page.reload()
  await page.getByRole("button", { name: "All", exact: true }).click()
  await page.getByRole("button", { name: "Edit 2025-06-23" }).click()
  await page.getByLabel("Glucose (mg/dL)").fill("114")
  await page.getByRole("button", { name: "Save reading" }).click()
  await expect(page.getByText("114 mg/dL", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Delete 2025-06-23" }).click()
  await page.getByRole("button", { name: "Delete reading" }).click()
  await expect(points).toHaveCount(0)
})

test("Gemini voice captures a short clip, supports cancel and requires confirmation", async ({ page }) => {
  await prepare(page, true)
  await page.route("**/api/auth/me", route => route.fulfill({ json: { user: { ...sampleUser, geminiVoice: true } } }))
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext()
      const output = audio.createMediaStreamDestination()
      for (const offset of [0, 2.5]) {
        const tone = audio.createOscillator()
        tone.connect(output)
        tone.start(audio.currentTime + offset)
        tone.stop(audio.currentTime + offset + 0.6)
      }
      return output.stream
    }
  })
  const clips: number[] = []
  await page.route("**/api/voice-reading", route => {
    clips.push(route.request().postDataBuffer()?.length ?? 0)
    return route.fulfill({ json: { phrase: "weight 72.5 kg" } })
  })
  await page.goto("/visualization")
  const mic = page.getByRole("button", { name: "Add by voice", exact: true })
  await mic.click()
  await expect(page.locator('[data-speaking="true"]')).toBeVisible()
  await page.getByRole("button", { name: "Cancel" }).click()
  await mic.click()
  await expect(page.locator('[data-speaking="true"]')).toBeVisible()
  await expect(page.getByRole("button", { name: "Stop listening" })).toHaveCount(0)
  await expect(page.locator('[data-speaking="false"]')).toBeVisible()
  await expect(page.locator('[data-speaking="true"]')).toBeVisible()
  const resumedAt = Date.now()
  await expect(page.getByRole("dialog")).toContainText("72.5 kg", { timeout: 6500 })
  expect(Date.now() - resumedAt).toBeGreaterThan(2800)
  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeFocused()
  expect(await page.getByRole("dialog").evaluate(el => Math.abs(el.getBoundingClientRect().top + el.clientHeight / 2 - innerHeight / 2))).toBeLessThan(3)
  expect(clips).toHaveLength(1)
  expect(clips[0]).toBeGreaterThan(0)
  await page.getByRole("button", { name: "Save reading" }).click()
  await expect(page.getByText("72.5 kg", { exact: true })).toBeVisible()
})

test("voice readings require review and only send corrected fields", async ({ page }) => {
  await prepare(page, true)
  await page.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", { value: class {
      onresult!: (e: unknown) => void
      start() { queueMicrotask(() => this.onresult({ results: [[{ transcript: "My weight today is 72 kilograms." }]] })) }
      abort() {}
    } })
  })
  const writes: string[] = []
  page.on("request", req => { if (req.url().endsWith("/api/readings") && req.method() === "POST") writes.push(req.postData() || "") })
  await page.goto("/visualization")
  await page.getByRole("button", { name: "Add by voice" }).click()
  await expect(page.getByRole("dialog")).toContainText("72 kg")
  await page.getByRole("button", { name: "Edit voice reading" }).click()
  await expect(page.getByLabel("Weight (kg)")).toHaveValue("72")
  expect(writes).toHaveLength(0)
  await page.getByLabel("Weight (kg)").fill("72.5")
  await page.getByRole("button", { name: "Save reading" }).click()
  await expect(page.getByText("72.5 kg", { exact: true })).toBeVisible()
  expect(writes).toHaveLength(1)
  expect(JSON.parse(writes[0])).toMatchObject({ metric: "weight", value: 72.5 })
  expect(writes[0]).not.toContain("kilograms")
})

test("voice pill reacts to speech, rejects unknown units and confirms pressure", async ({ page }) => {
  await prepare(page, true, true)
  await page.setViewportSize({ width: 320, height: 900 })
  await page.addInitScript(() => {
    const phrases = ["glucose 6 mmol/L", "blood pressure 120 over 80", "fasting glucose 110"]
    Object.defineProperty(window, "SpeechRecognition", { value: class {
      onspeechstart!: () => void
      onresult!: (event: unknown) => void
      start() { this.onspeechstart() }
      stop() { this.onresult({ results: [[{ transcript: phrases.shift() }]] }) }
      abort() {}
    } })
  })
  await page.goto("/visualization")
  await page.getByRole("button", { name: "Add by voice" }).click()
  const stop = page.getByRole("button", { name: "Stop listening" })
  await expect(page.locator('[data-speaking="true"]')).toBeVisible()
  await stop.click()
  await page.getByRole("button", { name: "Try again" }).click()
  await stop.click()
  await expect(page.getByRole("dialog")).toContainText("120/80 mmHg")
  await page.getByRole("button", { name: "Save reading" }).click()
  await expect(page.getByText("120/80 mmHg", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Add by voice" }).click()
  await stop.click()
  await expect(page.getByRole("dialog")).toContainText("Fasting Glucose")
  await page.getByRole("button", { name: "Cancel" }).click()
  await page.getByRole("button", { name: "Glucose", exact: true }).click()
  await expect(page.getByText(/No readings here yet/)).toBeVisible()
})

test("ordinary accounts start empty with or without storage", async ({ page }) => {
  await prepare(page, true)
  await page.goto("/visualization")
  await expect(page.getByText(/My history · Saved/)).toBeVisible()
  await expect(page.getByText(/No readings here yet/)).toBeVisible()
  await expect(page.getByText("Try sample data")).toHaveCount(0)
  await page.route("**/api/readings", route => route.fulfill({ status: 503, json: {} }))
  await page.reload()
  await expect(page.getByText(/Temporary chart/)).toBeVisible()
  await expect(page.getByText(/No readings here yet/)).toBeVisible()
})

test("tracker isolates practice mode when storage is unavailable", async ({ page }) => {
  await prepare(page, true, true, true)
  await page.setViewportSize({ width: 320, height: 900 })
  await page.route("**/api/readings", route => route.fulfill({ status: 503, json: {} }))
  await page.goto("/visualization")
  await expect(page.getByText(/Saved history unavailable/)).toBeVisible()
  await page.getByRole("button", { name: "Blood pressure" }).click()
  await expect(page.locator(".scatterlayer .point")).toHaveCount(10)
  await audit(page)
  await page.getByRole("button", { name: "Add reading" }).click()
  await page.getByLabel("Systolic (mmHg)").fill("110")
  await page.getByLabel("Diastolic (mmHg)").fill("120")
  await page.getByRole("button", { name: "Update practice chart" }).click()
  await expect(page.getByRole("alert").filter({ hasText: "Diastolic pressure" })).toBeVisible()
  await page.getByLabel("Diastolic (mmHg)").fill("75")
  await page.getByRole("button", { name: "Update practice chart" }).click()
  await expect(page.locator(".scatterlayer .point")).toHaveCount(12)
})

test("workspace reflows at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 })
  await prepare(page, true)
  for (const pathname of tools) {
    await page.goto(pathname)
    await expect(page.locator("h1")).toBeVisible()
    await audit(page)
  }
})

test("assessment preserves boundaries, units and conflicting flags", () => {
  const row = sampleReport.findings[1]
  expect(sampleReport.findings.map(assess)).toEqual(["Above range", "In range", "Below range", "In range", "Check report"])
  for (const [range, status] of [["<140", "Above range"], ["≤140", "In range"], [">140", "Below range"], [">=140", "In range"], ["140–145", "In range"], ["145–135", "Check report"], ["135-145 mg/dL", "Check report"]]) {
    expect(assess({...row, range})).toBe(status)
  }
  for (const patch of [{flag:"Low"}, {unit:""}, {value:"<140"}, {range:""}]) expect(assess({...row, ...patch})).toBe("Check report")
})

test("saved report assessment requires confirmation and tolerates unavailable AI", async ({page}) => {
  await prepare(page, true)
  let requests = 0
  await page.route("**/api/assessment/panel", route => {
    requests++
    return route.fulfill({status:503})
  })
  await page.route("**/api/documents*", route => {
    const url = new URL(route.request().url())
    expect(route.request().method()).toBe("GET")
    if (url.search) {
      expect(url.searchParams.get("view")).toBe("comparison")
      return route.fulfill({json: sampleReport})
    }
    return route.fulfill({json:[{name:"example.pdf", id:"one", created:"2026-04-10", count:5}]})
  })
  await page.route("**/api/assessment", route => route.fulfill({status:503}))
  await page.goto("/assessment")
  await page.getByText("Browse saved reports").click()
  await page.getByText(/example.pdf/).click()
  await expect(page.getByText("Explain this test")).toHaveCount(0)
  expect(requests).toBe(0)
  await page.getByText(/I checked all lines/).click()
  await expect(page.getByText("Retry explanations")).toBeVisible()
  expect(requests).toBe(1)
  await page.getByText("Explain this test").click()
  await expect(page.getByText(/AI explanation unavailable/)).toBeVisible()
  await expect(page.locator("dd")).toHaveText(["5", "2", "1"])
})

test("assessment groups supported tests without merging duplicates", () => {
  const row = sampleReport.findings[0]
  const rows = [...sampleReport.findings, ...["WBC", "RBC", "Fasting blood glucose", "Not a test"].map(name => ({...row,name}))]
  const groups = groupFindings(rows)
  expect(groups.map(g => g.length)).toEqual([5,1])
  expect(groups.flat().map(r => r.index)).toEqual([1,2,3,4,5,6])
})

test("report assessment keeps uncertain values separate and shares one fictional finding", async ({ page }) => {
  await page.setViewportSize({width:375,height:850})
  await prepare(page, true)
  let calls = 0
  await page.route("**/api/assessment/panel", route => {
    const sodium = calls++ ? "unresolved" : "within"
    expect(route.request().postDataJSON()).toEqual({rows:[["Fasting glucose","above"],["Sodium",sodium],["Hemoglobin","below"],["Potassium","within"],["Ferritin","unresolved"]]})
    return route.fulfill({json:{step:1250,summary:"Discuss results outside the interval.",focus:"Fasting glucose",question:"Could meal timing affect this result?",explanations:["Blood sugar.",sodium === "within" ? "Fluid balance." : "Verify sodium.","Oxygen transport.","Muscles.","Check original."]}})
  })
  await page.route("**/api/assessment", route => {
    expect(route.request().postDataJSON()).toEqual({name:"Fasting glucose",status:"Above range"})
    return route.fulfill({ json: {explanation:"Glucose is a sugar."} })
  })
  await page.goto("/assessment")
  await page.getByText("Try fictional example").click()
  await expect(page.getByText(/Fluid balance\./)).toBeVisible()
  await expect(page.locator("dd")).toHaveText(["5", "2", "1"])
  await page.getByText("Explain this test").click()
  await expect(page.getByText(/GPT-OSS 120B/)).toBeVisible()
  await audit(page)
  await page.getByRole("button", {name:/Sodium In range/}).click()
  await page.getByText("Correct this line").click()
  await page.getByLabel("Printed flag").fill("Low")
  await expect(page.getByText(/Fluid balance\./)).toHaveCount(0)
  await expect(page.locator("dd")).toHaveCount(0)
  await page.getByText(/I checked all lines/).click()
  await expect(page.locator("dd")).toHaveText(["5", "2", "2"])
  await expect(page.getByText(/Verify sodium\./)).toBeVisible()
  await page.getByRole("button", {name:/Hemoglobin Below range/}).click()
  await page.getByText("Preview in AI Chat").click()
  await page.getByText("Open draft in AI Chat").click()
  await page.getByText(/Attached · Fictional example/).click()
  await expect(page.getByText(/Hemoglobin: 11.5/)).toBeVisible()
  await expect(page.getByText(/Sodium: 140/)).toHaveCount(0)
})

test("assessment errors guide focus without interrupting corrections", async ({ page }) => {
  await prepare(page, true)
  await page.goto("/assessment")
  await page.getByRole("link", { name: /Advanced/ }).click()
  await page.getByRole("button", { name: "Predict risk score", exact: true }).click()
  const summary = page.getByRole("alert").filter({ hasText: "Check these measurements" })
  await expect(summary).toBeFocused()
  await expect(summary.getByRole("link")).toHaveCount(8)
  await summary.getByRole("link", { name: "Age is required" }).click()
  const age = page.getByLabel("Age", { exact: true })
  await expect(age).toBeFocused()
  await age.fill("35")
  await expect(age).toBeFocused()
  await expect(age).not.toHaveAttribute("aria-invalid", "true")
})

test("weekly checklist suggests a chat follow-up once and remembers skips", async ({ page }) => {
  await prepare(page, true)
  await page.goto("/dashboard")
  const followUp = page.getByRole("checkbox", { name: /chat answer/ })
  await expect(page.getByText("0/2 done")).toBeVisible()
  await expect(followUp).toHaveCount(0)
  await page.goto("/ai-chat")
  await page.getByLabel("Your message", { exact: true }).fill("A sample question")
  await page.getByRole("button", { name: "Send message" }).click()
  await expect(page.getByRole("log")).toContainText("This is a sample answer")
  await page.goto("/dashboard")
  await expect(followUp).toHaveCount(1)
  await page.getByRole("button", { name: /Remove .*chat answer/ }).click()
  await page.reload()
  await expect(page.getByText("0/2 done")).toBeVisible()
  await expect(followUp).toHaveCount(0)
})

test("weekly checklist keeps unfinished reminders across Mondays", async ({ page }) => {
  await prepare(page, true, true)
  await page.setViewportSize({ width: 320, height: 800 })
  await page.clock.setFixedTime(new Date(2026, 11, 27, 12))
  await page.goto("/dashboard")
  await expect(page.getByRole("textbox", { name: "New task" })).toHaveCount(0)
  const reflect = page.getByRole("checkbox", { name: /Write down one thing/ })
  await reflect.press("Space")
  await expect(page.getByText(/^Write down one thing/)).toHaveCSS("text-decoration-line", "line-through")
  await expect(page.getByText("1 left · 1 due today")).toBeVisible()
  await page.reload()
  await expect(reflect).toBeChecked()
  await audit(page)
  await page.clock.setFixedTime(new Date(2026, 11, 28, 12))
  await page.reload()
  await expect(page.getByText("2 left · 1 overdue")).toBeVisible()
  await expect(reflect).toHaveCount(0)
  const pause = page.getByRole("checkbox", { name: /quiet five-minute break/ })
  await pause.check()
  await page.getByRole("checkbox", { name: /small habit/ }).check()
  await expect(page.getByText("All crossed off. Nice work!")).toBeVisible()
  await pause.uncheck()
  await page.getByRole("button", { name: /Remove .*quiet five-minute break/ }).click()
  await expect(pause).toHaveCount(0)
})

test("dashboard previews stay labeled and tool cards work from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await prepare(page, true)
  await page.goto("/dashboard")
  const overview = page.getByRole("region", { name: "Your health, at a glance." })
  await expect(overview.getByText("Sample data", { exact: true })).toHaveCount(0)
  await expect(overview).toHaveAccessibleDescription("Example health overview")
  await expect(page.getByText(/^(Prototype$|Just a preview|Suggestions adapt)/i)).toHaveCount(0)
  await expect(overview.locator("h3")).toHaveCount(4)
  await expect(overview.getByText(/^(Example score|Example result|Sample reading|Demo reminder)$/)).toHaveCount(0)
  await expect(page.getByRole("heading", { name: "My weekly checklist" })).toBeVisible()
  for (const [name, href] of [
    ["Health assessment", "/assessment"],
    ["AI chat assistant", "/ai-chat"],
    ["Document parser", "/documents"],
    ["Health visualizations", "/visualization"],
  ]) {
    const tool = page.getByRole("region", { name: "What’s on your mind?" }).getByRole("link", { name, exact: true })
    await expect(tool).toHaveAttribute("href", href)
    await tool.focus()
    await expect(tool).toBeFocused()
    await Promise.all([
      page.waitForURL(new RegExp(`${href}$`), { timeout: 60000, waitUntil: "domcontentloaded" }),
      tool.press("Enter"),
    ])
    await expect(page.locator("h1")).toBeVisible()
    await page.goto("/dashboard")
  }
})

test("dashboard cards reflow across phone, tablet, and laptop widths", async ({ page }) => {
  await prepare(page, true)
  for (const width of [320, 375, 768, 1024, 1366, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/dashboard")
    const section = page.getByRole("region", { name: "What’s on your mind?" })
    await expect(section).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const cards = await section.getByRole("link").evaluateAll(elements => elements.map(element => {
      const box = element.getBoundingClientRect()
      return { left: box.left, right: box.right, top: box.top, height: box.height, width: element.clientWidth, contentWidth: element.scrollWidth }
    }))
    for (const card of cards) {
      expect(card.left).toBeGreaterThanOrEqual(0)
      expect(card.right).toBeLessThanOrEqual(width)
      expect(card.contentWidth).toBeLessThanOrEqual(card.width)
    }
    if (width < 640) {
      expect(cards[1].top).toBeGreaterThan(cards[0].top)
    } else {
      expect(cards[0].top).toBe(cards[1].top)
      expect(cards[0].height).toBe(cards[1].height)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})

test("dashboard risk illustration is a complete semicircle without clipped strokes", async ({ page }) => {
  await prepare(page, true)
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/dashboard")
    const gauge = page.getByRole("heading", { name: "Risk level", exact: true }).locator("..").locator("svg").last()
    await expect(gauge).toHaveAttribute("aria-hidden", "true")
    const geometry = await gauge.evaluate(element => {
      const svg = element as SVGSVGElement
      const track = svg.querySelector("path")!
      const length = track.getTotalLength()
      const start = track.getPointAtLength(0)
      const end = track.getPointAtLength(length)
      return {
        startY: start.y,
        endY: end.y,
        radius: (end.x - start.x) / 2,
        length,
        viewBox: { x: svg.viewBox.baseVal.x, y: svg.viewBox.baseVal.y, width: svg.viewBox.baseVal.width, height: svg.viewBox.baseVal.height },
        bounds: Array.from(svg.querySelectorAll("path, circle")).map(shape => {
          const box = (shape as SVGGraphicsElement).getBBox()
          const halfStroke = getComputedStyle(shape).stroke === "none" ? 0 : parseFloat(getComputedStyle(shape).strokeWidth) / 2
          return { left: box.x - halfStroke, top: box.y - halfStroke, right: box.x + box.width + halfStroke, bottom: box.y + box.height + halfStroke }
        }),
      }
    })
    expect(geometry.startY).toBeCloseTo(geometry.endY)
    expect(geometry.length).toBeCloseTo(Math.PI * geometry.radius, 0)
    for (const bounds of geometry.bounds) {
      expect(bounds.left).toBeGreaterThanOrEqual(geometry.viewBox.x)
      expect(bounds.top).toBeGreaterThanOrEqual(geometry.viewBox.y)
      expect(bounds.right).toBeLessThanOrEqual(geometry.viewBox.x + geometry.viewBox.width)
      expect(bounds.bottom).toBeLessThanOrEqual(geometry.viewBox.y + geometry.viewBox.height)
    }
  }
})

test("dashboard tip refresh and offline fallback remain usable", async ({ page }) => {
  await prepare(page, true)
  let phase: "initial" | "refresh" | "offline" = "initial"
  let releaseRefresh: () => void = () => {}
  const refreshPending = new Promise<void>(resolve => { releaseRefresh = resolve })
  await page.route("**/api/backend/api/tips/daily", async route => {
    if (phase === "initial") return route.fulfill({ json: { tip: "First sample tip.", source: "Demo one" } })
    if (phase === "refresh") {
      await refreshPending
      return route.fulfill({ json: { tip: "Second sample tip.", source: "Demo two" } })
    }
    return route.fulfill({ status: 503, json: { detail: "Unavailable for this test." } })
  })
  await page.goto("/dashboard")
  const refresh = page.getByRole("button", { name: "Show another tip", exact: true })
  await expect(page.getByText("First sample tip.", { exact: true })).toBeVisible()
  await expect(refresh).toBeEnabled()
  phase = "refresh"
  await refresh.focus()
  await refresh.press("Enter")
  await expect(refresh).toBeDisabled()
  await expect(page.getByText("First sample tip.", { exact: true })).toBeVisible()
  releaseRefresh()
  await expect(page.getByText("Second sample tip.", { exact: true })).toBeVisible()
  await expect(page.getByText("Source: Demo two", { exact: true })).toBeVisible()
  await expect(refresh).toBeEnabled()
  phase = "offline"
  await refresh.click()
  await expect(page.getByText("Stay hydrated and take regular breaks.", { exact: true })).toBeVisible()
  await expect(page.getByText("Offline suggestion", { exact: true })).toBeVisible()
  await expect(page.getByText("A little inspiration, not personal medical advice.", { exact: true })).toBeVisible()
  await expect(refresh).toBeEnabled()
})

test("laptop sidebar shows navigation, help, and account without nested scrolling", async ({ page }) => {
  await prepare(page, true)
  for (const [width, height] of [[1024, 600], [1280, 650], [1366, 768], [1536, 730], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await page.goto("/dashboard")
    const sidebar = page.getByRole("complementary", { name: "Workspace sidebar" })
    await expect(sidebar).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const layout = await sidebar.evaluate(element => ({
      height: element.clientHeight,
      contentHeight: element.scrollHeight,
      contentWidth: element.scrollWidth,
      width: element.clientWidth,
      nestedScrollAreas: Array.from(element.querySelectorAll("*")).filter(child =>
        ["auto", "scroll"].includes(getComputedStyle(child).overflowY)
      ).length,
    }))
    expect(layout.contentHeight, `sidebar at ${width}×${height}`).toBeLessThanOrEqual(layout.height)
    expect(layout.contentWidth).toBeLessThanOrEqual(layout.width)
    expect(layout.nestedScrollAreas).toBe(0)
    await expect(sidebar.getByRole("navigation").getByRole("link")).toHaveCount(5)
    for (const link of await sidebar.getByRole("link").all()) await expect(link).toBeInViewport({ ratio: 1 })
    await expect(sidebar.getByRole("button", { name: "Sign out", exact: true })).toBeInViewport({ ratio: 1 })
    await expect(sidebar.getByText("For information only.", { exact: false })).toBeInViewport({ ratio: 1 })
  }
})

test("workspace drawer is keyboard accessible", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await prepare(page, true)
  await page.goto("/dashboard")
  const trigger = page.getByRole("button", { name: "Open menu", exact: true })
  await trigger.click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute("aria-current", "page")
  await audit(page)
  await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
})

test("reflow at 320px and reduced-motion preference", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await prepare(page)
  for (const pathname of ["/", "/signup"]) {
    await page.goto(pathname)
    await audit(page)
  }
  await page.goto("/")
  expect(await page.locator(".animate-fade-up").first().evaluate(el => getComputedStyle(el).animationDuration)).toBe("1e-05s")
})
