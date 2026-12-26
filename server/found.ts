import { existsSync, readFileSync, statSync } from "node:fs";
import { open, readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import {
  claude,
  codex,
  copilot,
  cursor,
  gemini,
  opencode,
  type Read,
  type Session,
} from "./logs.ts";
import type { Store } from "./store.ts";
import { readConfig } from "./watch.ts";

const MINUTE = 60_000;
/** Agents that said nothing for this long are not looked for. */
const RECENT = 90 * MINUTE;
/** Enough of the end of a log to know what goes on. */
const TAIL = 1024 * 1024;
const FURTHEST = 16 * TAIL;
/** One picture an agent looked at falls at most this often. */
const PICTURES = 20 * MINUTE;
/** Smaller ones are icons and scraps. */
const SMALLEST = 20_000;

const home = homedir();
const env = (name: string, otherwise: string) =>
  process.env[name] ?? join(home, otherwise);

type Program = {
  name: string;
  read: Read;
  /** Folders that may hold logs, and how deep. */
  roots: () => Promise<string[]>;
  deep: number;
  is: RegExp;
};

/** `.claude` and its brothers, for people with more than one account. */
const homes = async (start: string, inside: string, own?: string) => {
  const names = await readdir(home).catch(() => []);
  const all = names
    .filter((name) => name === start || name.startsWith(`${start}-`))
    .map((name) => join(home, name, inside));
  return [...new Set(own ? [...all, join(own, inside)] : all)];
};

const PROGRAMS: Program[] = [
  {
    name: "Claude Code",
    read: claude,
    roots: () => homes(".claude", "projects", process.env["CLAUDE_CONFIG_DIR"]),
    deep: 3,
    is: /\.jsonl$/,
  },
  {
    name: "Codex",
    read: codex,
    roots: () => homes(".codex", "sessions", process.env["CODEX_HOME"]),
    deep: 3,
    is: /^rollout-.*\.jsonl$/,
  },
  {
    name: "Gemini CLI",
    read: gemini,
    roots: async () => [join(home, ".gemini", "tmp")],
    deep: 2,
    is: /^session-.*\.jsonl$/,
  },
  {
    name: "Cursor",
    read: cursor,
    roots: async () => [join(home, ".cursor", "projects")],
    deep: 3,
    is: /\.jsonl$/,
  },
  {
    name: "Copilot CLI",
    read: copilot,
    roots: async () => [join(env("COPILOT_HOME", ".copilot"), "session-state")],
    deep: 1,
    is: /^events\.jsonl$/,
  },
];

async function logsIn(folder: string, deep: number, is: RegExp) {
  const found: string[] = [];
  const entries = await readdir(folder, { withFileTypes: true }).catch(
    () => [],
  );
  await Promise.all(
    entries.map(async (entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory() && deep > 0)
        found.push(...(await logsIn(path, deep - 1, is)));
      else if (entry.isFile() && is.test(entry.name)) found.push(path);
    }),
  );
  return found;
}

/** The project a folder belongs to, also when it is a copy made by git. */
const projects = new Map<string, string>();
function projectOf(folder: string) {
  if (!folder) return "";
  const known = projects.get(folder);
  if (known !== undefined) return known;
  let name = folder === home ? "" : basename(folder);
  for (let at = folder; at !== home && dirname(at) !== at; at = dirname(at)) {
    const git = join(at, ".git");
    if (!existsSync(git)) continue;
    name = basename(at);
    if (statSync(git).isFile()) {
      const main = /gitdir: (.+?)[\\/]\.git[\\/]worktrees[\\/]/.exec(
        readFileSync(git, "utf8"),
      )?.[1];
      if (main) name = basename(main);
    }
    break;
  }
  projects.set(folder, name);
  return name;
}

const cut = (name: string) =>
  name.length <= 40 ? name : `${name.slice(0, 39).replace(/\s+\S*$/, "")}…`;

/** Claude Code also keeps logs of its own chores: those have no name. */
const canShow = ({ program, title, asked, doing }: Session) =>
  !!(title || asked || (doing && program !== "Claude Code"));

type Log = {
  path: string;
  read: Read;
  session: Session;
  offset: number;
  /** The piece of a line that was not finished yet. */
  rest: Buffer;
};

