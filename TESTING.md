# Game Test Guidelines

## Scope

These tests provide the in-game coverage needed before releasing TFly. A PASS means that the plugin's user-visible behavior works on the current Paper runtime:

- Administrators give players flight time (`/tfly add`, `/tfly set`), and players see it (`/tfly remaining`, the placeholder).
- `/tfly resume`, `pause` and `toggle` start and stop real flight (the server's ability to fly, and what the client is told), the time counts down once per second, and the player is notified (action bar, chat, messages).
- Flight ends when the time is used up, by a game mode change, by death, by leaving the enabled worlds, and the time is kept.
- Permissions (checked through LuckPerms, never `op`), help, aliases and the `.other` rules hold.
- The time and the "flying when she left" state survive quitting and a server restart; `config.yml` and the language files are read, repaired and reloaded.
- The PlaceholderAPI expansion and the plugin's events work.
- No TFly-related runtime exception occurs during these flows.

The tests are automated in [`e2e/`](e2e), one scenario file per plan item (`OP-000`, `BT-001` to `BT-023`). They run on a real Paper server with bot players: build the plugin with `./gradlew build`, then run `paper-e2e run` in `e2e/` (the version of `paper-e2e` is pinned in `e2e/e2e.config.json`; see its [README](https://github.com/okocraft/public-ops/tree/main/paper-e2e)), or start the `E2E` workflow before a release. PlaceholderAPI is installed on the test server through `e2e.config.json` (`dependencies`, with a SHA-256) next to LuckPerms. What the bots cannot show (flight physics and rendering on a real client) stays a manual check.

How flight is observed: the server's own state is read with a console `execute if entity @a[name=...,nbt={abilities:{mayfly:1b}}]` (the player's `abilities.mayfly` and `abilities.flying`), and what the client was told with the `abilities` packet (flags: 4 may fly, 2 flying). The action bar is the `action_bar` packet. Permissions are granted with LuckPerms; the console (which has every permission) is used to arrange state and, where stated, as a sender.

Some plan items (`BT-015` to `BT-023`) describe behavior the author expects but the plugin does not show, and the owner has not decided yet. Their scenarios are marked `skip` (reported as `SKIPPED`, not counted). They are listed with the question for the owner in [Undecided behaviour (skipped scenarios)](#undecided-behaviour-skipped-scenarios).

## Core Behaviors

### CB-001: Commands, permissions and help

Description:
`/tfly` (alias `/timedfly`) has the subcommands `add`, `check`, `help`, `pause`, `reload`, `remaining`, `resume`, `set` and `toggle`, case-insensitive. No argument or an unknown subcommand shows the help. The sender needs `tfly.command` (default true) and the node of the subcommand (`tfly.command.help`, `.toggle`, `.remaining` default true; `.add`, `.set`, `.check`, `.reload`, `.toggle.other`, `.remaining.other` default op); otherwise the answer names the missing node. The help lists, alphabetically, only the subcommands the sender may use. The console may use everything.

Importance:
The commands are the only user interface. A wrong default would give players administrator commands or take the basic ones away.

Related code:
- `src/main/java/net/okocraft/tfly/command/TFlyCommand.java`
- `src/main/java/net/okocraft/tfly/command/subcommand/HelpCommand.java`
- `src/main/resources/plugin.yml`

### CB-002: Remaining time and its display

Description:
`/tfly remaining [player]` shows the player's flight time: "H hour(s) M minute(s) S second(s)" without zero units, singular for one, "None" (no-time message) below one second. A player naming herself needs no permission for other players; another player needs `tfly.command.remaining.other`, checked before the player is looked up. Other players are looked up in the offline-player cache, so an offline player who joined before works. The PlaceholderAPI expansion `tfly` answers the same text in the player's language, "None" without time, and an empty text for an offline player.

Importance:
Players decide from this number whether to fly; a wrong number or unit costs trust.

Related code:
- `src/main/java/net/okocraft/tfly/command/subcommand/RemainingCommand.java`
- `src/main/java/net/okocraft/tfly/message/MessageKeys.java`
- `src/main/java/net/okocraft/tfly/hook/PlaceholderAPIHook.java`

### CB-003: Administering the time (`add`, `set`)

Description:
`/tfly add <player> <seconds>` adds the seconds (a negative number adds 0, the sum saturates at the largest number); `/tfly set <player> <seconds>` replaces the time (a negative number gives 0). The number is checked before the player; missing arguments show the command's help line; the answer echoes the typed name. An offline cached player can be given time.

Importance:
These commands are how time is sold or granted; wrong arithmetic is a loss for the server or the player.

Related code:
- `src/main/java/net/okocraft/tfly/command/subcommand/AddCommand.java`
- `src/main/java/net/okocraft/tfly/command/subcommand/SetCommand.java`

### CB-004: Starting flight (`resume`, `toggle`)

Description:
`/tfly resume [player]` and `/tfly toggle [player]` (stopped) start the flight if the world is enabled, time is left and the player is stopped: the server sets `allowFlight` and `flying`, the player is told "Flight mode started.", the countdown starts and `TFlyStartedEvent` is fired. Refusals are answered ("can't start flight mode there", "no remaining time", "already running"). A command that arrives while a start or stop is still being applied is answered "can't toggle now". Another player needs `tfly.command.toggle.other`.

Importance:
It is the plugin's purpose.

Related code:
- `src/main/java/net/okocraft/tfly/command/subcommand/ToggleCommand.java`
- `src/main/java/net/okocraft/tfly/player/TFlyController.java`

### CB-005: Stopping flight (`pause`, `toggle`, time-out)

Description:
`pause` and `toggle` (running) stop the countdown, switch the flight off and keep the time; `pause` when stopped is answered. The countdown takes one second per second and, when the time is used up, stops the flight the same way ("Flight mode stopped."). The same tick also ends the TFly flight of a player who lost the ability to fly by another cause (death, a game mode that cannot fly), without using more time.

Importance:
A flight that cannot be stopped, or time that is lost, is the plugin's main failure mode.

Related code:
- `src/main/java/net/okocraft/tfly/player/TFlyController.java`
- `src/main/java/net/okocraft/tfly/command/subcommand/ToggleCommand.java`

### CB-006: Enabled worlds

Description:
`enabled-worlds` of `config.yml` (default `world`) lists the worlds where flight may run, by world name or by key (`minecraft:the_nether`). `resume` is refused elsewhere, a running flight ends when the player changes to a world that is not enabled, and returning does not restart it.

Importance:
Servers use it to keep flight out of worlds where it would break the game.

Related code:
- `src/main/java/net/okocraft/tfly/config/TFlyConfig.java`
- `src/main/java/net/okocraft/tfly/listener/PlayerMonitor.java`

### CB-007: Game modes

Description:
Switching to creative or spectator mode stops the TFly flight and its countdown (without taking the game mode's own flight away), with the "stopped" message; the time is kept. Joining in creative or spectator mode never starts a flight automatically.

Importance:
Time must not run while the game mode already gives flight.

Related code:
- `src/main/java/net/okocraft/tfly/listener/PlayerMonitor.java`

### CB-008: Join, quit and automatic resume

Description:
A player who leaves while flying flies again when she returns (the stored flag `stoppedOnQuit` is false), with the time she had (no time is used while she is away). A player who paused, ran out of time or never started does not. Leaving stops the countdown. Stopping the server saves the players online as stopped.

Importance:
Without it a disconnect would cost the flight; with it a pause would be undone.

Related code:
- `src/main/java/net/okocraft/tfly/listener/PlayerMonitor.java`
- `src/main/java/net/okocraft/tfly/player/TFlyController.java`

### CB-009: Persistence

Description:
`plugins/TFly/players.dat` has one line `uuid,seconds,stoppedOnQuit` per player with time. It is read at start (a negative or unreadable time is none, a missing flag is `true`, a bad line is ignored) and written at shutdown and every minute; players without time are not written.

Importance:
It holds what players paid for.

Related code:
- `src/main/java/net/okocraft/tfly/data/storage/DatFileStorage.java`
- `src/main/java/net/okocraft/tfly/data/TFlyDataProvider.java`

### CB-010: Configuration and reload

Description:
`config.yml` (`notification.enable-action-bar`, `notification.time-to-notify`, `enabled-worlds`) is saved from the jar when missing and never overwritten; a missing key has its default. `/tfly reload` (`tfly.command.reload`) reads it and the language files again and answers that it did.

Importance:
Operators change these without restarting.

Related code:
- `src/main/java/net/okocraft/tfly/TFlyPlugin.java`
- `src/main/java/net/okocraft/tfly/config/TFlyConfig.java`
- `src/main/resources/config.yml`

### CB-011: Notifications

Description:
While a flight runs, the action bar shows "Flight Mode: X left" every second (unless disabled), and the chat gets "Your flight mode has X remaining." when the remaining time (after the second's decrement) is in `time-to-notify`. The start value itself is never announced; nothing is sent at 0 (the stop message comes instead).

Importance:
Players need the warning to land safely.

Related code:
- `src/main/java/net/okocraft/tfly/listener/TFlyEventListener.java`

### CB-012: `check`

Description:
`/tfly check <player>` (`tfly.command.check`, the player must be online) answers whether the player is flying by TFly (with the time left), flying by other means, or not flying.

Importance:
Administrators use it to tell the plugin's flight from a game mode's flight.

Related code:
- `src/main/java/net/okocraft/tfly/command/subcommand/CheckCommand.java`

### CB-013: Localization

Description:
Messages are English or Japanese by the client's language (other languages get English). `plugins/TFly/languages/en.properties` and `ja.properties` are written at start, and a message missing from a file is added back with its default text on load.

Importance:
Both languages are shipped; players read the messages, not the keys.

Related code:
- `src/main/java/net/okocraft/tfly/TFlyPlugin.java`
- `src/main/java/net/okocraft/tfly/message/MessageKeys.java`
- `src/main/resources/ja.properties`

### CB-014: Events

Description:
`TFlyStartedEvent` is fired when a flight starts, `TFlyProgressEvent` once per second while it runs, and `TFlyStoppedEvent` when it stops (they are what the notifications listen to).

Importance:
Other plugins can react to a flight.

Related code:
- `src/main/java/net/okocraft/tfly/event`

## Platform Dependency Points

### DP-001: Plugin metadata and loading

Platform:
Paper | Bukkit API

Usage:
`plugin.yml` (legacy format, api-version 1.16, `folia-supported`) declares the command `tfly` with the alias `timedfly` and ten permissions. `onLoad` saves the default config and loads the messages; `onEnable` loads the data, registers the listeners and the save task.

Affected behaviors:
- CB-001
- CB-009
- CB-010

Regression risks:
- The plugin fails to enable, or its command is not registered.
- The default configuration is not saved.

Relevant APIs / concepts:
- `plugin.yml`, `JavaPlugin#saveDefaultConfig`, `onLoad`/`onEnable`

Related code:
- `src/main/resources/plugin.yml`
- `src/main/java/net/okocraft/tfly/TFlyPlugin.java`

### DP-002: Player flight

Platform:
Paper | Bukkit API

Usage:
`Player#setAllowFlight`, `setFlying`, `getAllowFlight` and `isFlying`; the client learns about them from the `abilities` packet.

Affected behaviors:
- CB-004
- CB-005
- CB-007
- CB-012

Regression risks:
- The player's flight is not switched, or the client is not told.
- Game modes reset the ability in a way the countdown no longer notices.

Relevant APIs / concepts:
- `Player#setAllowFlight`, `Player#setFlying`, the abilities packet

Related code:
- `src/main/java/net/okocraft/tfly/player/TFlyController.java`

### DP-003: Scheduling

Platform:
Paper

Usage:
Paper has the Folia-style schedulers, so the plugin uses them on Paper too: the entity scheduler for start, stop and join, an async fixed-rate task every second for the countdown and every minute for the save, and the global region scheduler for the PlaceholderAPI hook. Real Folia region threading is not run.

Affected behaviors:
- CB-004
- CB-005
- CB-008

Regression risks:
- Start or stop tasks are dropped or run too late; the countdown drifts or stops.

Relevant APIs / concepts:
- `Entity#getScheduler`, `AsyncScheduler#runAtFixedRate`, `GlobalRegionScheduler`

Related code:
- `src/main/java/net/okocraft/tfly/scheduler`

### DP-004: Player and plugin events

Platform:
Paper | Bukkit API

Usage:
`PlayerJoinEvent`, `PlayerQuitEvent`, `PlayerChangedWorldEvent`, `PlayerRespawnEvent` and `PlayerGameModeChangeEvent` (monitor priority), and the plugin's own events.

Affected behaviors:
- CB-006
- CB-007
- CB-008
- CB-014

Regression risks:
- A lifecycle event stops reaching the plugin, so a flight is not resumed, ended or counted correctly.

Relevant APIs / concepts:
- `PlayerJoinEvent`, `PlayerQuitEvent`, `PlayerChangedWorldEvent`, `PlayerGameModeChangeEvent`, `Event#callEvent`

Related code:
- `src/main/java/net/okocraft/tfly/listener/PlayerMonitor.java`
- `src/main/java/net/okocraft/tfly/event`

### DP-005: Adventure translation and client locale

Platform:
Paper

Usage:
Messages are MiniMessage texts registered with Adventure's `GlobalTranslator` through mcmsgdef (relocated), per client locale; the action bar is `Player#sendActionBar`.

Affected behaviors:
- CB-011
- CB-013

Regression risks:
- Keys are shown instead of texts, a placeholder is not replaced, the locale is not applied.

Relevant APIs / concepts:
- `GlobalTranslator`, MiniMessage, `Player#locale`

Related code:
- `src/main/java/net/okocraft/tfly/message/MessageKeys.java`
- `src/main/java/net/okocraft/tfly/TFlyPlugin.java`

### DP-006: Commands and permissions

Platform:
Paper | Bukkit API

Usage:
The command is a legacy `plugin.yml` command executed by `onCommand`; every permission is checked with `Permissible#hasPermission` against the defaults of `plugin.yml`, granted through LuckPerms.

Affected behaviors:
- CB-001
- CB-002
- CB-003
- CB-004
- CB-012

Regression risks:
- Permission defaults change, so players gain or lose access.

Relevant APIs / concepts:
- `plugin.yml` permissions, `CommandSender#hasPermission`

Related code:
- `src/main/resources/plugin.yml`
- `src/main/java/net/okocraft/tfly/command/TFlyCommand.java`

### DP-007: PlaceholderAPI

Platform:
PlaceholderAPI (optional)

Usage:
A `PlaceholderExpansion` with the identifier `tfly` is registered one tick after enable when PlaceholderAPI is enabled.

Affected behaviors:
- CB-002

Regression risks:
- The expansion is not registered, or answers in the wrong language.

Relevant APIs / concepts:
- `PlaceholderExpansion#onPlaceholderRequest`

Related code:
- `src/main/java/net/okocraft/tfly/hook/PlaceholderAPIHook.java`

### DP-008: File storage and the offline-player cache

Platform:
Paper | Java

Usage:
`players.dat` is read with `Files.newBufferedReader` and written with `Files.newBufferedWriter`; players that are not online are found with `Bukkit#getOfflinePlayerIfCached`.

Affected behaviors:
- CB-002
- CB-003
- CB-009

Regression risks:
- Time is lost at restart, or a bad line breaks loading.

Relevant APIs / concepts:
- `Bukkit#getOfflinePlayerIfCached`, `usercache.json`

Related code:
- `src/main/java/net/okocraft/tfly/data/storage/DatFileStorage.java`

## Baseline Smoke Tests

### OP-000: TFly enables, saves its default files and registers its placeholder

Purpose:
Verify that the plugin enables on the current Paper runtime and saves its defaults.

Setup:
1. Server with LuckPerms and PlaceholderAPI; Alice joins.

Operation:
1. Read the server log and the data folder.

Pass criteria:
- "Enabling TFly" appears once.
- `config.yml` has the packaged defaults; `languages/en.properties` and `ja.properties` exist.
- PlaceholderAPI logs that it registered the `tfly` expansion.
- No TFly line is an error and TFly is not disabled again.

Covers:
- DP-001
- DP-007
- CB-010
- CB-013

### BT-001: Remaining time is shown for oneself and others, in the right words

Purpose:
Verify `/tfly remaining`, the time format and the `.other` rule.

Setup:
1. Alice, Bob, Cleo (default permissions); Olga has `tfly.command.remaining.other`.

Operation:
1. Alice asks with no time, then with 1, 60, 3600, 3661, 7200 and 100000 seconds (set by the console), then with her own name in other case, then for Bob and for `Nobody`.
2. Olga asks for Bob (online, then offline), Cleo (no time) and `Nobody`; the console asks for Alice.

Pass criteria:
- "You have no remaining time for flight mode." without time; the times read "1 second", "1 minute", "1 hour", "1 hour 1 minute 1 second", "2 hours", "27 hours 46 minutes 40 seconds".
- Her own name needs no permission; asking for Bob or for `Nobody` is answered with `tfly.command.remaining.other`.
- Olga reads "Bob has 1 minute 30 seconds left." online and offline, Cleo's none, "The player named Nobody cannot be found."; the console reads Alice's time.

Covers:
- CB-002
- DP-006
- DP-008

### BT-002: add and set change the time and reject bad input

Purpose:
Verify the arithmetic and the argument handling of the two administrator commands.

Setup:
1. Olga has `tfly.command.add` and `tfly.command.set` (every administrator node through LuckPerms); Alice, Bob, Carol online.

Operation:
1. Olga runs `add Alice 90`, `add alice 10`, `add Alice -5`, `set Alice 30`, `set Alice -7`, bad numbers (`abc`, `1.5`), unknown players, missing arguments.
2. Bob leaves; Olga adds 20 seconds to him; Olga sets Alice to 100 and adds 9223372036854775807.
3. Carol runs `add Carol 100`.

Pass criteria:
- add adds, accepts another case of the name (echoing it as typed), and treats a negative number as 0; set replaces and a negative number leaves none.
- Bad numbers are answered with a message ending "is not valid number.", also when the player does not exist; an unknown player is "cannot be found"; missing arguments show the command's help line; none of these changes the time.
- An offline player gets the time; a huge addition saturates (2562047788015215 hours 30 minutes 7 seconds) instead of going negative.
- Carol is told `tfly.command.add` is missing and has no time.

Covers:
- CB-003
- CB-002
- CB-001
- DP-006
- DP-008

### BT-003: Flight starts, counts down with notifications, and ends when the time is used up

Purpose:
Verify the whole life cycle of a flight, what the player is told, and the events.

Setup:
1. `config.yml` with `time-to-notify: [3, 2]`; Alice has 6 seconds; listeners for the three events.

Operation:
1. Alice runs `/tfly resume`, the console runs `/tfly check Alice`, and Alice waits for the flight to end.
2. Alice runs `/tfly remaining` and `/tfly resume` again.

Pass criteria:
- On resume the server reports `mayfly` and `flying`, the client was told, "Flight mode started." arrives, `check` says "flying by TFly", one start event.
- The action bar counts 5, 4, 3, 2, 1; chat announces 3 and 2 seconds and nothing else; five progress events.
- At the end the server and the client show no flight, "Flight mode stopped." arrives, events are start, five progress, stop; no action bar arrives afterwards.
- No time is left and resume is refused with "You don't have remaining time for flight mode."

Covers:
- CB-004
- CB-005
- CB-011
- CB-012
- CB-014
- DP-002
- DP-003
- DP-004

### BT-004: pause, resume and toggle start and stop the flight and keep the time

Purpose:
Verify stopping on request, the "already" answers and that paused time does not run.

Setup:
1. Alice has 50 seconds.

Operation:
1. Alice runs `pause`, `resume`, `resume`, `pause`, then waits, then `toggle` twice.

Pass criteria:
- `pause` when stopped: "Flight mode is already stopped."; `resume` starts the flight (server and client) and the time runs down; `resume` again: "Flight mode is already running."
- `pause` stops the flight (server and client) and the time is the same after a 2.5 s window (the time had run down while flying).
- `toggle` starts a stopped flight and stops a running one.

Covers:
- CB-004
- CB-005
- DP-002

### BT-005: Every subcommand checks its permission and the help lists only what the sender may use

Purpose:
Verify defaults and denials, help, alias and case.

Setup:
1. Plain (no grants), Olga (all administrator nodes), Locked (`tfly.command` false), NoHelp (`tfly.command.help` false).

Operation:
1. Plain asks for help (`/tfly`, `/tfly foo`, `/timedfly HELP`) and tries `ADD`, `set`, `check`, `reload`, `pause Olga` and `remaining`.
2. Olga and the console ask for help; Locked and NoHelp try.

Pass criteria:
- Plain's help is help, pause, remaining, resume, toggle, in that order; add, set, check and reload and pausing another player are refused with their own nodes; `remaining` works.
- Olga and the console see all nine subcommands, alphabetically.
- Locked is refused with `tfly.command`; NoHelp is refused with `tfly.command.help` for no argument and an unknown subcommand, and can still use `remaining`.

Covers:
- CB-001
- DP-006

### BT-006: An administrator controls and checks another player's flight

Purpose:
Verify `resume`/`pause`/`toggle` with a player name, the `.other` permission and `check`.

Setup:
1. Olga has `tfly.command.toggle.other` and `tfly.command.check`; Alice has 50 seconds; Bob (no grants), Cleo (creative, flying by her client), Dave (no time).

Operation:
1. Olga resumes Alice twice, checks Alice, Bob, Cleo and `Nobody`, pauses Alice twice, toggles her, resumes Dave and `Nobody`.
2. Bob runs `/tfly pause Alice`.

Pass criteria:
- Alice flies and is told; Olga is told "Alice's flight mode is already running." / "already stopped."
- check: "Alice is flying by TFly. (Remaining: ...)", "Bob is not flying.", "Cleo is flying, but not using TFly.", "cannot be found" for `Nobody`.
- Dave: "Dave does not have remaining time for flight mode."; `Nobody`: cannot be found.
- Bob is refused with `tfly.command.toggle.other` and Alice keeps flying.

Covers:
- CB-004
- CB-005
- CB-012
- CB-001
- DP-006

### BT-007: Changing the game mode, dying and losing the ability to fly end the TFly flight and keep the time

Purpose:
Verify the other ways a flight ends.

Setup:
1. Alice, Bob, Cleo and Dave have 50 seconds and fly by TFly.

Operation:
1. The console sets Alice to creative, Bob to adventure (then survival), kills Cleo (she respawns), sets Dave to spectator.

Pass criteria:
- Alice is told the flight stopped, keeps the creative flight, `check` shows no TFly flight, her time is the same after 2.5 s (Cleo's was still running down at the start).
- Bob is told, cannot fly on the server, and `resume` works in survival.
- Cleo died, is told, cannot fly, has time left, and `resume` works.
- Dave is told and `check` shows no TFly flight.

Covers:
- CB-005
- CB-007
- DP-002
- DP-004

### BT-008: Flight is limited to the worlds of enabled-worlds, by name or by key

Purpose:
Verify the world list.

Setup:
1. Default configuration (`world`); Alice has 1000 seconds; a stone platform in the nether.

Operation:
1. Alice flies and the console moves her to the nether; she resumes there and is brought back; she resumes.
2. `enabled-worlds` becomes `minecraft:the_nether` and the console reloads; Alice resumes in the overworld, then in the nether.
3. `enabled-worlds` becomes `[]`; she resumes in both.

Pass criteria:
- Moving to the nether ends the flight (server, client, message); resume there: "You can't start flight mode there."; back in the overworld the flight does not restart by itself and `resume` works.
- With the key, the overworld is refused and the nether starts a flight.
- With an empty list both are refused.

Covers:
- CB-006
- CB-010
- DP-002
- DP-004

### BT-009: A player who left while flying flies again on return; one who paused or ran out does not

Purpose:
Verify the automatic resume.

Setup:
1. Alice flies; Bob started and paused; Cleo ran out of time and was given more; Dave never started. All have 50 seconds at the end.

Operation:
1. All leave; 12 seconds later Alice returns, then the others.

Pass criteria:
- Alice flies again, is told, and less time was lost than the seconds she was away.
- Bob, Cleo and Dave cannot fly, are not told a flight started, and have all their time.

Covers:
- CB-008
- DP-002
- DP-004

### BT-010: The time is kept in players.dat, read tolerantly, and survives a restart

Purpose:
Verify the file format, tolerant reading, and persistence over a graceful restart.

Setup:
1. A `players.dat` with a valid line (flag true), a line to resume (flag false), a negative time, a bad UUID, a UUID only and a bad time.

Operation:
1. The players join; the console pauses Bob and sets him to 0, adds time to Alice and Dave, gives Cleo 40 seconds and she flies and leaves.
2. The server stops gracefully and the file is read; it starts again and Cleo, Alice and Dave return.

Pass criteria:
- Alice has 100 seconds and does not fly; Bob flies from the join; the negative, missing and bad times are none.
- The file has exactly four lines: Alice 120 seconds `true`, Dave 30 seconds `true`, Frank 70 seconds `true` (a missing flag is `true`), Cleo about 40 seconds `false`; Bob (0), Erin and the bad UUID have none.
- After the restart Cleo flies again, Alice has 2 minutes, Dave 30 seconds.

Covers:
- CB-009
- CB-008
- DP-008

### BT-011: config.yml sets the action bar and the notification times, and /tfly reload applies edits

Purpose:
Verify the configuration effects and the reload.

Setup:
1. `config.yml` with `enable-action-bar: false`, `time-to-notify: [4]`.

Operation:
1. Alice flies 7 seconds; the file becomes `true` and `[2]`, the console reloads, Alice flies again; the file loses all keys, the console reloads, Alice flies again.

Pass criteria:
- First flight: no action bar, one announcement for 4 seconds.
- Second: action bar 6 to 1, one announcement for 2 seconds; the reload is reported.
- Third (no keys): action bar 6 to 1, announcements for 3, 2 and 1 seconds (the defaults).

Covers:
- CB-010
- CB-011
- CB-006

### BT-012: Messages follow the client language, and a language file missing a key is repaired on reload

Purpose:
Verify localization and the repair of a language file.

Setup:
1. Alice (`en_US`), Jun (`ja_JP`), Frank (`fr_FR`) have 3661 seconds.

Operation:
1. Each asks `/tfly remaining`; Jun asks for help.
2. The `no-permission` line is deleted from `languages/en.properties` and the console reloads; Alice tries `/tfly add`.

Pass criteria:
- Jun reads "残り 1時間 1分 1秒 あります。" and a Japanese help line; Alice and Frank read English.
- After the reload the message works and the line is back in the file with its default text.

Covers:
- CB-013
- DP-005

### BT-013: PlaceholderAPI shows the remaining time in the player's language

Purpose:
Verify the `tfly` expansion.

Setup:
1. Alice and Jun (`ja_JP`) have 3661 seconds; Cleo has none; Bob has time and leaves.

Operation:
1. The console runs `papi parse <name> %tfly_remaining%` for each; Alice's time is changed to 59.

Pass criteria:
- "1 hour 1 minute 1 second", "1時間 1分 1秒", "None", "59 seconds"; an empty answer for Bob.

Covers:
- DP-007
- CB-002

### BT-014: A second flight command in the same tick as the first is refused with a retry message

Purpose:
Verify the transient state: a command that arrives before a start is applied.

Setup:
1. Alice has 50 seconds.

Operation:
1. Alice sends `/tfly resume` and `/tfly pause` back to back; afterwards `/tfly pause`.

Pass criteria:
- She is told "You can't toggle flight mode now. Please try again." and "Flight mode started."; she is not told the flight stopped; she flies.
- The later `pause` stops the flight.

Covers:
- CB-004
- CB-005
- DP-003

## Plan items awaiting an owner decision

These plan items are written with the behavior the author considers correct. Their scenarios are marked `skip` and run only with `--only <id>` or `--include-skipped`; their results never count. The details and questions are in [Undecided behaviour (skipped scenarios)](#undecided-behaviour-skipped-scenarios).

### BT-015: Setting the time to 0 while a player flies leaves no negative time behind

Purpose:
After `set <flying player> 0` and the end of the flight, adding 5 seconds gives 5 seconds.

Setup:
1. Alice flies with 50 seconds.

Operation:
1. The console sets Alice to 0; after the flight ended it adds 5 seconds.

Pass criteria:
- "Flight mode stopped." arrives; `add` reports "(Now: 5 seconds)."

Covers:
- CB-003
- CB-005

### BT-016: Resuming in creative mode does not use up the time

Purpose:
A creative player does not need time to fly, so the time should not run down.

Setup:
1. Cleo is in creative mode with 50 seconds.

Operation:
1. The console runs `/tfly resume Cleo`; the time is read right after and 2.5 seconds later.

Pass criteria:
- The time is the same.

Covers:
- CB-004
- CB-007

### BT-017: A player flying when the server stops flies again when she returns after the restart

Purpose:
A restart should treat a flying player like one who left while flying (BT-009, BT-010).

Setup:
1. Alice flies with 1000 seconds.

Operation:
1. The server stops with Alice online and starts again; Alice joins.

Pass criteria:
- Alice flies on the server.

Covers:
- CB-008

### BT-018: Naming oneself in resume, pause and toggle needs no permission for other players

Purpose:
`/tfly resume alice` typed by Alice should work like `/tfly resume` (as `/tfly remaining alice` does).

Setup:
1. Alice has default permissions and 50 seconds.

Operation:
1. `remaining alice` (control), `resume alice`, `toggle Alice`, `pause ALICE`.

Pass criteria:
- The three commands behave as without the name.

Covers:
- CB-004
- CB-001

### BT-019: /tfly reload reports a config.yml it could not read, and keeps the previous settings

Purpose:
A reload that failed should say so and keep what worked before.

Setup:
1. `enabled-worlds` is the nether only, reloaded; then the file is made invalid YAML.

Operation:
1. The console reloads; Alice resumes in the overworld.

Pass criteria:
- The failure message is shown, the success message is not, and the overworld is still refused.

Covers:
- CB-010

### BT-020: A flight that ended by a game mode change, a death or a pause is not resumed by leaving and returning

Purpose:
Every kind of stopped flight should behave the same when the player leaves and returns.

Setup:
1. Alice, Bob, Cleo, Dave fly with 1000 seconds.

Operation:
1. Alice goes to adventure (then survival), Bob dies, Cleo pauses, Dave keeps flying; all leave and return.

Pass criteria:
- Dave flies again (control); Alice, Bob and Cleo do not.

Covers:
- CB-008
- CB-005

### BT-021: The invalid-number message names the argument that was typed

Purpose:
The answer to `/tfly add Olga abc` says which text is not a number.

Setup:
1. Olga has the administrator nodes.

Operation:
1. Olga runs `/tfly add Olga abc`.

Pass criteria:
- The answer is "abc is not valid number."

Covers:
- CB-003

### BT-022: Pausing a flight started in creative mode keeps the creative flight

Purpose:
`pause` should end TFly's flight without taking the game mode's own flight away.

Setup:
1. Cleo is in creative mode with 1000 seconds and resumed.

Operation:
1. The console pauses Cleo.

Pass criteria:
- Cleo, still in creative mode, may fly.

Covers:
- CB-005
- CB-007

### BT-023: /tfly reload applies edited language files

Purpose:
After editing `languages/en.properties` and `ja.properties` and reloading, the new texts are shown.

Setup:
1. Alice (`en_US`) and Jun (`ja_JP`) have 3661 seconds.

Operation:
1. `command.remaining.time.self` is changed in both files; the console reloads; both ask `/tfly remaining`.

Pass criteria:
- Each reads the edited text.

Covers:
- CB-013
- CB-010

## Undecided behaviour (skipped scenarios)

Each case: the behaviour the scenario expects, what was observed (source, run evidence of `run --include-skipped`), why it is undecided or looks like a bug, and the suggested fix or the question for the owner. Paths are under `src/main/java/net/okocraft/tfly`.

### BT-015: set 0 on a flying player leaves -1
- Expected: after `/tfly set Alice 0` and the end of the flight, `/tfly add Alice 5` gives 5 seconds.
- Observed: `player/TFlyController.java:144` `decrementTime()` is not clamped; the next tick makes it -1, so `add` reports "(Now: 4 seconds)." (run: `added=["5 second(s) added to Alice (Now: 4 seconds)."]`).
- Why: a bug in practice (one second lost; `set` and `add` clamp their input, the tick does not).
- Suggestion: stop without decrementing when the stored time is already below 1 (or clamp at 0 in `TFlyData.decrementTime`).

### BT-016: resume in creative mode consumes time
- Expected: the time does not run down for a creative player (resume refused, or the timer not running).
- Observed: `command/subcommand/ToggleCommand.java` `resume` and `TFlyController.start0` check neither game mode, while `listener/PlayerMonitor.java:47-51` (join) and `:82` (game mode change) avoid creative/spectator. Run: `first=50 later=47` after 2.5 s.
- Why: the join and game-mode paths show the intent; the command path was probably forgotten. But it may be wanted ("flight time also in creative").
- Question: refuse `resume`/`toggle` in creative and spectator (message), or let the timer not run?

### BT-017: flying at server stop does not resume after the restart
- Expected: a player flying when the server stops flies again when she returns, as one who left while flying does (BT-010).
- Observed: `player/TFlyController.java:99` `stopAll` sets `stoppedOnQuit(true)` for online players, so `players.dat` has `...,true` and nothing resumes (run: `flies=false`).
- Why: probably intended ("stopAll" at shutdown), but it makes a restart different from a disconnect.
- Question: should a restart resume flights? If yes, drop the `stoppedOnQuit(true)` in `stopAll`.

### BT-018: naming oneself needs `.other` in resume/pause/toggle
- Expected: `/tfly resume alice` typed by Alice works like `/tfly resume` (as `/tfly remaining alice` does).
- Observed: `command/subcommand/ToggleCommand.java:56` `self = args.length == 1`; the other-permission check follows: "You don't have the permission: tfly.command.toggle.other" for resume, toggle and pause (run).
- Why: inconsistent with `RemainingCommand` (`equalsIgnoreCase(sender name)`).
- Suggestion: treat a name equal to the sender's as self.

### BT-019: reload with broken config.yml says success
- Expected: the failure message and the previous settings kept.
- Observed: `TFlyPlugin.java:146-158`: `reloadConfig()` logs "Cannot load plugins/TFly/config.yml" and continues with the defaults; only a message-loading IOException returns false. Run: success message "config.yml and languages have been reloaded!" and `resume` in the overworld started (the previous nether-only setting was lost).
- Suggestion: load and validate the file before swapping (`YamlConfiguration.loadConfiguration` plus a check), return false on failure.

### BT-020: flights ended by adventure mode or death resume after leaving and returning
- Expected: no stopped flight resumes on return (only a player who left while flying).
- Observed: `TFlyController.tick` (line ~132-141) stops without `stoppedOnQuit(true)`, while `stop0` (line 77) sets it. Run: Alice (adventure) and Bob (died) fly again after returning; Cleo (paused) does not.
- Question: which is intended? Suggestion: set `stoppedOnQuit(true)` in the tick's flight-lost branch.

### BT-021: invalid-number message shows `<argument>`
- Expected: "abc is not valid number."
- Observed: the answer is "<argument> is not valid number." (`message/MessageKeys.java:21,36`: the placeholder is named `argument`, which MiniMessage treats as its own translation-argument tag; every other placeholder name works).
- Suggestion: rename the placeholder (for example `value`) in `MessageKeys` and `ja.properties`.

### BT-022: pause takes creative flight away
- Expected: after `pause` a creative player may still fly.
- Observed: `TFlyController.java:73` `setAllowFlight(false)` regardless of game mode; run: `mayfly` false after pause (abilities flags 13 to 9).
- Why: follows from BT-016 (resume in creative); also removes flight another source granted.
- Suggestion: skip the flight switch-off in creative/spectator (or refuse resume there).

### BT-023: reload does not apply edited language files
- Expected: after editing `languages/en.properties` and `ja.properties` and `/tfly reload`, the new texts show.
- Observed: the reload is reported, missing keys are written back (BT-012) but the texts stay the old ones (run).
- Why: the new translation store is probably not replacing the registered one (`TFlyPlugin.loadMessages` calls `loadAndRegister` again with the same key).
- Question: bug, or is a restart required (then the reload message is misleading)?

## Conditional Test Areas

### CT-001: Flight and ability API

Trigger:
A Minecraft or Paper update changes `allowFlight`, `flying`, game mode abilities or the abilities packet.

Related dependency points:
- DP-002

Possible regressions:
- The flight is not switched, or not removed at the end.

Recommended verification:
Run BT-003, BT-004 and BT-007.

### CT-002: Schedulers

Trigger:
Paper changes the entity, async or global scheduler.

Related dependency points:
- DP-003

Possible regressions:
- The countdown stops or drifts; a start or stop task is dropped.

Recommended verification:
Run BT-003, BT-009 and BT-014. The Folia region threading itself is not covered; run the plugin on Folia by hand before a release that touches it.

### CT-003: Messages and translation

Trigger:
Paper changes Adventure or MiniMessage, or the plugin changes mcmsgdef.

Related dependency points:
- DP-005

Possible regressions:
- A message shows an unresolved placeholder (see BT-021) or the wrong language.

Recommended verification:
Run BT-001, BT-002, BT-012 and BT-013 (and BT-021 once decided).

### CT-004: Permissions

Trigger:
Paper changes legacy command or permission default handling.

Related dependency points:
- DP-006

Possible regressions:
- Players gain or lose commands.

Recommended verification:
Run BT-005 and BT-006.

### CT-005: PlaceholderAPI

Trigger:
PlaceholderAPI is updated.

Related dependency points:
- DP-007

Possible regressions:
- The expansion is not registered or answers differently.

Recommended verification:
Run OP-000 and BT-013.

## Not automated

- Flight physics and rendering on a real client: the bots send no movement; what is observed is the server's ability and the abilities packet. That the time keeps counting while the player stands on the ground is a design property (not a bug claim) and is not asserted.
- Tab completion of subcommands and player names: the harness bots get no answer to `tab_complete` (documented limitation of the tool). `pause`, `resume` and `toggle` offer no player names although they accept one.
- The one-minute autosave of `players.dat`: a 60 second wait per run; the save at shutdown and the format are covered by BT-010.
- Folia region threading: the E2E server is Paper; Paper uses the same Folia-style schedulers (DP-003).
- A `players.dat` with invalid bytes or that is a directory, and a failure to load the language files: they need files the harness cannot create or break the data folder; the tolerant reading of ordinary bad lines is BT-010.
- A quit between a `pause` and the next tick, and a start and stop in the same tick: one-tick races; BT-014 covers the retry message of the first.
- Respawning into another world (`PlayerRespawnEvent` sees the world of death): needs a bed or anchor in another dimension; the world-change path is BT-008.
- Joining in creative or spectator mode with a stored "resume" flag: the game mode of an offline player cannot be set, and changing it while she flies resets the flag.

## Test Design Notes

- The countdown runs on the wall clock in steps of one second; the scenarios compare sequences (5, 4, 3, 2, 1) or windows of two and a half seconds, never exact times.
- A command sent before the previous start or stop was announced would be answered "can't toggle now"; every sequence waits for the message first.
- Vanilla kicks a player who hovers without the ability to fly, so the scenarios that teleport a player stop her on a stone platform or on the ground.
- Console commands arrange state (time, game mode, kills); the behavior under test goes through the bots, except where the console is the sender under test.

## Maintenance Rules

Update this file when:

- A Core Behavior is added, removed, or changed.
- The plugin's dependency on Minecraft, Paper, PlaceholderAPI or LuckPerms changes.
- A new regression is found.
- A baseline test proves unstable or redundant.
- An important issue is found that the baseline tests cannot detect.
- The owner decides an undecided item: remove its `skip`, change its expectation or delete the scenario and plan item.
