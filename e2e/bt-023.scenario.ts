import { scenario, type E2eEnv } from "@okocraft/paper-e2e";
import { ask, console, flightBot, readPluginFile, setTime, writePluginFile } from "./support.ts";

const SECONDS = 3661;

const KEY = "command.remaining.time.self=";

/** Replaces one message of a properties file. */
function edit(env: E2eEnv, file: string, text: string): void {
  writePluginFile(
    env,
    file,
    readPluginFile(env, file)
      .split("\n")
      .map((line) => (line.startsWith(KEY) ? `${KEY}${text}` : line))
      .join("\n"),
  );
}

export default scenario({
  id: "BT-023",
  title: "/tfly reload applies edited language files",
  skip: "Owner: after editing languages/en.properties and ja.properties, /tfly reload answers that the languages were reloaded, but the old texts stay in use. Bug (the reloaded store is not the one used), or is a restart required?",
  bots: [flightBot("Alice"), flightBot("Jun", { locale: "ja_JP" })],
  async run(env, t) {
    const [alice, jun] = [env.bot("Alice"), env.bot("Jun")];
    for (const name of ["Alice", "Jun"]) {
      await setTime(env, name, SECONDS);
    }
    await t.step("The administrator edits both language files and reloads", async () => {
      edit(env, "languages/en.properties", "<gray>Flight left: <aqua><remaining_time>");
      edit(env, "languages/ja.properties", "<gray>飛行の残り: <aqua><remaining_time>");
      const reloaded = await console(env, "tfly reload");
      const answers = {
        alice: await ask(env, alice, "/tfly remaining"),
        jun: await ask(env, jun, "/tfly remaining"),
      };
      t.check({
        key: "edited",
        title: "After /tfly reload the edited English and Japanese texts are shown",
        observed: { reloaded, ...answers },
        expect: {
          "the reload is reported": reloaded.includes(
            "config.yml and languages have been reloaded!",
          ),
          "Alice reads the edited English text":
            answers.alice[0] === "Flight left: 1 hour 1 minute 1 second",
          "Jun reads the edited Japanese text": answers.jun[0] === "飛行の残り: 1時間 1分 1秒",
        },
      });
    });
  },
});
