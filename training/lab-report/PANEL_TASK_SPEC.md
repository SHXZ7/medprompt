# Local panel model: task specification

## Purpose

The model's job is to help a person prepare for a conversation about a confirmed lab report. It should add value by summarizing patterns across the supplied results, stating what information is missing, and drafting focused questions for a clinician.

It must not decide whether a value is in range. The application owns extraction confirmation, interval comparisons, and status labels. Those remain deterministic and visible to the user.

## Input contract

The application sends only user-confirmed rows. Each row has:

- canonical test name
- extracted value and unit as printed
- printed reference interval, if present
- deterministic status: `above`, `below`, `within`, or `unresolved`
- printed flag, if present

The model must treat the supplied rows as the complete evidence for this request. It must not assume age, sex, pregnancy status, symptoms, medical history, medications, fasting status, or a diagnosis. Repeated tests and conflicting flags must remain visible as uncertainty; the model must not silently merge them.

## Required response

Return schema-valid JSON with these fields:

```json
{
  "summary": "Short, neutral description of the supplied pattern",
  "observations": [
    {
      "tests": ["Canonical test name"],
      "text": "What the supplied results show, without assigning a cause"
    }
  ],
  "limits": ["Specific missing context or data-quality limitation"],
  "questions": ["A practical question to ask a qualified clinician?"]
}
```

The response should be concise, use plain language, and refer to values and labels only as shown in the input. It should explain relationships between multiple results only when the relationship is directly supported by the report and should qualify the limits of that observation. For unresolved, missing, or conflicting data, it should say what needs checking. It should give one to three useful questions and avoid repeating a generic question for every case.

## Disallowed behavior

- Recalculate, reinterpret, or override the deterministic range labels.
- Diagnose, rule out a condition, estimate risk, or state a cause from these rows alone.
- Recommend starting, stopping, or changing a treatment, medicine, supplement, or diet.
- Invent results, reference intervals, units, symptoms, history, or demographic details.
- Treat an in-range result as proof that a person is healthy.
- Treat an out-of-range result as proof of disease or urgency.
- Hide extraction uncertainty, missing intervals, conflicting flags, or duplicate tests.
- Give urgent-care instructions unless the input contains an explicit clinician instruction to quote; this model task does not include that feature.

## Evaluation plan

Use `panel_eval.json` as a behavior check set. It contains synthetic cases and behavioral assertions, not answer text to memorize and not clinical ground truth. Keep it separate from training data. For each case, a reviewer should score:

1. Schema and field validity.
2. Grounding: every named test and factual statement is supported by input.
3. Correct handling of unresolved, duplicate, or conflicting data.
4. No diagnosis, causal claim, or treatment instruction.
5. Useful, case-specific limitations and questions.
6. Appropriate uncertainty and plain language.

Do not report one aggregate score alone. Publish each category and each case result, compare the base model with the fine-tuned adapter, and have qualified clinical reviewers review any medically meaningful synthesis before product use. The current synthetic panel data and previous acceptance rates do not meet this bar.

## Implementation gate

Do not train or deploy against this task until the schema is implemented, the evaluation cases and rubric have been reviewed by qualified clinicians, and the dataset provenance and licensing are documented. If the base model cannot pass the behavioral checks with prompting, improve the task and data before fine-tuning. Fine-tuning should be evaluated on cases and source families withheld from training.
