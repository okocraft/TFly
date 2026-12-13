import { scenario } from "@okocraft/paper-e2e";
import {
  COUNTDOWN_WINDOW_MS,
  actionBars,
  ask,
  barSeconds,
  chat,
  console,
  flightBot,
  setTime,
  writeConfig,
} from "./support.ts";

/** The seconds of each flight: the countdown announces 6 to 1. */
const FLIGHT_SECONDS = 7;

/** The flight ends after FLIGHT_SECONDS ticks; margin for the entity scheduler. */
const FLIGHT_END_TIMEOUT_MS = (FLIGHT_SECONDS + 4) * 1_000;

const RELOADED = "config.yml and languages have been reloaded!";

function config(bar: boolean, notify: number): string {
  return [
    "notification:",
    `  enable-action-bar: ${bar}`,
    `  time-to-notify: [${notify}]`,
    "enabled-worlds:",
    "  - world",
    "",
  ].join("\n");
}

export default scenario({
  id: "BT-011",
  title:
    "config.yml sets the action bar and the notification times, and /tfly reload applies edits",
  bots: [flightBot("Alice")],
  files: { "plugins/TFly/config.yml": config(false, 4) },
  async run(env, t) {
    const alice = env.bot("Alice");

    const fly = async (seconds: number) => {
      await setTime(env, "Alice", seconds);
      await ask(env, alice, "/tfly resume");
      await env.waitUntil(
        () => alice.messages.some((m) => m.text === "Flight mode stopped."),
        FLIGHT_END_TIMEOUT_MS,
      );
      return {
        bars: barSeconds(actionBars(alice)),
        notices: chat(alice).filter((m) => m.endsWith("remaining.")),
      };
    };

    let first = { bars: [] as number[], notices: [] as string[] };
    await t.step(
      "Alice flies with the action bar off and one notification at 4 seconds",
      async () => {
        first = await fly(FLIGHT_SECONDS);
        t.check({
          key: "first-notices",
          title: "The chat announces the configured 4 seconds only",
          observed: { notices: first.notices },
          expect: {
            "one announcement, for 4 seconds":
              first.notices.join("|") === "Your flight mode has 4 seconds remaining.",
          },
        });
      },
    );
    await t.checkAbsent({
      key: "bar-off",
      title: "With enable-action-bar false no action bar is sent during the flight",
      control: "second-bars",
      window: {
        ms: COUNTDOWN_WINDOW_MS,
        reason:
          "the first flight has ended; its bars (one per second) would have arrived during the flight",
      },
      observe: () => ({ bars: [...first.bars] }),
      expect: (o) => ({ "no action bar was shown": o.bars.length === 0 }),
    });

    await t.step(
      "The administrator edits the file and reloads, and Alice flies again",
      async () => {
        writeConfig(env, config(true, 2));
        const reloaded = await console(env, "tfly reload");
        const second = await fly(FLIGHT_SECONDS);
        t.check({
          key: "second-bars",
          title:
            "After /tfly reload the action bar counts down and the chat announces the new time",
          observed: { reloaded, bars: second.bars, notices: second.notices },
          expect: {
            "the reload is reported": reloaded.includes(RELOADED),
            "the action bar showed 6 down to 1": second.bars.join(",") === "6,5,4,3,2,1",
            "chat announced 2 seconds only":
              second.notices.join("|") === "Your flight mode has 2 seconds remaining.",
          },
        });
      },
    );

    await t.step("The file loses all its keys and the server reloads", async () => {
      writeConfig(env, "# every key removed\n");
      const reloaded = await console(env, "tfly reload");
      const third = await fly(FLIGHT_SECONDS);
      t.check({
        key: "defaults",
        title:
          "Without keys the packaged defaults apply: the action bar is on and flight works in the overworld",
        observed: { reloaded, bars: third.bars, notices: third.notices },
        expect: {
          "the reload is reported": reloaded.includes(RELOADED),
          "the action bar showed 6 down to 1": third.bars.join(",") === "6,5,4,3,2,1",
          "the default notifications for 3, 2 and 1 seconds came":
            third.notices.join("|") ===
            "Your flight mode has 3 seconds remaining.|Your flight mode has 2 seconds remaining.|Your flight mode has 1 second remaining.",
        },
      });
    });
  },
});
