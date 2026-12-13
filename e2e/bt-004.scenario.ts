import { scenario } from "@okocraft/paper-e2e";
import {
  COUNTDOWN_WINDOW_MS,
  FLIGHT_CHANGE_TIMEOUT_MS,
  ask,
  clientFlight,
  flightBot,
  secondsLeft,
  serverFlight,
  setTime,
  waitServerFlying,
} from "./support.ts";

/** The time given to Alice: below a minute, so that it is shown in seconds only. */
const START_SECONDS = 50;

export default scenario({
  id: "BT-004",
  title: "pause, resume and toggle start and stop the flight and keep the time",
  bots: [flightBot("Alice")],
  async run(env, t) {
    const alice = env.bot("Alice");
    await setTime(env, "Alice", START_SECONDS);

    await t.step("Alice pauses while no flight runs", async () => {
      const answer = await ask(env, alice, "/tfly pause");
      t.check({
        key: "pause-stopped",
        title: "Pausing when nothing runs is answered",
        observed: { answer },
        expect: {
          "Alice is told the flight is already stopped":
            answer[0] === "Flight mode is already stopped.",
        },
      });
    });

    await t.step("Alice resumes, twice", async () => {
      const first = await ask(env, alice, "/tfly resume");
      const server = await serverFlight(env, "Alice");
      const client = clientFlight(alice);
      const decreased = await env.waitUntil(
        async () => ((await secondsLeft(env, "Alice")) ?? START_SECONDS) < START_SECONDS,
        FLIGHT_CHANGE_TIMEOUT_MS,
      );
      const second = await ask(env, alice, "/tfly resume");
      t.check({
        key: "resume",
        title: "Resuming starts the flight and the time counts down; resuming again is refused",
        observed: {
          first,
          server,
          client,
          decreased,
          second,
          after: await serverFlight(env, "Alice"),
        },
        expect: {
          "Alice is told the flight started": first[0] === "Flight mode started.",
          "the server and the client show her flying":
            server.mayfly && server.flying && client?.mayfly === true && client.flying === true,
          "the time left decreases while she flies": decreased,
          "Alice is told the flight is already running":
            second[0] === "Flight mode is already running.",
          "she is still flying": (await serverFlight(env, "Alice")).flying,
        },
      });
    });

    let atPause: number | null = null;
    await t.step("Alice pauses", async () => {
      const answer = await ask(env, alice, "/tfly pause");
      const [server, client] = [await serverFlight(env, "Alice"), clientFlight(alice)];
      atPause = await secondsLeft(env, "Alice");
      t.check({
        key: "pause",
        title: "Pausing stops the flight on the server and the client",
        observed: { answer, server, client, atPause },
        expect: {
          "Alice is told the flight stopped": answer[0] === "Flight mode stopped.",
          "the server no longer lets her fly": !server.mayfly && !server.flying,
          "her client was told she may not fly":
            client?.mayfly === false && client.flying === false,
          "time is left": atPause !== null && atPause > 0,
        },
      });
      await t.checkAbsent({
        key: "time-kept",
        title: "The paused time does not run down",
        control: "resume",
        window: {
          ms: COUNTDOWN_WINDOW_MS,
          reason:
            "the countdown takes a second off every second; two and a half seconds would show at least two",
        },
        observe: async () => ({ atPause, later: await secondsLeft(env, "Alice") }),
        expect: (o) => ({ "the time is the same as at the pause": o.later === o.atPause }),
      });
    });

    await t.step("Alice toggles twice", async () => {
      const on = await ask(env, alice, "/tfly toggle");
      const flyingOn = await waitServerFlying(env, "Alice", true);
      const off = await ask(env, alice, "/tfly toggle");
      const flyingOff = await waitServerFlying(env, "Alice", false);
      t.check({
        key: "toggle",
        title: "toggle starts a stopped flight and stops a running one",
        observed: { on, flyingOn, off, flyingOff },
        expect: {
          "the first toggle starts the flight": on[0] === "Flight mode started." && flyingOn,
          "the second toggle stops it": off[0] === "Flight mode stopped." && flyingOff,
        },
      });
    });
  },
});
