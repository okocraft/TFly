import { scenario } from "@okocraft/paper-e2e";
import { console, flightBot, serverFlight, setTime, waitServerFlying } from "./support.ts";

/** The time given to Cleo: it does not run out during the scenario. */
const START_SECONDS = 1_000;

/** The stop is applied by the entity scheduler within a tick. */
const STOP_TIMEOUT_MS = 5_000;

export default scenario({
  id: "BT-022",
  title: "Pausing a flight started in creative mode keeps the creative flight",
  skip: "Owner: `/tfly pause` calls setAllowFlight(false) on a creative player who had resumed, so she loses her creative flight (abilities flags 13 -> 9). Bug (stop() should leave the game mode's own flight alone), or an effect of resuming in creative (BT-016)?",
  bots: [flightBot("Cleo")],
  async run(env, t) {
    await setTime(env, "Cleo", START_SECONDS);
    await console(env, "minecraft:gamemode creative Cleo");
    await console(env, "tfly resume Cleo");
    const resumed = await waitServerFlying(env, "Cleo", true);

    await t.step("Cleo's flight is paused", async () => {
      await console(env, "tfly pause Cleo");
      const kept = await env.waitUntil(
        async () => !(await serverFlight(env, "Cleo")).flying,
        STOP_TIMEOUT_MS,
      );
      const server = await serverFlight(env, "Cleo");
      t.check({
        key: "creative-kept",
        title: "After pause Cleo, still in creative mode, may fly",
        observed: { resumed, kept, server },
        expect: {
          "the TFly flight had started (control)": resumed,
          "the pause took effect": kept,
          "creative flight is kept": server.mayfly,
        },
      });
    });
  },
});
