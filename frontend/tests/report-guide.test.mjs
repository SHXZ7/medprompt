import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const modules = {}
function load(name) {
  if (modules[name]) return modules[name]
  const source = readFileSync(new URL(`../lib/${name}.ts`, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const exports = {}
  new Function('exports', 'require', code)(exports, id => id.startsWith('./') ? load(id.slice(2)) : require(id))
  modules[name] = exports
  return exports
}
const {reportGuide, modelRows} = load('report-guide')
const {assess, sampleReport} = load('assessment')
const {labels} = load('panels')
const {cases} = JSON.parse(readFileSync(new URL('../../training/lab-report/panel_eval.json', import.meta.url), 'utf8'))
const expected = {
  'mixed-statuses': [/Fasting glucose \(above\)/, /Hemoglobin \(below\)/, /separately\?/],
  'all-within': [/2 results are within/, /cannot explain a cause or rule out/, /Sodium and Potassium/],
  'single-above': [/ALT \(above\)/, /interpret ALT/, /earlier results/],
  'missing-interval': [/Missing reference interval/, /Which reference interval applies to Ferritin/],
  'conflicting-flag': [/flag \(Low\) conflicts/, /verify the Sodium/],
  'duplicate-test': [/Line 1: 92/, /Line 2: 131/, /different times or from different specimens/],
  'missing-context': [/cannot confirm when you last ate/, /sample collection/],
  'unfamiliar-test': [/no definition/, /What does Example analyte Z measure/],
}
for (const {id, input} of cases) test(id, () => {
  const rows = input.rows.map(({test, interval, ...rest}) => ({...rest, name:test, range:interval}))
  if (id === 'no-results') return assert.throws(() => reportGuide(rows), /confirmed result/)
  for (const row of rows) assert.equal(labels[assess(row)], row.status)
  const {summary, observations, limits, questions} = reportGuide(rows)
  assert.ok(questions.length >= 1 && questions.length <= 3 && questions.every(q => q.endsWith('?')))
  for (const re of expected[id]) assert.match(JSON.stringify({summary, observations, limits, questions}), re)
})
test('sample edits, eligibility and data minimization', () => {
  const rows = sampleReport.findings.map(x => ({...x}))
  assert.equal(reportGuide(rows).check, 1)
  assert.equal(reportGuide(rows).outside, 2)
  assert.ok(modelRows(rows).every(x => !('page' in x || 'source' in x)))
  rows[4].range = '30-400'
  assert.equal(reportGuide(rows).check, 0)
  assert.match(reportGuide(rows).observations.map(x => x.text).join(' '), /Ferritin stores iron/)
  rows[1].unit = 'free text: see source'
  assert.equal(modelRows(rows), null)
})

test('every option sent for ranking fits the selected focus, including after edits', () => {
  const {goals} = load('report-guide')
  for (const rows of [sampleReport.findings, [sampleReport.findings[1]]]) {
    const guides = goals.map(goal => reportGuide(rows, goal))
    for (const [index, guide] of guides.entries()) {
      assert.ok(guide.candidates.length >= 2 && guide.candidates.length <= 8)
      assert.deepEqual(guide.questions.slice(0, guide.required.length), guide.required)
      assert.equal(guide.questions[guide.required.length], guide.candidates[0])
      assert.deepEqual(guide.limits, guides[0].limits)
      for (const q of guide.candidates) {
        assert.ok(q.endsWith('?') && q.length <= 400)
        assert.match(q, [/together|context|interpret .* in light/, /sample|collected/, /earlier/][index])
      }
    }
  }
})
test('no fabricated comparison for duplicate or unresolved rows', () => {
  const {goals} = load('report-guide')
  const [first, , , , last] = sampleReport.findings
  const duplicate = {...first, name: 'Fasting blood glucose'}
  for (const goal of goals) {
    const guide = reportGuide([first, last, duplicate], goal)
    assert.deepEqual(guide.candidates, [])
    assert.match(guide.questions.join(' '), /different times/)
    assert.match(guide.questions.join(' '), /interval applies to Ferritin/)
  }
})

test('changing focus preserves both unresolved and outside results in the summary', () => {
  const {goals} = load('report-guide')
  for (const goal of goals) {
    const guide = reportGuide(sampleReport.findings, goal)
    assert.match(guide.summary, /Fasting glucose \(above\)/)
    assert.match(guide.summary, /Hemoglobin \(below\)/)
    assert.match(guide.summary, /2 results are within/)
    assert.match(guide.summary, /1 line needs checking/)
    assert.match(guide.questions[0], /Ferritin/)
    assert.ok(guide.observations.length)
  }
})

test('every visible question and local option has an explanation with valid report lines', () => {
  const { goals } = load('report-guide')
  const panels = cases.filter(c => c.input.rows.length).map(c => c.input.rows.map(({ test, interval, ...row }) => ({...row, name:test, range:interval})))
  for (const rows of [...panels, sampleReport.findings]) for (const goal of goals) {
    const guide = reportGuide(rows, goal)
    for (const q of [...guide.questions, ...guide.candidates]) {
      const answer = guide.answers.get(q)
      assert.ok(answer && answer.text.length > 25, q)
      assert.doesNotMatch(answer.text, /undefined|\[object Object\]/)
      assert.ok(answer.indices.length && answer.indices.every(i => rows[i]), q)
    }
  }
})
test('meal timing, collection time and preparation have distinct answers', () => {
  const {goals} = load('report-guide')
  const row = sampleReport.findings[0]
  const guide = reportGuide([row], goals[1])
  const answers = guide.questions.map(q => guide.answers.get(q).text)
  assert.equal(new Set(answers).size, 3)
  assert.match(answers[0], /Eating before a blood draw/)
  assert.match(answers[1], /through the day/)
  assert.match(answers[2], /fasting period/)
  const prior = reportGuide([row], goals[2])
  assert.match(prior.answers.get(prior.questions[0]).text, /no earlier reading/)
  const changed = reportGuide([{...row,range:''}], goals[1])
  assert.match(changed.answers.get(changed.questions[0]).text, /missing/)
  assert.ok(!changed.answers.has(guide.questions[0]))
})
