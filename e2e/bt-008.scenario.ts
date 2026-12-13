import { scenario } from "@okocraft/paper-e2e";
import {
  COUNTDOWN_WINDOW_MS,
  FLIGHT_CHANGE_TIMEOUT_MS,
  ask,
  clientFlight,
  configWithWorlds,
  console,
  flightBot,
  serverFlight,
  setTime,
  waitServerFlying,
  writeConfig,
} from "./support.ts";

/** The time given to Alice; it does not run out during the scenario. */
const ALICE_SECONDS = 1_000;

const NETHER = { world: "minecraft:the_nether" } as const;

/** What the plugin answers when flight cannot start in the world. */
const CANNOT = "You can't start flight mode there.";

export default scenario({
  id: "BT-008",
  title: "Flight is limited to the worlds of enabled-worlds, by name or by key",
  bots: [flightBot("Alice")],
  async run(env, t) {
    const alice = env.bot("Alice");
    await setTime(env, "Alice", ALICE_SECONDS);
    // Vanilla kicks a player who hovers without the ability to fly: stand on a platform in the nether and on the ground at home.
    const home = alice.blockPosition;
    await env.forceload([-16, -16], [16, 16], NETHER);
    await env.fill([-2, 79, -2], [2, 79, 2], "minecraft:stone", NETHER);
    const stopped = () =>
      env.waitUntil(
        () => alice.messages.some((m) => m.text === "Flight mode stopped."),
        FLIGHT_CHANGE_TIMEOUT_MS,
      );

    await t.step("Alice flies in the overworld and goes to the nether", async () => {
      const started = await ask(env, alice, "/tfly resume");
      await waitServerFlying(env, "Alice", true);
      alice.clear();
      await env.teleport("Alice", 0, 80, 0, NETHER);
      const told = await stopped();
      const server = await serverFlight(env, "Alice");
      t.check({
        key: "leaves",
        title: "Leaving the enabled world ends the flight",
        observed: { started, told, server, client: clientFlight(alice) },
        expect: {
          "the flight started in the overworld": started[0] === "Flight mode started.",
          "Alice is told the flight stopped": told,
          "she cannot fly on the server": !server.mayfly && !server.flying,
          "her client was told she may not fly": clientFlight(alice)?.mayfly === false,
        },
      });
    });

    await t.step("Alice tries to resume in the nether and comes back", async () => {
      const refused = await ask(env, alice, "/tfly resume");
      await env.teleport("Alice", home.x, home.y, home.z);
      await t.checkAbsent({
        key: "no-auto-restart",
        title: "Coming back to the enabled world does not restart the flight",
        control: "leaves",
        window: {
          ms: COUNTDOWN_WINDOW_MS,
          reason: "a restart would be a start task of the entity scheduler within a tick or two",
        },
        observe: async () => ({ server: await serverFlight(env, "Alice") }),
        expect: (o) => ({ "she cannot fly": !o.server.mayfly }),
      });
      const again = await ask(env, alice, "/tfly resume");
      t.check({
        key: "refused",
        title: "In a world that is not enabled resume is refused; back in the overworld it works",
        observed: { refused, again },
        expect: {
          "resume in the nether is refused": refused[0] === CANNOT,
          "resume in the overworld starts the flight": again[0] === "Flight mode started.",
        },
      });
    });

    await t.step("The administrator enables the nether by key and reloads", async () => {
      await ask(env, alice, "/tfly pause");
      writeConfig(env, configWithWorlds(["minecraft:the_nether"]));
      const reloaded = await console(env, "tfly reload");
      const overworld = await ask(env, alice, "/tfly resume");
      await env.teleport("Alice", 0, 80, 0, NETHER);
      const nether = await ask(env, alice, "/tfly resume");
      t.check({
        key: "by-key",
        title: "A world listed by its key minecraft:the_nether is the only one where flight starts",
        observed: { reloaded, overworld, nether, server: await serverFlight(env, "Alice") },
        expect: {
          "the configuration was reloaded": reloaded.includes(
            "config.yml and languages have been reloaded!",
          ),
          "the overworld is refused": overworld[0] === CANNOT,
          "the nether starts the flight": nether[0] === "Flight mode started.",
          "Alice flies on the server": (await serverFlight(env, "Alice")).flying,
        },
      });
    });

    await t.step("The administrator lists no world and reloads", async () => {
      await ask(env, alice, "/tfly pause");
      writeConfig(env, configWithWorlds([]));
      await console(env, "tfly reload");
      const nether = await ask(env, alice, "/tfly resume");
      await env.teleport("Alice", home.x, home.y, home.z);
      const overworld = await ask(env, alice, "/tfly resume");
      t.check({
        key: "none",
        title: "With an empty list flight cannot start anywhere",
        observed: { nether, overworld },
        expect: {
          "the nether is refused": nether[0] === CANNOT,
          "the overworld is refused": overworld[0] === CANNOT,
        },
      });
    });
  },
});
