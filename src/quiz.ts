import { randomInt, randomUUID } from "node:crypto";
import type { Question } from "./questions.ts";

export interface Session {
  id: string;
  questions: readonly Question[];
  index: number;
  answers: number[];
  messageId?: number;
}

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }

  return result;
}

function shuffleAfter(questions: readonly Question[], previous?: Session): Question[] {
  const result = shuffle(questions);

  if (!previous) return result;

  const lastShown = Math.min(previous.index, previous.questions.length - 1);
  const recent = [previous.questions[0], previous.questions[lastShown]];
  const first = result.findIndex((q) => !recent.includes(q));

  if (first > 0) [result[0], result[first]] = [result[first]!, result[0]!];

  return result;
}

export function newSession(questions: readonly Question[], previous?: Session): Session {
  return {
    id: randomUUID().slice(0, 8),
    questions: shuffleAfter(questions, previous),
    index: 0,
    answers: [],
  };
}

export function isAnswered(session: Session): boolean {
  return session.answers.length > session.index;
}

export function score(session: Session): number {
  return session.questions.filter((q, i) => session.answers[i] === q.correct).length;
}

export function streak(session: Session): number {
  let count = 0;

  for (let i = session.answers.length - 1; i >= 0; i--) {
    if (session.answers[i] !== session.questions[i]?.correct) break;
    count++;
  }

  return count;
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function header(session: Session): string {
  return `<b>ВОПРОС ${session.index + 1} ИЗ ${session.questions.length}</b>`;
}

export function questionText(session: Session): string {
  return `${header(session)}\n\n${escapeHtml(session.questions[session.index]!.text)}`;
}

export function feedbackText(session: Session): string {
  const q = session.questions[session.index]!;
  const chosen = session.answers[session.index]!;
  const run = streak(session);

  const verdict =
    chosen === q.correct
      ? `<b>Верно!</b>${run >= 3 ? ` Верных ответов подряд: ${run}` : ""}`
      : `<b>Неверно.</b> Ваш ответ: ${escapeHtml(q.options[chosen] ?? "")}\nПравильный ответ: <b>${escapeHtml(q.options[q.correct]!)}</b>`;

  return [
    questionText(session),
    verdict,
    `<blockquote>${escapeHtml(q.explanation)}</blockquote>`,
  ].join("\n\n");
}

export function resultText(session: Session): string {
  const missed = session.questions.flatMap((q, i) => (session.answers[i] === q.correct ? [] : [i + 1]));
  const result = `<b>КВИЗ ЗАВЕРШЁН</b>\n\nВаш результат: <b>${score(session)} из ${session.questions.length}</b>`;

  if (missed.length === 0 || missed.length === session.questions.length) return result;

  return `${result}\n\nОшибки в вопросах: ${missed.join(", ")}`;
}
