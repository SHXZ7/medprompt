import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import ts from "typescript"
const require = createRequire(import.meta.url)
const route = readFileSync(new URL("../app/api/documents/route.ts", import.meta.url), "utf8")
const code = ts.transpileModule(route, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const report = { summary: "Fictional report", warning: "", measured: "", findings: [{name: "Sodium", value: "140", unit: "mmol/L", range: "135-145", flag: "", page: 1, source: "Sodium 140 mmol/L 135-145"}] }
const ok = data => Response.json({ candidates: [{finishReason: "STOP", content: { parts: [{text: JSON.stringify(data)}] }}] })
function setup(responses, {save=false, question="", user=true}={}) {
  const calls = [], saves = [], controller = new AbortController()
  const deps = {
    "@/lib/supabase-server": { sameOrigin: () => true, supabaseServer: () => ({auth:{getUser: () => ({data:{user:user ? {id:"fixture"}:null}})}}) },
    "@/lib/documents": {reportLimit: 4194304, reportTypes:["image/png"]},
    "@/lib/report-store": {saveReport: (...args) => { saves.push(args); return Promise.resolve("saved") }},
    "node:timers/promises": { setTimeout: async () => {} },
  }
  const api = {}
  const fake = async (url, init) => {
    calls.push(init)
    const next = responses.shift()
    if (next instanceof Error) throw next
    return typeof next === "function" ? next(controller) : next
  }
  new Function("exports", "require", "fetch", "process", code)(api, id => deps[id] ?? require(id), fake, {env:{GEMINI_API_KEY:"test"}})
  const form = new FormData()
  form.append("file", new Blob([Buffer.from("89504e470d0a1a0a", "hex")], {type:"image/png"}), "fixture.png")
  if (save) form.append("save","yes")
  if (question) form.append("question",question)
  const request = new Request("http://localhost/api/documents", {method:"POST",headers:{"content-length":"1024"},body:form,signal:controller.signal})
  return {run:()=>api.POST(request), calls, saves}
}
const timeout = () => new DOMException("deadline", "TimeoutError")
test("timeout retries once with a fresh signal and saves once", async () => {
  const s=setup([timeout(),ok(report)],{save:true})
  const response=await s.run()
  assert.equal(response.status,200)
  assert.deepEqual((await response.json()).findings,report.findings)
  assert.equal(s.calls.length,2)
  assert.equal(s.saves.length,1)
  assert.notEqual(s.calls[0].signal,s.calls[1].signal)
  assert.equal(s.calls[0].body,s.calls[1].body)
  assert.match(response.headers.get("cache-control"),/no-store/)
})
test("body timeout and upstream gateway timeout have a bounded failure", async () => {
  const s=setup([{ok:true,json:async()=>{throw timeout()}},new Response(null,{status:504})],{save:true})
  const response=await s.run()
  assert.equal(response.status,504)
  assert.match((await response.json()).detail,/two attempts/)
  assert.equal(s.calls.length,2)
  assert.equal(s.saves.length,0)
})
for (const [status,expected,count] of [[429,429,1],[400,422,1],[503,503,2],[502,503,2],[403,503,1]]) test(`upstream ${status}`,async()=>{
  const s=setup([new Response(null,{status}),new Response(null,{status})])
  assert.equal((await s.run()).status,expected)
  assert.equal(s.calls.length,count)
})
test("cancellation stops any retry or save",async()=>{
  const s=setup([controller=>{controller.abort();throw timeout()},ok(report)],{save:true})
  assert.equal((await s.run()).status,499)
  assert.equal(s.calls.length,1)
  assert.equal(s.saves.length,0)
})
test("signed out uploads never reach extraction",async()=>{
  const s=setup([],{user:false})
  assert.equal((await s.run()).status,401)
  assert.equal(s.calls.length,0)
})
test("questions retain the quoted answer format after recovery",async()=>{
  const answer={answer:"140 mmol/L",source:"Sodium 140 mmol/L",page:1}
  const s=setup([new Response(null,{status:503}),ok(answer)],{question:"What is the sodium?"})
  assert.deepEqual(await (await s.run()).json(),answer)
})
