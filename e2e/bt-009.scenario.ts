import { scenario } from "@okocraft/paper-e2e";
import {
  COUNTDOWN_WINDOW_MS,
  FLIGHT_CHANGE_TIMEOUT_MS,
  ask,
  chat,
  flightBot,
  secondsLeft,
  serverFlight,
  setTime,
  waitServerFlying,
} from "./support.ts";

/** The time given to Alice and Bob: below a minute, so that it is shown in seconds only. */
const START_SECONDS = 50;

/** The seconds Cleo flies before the time runs out. */
const SHORT_SECONDS = 2;

/** How long Alice stays away; a join of a bot takes a few seconds, during which her flight counts down, so the stay is longer. */
const OFFLINE_SECONDS = 12;
const OFFLINE_MS = OFFLINE_SECONDS * 1_000;

/** Bob and the others keep their time, give or take the second of a read. */
const READ_TOLERANCE_SECONDS = 2;

export default scenario({
  id: "BT-009",
  title: "A player who left while flying flies again on return; one who paused or ran out does not",
  bots: [flightBot("Alice"), flightBot("Bob"), flightBot("Cleo"), flightBot("Dave")],
  async run(env, t) {
    const [alice, bob, cleo, dave] = ["Alice", "Bob", "Cleo", "Dave"].map((n) => env.bot(n)) as [
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
    ];
    await setTime(env, "Alice", START_SECONDS);
    await setTime(env, "Bob", START_SECONDS);
    await setTime(env, "Cleo", SHORT_SECONDS);
    await setTime(env, "Dave", START_SECONDS);

    let before: number | null = null;
    await t.step(
      "Alice flies, Bob pauses, Cleo runs out of time, Dave never starts; all leave",
      async () => {
        await ask(env, alice, "/tfly resume");
        await waitServerFlying(env, "Alice", true);
        await ask(env, bob, "/tfly resume");
        await ask(env, bob, "/tfly pause");
        await ask(env, cleo, "/tfly resume");
        await env.waitUntil(
          () => cleo.messages.some((m) => m.text === "Flight mode stopped."),
          FLIGHT_CHANGE_TIMEOUT_MS,
        );
        await setTime(env, "Cleo", START_SECONDS);
        before = await secondsLeft(env, "Alice");
        for (const bot of [alice, bob, cleo, dave]) {
          await bot.quit();
        }
        await t.pause(
          OFFLINE_MS,
          "the countdown, if it ran offline, would take that many seconds off",
        );
      },
    );

    await t.step("They come back", async () => {
      await env.join(flightBot("Alice"));
      const back = env.bot("Alice");
      const flying = await waitServerFlying(env, "Alice", true);
      const after = await secondsLeft(env, "Alice");
      await env.join(flightBot("Bob"), flightBot("Cleo"), flightBot("Dave"));
      t.check({
        key: "resumes",
        title: "A player who left while flying flies again on return, with the time she had",
        observed: {
          flying,
          told: chat(back),
          before,
          after,
          server: await serverFlight(env, "Alice"),
        },
        expect: {
          "Alice flies on the server": flying,
          "Alice is told the flight started": chat(back).includes("Flight mode started."),
          "less time was lost than the seconds she was away":
            before !== null && after !== null && before - after < OFFLINE_SECONDS,
        },
      });
      await t.checkAbsent({
        key: "stays-off",
        title: "Players who paused, ran out of time or never started do not fly on return",
        control: "resumes",
        window: {
          ms: COUNTDOWN_WINDOW_MS,
          reason:
            "Alice's automatic start (control) is a task of the entity scheduler right after the join; the others would be started by the same task",
        },
        observe: async () => ({
          bob: await serverFlight(env, "Bob"),
          cleo: await serverFlight(env, "Cleo"),
          dave: await serverFlight(env, "Dave"),
          told: [chat(env.bot("Bob")), chat(env.bot("Cleo")), chat(env.bot("Dave"))]
            .flat()
            .filter((m) => m.startsWith("Flight mode")),
          times: [
            await secondsLeft(env, "Bob"),
            await secondsLeft(env, "Cleo"),
            await secondsLeft(env, "Dave"),
          ],
        }),
        expect: (o) => ({
          "none of them can fly": [o.bob, o.cleo, o.dave].every((s) => !s.mayfly && !s.flying),
          "none is told a flight started": o.told.length === 0,
          "their time is untouched": o.times.every(
            (n) => n !== null && n >= START_SECONDS - READ_TOLERANCE_SECONDS,
          ),
        }),
      });
    });
  },
});
