import { createBot } from "./bot.ts";
import { commands } from "./texts.ts";

const token = process.env.BOT_TOKEN;

if (!token) {
  console.error("Не задан BOT_TOKEN. Скопируйте .env.example в .env и впишите токен от @BotFather.");
  process.exit(1);
}

const bot = createBot(token);

process.once("SIGINT", () => bot.stop());
process.once("SIGTERM", () => bot.stop());

await bot.start({
  onStart: (me) => {
    console.log(`Бот @${me.username} запущен. Остановить: Ctrl+C`);
    bot.api
      .setMyCommands(commands)
      .catch((error) => console.warn("Меню команд не обновлено:", error.message));
  },
});
