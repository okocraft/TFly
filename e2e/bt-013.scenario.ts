import { scenario } from "@okocraft/paper-e2e";
import { console, flightBot, setTime } from "./support.ts";

export default scenario({
  id: "BT-013",
  title: "PlaceholderAPI shows the remaining time in the player's language",
  bots: [
    flightBot("Alice"),
    flightBot("Jun", { locale: "ja_JP" }),
    flightBot("Cleo"),
    flightBot("Bob"),
  ],
  async run(env, t) {
    const bob = env.bot("Bob");
    await setTime(env, "Alice", 3661);
    await setTime(env, "Jun", 3661);
    await setTime(env, "Bob", 90);
    const parse = (name: string) => console(env, `papi parse ${name} %tfly_remaining%`);

    await t.step("The console parses the placeholder for online players", async () => {
      const answers = {
        alice: await parse("Alice"),
        jun: await parse("Jun"),
        cleo: await parse("Cleo"),
      };
      await setTime(env, "Alice", 59);
      const changed = await parse("Alice");
      t.check({
        key: "online",
        title:
          "The placeholder gives the time, in the player's language, None without time, and follows changes",
        observed: { ...answers, changed },
        expect: {
          "Alice (English)": answers.alice[0] === "1 hour 1 minute 1 second",
          "Jun (Japanese)": answers.jun[0] === "1時間 1分 1秒",
          "Cleo has none": answers.cleo[0] === "None",
          "a changed time is shown": changed[0] === "59 seconds",
        },
      });
    });

    await t.step("Bob leaves and the console parses the placeholder for him", async () => {
      const online = await parse("Bob");
      await bob.quit();
      const offline = await parse("Bob");
      t.check({
        key: "offline",
        title: "For a player who is offline the placeholder is empty",
        observed: { online, offline },
        expect: {
          "Bob's time was shown while he was online (control)": online[0] === "1 minute 30 seconds",
          "the console printed one empty answer": offline.length === 1 && offline[0] === "",
        },
      });
    });
  },
});
