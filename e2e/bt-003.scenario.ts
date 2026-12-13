import { scenario } from "@okocraft/paper-e2e";
import {
  COUNTDOWN_WINDOW_MS,
  actionBars,
  ask,
  barSeconds,
  chat,
  clientFlight,
  console,
  flightBot,
  serverFlight,
  setTime,
  waitServerFlying,
} from "./support.ts";

/** The seconds of flight: the countdown announces 5 to 1 and the flight ends after 6 ticks. */
const FLIGHT_SECONDS = 6;

/** The countdown starts one second after the start and ends after FLIGHT_SECONDS ticks; with margin for the entity scheduler. */
const FLIGHT_END_TIMEOUT_MS = (FLIGHT_SECONDS + 4) * 1_000;

const EVENTS = ["TFlyStartedEvent", "TFlyProgressEvent", "TFlyStoppedEvent"] as const;

export default scenario({
  id: "BT-003",
  title: "Flight starts, counts down with notifications, and ends when the time is used up",
  bots: [flightBot("Alice")],
  files: {
    "plugins/TFly/config.yml": [
      "notification:",
      "  enable-action-bar: true",
      "  time-to-notify: [3, 2]",
      "enabled-worlds:",
      "  - world",
      "",
    ].join("\n"),
  },
  async run(env, t) {
    const alice = env.bot("Alice");
    for (const name of EVENTS) {
      await env.helper(`e2elisten net.okocraft.tfly.event.${name}`);
    }
    await setTime(env, "Alice", FLIGHT_SECONDS);
    const mark = env.server.mark();
    let checkLine: string[] = [];

    await t.step("Alice resumes", async () => {
      const answer = await ask(env, alice, "/tfly resume");
      const flying = await waitServerFlying(env, "Alice", true);
      checkLine = await console(env, "tfly check Alice");
      t.check({
        key: "started",
        title: "Resuming starts the flight on the server and tells the client and the player",
        observed: {
          answer,
          flying,
          server: await serverFlight(env, "Alice"),
          client: clientFlight(alice),
          checkLine: checkLine.filter((l) => l.startsWith("Alice")),
          startedEvents: env.events(mark, "TFlyStartedEvent").length,
        },
        expect: {
          "Alice is told the flight started": answer[0] === "Flight mode started.",
          "the server lets her fly and she is flying":
            flying && (await serverFlight(env, "Alice")).mayfly,
          "her client was told she may fly and is flying":
            clientFlight(alice)?.mayfly === true && clientFlight(alice)?.flying === true,
          "check reports a TFly flight with time left": checkLine.some((l) =>
            /^Alice is flying by TFly\. \(Remaining: \d+ seconds?\)\.$/.test(l),
          ),
          "one start event was fired": env.events(mark, "TFlyStartedEvent").length === 1,
        },
      });
    });

    let stopped = false;
    await t.step("Alice flies until the time is used up", async () => {
      stopped = await env.waitUntil(
        () => alice.messages.some((m) => m.text === "Flight mode stopped."),
        FLIGHT_END_TIMEOUT_MS,
      );
      const bars = barSeconds(actionBars(alice));
      const notices = chat(alice).filter((m) => m.endsWith("remaining."));
      t.check({
        key: "countdown",
        title: "The action bar shows the time left every second and chat announces 3 and 2 seconds",
        observed: {
          stopped,
          bars,
          notices,
          progressEvents: env.events(mark, "TFlyProgressEvent").length,
        },
        expect: {
          "the flight ended and Alice was told so": stopped,
          "the action bar counted down from 5 to 1 second, one second at a time":
            bars.join(",") === "5,4,3,2,1",
          "chat announced 3 seconds and then 2 seconds, and no other value":
            notices.join("|") ===
            "Your flight mode has 3 seconds remaining.|Your flight mode has 2 seconds remaining.",
          "a progress event was fired for each second":
            env.events(mark, "TFlyProgressEvent").length === FLIGHT_SECONDS - 1,
        },
      });
    });

    await t.step("The time is used up", async () => {
      const barsAtStop = actionBars(alice).length;
      const [server, client] = [await serverFlight(env, "Alice"), clientFlight(alice)];
      const order = env.events(mark).map((e) => e.name);
      t.check({
        key: "ended",
        title: "When the time is used up the flight is off on the server and the client",
        observed: { server, client, events: order },
        expect: {
          "the server no longer lets her fly": !server.mayfly && !server.flying,
          "her client was told she may not fly":
            client?.mayfly === false && client.flying === false,
          "the events were start, five progress events and stop, in that order":
            order.join(",") ===
            [
              "TFlyStartedEvent",
              ...Array(FLIGHT_SECONDS - 1).fill("TFlyProgressEvent"),
              "TFlyStoppedEvent",
            ].join(","),
        },
      });
      await t.checkAbsent({
        key: "bar-stopped",
        title: "No action bar arrives after the flight ended",
        control: "countdown",
        window: {
          ms: COUNTDOWN_WINDOW_MS,
          reason:
            "the countdown would send a bar every second; two and a half seconds show at least two",
        },
        observe: () => ({ barsAtStop, bars: actionBars(alice).length }),
        expect: (o) => ({ "no further action bar": o.bars === o.barsAtStop }),
      });
    });

    await t.step("Alice resumes without time", async () => {
      const remaining = await ask(env, alice, "/tfly remaining");
      const answer = await ask(env, alice, "/tfly resume");
      t.check({
        key: "no-time",
        title: "No time is left, and resuming without time is refused and the flight stays off",
        observed: { remaining, answer, server: await serverFlight(env, "Alice") },
        expect: {
          "no time is left": remaining[0] === "You have no remaining time for flight mode.",
          "Alice is told she has no time":
            answer[0] === "You don't have remaining time for flight mode.",
          "she still cannot fly": !(await serverFlight(env, "Alice")).mayfly,
        },
      });
    });
  },
});
