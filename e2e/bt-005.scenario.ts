import { scenario } from "@okocraft/paper-e2e";
import { ask, console, flightBot, makeAdmin } from "./support.ts";

/** The command lines of the help of a player with the default permissions, in the order shown. */
const DEFAULT_HELP = [
  "/tfly help",
  "/tfly pause {player}",
  "/tfly remaining {player}",
  "/tfly resume {player}",
  "/tfly toggle {player}",
];

/** The command lines of the help of a sender who may use every subcommand. */
const FULL_HELP = [
  "/tfly add <player> <seconds>",
  "/tfly check <player>",
  "/tfly help",
  "/tfly pause {player}",
  "/tfly reload",
  "/tfly remaining {player}",
  "/tfly resume {player}",
  "/tfly set <player> <seconds>",
  "/tfly toggle {player}",
];

/** The command line of every help line of an answer (the header line is dropped). */
function helpCommands(answer: readonly string[] | undefined): string[] {
  return (answer?.[0] ?? "")
    .split("\n")
    .slice(1)
    .map((line) => line.split(": ")[0] ?? "");
}

export default scenario({
  id: "BT-005",
  title: "Every subcommand checks its permission and the help lists only what the sender may use",
  bots: [flightBot("Plain"), flightBot("Olga"), flightBot("Locked"), flightBot("NoHelp")],
  async run(env, t) {
    const [plain, olga, locked, noHelp] = [
      env.bot("Plain"),
      env.bot("Olga"),
      env.bot("Locked"),
      env.bot("NoHelp"),
    ];
    await makeAdmin(env, "Olga");
    await env.permission("Locked", "tfly.command", "false");
    await env.permission("NoHelp", "tfly.command.help", "false");

    await t.step("Plain asks for help in three ways", async () => {
      const bare = await ask(env, plain, "/tfly");
      const unknown = await ask(env, plain, "/tfly foo");
      const alias = await ask(env, plain, "/timedfly HELP");
      t.check({
        key: "help-default",
        title:
          "A player with the default permissions sees five lines of help, in alphabetical order",
        observed: { bare, unknown, alias },
        expect: {
          "no argument shows the help": helpCommands(bare).join("|") === DEFAULT_HELP.join("|"),
          "an unknown subcommand shows the help":
            helpCommands(unknown).join("|") === DEFAULT_HELP.join("|"),
          "the alias and an upper-case subcommand show the help":
            helpCommands(alias).join("|") === DEFAULT_HELP.join("|"),
          "the help has TFly in its header":
            bare[0]?.startsWith("========================= TFly =========================\n") ===
            true,
        },
      });
    });

    await t.step("Plain tries the administrator commands", async () => {
      const answers = {
        add: await ask(env, plain, "/tfly ADD Plain 5"),
        set: await ask(env, plain, "/tfly set Plain 5"),
        check: await ask(env, plain, "/tfly check Olga"),
        reload: await ask(env, plain, "/tfly reload"),
        pauseOther: await ask(env, plain, "/tfly pause Olga"),
        remaining: await ask(env, plain, "/tfly remaining"),
      };
      t.check({
        key: "denied",
        title: "Each administrator command is refused with the node it needs",
        observed: {
          add: answers.add,
          set: answers.set,
          check: answers.check,
          reload: answers.reload,
          pauseOther: answers.pauseOther,
          remaining: answers.remaining,
        },
        expect: {
          "add (typed in upper case)":
            answers.add[0] === "You don't have the permission: tfly.command.add",
          set: answers.set[0] === "You don't have the permission: tfly.command.set",
          check: answers.check[0] === "You don't have the permission: tfly.command.check",
          reload: answers.reload[0] === "You don't have the permission: tfly.command.reload",
          "pausing another player":
            answers.pauseOther[0] === "You don't have the permission: tfly.command.toggle.other",
          "remaining, allowed by default, still works":
            answers.remaining[0] === "You have no remaining time for flight mode.",
        },
      });
    });

    await t.step("Olga and the console ask for help", async () => {
      const olgaHelp = await ask(env, olga, "/tfly help");
      const consoleHelp = (await console(env, "tfly")).join("\n").split("\n");
      t.check({
        key: "help-full",
        title: "A sender with every permission sees all nine subcommands, as does the console",
        observed: { olgaHelp, consoleHelp },
        expect: {
          "Olga sees all nine, in alphabetical order":
            helpCommands(olgaHelp).join("|") === FULL_HELP.join("|"),
          "the console sees all nine": FULL_HELP.every((line) =>
            consoleHelp.some((l) => l.includes(`${line}: `)),
          ),
        },
      });
    });

    await t.step("Locked and NoHelp ask for help", async () => {
      const lockedAnswer = await ask(env, locked, "/tfly help");
      const noHelpBare = await ask(env, noHelp, "/tfly");
      const noHelpUnknown = await ask(env, noHelp, "/tfly foo");
      const noHelpRemaining = await ask(env, noHelp, "/tfly remaining");
      t.check({
        key: "denied-base",
        title:
          "Without tfly.command nothing works, and without tfly.command.help the help is refused",
        observed: { lockedAnswer, noHelpBare, noHelpUnknown, noHelpRemaining },
        expect: {
          "Locked is refused with tfly.command":
            lockedAnswer[0] === "You don't have the permission: tfly.command",
          "NoHelp is refused for no argument":
            noHelpBare[0] === "You don't have the permission: tfly.command.help",
          "NoHelp is refused for an unknown subcommand":
            noHelpUnknown[0] === "You don't have the permission: tfly.command.help",
          "NoHelp can still ask for the remaining time":
            noHelpRemaining[0] === "You have no remaining time for flight mode.",
        },
      });
    });
  },
});
