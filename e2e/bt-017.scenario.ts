import { scenario } from "@okocraft/paper-e2e";
import { console, flightBot, setTime, waitServerFlying } from "./support.ts";

/** The time given to Alice: it does not run out during the scenario. */
const ALICE_SECONDS = 1_000;

export default scenario({
  id: "BT-017",
  title: "A player flying when the server stops flies again when she returns after the restart",
  skip: "Owner: stopping the server with the player online saves her as not to be resumed (TFlyController.stopAll sets stoppedOnQuit), while a player who left while flying is resumed (BT-010). Which should a restart do for a player who was flying?",
  bots: [flightBot("Alice")],
  async run(env, t) {
    await setTime(env, "Alice", ALICE_SECONDS);
    await console(env, "tfly resume Alice");
    await waitServerFlying(env, "Alice", true);

    await t.step("The server stops with Alice online and starts again", async () => {
      await env.server.stop();
      await env.start({ fresh: false });
      await env.join(flightBot("Alice"));
      const flies = await waitServerFlying(env, "Alice", true);
      t.check({
        key: "resumes",
        title: "Alice flies again after the restart",
        observed: { flies, chat: [...env.bot("Alice").received().messages] },
        expect: { "Alice flies on the server": flies },
      });
    });
  },
});