export const fresh = (program: string): Session => ({
  program,
  title: "",
  asked: "",
  folder: "",
  doing: "",
  progress: null,
  state: "working",
  at: 0,
  names: new Set(),
  spoke: false,
  tasks: new Map(),
  picture: null,
});

async function piece(path: string, from: number, to: number) {
  const file = await open(path, "r");
  try {
    const buffer = Buffer.alloc(Math.max(0, to - from));
    const { bytesRead } = await file.read(buffer, 0, buffer.length, from);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

function take(log: Log, lines: string) {
  for (const line of lines.split("\n")) {
    // Copies of whole requests are large and say nothing new.
    if (!line || line.startsWith('{"type":"api-request')) continue;
    try {
      log.read(JSON.parse(line) as Record<string, unknown>, log.session);
    } catch {
      // Cut off at the front, or not for us.
    }
  }
}

/** Reads the end of a log, and further back only until its name is known. */
async function begin(path: string, program: Program, size: number) {
  for (let tail = TAIL; ; tail *= 4) {
    const from = Math.max(0, size - tail);
    const log: Log = {
      path,
      read: program.read,
      session: fresh(program.name),
      offset: size,
      rest: Buffer.alloc(0),
    };
    const { session } = log;
    if (from) {
      const head = await piece(path, 0, Math.min(from, TAIL / 4));
      take(log, head.toString("utf8"));
    }
    const all = await piece(path, from, size);
    const end = all.lastIndexOf(10) + 1;
    log.rest = Buffer.from(all.subarray(end));
    take(log, all.subarray(0, end).toString("utf8"));
    session.picture = null;
    if ((session.title && session.doing) || !from || tail >= FURTHEST)
      return log;
  }
}

async function follow(log: Log, size: number) {
  if (size < log.offset) {
    log.offset = 0;
    log.rest = Buffer.alloc(0);
  }
  const more = await piece(log.path, log.offset, size);
  log.offset += more.length;
  const all = Buffer.concat([log.rest, more]);
  const end = all.lastIndexOf(10) + 1;
  log.rest = Buffer.from(all.subarray(end));
  take(log, all.subarray(0, end).toString("utf8"));
}

/**
 * Finds the agents that run on this computer by the logs their programs keep
 * anyway. Nothing is asked of the agents, and nothing is written to the logs.
 */
export function findAgents(store: Store) {
  const logs = new Map<string, Log>();
  const shown = new Map<string, { name: string; told: string }>();
  let titles: Record<string, string> = {};
  let titlesAt = 0;

  /** Codex keeps the names of its sessions in a file of their own. */
  async function codexTitles() {
    const path = join(env("CODEX_HOME", ".codex"), "session_index.jsonl");
    const time = (await stat(path).catch(() => null))?.mtimeMs ?? 0;
    if (time === titlesAt) return;
    titlesAt = time;
    titles = {};
    for (const line of (await readFile(path, "utf8")).split("\n"))
      try {
        const { id, thread_name } = JSON.parse(line) as Record<string, string>;
        if (id && thread_name) titles[id] = thread_name;
      } catch {
        // The last line may be half written.
      }
  }

  function tell(id: string, session: Session) {
    const own = session.names.size === 1 ? [...session.names][0] : undefined;
    const title = session.title || session.asked;
    const project = projectOf(session.folder);
    let name = cut(own ?? (title || project || session.program));
    const before = shown.get(id);
    const taken = [...shown].some(
      ([other, { name: theirs }]) =>
        other !== id && theirs.toLowerCase() === name.toLowerCase(),
    );
    if (taken)
      name = `${name.slice(0, 34)} ${id.replace(/\.jsonl$/, "").slice(-4)}`;
    const { doing, progress, state, at } = session;
    const job = own && title ? title : project || session.program;
    const told = JSON.stringify([name, job, doing, progress, state]);
    if (before?.told === told && Date.now() - at < MINUTE / 4) return name;
    if (before && before.name !== name) store.forget(before.name);
    shown.set(id, { name, told });
    store.report(
      {
        agent: name,
        job,
        message: doing,
        progress: progress ?? (own ? undefined : null),
        state,
        program: session.program,
      },
      at,
    );
    return name;
  }

  /** A picture an agent looks at is mostly one it has just made. */
  async function drop(name: string, session: Session) {
    const { picture } = session;
    session.picture = null;
    if (!picture || session.names.size || readConfig().pictures === false)
      return;
    const now = Date.now();
    const last = store.all().findLast((photo) => photo.agent === name);
    if (last && now - last.at < PICTURES) return;
    const image =
      picture.data ??
      (await readFile(picture.path ?? "").catch(() => undefined));
    if (!image || image.length < SMALLEST) return;
    try {
      store.add({
        agent: name,
        job: projectOf(session.folder),
        // "Reading a file" says nothing about a picture.
        message: session.spoke ? session.doing : "",
        progress: session.progress ?? undefined,
        state: session.state,
        image,
      });
    } catch {
      // Not a kind of picture that can be shown.
    }
  }

  async function search() {
    await codexTitles().catch(() => undefined);
    for (const program of PROGRAMS)
      for (const root of await program.roots())
        for (const path of await logsIn(root, program.deep, program.is)) {
          if (logs.has(path)) continue;
          if (program.read === cursor && !path.includes("agent-transcripts"))
            continue;
          const now = await stat(path).catch(() => null);
          if (!now || Date.now() - now.mtimeMs > RECENT) continue;
          const log = await begin(path, program, now.size).catch(() => null);
          if (!log) continue;
          await details(log);
          log.session.at ||= now.mtimeMs;
          logs.set(path, log);
          if (canShow(log.session)) tell(path, log.session);
        }
  }

  /** What stands beside a log instead of in it. */
  async function details({ path, session }: Log) {
    if (session.program === "Claude Code") {
      const meta = await readFile(
        path.replace(/\.jsonl$/, ".meta.json"),
        "utf8",
      ).catch(() => "");
      if (meta)
        session.title =
          (JSON.parse(meta) as { description?: string }).description ?? "";
    }
    if (session.program === "Gemini CLI")
      session.folder = (
        await readFile(
          join(dirname(dirname(path)), ".project_root"),
          "utf8",
        ).catch(() => "")
      ).trim();
  }

  async function round() {
    for (const [path, log] of logs) {
      const now = await stat(path).catch(() => null);
      if (!now || Date.now() - now.mtimeMs > RECENT) {
        logs.delete(path);
        continue;
      }
      const { session } = log;
      if (now.size !== log.offset) {
        await follow(log, now.size);
        if (session.program === "Cursor") session.at = now.mtimeMs;
      }
      if (session.program === "Codex")
        session.title =
          titles[/([0-9a-f-]{36})\.jsonl$/.exec(path)?.[1] ?? ""] ??
          session.title;
      if (!canShow(session)) continue;
      await drop(tell(path, session), session);
    }
  }

  /** OpenCode has a database. It is only read, and only where node can. */
  async function openDatabase() {
    const path = join(
      env("XDG_DATA_HOME", ".local/share"),
      "opencode",
      "opencode.db",
    );
    if (!existsSync(path)) return null;
    // Node says once that this part of it is new. Nobody has to read that.
    const { emitWarning } = process;
    process.emitWarning = () => undefined;
    const { DatabaseSync } = await import("node:sqlite").finally(() => {
      process.emitWarning = emitWarning;
    });
    const database = new DatabaseSync(path, { readOnly: true });
    const sessions = database.prepare(
      "select id, directory, title, time_updated, time_busy, time_idle from session_v2 where time_updated > ? and time_archived is null",
    );
    const parts = database.prepare(
      "select data from session_part where session_id = ? order by time_created desc limit 12",
    );
    return () => {
      for (const row of sessions.all(Date.now() - RECENT)) {
        const session = fresh("OpenCode");
        for (const { data } of parts.all(row["id"]!).reverse())
          opencode(JSON.parse(String(data)), session);
        session.title = String(row["title"] ?? "");
        session.folder = String(row["directory"]);
        session.at = Number(row["time_updated"]);
        if (Number(row["time_idle"] ?? 0) >= Number(row["time_busy"] ?? 0))
          session.state = "done";
        tell(String(row["id"]), session);
      }
    };
  }

  let stopped = false;
  let beat = 0;
  let timer: NodeJS.Timeout;
  let ask: (() => void) | null = null;
  async function run() {
    if (readConfig().agents !== false) {
      if (beat % 8 === 0) {
        await search().catch(() => undefined);
        ask ??= await openDatabase().catch(() => null);
      }
      beat++;
      await round().catch(() => undefined);
      try {
        ask?.();
      } catch {
        ask = null;
      }
    }
    if (!stopped) timer = setTimeout(run, 1500);
  }
  void run();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
