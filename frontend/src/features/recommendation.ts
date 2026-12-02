import type { DTO } from "@/api";

export type Dimension = DTO["Option"]["dimension"];
export type Responses = DTO["Answers"]["answers"];
export const questions: Record<Dimension, string> = {
  interests: "Что тебе интересно?", skills: "Что ты уже умеешь?",
  growth: "Чему хочешь научиться?", goals: "Зачем хочешь участвовать?",
  format: "Как тебе удобнее участвовать?", time: "Сколько времени можешь уделять?",
  learning: "Готов пробовать новое?",
};
export const dimensions = Object.keys(questions) as Dimension[];
export function toggleAnswer(answers: Responses, dimension: Dimension, option: string): Responses {
  const values = answers[dimension] ?? [];
  const selected = values.includes(option);
  const updated = selected ? values.filter(value => value !== option) : [...values, option];
  const next = { ...answers };
  if (updated.length) next[dimension] = updated;
  else delete next[dimension];
  return next;
}

