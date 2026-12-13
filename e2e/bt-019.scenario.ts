import { scenario } from "@okocraft/paper-e2e";
import { ask, configWithWorlds, console, flightBot, setTime, writeConfig } from "./support.ts";

export default scenario({
  id: "BT-019",
  title: "/tfly reload reports a config.yml it could not read, and keeps the previous settings",
  skip: "Owner: with invalid YAML in config.yml, /tfly reload logs the parse error but answers that everything was reloaded, and falls back to the packaged defaults. Should it answer with the failure message and keep the previous settings?",
  bots: [flightBot("Alice")],
  expectedErrors: [
    {
      pattern: /Cannot load plugins\/TFly\/config\.yml/,
      because: "the scenario writes invalid YAML on purpose to see how /tfly reload answers",
    },
  ],
  async run(env, t) {
    const alice = env.bot("Alice");
    await setTime(env, "Alice", 50);
    writeConfig(env, configWithWorlds(["minecraft:the_nether"]));
    await console(env, "tfly reload");

    await t.step("The file becomes invalid and the administrator reloads", async () => {
      writeConfig(env, "enabled-worlds: [world\n  - x: : \n");
      const reloaded = await console(env, "tfly reload");
      const resume = await ask(env, alice, "/tfly resume");
      t.check({
        key: "failure",
        title: "The reload is reported as failed and the previous settings (the nether only) stay",
        observed: { reloaded: reloaded.filter((l) => l.includes("reload")), resume },
        expect: {
          "the failure message is shown": reloaded.includes(
            "Some errors are occurred while reloading. Please check your console.",
          ),
          "the success message is not shown": !reloaded.includes(
            "config.yml and languages have been reloaded!",
          ),
          "the previous settings are kept: the overworld stays refused":
            resume[0] === "You can't start flight mode there.",
        },
      });
    });
  },
});
