import type { ScreeningQuestion } from "@/lib/types";

export interface ScreeningAnswerView {
  id: string;
  prompt: string;
  type: ScreeningQuestion["type"];
  answer: string | null;
  /** True when this question carries a knockout rule (yes/no with an expected answer, or required). */
  isKnockout: boolean;
  /** null = not scored (free text / number without a rule). */
  passed: boolean | null;
}

export interface KnockoutEvaluation {
  /** null when the job has no knockout rules at all. */
  passed: boolean | null;
  answers: ScreeningAnswerView[];
  failedPrompts: string[];
}

function normalize(value: string | undefined | null): string {
  return (value ?? "").trim().toLowerCase();
}

/**
 * Scores applicant screening answers against the job's knockout rules.
 *
 * Rules (Phase 1a):
 *  - yes_no question with `knockout_value` → answer must equal it (case-insensitive).
 *  - any `required` question left blank   → knockout fail.
 *  - text / number answers without a rule → shown but not scored.
 */
export function evaluateKnockout(
  questions: ScreeningQuestion[] | null | undefined,
  answers: Record<string, string> | null | undefined
): KnockoutEvaluation {
  const qs = Array.isArray(questions) ? questions : [];
  const given = answers ?? {};
  let hasRule = false;
  const failedPrompts: string[] = [];

  const views: ScreeningAnswerView[] = qs.map((q) => {
    const raw = typeof given[q.id] === "string" ? given[q.id].trim() : "";
    const answer = raw.length > 0 ? raw : null;
    const hasValueRule = q.type === "yes_no" && Boolean(q.knockout_value);
    const isKnockout = hasValueRule || q.required;
    let passed: boolean | null = null;

    if (q.required && answer === null) {
      passed = false;
    } else if (hasValueRule) {
      passed = normalize(answer) === normalize(q.knockout_value);
    } else if (q.required) {
      passed = true;
    }

    if (isKnockout) hasRule = true;
    if (passed === false) failedPrompts.push(q.prompt);
    return { id: q.id, prompt: q.prompt, type: q.type, answer, isKnockout, passed };
  });

  // Surface answers to questions that were later removed from the job (keeps audit trail visible).
  for (const [id, value] of Object.entries(given)) {
    if (!qs.some((q) => q.id === id) && typeof value === "string" && value.trim()) {
      views.push({ id, prompt: `Question ${id}`, type: "text", answer: value.trim(), isKnockout: false, passed: null });
    }
  }

  return {
    passed: hasRule ? failedPrompts.length === 0 : null,
    answers: views,
    failedPrompts,
  };
}
