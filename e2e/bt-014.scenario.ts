import { scenario } from "@okocraft/paper-e2e";
import { ask, chat, flightBot, serverFlight, setTime, waitServerFlying } from "./support.ts";

/** The time given to Alice: below a minute, so that it is shown in seconds only. */
const START_SECONDS = 50;

export default scenario({
  id: "BT-014",
  title: "A second flight command in the same tick as the first is refused with a retry message",
  bots: [flightBot("Alice")],
  async run(env, t) {
    const alice = env.bot("Alice");
    await setTime(env, "Alice", START_SECONDS);

    await t.step("Alice sends resume and pause back to back", async () => {
      await env.act(
        () => {
          alice.chat("/tfly resume");
          alice.chat("/tfly pause");
        },
        { until: () => alice.messages.length >= 2 },
      );
      const answers = chat(alice);
      const flying = await waitServerFlying(env, "Alice", true);
      t.check({
        key: "burst",
        title: "The pause that arrives before the start is applied is refused, and the flight runs",
        observed: { answers, flying, server: await serverFlight(env, "Alice") },
        expect: {
          "Alice is told to try again": answers.includes(
            "You can't toggle flight mode now. Please try again.",
          ),
          "Alice is told the flight started": answers.includes("Flight mode started."),
          "she is not told the flight stopped": !answers.includes("Flight mode stopped."),
          "she flies on the server": flying,
        },
      });
    });

    await t.step("Alice pauses afterwards", async () => {
      const answer = await ask(env, alice, "/tfly pause");
      t.check({
        key: "pause-after",
        title: "Once the start is applied, pause stops the flight",
        observed: { answer, server: await serverFlight(env, "Alice") },
        expect: {
          "Alice is told the flight stopped": answer[0] === "Flight mode stopped.",
          "she no longer flies": !(await serverFlight(env, "Alice")).mayfly,
        },
      });
    });
  },
});
