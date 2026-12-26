import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openReadOnly } from "./database.ts";
import { readJson, type State } from "./store.ts";

/** One thread of T3 Code, whatever program answers in it. */
export type Thread = {
  id: string;
  /** What the program itself calls this session. */
  native: string;
  title: string;
  project: string;
  program: string;
  said: string;
  progress: number | null;
  state: State;
  asks: "" | "permission" | "question";
  since: number;
};

const PROGRAMS: Record<string, string> = {
  claudeAgent: "Claude Code",
  codex: "Codex",
  cursor: "Cursor",
  opencode: "OpenCode",
  githubCopilot: "Copilot CLI",
  antigravity: "Antigravity",
  grok: "Grok",
};

/** Programs put their own words around the same id. */
export const idIn = (name: string) =>
  /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|ses_\w+/i
    .exec(name)?.[0]
    .toLowerCase() ?? "";

// The list of states is the one of T3's own index, or it would read everything.
const T = "orchestration_v2_projection_";
const ACTIVE = `
  select r.thread_id id, t.title, t.updated_at, p.title project, r.requested_at,
    pt.driver, json_extract(pt.payload_json, '$.nativeThreadRef.nativeId') native,
    (select kind from ${T}runtime_requests q
      where q.thread_id = r.thread_id and q.status = 'pending' limit 1) ask,
    (select l.payload_json from ${T}plans l where l.run_id = r.run_id limit 1) plan,
    (select json_extract(m.payload_json, '$.text') from ${T}messages m
      where m.run_id = r.run_id and m.role = 'assistant'
      order by m.created_at desc limit 1) said
  from ${T}runs r
  join ${T}threads t on t.thread_id = r.thread_id
  left join projection_projects p on p.project_id = t.project_id
  left join ${T}provider_threads pt on pt.provider_thread_id = r.provider_thread_id
  where r.status in ('queued', 'preparing', 'starting', 'running', 'waiting')
    and r.status <> 'queued' and t.deleted_at is null`;
const KNOWN = `
  select json_extract(pt.payload_json, '$.nativeThreadRef.nativeId') native,
    t.title, p.title project
  from ${T}provider_threads pt
  join ${T}threads t on t.thread_id = pt.thread_id
  left join projection_projects p on p.project_id = t.project_id
  where pt.updated_at > ?`;

export const isAlive = (pid: number | undefined) => {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

function progressOf(plan: unknown) {
  try {
    const { steps } = JSON.parse(String(plan)) as {
      steps?: { status?: string }[];
    };
    if (!steps?.length) return null;
    const done = steps.filter(({ status }) => status === "completed").length;
    return Math.round((done / steps.length) * 100);
  } catch {
    return null;
  }
}

export type Names = Map<string, { title: string; project: string }>;

export function readThreads(database: DatabaseSync) {
  const active = database.prepare(ACTIVE);
  const known = database.prepare(KNOWN);
  return {
    active: () =>
      active.all().map((row): Thread => ({
        id: String(row["id"]),
        native: idIn(String(row["native"] ?? "")),
        title: String(row["title"] ?? ""),
        project: String(row["project"] ?? ""),
        program: PROGRAMS[String(row["driver"])] ?? "T3 Code",
        said: String(row["said"] ?? ""),
        progress: progressOf(row["plan"]),
        state: row["ask"] ? "waiting" : "working",
        asks: !row["ask"]
          ? ""
          : row["ask"] === "user_input"
            ? "question"
            : "permission",
        since: Date.parse(String(row["requested_at"])) || Date.now(),
      })),
    /** Names of threads that were used lately, also when they are done. */
    names: (after: number): Names =>
      new Map(
        known
          .all(new Date(after).toISOString())
          .map(({ native, title, project }) => [
            idIn(String(native ?? "")),
            { title: String(title ?? ""), project: String(project ?? "") },
          ]),
      ),
  };
}

/** T3 Code knows best what its agents do. Its database is only read. */
export async function openT3() {
  const folder = join(
    process.env["T3CODE_HOME"] ?? join(homedir(), ".t3"),
    "userdata",
  );
  const path = join(folder, "statev2.sqlite");
  if (!existsSync(path)) return null;
  const threads = readThreads(await openReadOnly(path));
  return {
    names: threads.names,
    /** Runs that were cut off by a crash still count as active in there. */
    active() {
      const file = join(folder, "server-runtime.json");
      const { pid } = readJson<{ pid?: number }>(file, {});
      return isAlive(pid) ? threads.active() : [];
    },
  };
}
