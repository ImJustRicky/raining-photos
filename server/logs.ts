import { basename } from "node:path";
import type { State } from "./store.ts";

/** What can be learned about one agent from the log its program keeps. */
export type Session = {
  program: string;
  /** The name the program shows for this session. */
  title: string;
  /** The first thing it was asked, for sessions without a title. */
  asked: string;
  folder: string;
  doing: string;
  /** Finished steps of its own plan, or nothing without a plan. */
  progress: number | null;
  state: State;
  /** When the log last said something about the agent itself. */
  at: number;
  /** Names it used itself on this page. */
  names: Set<string>;
  /** It said something itself since it was last asked. */
  spoke: boolean;
  /** Tasks that were added one by one. */
  tasks: Map<string, boolean>;
  picture: { data?: Buffer; path?: string } | null;
  /** The project T3 Code gives it. */
  project?: string;
  /** The last tools it used on something called a picture. */
  calls: { at: number; said: string }[];
};

type Fields = Record<string, unknown>;
export type Read = (record: Fields, session: Session) => void;

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const fields = (value: unknown) => (isFields(value) ? value : {});
const list = (value: unknown) =>
  Array.isArray(value) ? value.filter(isFields) : [];
const text = (value: unknown) => (typeof value === "string" ? value : "");

/** The first sentence, without marks of Markdown. */
export function short(value: string, most = 220) {
  const line = value
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/^#+ .*$/gm, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>|]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentence = /^.{12,}?[.!?](?= )/.exec(line)?.[0] ?? line;
  if (sentence.length <= most) return sentence;
  return `${sentence.slice(0, most).replace(/\s+\S*$/, "")}…`;
}

