import { scenario } from "@okocraft/paper-e2e";
import {
  ask,
  chat,
  clientStartsFlying,
  console,
  flightBot,
  makeAdmin,
  serverFlight,
  setTime,
  waitServerFlying,
} from "./support.ts";

/** The time given to Alice: below a minute, so that it is shown in seconds only. */
const ALICE_SECONDS = 50;

/** How long the server may take to show Cleo flying after her client sent it. */
const CLIENT_FLIGHT_TIMEOUT_MS = 5_000;

export default scenario({
  id: "BT-006",
  title: "An administrator controls and checks another player's flight",
  bots: [
    flightBot("Olga"),
    flightBot("Alice"),
    flightBot("Bob"),
    flightBot("Cleo"),
    flightBot("Dave"),
  ],
  async run(env, t) {
    const [olga, alice, bob, cleo] = [
      env.bot("Olga"),
      env.bot("Alice"),
      env.bot("Bob"),
      env.bot("Cleo"),
    ];
    await makeAdmin(env, "Olga");
    await setTime(env, "Alice", ALICE_SECONDS);

    await t.step("Olga resumes Alice's flight, twice", async () => {
      await env.act(() => olga.chat("/tfly resume Alice"), {
        until: () => alice.messages.length > 0,
      });
      const toAlice = chat(alice);
      const flying = await waitServerFlying(env, "Alice", true);
      const again = await ask(env, olga, "/tfly resume Alice");
      t.check({
        key: "resume-other",
        title:
          "An administrator starts another player's flight; Alice is told, and a second resume names her",
        observed: { toAlice, flying, again },
        expect: {
          "Alice is told the flight started": toAlice[0] === "Flight mode started.",
          "Alice is flying on the server": flying,
          "Olga is told Alice's flight is already running":
            again[0] === "Alice's flight mode is already running.",
        },
      });
    });

    await t.step("Olga checks Alice, Bob, Cleo and a missing player", async () => {
      const running = await ask(env, olga, "/tfly check Alice");
      const idle = await ask(env, olga, "/tfly check Bob");
      await env.server.run("minecraft:gamemode creative Cleo", 700);
      clientStartsFlying(cleo);
      const flies = await env.waitUntil(
        async () => (await serverFlight(env, "Cleo")).flying,
        CLIENT_FLIGHT_TIMEOUT_MS,
      );
      const creative = await ask(env, olga, "/tfly check Cleo");
      const missing = await ask(env, olga, "/tfly check Nobody");
      t.check({
        key: "check",
        title:
          "check tells a TFly flight, a flight by other means, no flight, and an unknown player apart",
        observed: { running, idle, flies, creative, missing },
        expect: {
          "Alice flies by TFly with time left":
            /^Alice is flying by TFly\. \(Remaining: \d+ seconds?\)\.$/.test(running[0] ?? ""),
          "Bob is not flying": idle[0] === "Bob is not flying.",
          "Cleo flies, but not by TFly":
            flies && creative[0] === "Cleo is flying, but not using TFly.",
          "Nobody is not found": missing[0] === "The player named Nobody cannot be found.",
        },
      });
    });

    await t.step("Olga pauses Alice, twice, and toggles her", async () => {
      await env.act(() => olga.chat("/tfly pause Alice"), {
        until: () => alice.messages.length > 0,
      });
      const toAlice = chat(alice);
      const stopped = await waitServerFlying(env, "Alice", false);
      const again = await ask(env, olga, "/tfly pause Alice");
      await env.act(() => olga.chat("/tfly toggle Alice"), {
        until: () => alice.messages.length > 0,
      });
      const toggled = chat(alice);
      const flying = await waitServerFlying(env, "Alice", true);
      t.check({
        key: "pause-other",
        title: "An administrator pauses and toggles another player's flight",
        observed: { toAlice, stopped, again, toggled, flying },
        expect: {
          "Alice is told the flight stopped": toAlice[0] === "Flight mode stopped.",
          "Alice stopped flying on the server": stopped,
          "Olga is told Alice's flight is already stopped":
            again[0] === "Alice's flight mode is already stopped.",
          "toggle starts it again and Alice is told":
            toggled[0] === "Flight mode started." && flying,
        },
      });
    });

    await t.step("Olga resumes a player without time and players that do not exist", async () => {
      const noTime = await ask(env, olga, "/tfly resume Dave");
      const missing = await ask(env, olga, "/tfly resume Nobody");
      t.check({
        key: "resume-failures",
        title: "Resuming a player without time or a player that is not online is answered",
        observed: { noTime, missing },
        expect: {
          "Dave has no time": noTime[0] === "Dave does not have remaining time for flight mode.",
          "Nobody is not found": missing[0] === "The player named Nobody cannot be found.",
        },
      });
    });

    await t.step("Bob tries to pause Alice", async () => {
      const denied = await ask(env, bob, "/tfly pause Alice");
      const consoleCheck = await console(env, "tfly check Alice");
      t.check({
        key: "other-denied",
        title: "Without tfly.command.toggle.other another player's flight cannot be controlled",
        observed: {
          denied,
          consoleCheck: consoleCheck.filter((l) => l.startsWith("Alice")),
          server: await serverFlight(env, "Alice"),
        },
        expect: {
          "Bob is refused with the node":
            denied[0] === "You don't have the permission: tfly.command.toggle.other",
          "Alice is still flying by TFly": consoleCheck.some((l) =>
            l.startsWith("Alice is flying by TFly."),
          ),
        },
      });
    });
  },
});
