import {
  Bot,
  GrammyError,
  InlineKeyboard,
  InputFile,
  type Context,
} from "grammy";
import { answerCard, cardPath, coverCard, questionCard, resultCard } from "./cards.ts";
import { questions } from "./questions.ts";
import {
  feedbackText,
  isAnswered,
  newSession,
  questionText,
  resultText,
  score,
  type Session,
} from "./quiz.ts";
import { ABOUT, HELP, STALE, UNKNOWN, WELCOME } from "./texts.ts";

const SHORT_OPTION = 18;

export function createBot(token: string): Bot {
  const bot = new Bot(token);
  const sessions = new Map<number, Session>();
  const uploaded = new Map<string, string>();

  const media = (card: string) => uploaded.get(card) ?? new InputFile(cardPath(card), "card.png");

  function remember(card: string, message: unknown) {
    const photo = (message as { photo?: { file_id: string }[] }).photo;
    const fileId = photo?.at(-1)?.file_id;

    if (fileId) uploaded.set(card, fileId);
  }

  async function sendCard(ctx: Context, card: string, caption: string, keyboard: InlineKeyboard) {
    const message = await ctx.replyWithPhoto(media(card), {
      caption,
      parse_mode: "HTML",
      reply_markup: keyboard,
    });

    remember(card, message);

    return message;
  }

  async function showCard(ctx: Context, card: string, caption: string, keyboard: InlineKeyboard) {
    try {
      const message = await ctx.editMessageMedia(
        { type: "photo", media: media(card), caption, parse_mode: "HTML" },
        { reply_markup: keyboard },
      );

      remember(card, message);
    } catch (error) {
      const unchanged =
        error instanceof GrammyError && error.description.includes("message is not modified");

      if (!unchanged) throw error;
    }
  }

  function answerKeyboard(session: Session): InlineKeyboard {
    const { options } = session.questions[session.index]!;

    const columns = options.every((o) => o.length <= SHORT_OPTION) ? 2 : 1;
    const keyboard = new InlineKeyboard();

    options.forEach((option, i) => {
      if (i > 0 && i % columns === 0) keyboard.row();
      keyboard.text(option, `a:${session.id}:${session.index}:${i}`);
    });

    return keyboard;
  }

  async function interrupt(ctx: Context, session: Session) {
    if (!session.messageId || session.index >= session.questions.length) return;

    await ctx.api.editMessageReplyMarkup(ctx.chat!.id, session.messageId).catch((error) => {
      console.warn("editMessageReplyMarkup:", error.message);
    });
  }

  async function startQuiz(ctx: Context) {
    const previous = sessions.get(ctx.chat!.id);
    const session = newSession(questions, previous);
    sessions.set(ctx.chat!.id, session);

    const [message] = await Promise.all([
      sendCard(ctx, questionCard(session.questions[0]!), questionText(session), answerKeyboard(session)),
      previous && interrupt(ctx, previous),
    ]);

    session.messageId = message.message_id;
  }

  function currentSession(ctx: Context, id: string, index: number): Session | undefined {
    const session = ctx.chat && sessions.get(ctx.chat.id);

    return session?.id === id && session.index === index ? session : undefined;
  }

  async function ack(ctx: Context, text?: string) {
    await ctx.answerCallbackQuery(text ? { text } : undefined).catch((error) => {
      console.warn("answerCallbackQuery:", error.message);
    });
  }

  bot.command("start", (ctx) =>
    sendCard(ctx, coverCard, WELCOME, new InlineKeyboard().text("Начать", "restart")),
  );

  bot.command("restart", startQuiz);
  bot.command("about", (ctx) => ctx.reply(ABOUT, { parse_mode: "HTML" }));
  bot.command("help", (ctx) => ctx.reply(HELP, { parse_mode: "HTML" }));

  bot.callbackQuery(/^a:(\w+):(\d+):(\d+)$/, async (ctx) => {
    const index = Number(ctx.match[2]);
    const session = currentSession(ctx, ctx.match[1]!, index);

    if (!session) return ack(ctx, STALE);

    if (!isAnswered(session)) session.answers.push(Number(ctx.match[3]));

    const q = session.questions[index]!;
    const correct = session.answers[index] === q.correct;
    const isLast = index === session.questions.length - 1;

    const next = new InlineKeyboard().text(
      isLast ? "Показать результат" : "Дальше →",
      `n:${session.id}:${index}`,
    );

    await Promise.all([
      ack(ctx, correct ? "Верно!" : "Неверно"),
      showCard(ctx, answerCard(q, correct), feedbackText(session), next),
    ]);
  });

  bot.callbackQuery(/^n:(\w+):(\d+)$/, async (ctx) => {
    const index = Number(ctx.match[2]);
    const session = currentSession(ctx, ctx.match[1]!, index);

    if (!session || !isAnswered(session)) return ack(ctx, STALE);

    const upcoming: Session = { ...session, index: index + 1 };

    const show =
      upcoming.index < session.questions.length
        ? showCard(
            ctx,
            questionCard(session.questions[upcoming.index]!),
            questionText(upcoming),
            answerKeyboard(upcoming),
          )
        : showCard(
            ctx,
            resultCard(score(session)),
            resultText(session),
            new InlineKeyboard().text("Пройти ещё раз", "restart"),
          );

    await Promise.all([ack(ctx), show]);

    session.index = upcoming.index;
  });

  bot.callbackQuery("restart", async (ctx) => {
    await ack(ctx);

    if (ctx.chat) await startQuiz(ctx);
  });

  bot.on("callback_query:data", (ctx) => ack(ctx, STALE));
  bot.on("message", (ctx) => ctx.reply(UNKNOWN));

  bot.catch(({ error }) => console.error("Ошибка при обработке обновления:", error));

  return bot;
}
