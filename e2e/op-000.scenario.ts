import { scenario } from "@okocraft/paper-e2e";
import { flightBot, readPluginFile } from "./support.ts";

/** A failure after the enable line would be logged within this time. */
const LATE_ERROR_WINDOW_MS = 1_000;

export default scenario({
  id: "OP-000",
  title: "TFly enables, saves its default files and registers its placeholder",
  bots: [flightBot("Alice")],
  async run(env, t) {
    const logged = () => env.server.lines.filter((line) => line.includes("TFly"));
    const read = (path: string) => readPluginFile(env, path);
    t.check({
      key: "enabled",
      title: "TFly is enabled once",
      observed: { tflyLines: logged() },
      expect: {
        "the plugin was enabled once":
          logged().filter((l) => l.includes("Enabling TFly")).length === 1,
      },
    });
    const config = read("config.yml");
    t.check({
      key: "files",
      title: "The default config.yml and both language files are saved",
      observed: {
        config,
        english: read("languages/en.properties").split("\n")[0],
        japanese: read("languages/ja.properties").split("\n")[0],
      },
      expect: {
        "the action bar is enabled": /enable-action-bar: true/.test(config),
        "chat notifications at 60, 30, 3, 2 and 1 seconds":
          /time-to-notify:\s+- 60\s+- 30\s+- 3\s+- 2\s+- 1/.test(config),
        "only the overworld is enabled": /enabled-worlds:\s+- world\s*$/.test(config),
        "the English file has messages": read("languages/en.properties").includes("no-permission="),
        "the Japanese file has messages":
          read("languages/ja.properties").includes("no-permission="),
      },
    });
    t.check({
      key: "placeholder",
      title: "PlaceholderAPI registers the tfly expansion",
      observed: {
        registrations: env.server.lines.filter((l) => /expansion/i.test(l) && /tfly/i.test(l)),
      },
      expect: {
        "the expansion was registered": env.server.lines.some(
          (l) => /registered/i.test(l) && /tfly/i.test(l),
        ),
      },
    });
    await t.checkAbsent({
      key: "no-failure",
      title: "TFly logs no error and is not disabled again",
      control: "enabled",
      window: {
        ms: LATE_ERROR_WINDOW_MS,
        reason:
          "a failure of the one-tick PlaceholderAPI hook or the first save would be logged within this window",
      },
      observe: () => ({ tflyLines: logged() }),
      expect: ({ tflyLines }) => ({
        "no TFly line is an error": tflyLines.every((line) => !/\b(ERROR|SEVERE)\b/.test(line)),
        "TFly is not disabled": tflyLines.every((line) => !line.includes("Disabling TFly")),
      }),
    });
  },
});
