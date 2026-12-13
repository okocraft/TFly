import { scenario } from "@okocraft/paper-e2e";
import { ask, flightBot, makeAdmin } from "./support.ts";

/** `Long.MAX_VALUE`, which the plugin parses as a valid number. */
const LONG_MAX = "9223372036854775807";

/** The end of the invalid-number message; the beginning, which should name the argument, is BT-021. */
const NOT_A_NUMBER = " is not valid number.";

export default scenario({
  id: "BT-002",
  title: "add and set change the time and reject bad input",
  bots: [flightBot("Alice"), flightBot("Bob"), flightBot("Carol"), flightBot("Olga")],
  async run(env, t) {
    const [alice, bob, carol, olga] = [
      env.bot("Alice"),
      env.bot("Bob"),
      env.bot("Carol"),
      env.bot("Olga"),
    ];
    await makeAdmin(env, "Olga");
    const time = async () => (await ask(env, alice, "/tfly remaining"))[0];

    await t.step("Olga adds time to Alice", async () => {
      const added = await ask(env, olga, "/tfly add Alice 90");
      const lower = await ask(env, olga, "/tfly add alice 10");
      const negative = await ask(env, olga, "/tfly add Alice -5");
      t.check({
        key: "add",
        title: "add adds seconds, accepts any case of the name, and treats a negative number as 0",
        observed: { added, lower, negative, now: await time() },
        expect: {
          "90 seconds are added":
            added[0] === "90 second(s) added to Alice (Now: 1 minute 30 seconds).",
          "the lower-case name works and is echoed as typed":
            lower[0] === "10 second(s) added to alice (Now: 1 minute 40 seconds).",
          "a negative number adds nothing":
            negative[0] === "0 second(s) added to Alice (Now: 1 minute 40 seconds).",
          "Alice has 1 minute 40 seconds": (await time()) === "You have 1 minute 40 seconds left.",
        },
      });
    });

    await t.step("Olga sets Alice's time", async () => {
      const set = await ask(env, olga, "/tfly set Alice 30");
      const afterSet = await time();
      const negative = await ask(env, olga, "/tfly set Alice -7");
      const afterNegative = await time();
      t.check({
        key: "set",
        title: "set replaces the time, and a negative number leaves none",
        observed: { set, afterSet, negative, afterNegative },
        expect: {
          "the time is replaced": set[0] === "Set Alice's flight time to 30 seconds.",
          "Alice has 30 seconds": afterSet === "You have 30 seconds left.",
          "a negative number sets None": negative[0] === "Set Alice's flight time to None.",
          "Alice has no time": afterNegative === "You have no remaining time for flight mode.",
        },
      });
    });

    await t.step("Olga sends bad input", async () => {
      await ask(env, olga, "/tfly set Alice 40");
      const text = await ask(env, olga, "/tfly add Alice abc");
      const decimal = await ask(env, olga, "/tfly add Alice 1.5");
      const numberFirst = await ask(env, olga, "/tfly add Nobody abc");
      const unknown = await ask(env, olga, "/tfly add Nobody 5");
      const missingAdd = await ask(env, olga, "/tfly add Alice");
      const missingSet = await ask(env, olga, "/tfly set Alice");
      t.check({
        key: "invalid",
        title: "Bad numbers, unknown players and missing arguments are answered and change nothing",
        observed: {
          text,
          decimal,
          numberFirst,
          unknown,
          missingAdd,
          missingSet,
          now: await time(),
        },
        expect: {
          "a word is not a number": text[0]?.endsWith(NOT_A_NUMBER) === true,
          "a decimal is not a number": decimal[0]?.endsWith(NOT_A_NUMBER) === true,
          "the number is checked before the player":
            numberFirst[0]?.endsWith(NOT_A_NUMBER) === true,
          "an unknown player is not found":
            unknown[0] === "The player named Nobody cannot be found.",
          "add without a number shows its help":
            missingAdd[0]?.startsWith("/tfly add <player> <seconds>: ") === true,
          "set without a number shows its help":
            missingSet[0]?.startsWith("/tfly set <player> <seconds>: ") === true,
          "Alice's time is still 40 seconds": (await time()) === "You have 40 seconds left.",
        },
      });
    });

    await t.step("Olga adds time to Bob who has left, and a huge number to Alice", async () => {
      await bob.quit();
      const offline = await ask(env, olga, "/tfly add Bob 20");
      await ask(env, olga, "/tfly set Alice 100");
      const huge = await ask(env, olga, `/tfly add Alice ${LONG_MAX}`);
      const afterHuge = await time();
      t.check({
        key: "offline-and-huge",
        title:
          "An offline player can be given time, and a huge addition saturates instead of going negative",
        observed: { offline, huge, afterHuge },
        expect: {
          "Bob who is offline gets 20 seconds":
            offline[0] === "20 second(s) added to Bob (Now: 20 seconds).",
          "the sum stays at the largest number":
            huge[0]?.includes("(Now: 2562047788015215 hours 30 minutes 7 seconds)") === true,
          "Alice still has time left":
            afterHuge?.startsWith("You have 2562047788015215 hours") === true,
        },
      });
    });

    await t.step("Carol, without the permission, tries add", async () => {
      const denied = await ask(env, carol, "/tfly add Carol 100");
      const after = await ask(env, carol, "/tfly remaining");
      t.check({
        key: "denied",
        title: "A player without tfly.command.add cannot give herself time",
        observed: { denied, after },
        expect: {
          "Carol is refused with the node":
            denied[0] === "You don't have the permission: tfly.command.add",
          "Carol still has no time": after[0] === "You have no remaining time for flight mode.",
        },
      });
    });
  },
});
