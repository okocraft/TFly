import { scenario } from "@okocraft/paper-e2e";
import {
  COUNTDOWN_WINDOW_MS,
  FLIGHT_CHANGE_TIMEOUT_MS,
  ask,
  chat,
  console,
  flightBot,
  secondsLeft,
  serverFlight,
  setTime,
  waitServerFlying,
} from "./support.ts";

/** The time given to every flyer: below a minute, so that it is shown in seconds only. */
const START_SECONDS = 50;

const FLYERS = ["Alice", "Bob", "Cleo", "Dave"] as const;

export default scenario({
  id: "BT-007",
  title:
    "Changing the game mode, dying and losing the ability to fly end the TFly flight and keep the time",
  bots: [
    flightBot("Alice"),
    flightBot("Bob"),
    flightBot("Cleo", { autoRespawn: true }),
    flightBot("Dave"),
  ],
  async run(env, t) {
    const [alice, bob, cleo, dave] = FLYERS.map((name) => env.bot(name)) as [
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
    ];
    const stoppedFor = (bot: typeof alice) =>
      env.waitUntil(
        () => bot.messages.some((m) => m.text === "Flight mode stopped."),
        FLIGHT_CHANGE_TIMEOUT_MS,
      );

    await t.step("Everyone starts to fly", async () => {
      for (const name of FLYERS) {
        await setTime(env, name, START_SECONDS);
        await console(env, `tfly resume ${name}`);
        await waitServerFlying(env, name, true);
      }
      const decreased = await env.waitUntil(
        async () => ((await secondsLeft(env, "Cleo")) ?? START_SECONDS) < START_SECONDS,
        FLIGHT_CHANGE_TIMEOUT_MS,
      );
      t.check({
        key: "running",
        title: "All four fly by TFly and the time runs down",
        observed: {
          servers: await Promise.all(FLYERS.map((n) => serverFlight(env, n))),
          decreased,
        },
        expect: {
          "all four are flying on the server": (
            await Promise.all(FLYERS.map((n) => serverFlight(env, n)))
          ).every((s) => s.flying),
          "Cleo's time runs down": decreased,
        },
      });
    });

    await t.step("Alice goes to creative mode", async () => {
      alice.clear();
      await console(env, "minecraft:gamemode creative Alice");
      const stopped = await stoppedFor(alice);
      const atStop = await secondsLeft(env, "Alice");
      const server = await serverFlight(env, "Alice");
      const checked = await console(env, "tfly check Alice");
      t.check({
        key: "creative",
        title:
          "Going creative stops the TFly flight, announces it and leaves the creative flight alone",
        observed: {
          stopped,
          chat: chat(alice),
          server,
          checked: checked.filter((l) => l.startsWith("Alice")),
          atStop,
        },
        expect: {
          "Alice is told the flight stopped": stopped,
          "creative flight is not taken away": server.mayfly,
          "check no longer reports a TFly flight": !checked.some((l) =>
            l.startsWith("Alice is flying by TFly."),
          ),
          "time is left": atStop !== null && atStop > 0,
        },
      });
      await t.checkAbsent({
        key: "creative-time-kept",
        title: "Alice's time does not run down while she is in creative mode",
        control: "running",
        window: {
          ms: COUNTDOWN_WINDOW_MS,
          reason:
            "the countdown would take a second off every second; Cleo's time running down is the control",
        },
        observe: async () => ({ atStop, later: await secondsLeft(env, "Alice") }),
        expect: (o) => ({
          "the time is the same as when the flight stopped": o.later === o.atStop,
        }),
      });
    });

    await t.step("Bob goes to adventure mode", async () => {
      bob.clear();
      await console(env, "minecraft:gamemode adventure Bob");
      const stopped = await stoppedFor(bob);
      const server = await serverFlight(env, "Bob");
      await console(env, "minecraft:gamemode survival Bob");
      const again = await ask(env, bob, "/tfly resume");
      t.check({
        key: "adventure",
        title:
          "Losing the ability to fly by a game mode change ends the flight; the time can be used again",
        observed: { stopped, server, again },
        expect: {
          "Bob is told the flight stopped": stopped,
          "Bob cannot fly on the server": !server.mayfly && !server.flying,
          "back in survival, resume starts the flight": again[0] === "Flight mode started.",
        },
      });
    });

    await t.step("Cleo dies and respawns", async () => {
      cleo.clear();
      await console(env, "minecraft:kill Cleo");
      const died = await env.waitUntil(() => cleo.died, FLIGHT_CHANGE_TIMEOUT_MS);
      const stopped = await stoppedFor(cleo);
      const server = await serverFlight(env, "Cleo");
      const left = await secondsLeft(env, "Cleo");
      const again = await ask(env, cleo, "/tfly resume");
      t.check({
        key: "death",
        title:
          "After dying and respawning the flight is over, the time is kept and can be used again",
        observed: { died, stopped, server, left, again },
        expect: {
          "Cleo died": died,
          "Cleo is told the flight stopped": stopped,
          "Cleo cannot fly on the server": !server.mayfly && !server.flying,
          "she still has time": left !== null && left > 0,
          "resume starts the flight": again[0] === "Flight mode started.",
        },
      });
    });

    await t.step("Dave goes to spectator mode", async () => {
      dave.clear();
      await console(env, "minecraft:gamemode spectator Dave");
      const stopped = await stoppedFor(dave);
      const checked = await console(env, "tfly check Dave");
      t.check({
        key: "spectator",
        title: "Going to spectator mode stops the TFly flight",
        observed: { stopped, checked: checked.filter((l) => l.startsWith("Dave")) },
        expect: {
          "Dave is told the flight stopped": stopped,
          "check no longer reports a TFly flight": !checked.some((l) =>
            l.startsWith("Dave is flying by TFly."),
          ),
        },
      });
    });
  },
});
