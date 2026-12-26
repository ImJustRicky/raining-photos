import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { HOME, readJson, writeJson } from "./store.ts";
import { idIn, isAlive } from "./t3.ts";

/** A question an agent waits with, which does not stand in its log. */
export type Ask = {
  id: string;
  at: number;
  /** What it wants to do, when that is known. */
  what?: string;
  /** Answered as soon as the log goes on. Otherwise the file is taken away. */
  untilLog?: boolean;
};

const folder = (home = HOME) => join(home, "asks");

/** For the hook of Codex, which gets the question on standard input. */
export function noteAsk(input: string, home = HOME) {
  const { session_id, tool_input } = JSON.parse(input) as {
    session_id?: string;
    tool_input?: { description?: unknown };
  };
  const id = idIn(session_id ?? "");
  if (!id) return;
  mkdirSync(folder(home), { recursive: true, mode: 0o700 });
  const what = tool_input?.description;
  const ask: Ask = { id, at: Date.now(), untilLog: true };
  if (typeof what === "string") ask.what = what;
  writeJson(join(folder(home), `${id}.json`), ask);
}

/** Questions that hooks and plugins have noted. */
export function notedAsks(home = HOME) {
  const asks = new Map<string, Ask>();
  let names: string[] = [];
  try {
    names = readdirSync(folder(home));
  } catch {
    // Nobody has asked yet.
  }
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const path = join(folder(home), name);
    const ask = readJson<Partial<Ask>>(path, {});
    if (!ask.id || !ask.at) continue;
    if (Date.now() - ask.at > 24 * 60 * 60_000) rmSync(path, { force: true });
    else asks.set(ask.id.toLowerCase(), ask as Ask);
  }
  return asks;
}

/**
 * Claude Code writes down what each open session waits for. A dialog the
 * person opened themselves is no question.
 */
export function claudeAsks(folders: string[]) {
  const asks = new Map<string, string>();
  for (const at of folders) {
    let names: string[] = [];
    try {
      names = readdirSync(at);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!/^\d+\.json$/.test(name)) continue;
      const { sessionId, status, waitingFor, pid } = readJson<{
        sessionId?: string;
        status?: string;
        waitingFor?: string;
        pid?: number;
      }>(join(at, name), {});
      if (status !== "waiting" || !sessionId || waitingFor === "dialog open")
        continue;
      if (isAlive(pid)) asks.set(sessionId.toLowerCase(), waitingFor ?? "");
    }
  }
  return asks;
}

export const opencodePlugins = () =>
  join(
    process.env["XDG_CONFIG_HOME"] ?? join(homedir(), ".config"),
    "opencode",
    "plugins",
  );

/** OpenCode tells its plugins when it asks and when it was answered. */
export const pluginFor = (
  asks: string,
) => `// Shows on Raining Photos when OpenCode waits for your permission.
// Made by \`rain setup\`, taken away by \`rain remove\`.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const folder = ${JSON.stringify(asks)};
const open = new Map();

export default {
  id: "raining-photos",
  setup(ctx) {
    const stop = new AbortController();
    const types = ["permission.asked", "permission.replied"];
    void (async () => {
      const events = ctx.event.subscribe({ types, signal: stop.signal });
      for await (const { type, data } of events) {
        const id = data.sessionID;
        const waiting = open.get(id) ?? new Set();
        open.set(id, waiting);
        if (type === "permission.asked") waiting.add(data.id);
        else waiting.delete(data.requestID);
        const file = join(folder, id + ".json");
        if (waiting.size) {
          mkdirSync(folder, { recursive: true, mode: 0o700 });
          writeFileSync(file, JSON.stringify({ id, at: Date.now() }));
        } else rmSync(file, { force: true });
      }
    })().catch(() => {});
    return () => stop.abort();
  },
};
`;
