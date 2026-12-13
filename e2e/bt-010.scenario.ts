import { offlineUuid, scenario } from "@okocraft/paper-e2e";
import {
  FLIGHT_CHANGE_TIMEOUT_MS,
  ask,
  chat,
  console,
  flightBot,
  readPluginFile,
  secondsLeft,
  serverFlight,
  setTime,
  waitServerFlying,
} from "./support.ts";

const PLAYERS = ["Alice", "Bob", "Cleo", "Dave", "Erin", "Frank"] as const;

/** The stored data as an administrator might have left it: a valid line, a line that should resume, a negative time, a bad UUID, a UUID only, and a bad time. */
const PLAYERS_DAT = [
  `${offlineUuid("Alice")},100,true`,
  `${offlineUuid("Bob")},50,false`,
  `${offlineUuid("Cleo")},-5,false`,
  "not-a-uuid,100,false",
  offlineUuid("Dave"),
  `${offlineUuid("Erin")},abc,false`,
  `${offlineUuid("Frank")},70`,
  "",
].join("\n");

/** Cleo's time while she flies away: she leaves a second or two after she started. */
const CLEO_SECONDS = 40;

export default scenario({
  id: "BT-010",
  title: "The time is kept in players.dat, read tolerantly, and survives a restart",
  bots: PLAYERS.map((name) => flightBot(name)),
  files: { "plugins/TFly/players.dat": PLAYERS_DAT },
  async run(env, t) {
    const [alice, bob, cleo, dave, erin, frank] = PLAYERS.map((n) => env.bot(n)) as [
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
      ReturnType<typeof env.bot>,
    ];

    await t.step("The server read the file and the players joined", async () => {
      const bobFlies = await waitServerFlying(env, "Bob", true);
      const bobChat = chat(bob);
      const answers = {
        alice: await ask(env, alice, "/tfly remaining"),
        cleo: await ask(env, cleo, "/tfly remaining"),
        dave: await ask(env, dave, "/tfly remaining"),
        erin: await ask(env, erin, "/tfly remaining"),
        frank: await ask(env, frank, "/tfly remaining"),
      };
      t.check({
        key: "read",
        title:
          "Stored times are read; a negative time, a missing time and a bad time mean none; a stored flag decides the automatic start",
        observed: {
          bobFlies,
          bob: bobChat,
          aliceFlight: await serverFlight(env, "Alice"),
          aliceAnswer: answers.alice,
          cleoAnswer: answers.cleo,
          daveAnswer: answers.dave,
          erinAnswer: answers.erin,
          frankAnswer: answers.frank,
          frankFlight: await serverFlight(env, "Frank"),
        },
        expect: {
          "Alice has her 100 seconds and does not fly (flag true)":
            answers.alice[0] === "You have 1 minute 40 seconds left." &&
            !(await serverFlight(env, "Alice")).flying,
          "Bob (flag false) flies from the join and is told":
            bobFlies && bobChat.includes("Flight mode started."),
          "Cleo's negative time is none":
            answers.cleo[0] === "You have no remaining time for flight mode.",
          "Dave's line without a time is none":
            answers.dave[0] === "You have no remaining time for flight mode.",
          "Frank's line without a flag keeps 70 seconds and does not start a flight (flag true)":
            answers.frank[0] === "You have 1 minute 10 seconds left." &&
            !(await serverFlight(env, "Frank")).flying,
          "Erin's bad time is none":
            answers.erin[0] === "You have no remaining time for flight mode.",
        },
      });
    });

    await t.step("The administrator changes times and Cleo leaves while flying", async () => {
      await console(env, "tfly pause Bob");
      await env.waitUntil(
        () => bob.messages.some((m) => m.text === "Flight mode stopped."),
        FLIGHT_CHANGE_TIMEOUT_MS,
      );
      await console(env, "tfly set Bob 0");
      await console(env, "tfly add Alice 20");
      await console(env, "tfly add Dave 30");
      await setTime(env, "Cleo", CLEO_SECONDS);
      await ask(env, cleo, "/tfly resume");
      await cleo.quit();
    });

    await t.step("The server stops gracefully", async () => {
      await env.stop();
      const file = readPluginFile(env, "players.dat")
        .split("\n")
        .filter((l) => l !== "");
      t.check({
        key: "saved",
        title:
          "The file written at shutdown has a line per player with time, with the flag, and none for players without time or bad lines",
        observed: { file },
        expect: {
          "Alice 120 seconds, paused (flag true)": file.includes(
            `${offlineUuid("Alice")},120,true`,
          ),
          "Dave 30 seconds, never started (flag true)": file.includes(
            `${offlineUuid("Dave")},30,true`,
          ),
          "Cleo's time, left while flying (flag false)": file.some((l) =>
            new RegExp(`^${offlineUuid("Cleo")},(3[5-9]|40),false$`).test(l),
          ),
          "Frank's 70 seconds are saved with the flag true": file.includes(
            `${offlineUuid("Frank")},70,true`,
          ),
          "Bob (time set to 0), Erin and the bad UUID have no line": file.length === 4,
        },
      });
    });

    await t.step("The server starts again and the players return", async () => {
      await env.start({ fresh: false });
      await env.join(flightBot("Cleo"), flightBot("Alice"), flightBot("Dave"));
      const [cleo2, alice2, dave2] = [env.bot("Cleo"), env.bot("Alice"), env.bot("Dave")];
      const cleoFlies = await waitServerFlying(env, "Cleo", true);
      const cleoChat = chat(cleo2);
      const answers = {
        alice: await ask(env, alice2, "/tfly remaining"),
        dave: await ask(env, dave2, "/tfly remaining"),
      };
      t.check({
        key: "restart",
        title:
          "After the restart the times are as saved, and Cleo, who left while flying, flies again",
        observed: {
          cleoFlies,
          cleo: cleoChat,
          cleoLeft: await secondsLeft(env, "Cleo"),
          ...answers,
        },
        expect: {
          "Cleo flies again": cleoFlies && cleoChat.includes("Flight mode started."),
          "Alice has 2 minutes": answers.alice[0] === "You have 2 minutes left.",
          "Dave has 30 seconds": answers.dave[0] === "You have 30 seconds left.",
        },
      });
    });
  },
});
