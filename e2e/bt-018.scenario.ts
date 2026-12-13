import { scenario } from "@okocraft/paper-e2e";
import { ask, flightBot, setTime, waitServerFlying } from "./support.ts";

/** The time given to Alice: below a minute, so that it is shown in seconds only. */
const START_SECONDS = 50;

export default scenario({
  id: "BT-018",
  title: "Naming oneself in resume, pause and toggle needs no permission for other players",
  skip: "Owner: `/tfly resume alice` typed by Alice is refused for lack of tfly.command.toggle.other (ToggleCommand treats every argument as another player), while `/tfly remaining alice` counts as oneself. Bug, or intended?",
  bots: [flightBot("Alice")],
  async run(env, t) {
    const alice = env.bot("Alice");
    await setTime(env, "Alice", START_SECONDS);

    await t.step("Alice names herself", async () => {
      const control = await ask(env, alice, "/tfly remaining alice");
      const resume = await ask(env, alice, "/tfly resume alice");
      const flying = await waitServerFlying(env, "Alice", true);
      const toggle = await ask(env, alice, "/tfly toggle Alice");
      const stopped = await waitServerFlying(env, "Alice", false);
      const pause = await ask(env, alice, "/tfly pause ALICE");
      t.check({
        key: "own-name",
        title: "resume, toggle and pause with her own name work as without the name",
        observed: { control, resume, flying, toggle, stopped, pause },
        expect: {
          "remaining with her own name works (control)":
            control[0]?.startsWith("You have ") === true,
          "resume alice starts the flight": resume[0] === "Flight mode started." && flying,
          "toggle Alice stops it": toggle[0] === "Flight mode stopped." && stopped,
          "pause ALICE is answered like pause (already stopped)":
            pause[0] === "Flight mode is already stopped.",
        },
      });
    });
  },
});
