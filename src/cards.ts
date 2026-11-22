import { fileURLToPath } from "node:url";
import { questions, type Question } from "./questions.ts";

export const coverCard = "00-обложка";

export const questionCard = (q: Question) => `${q.card}-вопрос`;

export const answerCard = (q: Question, correct: boolean) =>
  `${q.card}-ответ-${correct ? "верно" : "неверно"}`;

export const resultCard = (points: number) =>
  `итог-${String(points).padStart(2, "0")}-из-${questions.length}`;

export function cardPath(card: string): string {
  return fileURLToPath(new URL(`../assets/cards/${encodeURIComponent(card)}.png`, import.meta.url));
}
