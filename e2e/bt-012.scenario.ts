import { scenario } from "@okocraft/paper-e2e";
import { ask, console, flightBot, readPluginFile, setTime, writePluginFile } from "./support.ts";

const SECONDS = 3661;

export default scenario({
  id: "BT-012",
  title:
    "Messages follow the client language, and a language file missing a key is repaired on reload",
  bots: [
    flightBot("Alice"),
    flightBot("Jun", { locale: "ja_JP" }),
    flightBot("Frank", { locale: "fr_FR" }),
  ],
  async run(env, t) {
    const [alice, jun, frank] = [env.bot("Alice"), env.bot("Jun"), env.bot("Frank")];
    for (const name of ["Alice", "Jun", "Frank"]) {
      await setTime(env, name, SECONDS);
    }

    await t.step("Alice, Jun and Frank ask for their time and Jun for help", async () => {
      const answers = {
        alice: await ask(env, alice, "/tfly remaining"),
        jun: await ask(env, jun, "/tfly remaining"),
        frank: await ask(env, frank, "/tfly remaining"),
        junHelp: await ask(env, jun, "/tfly help"),
      };
      t.check({
        key: "locale",
        title: "A Japanese client gets Japanese; English and an unsupported language get English",
        observed: {
          alice: answers.alice,
          jun: answers.jun,
          frank: answers.frank,
          junHelp: answers.junHelp,
        },
        expect: {
          "Alice (en_US) reads English":
            answers.alice[0] === "You have 1 hour 1 minute 1 second left.",
          "Jun (ja_JP) reads Japanese, with Japanese time units":
            answers.jun[0] === "残り 1時間 1分 1秒 あります。",
          "Frank (fr_FR) falls back to English":
            answers.frank[0] === "You have 1 hour 1 minute 1 second left.",
          "Jun's help is Japanese":
            answers.junHelp[0]?.includes("/tfly help: ヘルプを表示") === true,
        },
      });
    });

    await t.step(
      "The administrator deletes a message from the English file and reloads",
      async () => {
        const file = "languages/en.properties";
        writePluginFile(
          env,
          file,
          readPluginFile(env, file)
            .split("\n")
            .filter((line) => !line.startsWith("no-permission="))
            .join("\n"),
        );
        const reloaded = await console(env, "tfly reload");
        const denied = await ask(env, alice, "/tfly add Alice 5");
        const restored = readPluginFile(env, file)
          .split("\n")
          .filter((l) => l.startsWith("no-permission="));
        t.check({
          key: "missing-key",
          title:
            "A message deleted from a language file is written back with its default text and still works",
          observed: { reloaded, denied, restored },
          expect: {
            "the reload is reported": reloaded.includes(
              "config.yml and languages have been reloaded!",
            ),
            "the message is shown": denied[0] === "You don't have the permission: tfly.command.add",
            "the key is back in the file with its default text":
              restored.join("|") ===
              "no-permission=<gray>You don't have the permission\\: <aqua><permission>",
          },
        });
      },
    );
  },
});
