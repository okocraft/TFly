import { scenario } from "@okocraft/paper-e2e";
import {
  console,
  flightBot,
  secondsLeft,
  serverFlight,
  setTime,
  waitServerFlying,
  FLIGHT_CHANGE_TIMEOUT_MS,
} from "./support.ts";

/** The time given to every player: it does not run out during the scenario. */
const START_SECONDS = 1_000;

export default scenario({
  id: "BT-020",
  title:
    "A flight that ended by a game mode change, a death or a pause is not resumed by leaving and returning",
  skip: "Owner: a player whose flight ended by switching to adventure mode or by dying flies again after leaving and returning (stoppedOnQuit stays false on that path), while one whose flight ended by pause, time-out, creative mode or a world change does not. Which is intended?",
  bots: [
    flightBot("Alice"),
    flightBot("Bob", { autoRespawn: true }),
    flightBot("Cleo"),
    flightBot("Dave"),
  ],
  async run(env, t) {
    const [alice, bob, cleo, dave] = ["Alice", "Bob", "Cleo", "Dave"].map((n) => env.bot(n)) as [
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
    ];
    const stopped = (bot: typeof alice) =>
      env.waitUntil(
        () => bot.messages.some((m) => m.text === "Flight mode stopped."),
        FLIGHT_CHANGE_TIMEOUT_MS,
      );
    for (const name of ["Alice", "Bob", "Cleo", "Dave"]) {
      await setTime(env, name, START_SECONDS);
      await console(env, `tfly resume ${name}`);
      await waitServerFlying(env, name, true);
    }

    await t.step(
      "Alice goes to adventure mode, Bob dies, Cleo pauses, Dave keeps flying; all leave",
      async () => {
        await console(env, "minecraft:gamemode adventure Alice");
        const a = await stopped(alice);
        await console(env, "minecraft:gamemode survival Alice");
        await console(env, "minecraft:kill Bob");
        const b = await stopped(bob);
        await console(env, "tfly pause Cleo");
        const c = await stopped(cleo);
        t.check({
          key: "ended",
          title: "The three flights ended",
          observed: { a, b, c },
          expect: { "Alice, Bob and Cleo were told the flight stopped": a && b && c },
        });
        for (const bot of [alice, bob, cleo, dave]) {
          await bot.quit();
        }
      },
    );

    await t.step("They return", async () => {
      await env.join(flightBot("Dave"), flightBot("Alice"), flightBot("Bob"), flightBot("Cleo"));
      const daveFlies = await waitServerFlying(env, "Dave", true);
      const states = {
        alice: await serverFlight(env, "Alice"),
        bob: await serverFlight(env, "Bob"),
        cleo: await serverFlight(env, "Cleo"),
      };
      t.check({
        key: "returned",
        title:
          "Dave, who left while flying, flies again; the others whose flights had ended do not",
        observed: { daveFlies, ...states, left: await secondsLeft(env, "Alice") },
        expect: {
          "Dave flies again (control)": daveFlies,
          "Alice (adventure mode) does not fly": !states.alice.mayfly,
          "Bob (died) does not fly": !states.bob.mayfly,
          "Cleo (paused) does not fly": !states.cleo.mayfly,
        },
      });
    });
  },
});
