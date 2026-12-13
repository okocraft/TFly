import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { E2eEnv, TestBot } from "@okocraft/paper-e2e";

/** The packets that show flight to the client (abilities) and the action bar of the countdown. */
export const FLIGHT_PACKETS = /abilities|action_bar/;

/** A bot that records what the client is told about flight. */
export function flightBot(
  username: string,
  options: { locale?: string; autoRespawn?: boolean } = {},
) {
  return { username, recordPackets: FLIGHT_PACKETS, ...options };
}

/** How long the console gets to answer a command (it answers within a tick). */
export const CONSOLE_ANSWER_MS = 700;

/** How long a flight start or stop may take to show on the server (an entity-scheduler task and a tick). */
export const FLIGHT_CHANGE_TIMEOUT_MS = 5_000;

/** The countdown runs on the wall clock in steps of one second; a "nothing changes" window is longer than that. */
export const COUNTDOWN_WINDOW_MS = 2_500;

/** The permission nodes the plugin checks. */
export const ADMIN_NODES = [
  "tfly.command.add",
  "tfly.command.set",
  "tfly.command.check",
  "tfly.command.reload",
  "tfly.command.toggle.other",
  "tfly.command.remaining.other",
] as const;

/** Grants the administrator nodes to a player through LuckPerms (never `op`). */
export async function makeAdmin(env: E2eEnv, name: string): Promise<void> {
  for (const node of ADMIN_NODES) {
    await env.permission(name, node, "true");
  }
}

/** What the console answered to a command, without the log prefix. */
export async function console(env: E2eEnv, command: string): Promise<string[]> {
  const lines = await env.server.run(command, CONSOLE_ANSWER_MS);
  return lines.map((line) => line.replace(/^\[[^\]]*\]: ?/, ""));
}

/** Sets a player's flight time through the console. */
export async function setTime(env: E2eEnv, name: string, seconds: number): Promise<string[]> {
  return console(env, `tfly set ${name} ${seconds}`);
}

/** The server's own view of a player's flight ability (abilities of the player data). */
export async function serverFlight(
  env: E2eEnv,
  name: string,
): Promise<{ mayfly: boolean; flying: boolean }> {
  const has = (nbt: string) =>
    env.matches(`minecraft:execute if entity @a[name=${name},nbt={abilities:{${nbt}}}]`);
  return { mayfly: (await has("mayfly:1b")) > 0, flying: (await has("flying:1b")) > 0 };
}

/** Waits until the server reports a player's flight as given. */
export async function waitServerFlying(
  env: E2eEnv,
  name: string,
  flying: boolean,
): Promise<boolean> {
  return env.waitUntil(
    async () => (await serverFlight(env, name)).flying === flying,
    FLIGHT_CHANGE_TIMEOUT_MS,
  );
}

/** Bit of the abilities packet flags: the player may fly. */
const FLAG_MAY_FLY = 4;
/** Bit of the abilities packet flags: the player is flying. */
const FLAG_FLYING = 2;

/** The `flags` of every abilities packet a bot received, in order. */
export function abilityFlags(bot: TestBot): number[] {
  return bot.packets
    .filter((p) => p.name === "abilities")
    .map((p) => (p.data as { flags: number }).flags);
}

/** What the client was last told about flight (null when it was told nothing). */
export function clientFlight(bot: TestBot): { mayfly: boolean; flying: boolean } | null {
  const flags = abilityFlags(bot).at(-1);
  return flags === undefined
    ? null
    : { mayfly: (flags & FLAG_MAY_FLY) !== 0, flying: (flags & FLAG_FLYING) !== 0 };
}

interface Nbt {
  type: string;
  value: unknown;
}

/** The plain text of a text component in the network NBT form (`text`, `""` and `extra`). */
function nbtText(node: Nbt | undefined): string {
  if (node === undefined) {
    return "";
  }
  if (node.type === "string") {
    return node.value as string;
  }
  if (node.type === "list") {
    const list = node.value as { type: string; value: unknown[] };
    return list.value
      .map((item) => (list.type === "string" ? (item as string) : compoundText(item)))
      .join("");
  }
  return compoundText(node.value);
}

function compoundText(value: unknown): string {
  const c = value as Record<string, Nbt>;
  return nbtText(c["text"]) + nbtText(c[""]) + nbtText(c["extra"]);
}

/** The plain texts of the action bar packets a bot received, in order. */
export function actionBars(bot: TestBot): string[] {
  return bot.packets
    .filter((p) => p.name === "action_bar")
    .map((p) => nbtText((p.data as { text: Nbt }).text));
}

/** How many seconds the "Flight Mode: ... left" action bar texts show (`1 minute 3 seconds` is not parsed). */
export function barSeconds(texts: readonly string[]): number[] {
  return texts.map((text) => {
    const match = /(\d+) seconds? left/.exec(text);
    return match === null ? -1 : Number(match[1]);
  });
}

/** The bot's received chat as plain texts (a copy, safe to keep in evidence). */
export function chat(bot: TestBot): string[] {
  return [...bot.received().messages];
}

/** A command a player sends, and the chat the player received in answer (the console buffers are cleared first). */
export async function ask(env: E2eEnv, bot: TestBot, command: string): Promise<string[]> {
  await env.act(() => bot.chat(command), { until: () => bot.messages.length > 0 });
  return chat(bot);
}

/** The seconds a player has left (under one minute), read through the console; null when none or not in seconds only. */
export async function secondsLeft(env: E2eEnv, name: string): Promise<number | null> {
  const lines = await console(env, `tfly remaining ${name}`);
  const match = lines.map((l) => /^\S+ has (\d+) seconds? left\.$/.exec(l)).find((m) => m !== null);
  return match === undefined || match === null ? null : Number(match[1]);
}

/** What a client sends when its player starts flying in creative mode (the serverbound abilities packet with the flying flag). */
export function clientStartsFlying(bot: TestBot): void {
  const client = Reflect.get(bot.raw, "_client") as { write(name: string, params: unknown): void };
  client.write("abilities", { flags: FLAG_FLYING });
}

/** Replaces the plugin's config.yml on the running server (a `/tfly reload` applies it). */
export function writeConfig(env: E2eEnv, yaml: string): void {
  writePluginFile(env, "config.yml", yaml);
}

/** A file of the plugin's data folder, or an empty text when it does not exist (as without the plugin). */
export function readPluginFile(env: E2eEnv, path: string): string {
  const file = `${env.server.dir}/plugins/TFly/${path}`;
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

/** Writes a file of the plugin's data folder, creating the folder. */
export function writePluginFile(env: E2eEnv, path: string, text: string): void {
  const file = `${env.server.dir}/plugins/TFly/${path}`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** A config.yml with the given enabled worlds and the other settings of the packaged default. */
export function configWithWorlds(worlds: readonly string[]): string {
  return [
    "notification:",
    "  enable-action-bar: true",
    "  time-to-notify: [60, 30, 3, 2, 1]",
    worlds.length === 0 ? "enabled-worlds: []" : "enabled-worlds:",
    ...worlds.map((w) => `  - ${w}`),
    "",
  ].join("\n");
}
