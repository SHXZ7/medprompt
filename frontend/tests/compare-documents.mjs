// Run from frontend with node --env-file=../backend/.env --env-file=.env.local tests/compare-documents.mjs
// Live, billable requests. Only synthetic inputs.
const examples = [
  ['Fasting glucose 112 mg/dL (70-99); BP 122/78 mmHg', ['112 mg/dL','122/78 mmHg']],
  ['Glucose pending, reference 70-99 mg/dL. Weight 62.5 kg', ['62.5 kg']],
  ['Glucose 5.4 mmol/L; prior 6.7 mmol/L; HbA1c 5.8 %', ['5.4 mmol/L','5.8 %']],
  ['Specimen rejected. BMI reference 18.5-24.9 kg/m². No results.', []],
]
await Promise.all(['groq','gemini'].map(async provider => {
  const groq = provider === 'groq'
  const key = groq ? process.env.GROQ_API_KEY : process.env.GEMINI_API_KEY
  if (!key) return console.log(provider,'unconfigured')
  for (const [report, expected] of examples) {
    const text = 'Extract current measured results in order, excluding reference ranges, pending and previous results. Return JSON {"values":["number unit"]}, preserve original units and slashes. Report: '+report
    const start = Date.now()
    try {
      const response = await fetch(groq ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
        method:'POST', signal:AbortSignal.timeout(30000), headers:{'Content-Type':'application/json', ...(groq ? {Authorization:`Bearer ${key}`} : {'x-goog-api-key':key})},
        body:JSON.stringify(groq ? {model:'openai/gpt-oss-20b',messages:[{role:'user',content:text}],temperature:0,response_format:{type:'json_object'}} : {contents:[{parts:[{text}]}],generationConfig:{temperature:0,responseMimeType:'application/json'}})
      })
      if (!response.ok) { console.log(provider,response.status); break }
      const data = await response.json()
      const values = JSON.parse(groq ? data.choices[0].message.content : data.candidates[0].content.parts.at(-1).text).values
      const input = groq ? data.usage.prompt_tokens : data.usageMetadata.promptTokenCount
      const output = (groq ? data.usage.total_tokens : data.usageMetadata.totalTokenCount) - input
      console.log(provider,Date.now()-start,'ms',input,output,'tokens',JSON.stringify(values)===JSON.stringify(expected),values)
    } catch (error) { console.log(provider,error.name) }
  }
}))
