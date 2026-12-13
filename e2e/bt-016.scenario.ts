import { scenario } from "@okocraft/paper-e2e";
import { COUNTDOWN_WINDOW_MS, console, flightBot, secondsLeft, setTime } from "./support.ts";

/** The time given to Cleo: below a minute, so that it is shown in seconds only. */
const START_SECONDS = 50;

export default scenario({
  id: "BT-016",
  title: "Resuming in creative mode does not use up the time",
  skip: "Owner: `/tfly resume` is accepted for a creative player (the join and game-mode paths avoid creative/spectator), and the time then counts down although creative flight needs none. Should resume be refused or the timer not run in creative?",
  bots: [flightBot("Cleo")],
  async run(env, t) {
    await setTime(env, "Cleo", START_SECONDS);
    await console(env, "minecraft:gamemode creative Cleo");

    await t.step("Cleo, in creative mode, resumes", async () => {
      await console(env, "tfly resume Cleo");
      const first = await secondsLeft(env, "Cleo");
      await t.checkAbsent({
        key: "time-kept",
        title: "The time does not run down while Cleo is in creative mode",
        control: "answered",
        window: {
          ms: COUNTDOWN_WINDOW_MS,
          reason:
            "the countdown takes a second off every second; two and a half seconds would show at least two",
        },
        observe: async () => ({ first, later: await secondsLeft(env, "Cleo") }),
        expect: (o) => ({ "the time is the same as right after the command": o.later === o.first }),
      });
      t.check({
        key: "answered",
        title: "The time of Cleo can be read",
        observed: { first },
        expect: { "time is left": first !== null && first > 0 },
      });
    });
  },
});