/** A question of a person, not the notes that programs put around it. */
const asked = (value: string) => {
  const plain = value.replace(/<([\w-]+)[^>]*>[\s\S]*?<\/\1>/g, " ").trim();
  return /^[<[{]|^(caveat|context handoff|this session is being|use \W?t3)/i.test(
    plain,
  )
    ? ""
    : short(plain, 60);
};

function speak(session: Session, words: string) {
  const said = short(words);
  if (!said) return;
  session.doing = said;
  session.spoke = true;
}

function planOf(steps: Fields[], session: Session) {
  if (!steps.length) return;
  const done = steps.filter(({ status }) => status === "completed").length;
  session.progress = Math.round((done / steps.length) * 100);
}

const file = (input: Fields) =>
  basename(
    text(input["file_path"] ?? input["path"] ?? input["absolute_path"]),
  ) || "a file";

/** Remembers tools that name a picture, to know later who made it. */
function noteCall(session: Session, said: string) {
  if (!session.at || !/\.(png|jpe?g|webp|gif|avif)\b/i.test(said)) return;
  session.calls.push({ at: session.at, said: said.slice(0, 20_000) });
  if (session.calls.length > 40) session.calls.shift();
}

/** Every piece of text in there, however deep. */
const words = (value: unknown): string =>
  typeof value === "string"
    ? value
    : typeof value === "object" && value
      ? Object.values(value).map(words).join("\n")
      : "";

/** Says in plain words what a tool is used for. */
function toolIs(name: string, input: Fields, session: Session) {
  const own = name.toLowerCase().replace(/[^a-z]/g, "");
  session.state = "working";
  noteCall(session, words(input));
  if (/(shareprogress|reportstatus)$/.test(own)) {
    const agent = text(input["agent"]);
    if (agent) session.names.add(agent);
    return;
  }
  if (/todowrite|todosupdate|writetodos/.test(own))
    return planOf(list(input["todos"]), session);
  if (own === "updateplan") return planOf(list(input["plan"]), session);
  if (own === "taskupdate") {
    session.tasks.set(text(input["taskId"]), input["status"] === "completed");
    const steps = [...session.tasks.values()];
    planOf(
      steps.map((done) => ({ status: done ? "completed" : "" })),
      session,
    );
    return;
  }
  if (/^(askuserquestion|askuser|exitplanmode|question)$/.test(own)) {
    session.state = "waiting";
    const [first] = list(input["questions"]);
    session.doing = short(text(first?.["question"])) || "Has a question.";
    return;
  }
  const said = short(text(input["description"]));
  if (said) session.doing = said;
  else if (session.spoke) return;
  else if (/^(read|readfile|view|imageview)$/.test(own))
    session.doing = `Reading ${file(input)}`;
  else if (/edit|write|replace|patch/.test(own))
    session.doing = `Changing ${file(input)}`;
  else if (/grep|glob|search/.test(own)) session.doing = "Searching";
  else if (/fetch|browser|navigate/.test(own)) session.doing = "On the web";
  else if (/^(bash|shell|exec|execcommand|runshellcommand)/.test(own))
    session.doing = "Running a command";
}

/** Claude Code: ~/.claude/projects/<folder>/<session>.jsonl */
export const claude: Read = (record, session) => {
  const { type } = record;
  if (type === "agent-name" || type === "custom-title" || type === "ai-title") {
    const title = text(
      record["agentName"] ?? record["customTitle"] ?? record["aiTitle"],
    );
    if (title && !/\(background compaction\)/.test(title))
      session.title = title;
    return;
  }
  if (type !== "assistant" && type !== "user") return;
  session.folder = text(record["cwd"]) || session.folder;
  session.at = Date.parse(text(record["timestamp"])) || session.at;
  const message = fields(record["message"]);
  const parts = list(message["content"]);
  if (type === "assistant") {
    for (const part of parts) {
      if (part["type"] === "text") speak(session, text(part["text"]));
      if (part["type"] === "tool_use")
        toolIs(text(part["name"]), fields(part["input"]), session);
    }
    const end = message["stop_reason"];
    if (end === "end_turn" || end === "stop_sequence") session.state = "done";
    return;
  }
  const said =
    text(message["content"]) ||
    parts.map((part) => text(part["text"])).join(" ");
  if (/^\[Request interrupted/.test(said)) {
    session.state = "done";
    return;
  }
  session.state = "working";
  if (typeof message["content"] === "string") session.spoke = false;
  if (said && !record["isMeta"]) session.asked ||= asked(said);
  for (const part of parts)
    for (const inside of list(part["content"])) {
      const source = fields(inside["source"]);
      if (inside["type"] === "image" && source["type"] === "base64")
        session.picture = { data: Buffer.from(text(source["data"]), "base64") };
    }
};

/** Codex: ~/.codex/sessions/<year>/<month>/<day>/rollout-*.jsonl */
export const codex: Read = (record, session) => {
  const payload = fields(record["payload"]);
  const kind = payload["type"];
  if (record["type"] === "session_meta" || record["type"] === "turn_context") {
    session.folder = text(payload["cwd"]) || session.folder;
    return;
  }
  session.at = Date.parse(text(record["timestamp"])) || session.at;
  if (kind === "task_started") {
    session.state = "working";
    session.progress = null;
    session.spoke = false;
  } else if (kind === "task_complete" || kind === "turn_aborted") {
    session.state = "done";
    speak(session, text(payload["last_agent_message"]));
  } else if (kind === "agent_message") {
    speak(session, text(payload["message"]));
  } else if (kind === "user_message") {
    session.asked ||= asked(text(payload["message"]));
  } else if (kind === "message") {
    const said = list(payload["content"])
      .map((part) => text(part["text"]))
      .join(" ");
    if (payload["role"] === "assistant") speak(session, said);
    if (payload["role"] === "user") session.asked ||= asked(said);
  } else if (kind === "function_call") {
    let input = {};
    try {
      input = fields(JSON.parse(text(payload["arguments"])));
    } catch {
      // A call that was cut off says nothing.
    }
    const name = text(payload["name"]);
    if (name !== "wait") toolIs(name, input, session);
  } else if (kind === "custom_tool_call") {
    const script = text(payload["input"]);
    session.state = "working";
    noteCall(session, script);
    const plan = /update_plan\(([\s\S]*)/.exec(script)?.[1];
    if (plan)
      planOf(
        [...plan.matchAll(/status["']?\s*:\s*["'](\w+)/g)].map(
          ([, status]) => ({ status }),
        ),
        session,
      );
    const name =
      /(?:share_progress|report_status)[\s\S]*?agent["']?\s*:\s*["']([^"']+)/.exec(
        script,
      )?.[1];
    if (name) session.names.add(name);
  } else if (kind === "item_completed") {
    const item = fields(payload["item"]);
    if (item["type"] === "ImageView")
      session.picture = {
        path: decodeURI(text(item["path"]).replace(/^file:\/\//, "")),
      };
  }
};

/** Gemini CLI: ~/.gemini/tmp/<project>/chats/session-*.jsonl */
export const gemini: Read = (record, session) => {
  session.at = Date.parse(text(record["timestamp"])) || session.at;
  session.title = text(fields(record["$set"])["summary"]) || session.title;
  const content = record["content"];
  const said =
    text(content) ||
    list(content)
      .map((part) => text(part["text"]))
      .join(" ");
  if (record["type"] === "user") {
    session.asked ||= asked(said);
    session.state = "working";
  }
  if (record["type"] !== "gemini") return;
  speak(session, said);
  const calls = list(record["toolCalls"]);
  for (const call of calls)
    toolIs(text(call["name"]), fields(call["args"]), session);
  session.state = calls.length ? "working" : "done";
};

/** Cursor: ~/.cursor/projects/<folder>/agent-transcripts/<id>/<id>.jsonl */
export const cursor: Read = (record, session) => {
  const parts = list(fields(record["message"])["content"]);
  if (record["role"] === "user") {
    const said = parts.map((part) => text(part["text"])).join(" ");
    const query = /<user_query>([\s\S]*?)<\/user_query>/.exec(said)?.[1];
    session.asked ||= asked(query ?? said);
    session.state = "working";
    return;
  }
  let calls = 0;
  for (const part of parts) {
    if (part["type"] === "text") speak(session, text(part["text"]));
    if (part["type"] !== "tool_use") continue;
    calls++;
    toolIs(text(part["name"]), fields(part["input"]), session);
  }
  session.state = calls ? "working" : "done";
};

/** Copilot CLI: ~/.copilot/session-state/<id>/events.jsonl */
export const copilot: Read = (record, session) => {
  const { type } = record;
  const data = fields(record["data"]);
  session.at = Date.parse(text(record["timestamp"])) || session.at;
  if (type === "session.start")
    session.folder = text(fields(data["context"])["cwd"]);
  if (type === "session.title_changed") session.title = text(data["title"]);
  if (type === "user.message") session.asked ||= asked(text(data["content"]));
  if (type === "user.message" || type === "assistant.turn_start")
    session.state = "working";
  if (type === "assistant.message") speak(session, text(data["content"]));
  if (type === "tool.execution_start")
    toolIs(text(data["toolName"]), fields(data["arguments"]), session);
  if (
    type === "session.idle" ||
    type === "session.shutdown" ||
    type === "assistant.turn_end" ||
    type === "abort"
  )
    session.state = "done";
};

/** OpenCode keeps parts of messages in a database. */
export const opencode: Read = (part, session) => {
  if (part["type"] === "text") speak(session, text(part["text"]));
  if (part["type"] === "tool")
    toolIs(
      text(part["name"] ?? part["tool"]),
      fields(fields(part["state"])["input"]),
      session,
    );
};
