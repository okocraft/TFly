import { scenario } from "@okocraft/paper-e2e";
import { console, flightBot, setTime, waitServerFlying } from "./support.ts";

/** The time given to Alice, so that the flight is far from over when it is set to 0. */
const START_SECONDS = 50;

/** The tick that notices the time is used up comes within a second; this is the margin. */
const STOP_TIMEOUT_MS = 5_000;

export default scenario({
  id: "BT-015",
  title: "Setting the time to 0 while a player flies leaves no negative time behind",
  skip: "Owner: after `/tfly set <flying player> 0` the next tick decrements to -1 (TFlyController.tick does not clamp), so a following `/tfly add <player> 5` gives 4 seconds. Bug, or acceptable?",
  bots: [flightBot("Alice")],
  async run(env, t) {
    const alice = env.bot("Alice");
    await setTime(env, "Alice", START_SECONDS);
    await console(env, "tfly resume Alice");
    await waitServerFlying(env, "Alice", true);

    await t.step("The console sets Alice's time to 0 and then adds 5 seconds", async () => {
      const set = await console(env, "tfly set Alice 0");
      const stopped = await env.waitUntil(
        () => alice.messages.some((m) => m.text === "Flight mode stopped."),
        STOP_TIMEOUT_MS,
      );
      const added = await console(env, "tfly add Alice 5");
      t.check({
        key: "add-after-zero",
        title: "After the flight ended with no time left, adding 5 seconds gives exactly 5 seconds",
        observed: { set, stopped, added },
        expect: {
          "the flight ended": stopped,
          "the time is 5 seconds": added[0] === "5 second(s) added to Alice (Now: 5 seconds).",
        },
      });
    });
  },
});
