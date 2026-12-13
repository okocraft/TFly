import { scenario } from "@okocraft/paper-e2e";
import { ask, flightBot, makeAdmin } from "./support.ts";

export default scenario({
  id: "BT-021",
  title: "The invalid-number message names the argument that was typed",
  skip: "Owner: `/tfly add Alice abc` answers `<argument> is not valid number.` with the placeholder unresolved (the name `argument` is probably taken by MiniMessage's own tag of that name). Bug in the message definition?",
  bots: [flightBot("Olga")],
  async run(env, t) {
    const olga = env.bot("Olga");
    await makeAdmin(env, "Olga");
    await t.step("Olga types a word where a number belongs", async () => {
      const answer = await ask(env, olga, "/tfly add Olga abc");
      t.check({
        key: "named",
        title: "The answer says which text is not a number",
        observed: { answer },
        expect: { "abc is named": answer[0] === "abc is not valid number." },
      });
    });
  },
});
