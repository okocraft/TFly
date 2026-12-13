import { scenario } from "@okocraft/paper-e2e";
import { ask, console, flightBot, setTime } from "./support.ts";

/** The seconds the console sets one after the other. */
const SECONDS = [1, 60, 3600, 3661, 7200, 100_000] as const;

export default scenario({
  id: "BT-001",
  title: "Remaining time is shown for oneself and others, in the right words",
  bots: [flightBot("Alice"), flightBot("Bob"), flightBot("Cleo"), flightBot("Olga")],
  async run(env, t) {
    const [alice, bob, olga] = [env.bot("Alice"), env.bot("Bob"), env.bot("Olga")];
    await env.permission("Olga", "tfly.command.remaining.other", "true");

    await t.step("Alice has no time and asks for it", async () => {
      const answer = await ask(env, alice, "/tfly remaining");
      t.check({
        key: "none",
        title: "A player without time is told so",
        observed: { answer },
        expect: {
          "Alice is told she has no remaining time":
            answer[0] === "You have no remaining time for flight mode.",
        },
      });
    });

    const shown: Record<string, string> = {};
    await t.step("Alice asks after the console set several times", async () => {
      for (const seconds of SECONDS) {
        await setTime(env, "Alice", seconds);
        shown[String(seconds)] = (await ask(env, alice, "/tfly remaining"))[0] ?? "";
      }
      t.check({
        key: "format",
        title: "The time is written with hours, minutes and seconds, singular for one",
        observed: { shown },
        expect: {
          "1 second is shown as 1 second": shown["1"] === "You have 1 second left.",
          "60 seconds are shown as 1 minute": shown["60"] === "You have 1 minute left.",
          "3600 seconds are shown as 1 hour": shown["3600"] === "You have 1 hour left.",
          "3661 seconds are shown as 1 hour 1 minute 1 second":
            shown["3661"] === "You have 1 hour 1 minute 1 second left.",
          "7200 seconds are shown as 2 hours": shown["7200"] === "You have 2 hours left.",
          "100000 seconds are shown as 27 hours 46 minutes 40 seconds":
            shown["100000"] === "You have 27 hours 46 minutes 40 seconds left.",
        },
      });
    });

    await t.step("Alice asks with her own name in another case", async () => {
      const answer = await ask(env, alice, "/tfly remaining aLiCe");
      t.check({
        key: "own-name",
        title: "Naming oneself needs no permission for other players and answers as for oneself",
        observed: { answer },
        expect: {
          "Alice sees her own time": answer[0] === "You have 27 hours 46 minutes 40 seconds left.",
        },
      });
    });

    await t.step("Alice asks for Bob and for a player that does not exist", async () => {
      const bobAnswer = await ask(env, alice, "/tfly remaining Bob");
      const nobodyAnswer = await ask(env, alice, "/tfly remaining Nobody");
      t.check({
        key: "other-denied",
        title:
          "Asking for another player needs tfly.command.remaining.other, before the player is looked up",
        observed: { bobAnswer, nobodyAnswer },
        expect: {
          "Alice is refused for Bob":
            bobAnswer[0] === "You don't have the permission: tfly.command.remaining.other",
          "Alice is refused for Nobody too":
            nobodyAnswer[0] === "You don't have the permission: tfly.command.remaining.other",
        },
      });
    });

    await t.step("Olga asks for Bob, Cleo and Nobody", async () => {
      await setTime(env, "Bob", 90);
      const online = await ask(env, olga, "/tfly remaining Bob");
      const empty = await ask(env, olga, "/tfly remaining Cleo");
      const nobody = await ask(env, olga, "/tfly remaining Nobody");
      await bob.quit();
      const offline = await ask(env, olga, "/tfly remaining Bob");
      t.check({
        key: "other",
        title: "With the permission, the time of other players is shown, online or not",
        observed: { online, empty, nobody, offline },
        expect: {
          "Bob's time while he is online": online[0] === "Bob has 1 minute 30 seconds left.",
          "Cleo is told to have none": empty[0] === "Cleo has no remaining time for flight mode.",
          "an unknown player is not found":
            nobody[0] === "The player named Nobody cannot be found.",
          "Bob's time after he left": offline[0] === "Bob has 1 minute 30 seconds left.",
        },
      });
    });

    await t.step("The console asks", async () => {
      const lines = await console(env, "tfly remaining Alice");
      t.check({
        key: "console",
        title: "The console sees another player's time",
        observed: { lines },
        expect: {
          "Alice's time is shown": lines.some(
            (l) => l === "Alice has 27 hours 46 minutes 40 seconds left.",
          ),
        },
      });
    });
  },
});
