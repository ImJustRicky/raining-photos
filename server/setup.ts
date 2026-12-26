import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { findOrStart, SELF, stop } from "./find.ts";
import { HOME } from "./store.ts";

const NAME = "raining-photos";
const APP = join(HOME, "app");
const PROGRAM = join(APP, "dist", "rain.js");
const SKILL = join("skills", NAME, "SKILL.md");
const home = (...path: string[]) => join(homedir(), ...path);

/** The node on the PATH keeps working after an update, a versioned path may not. */
function node() {
  const file = process.platform === "win32" ? "node.exe" : "node";
  const found = (process.env["PATH"] ?? "")
    .split(delimiter)
    .filter((folder) => folder && !folder.includes("node_modules"))
    .map((folder) => join(folder, file))
    .find((path) => existsSync(path));
  return found ?? process.execPath;
}

function run(command: string, args: string[]) {
  const { status, error } = spawnSync(command, args, {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  return { there: !error && status !== 127, worked: status === 0 };
}

type Agent = {
  name: string;
  /** Is it on this computer? */
  here: () => boolean;
  add: (program: string[]) => boolean;
  remove: () => void;
};

const byCommand = (
  name: string,
  command: string,
  add: (program: string[]) => string[],
  remove: string[],
): Agent => ({
  name,
  here: () => run(command, ["--version"]).there,
  add(program) {
    run(command, remove);
    return run(command, add(program)).worked;
  },
  remove: () => void run(command, remove),
});

type Servers = Record<string, unknown>;

/** For programs that only have a settings file. `under` is where servers stand. */
const byFile = (
  name: string,
  folder: string,
  file: string,
  under = "mcpServers",
  extra: Servers = {},
): Agent => {
  const change = (edit: (servers: Servers) => void) => {
    // A file that cannot be read is left alone, never written over.
    const all = existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as Servers)
      : {};
    const servers = { ...(all[under] as Servers | undefined) };
    edit(servers);
    const half = `${file}.half`;
    writeFileSync(
      half,
      `${JSON.stringify({ ...all, [under]: servers }, null, 2)}\n`,
    );
    renameSync(half, file);
  };
  return {
    name,
    here: () => existsSync(folder),
    add([command, ...args]) {
      try {
        change((servers) => (servers[NAME] = { ...extra, command, args }));
        return true;
      } catch {
        return false;
      }
    },
    remove() {
      try {
        if (existsSync(file)) change((servers) => delete servers[NAME]);
      } catch {
        console.log(`Take ${NAME} out of ${file} by hand.`);
      }
    },
  };
};

const CODE = join(
  process.platform === "darwin"
    ? home("Library", "Application Support")
    : process.platform === "win32"
      ? (process.env["APPDATA"] ?? home("AppData", "Roaming"))
      : home(".config"),
  "Code",
  "User",
);

const AGENTS: Agent[] = [
  byCommand(
    "Claude Code",
    "claude",
    (program) => ["mcp", "add", "-s", "user", NAME, "--", ...program],
    ["mcp", "remove", "-s", "user", NAME],
  ),
  byCommand(
    "Codex",
    "codex",
    (program) => ["mcp", "add", NAME, "--", ...program],
    ["mcp", "remove", NAME],
  ),
  byCommand(
    "Gemini CLI",
    "gemini",
    (program) => ["mcp", "add", "-s", "user", NAME, ...program],
    ["mcp", "remove", "-s", "user", NAME],
  ),
  {
    ...byCommand(
      "OpenCode",
      "opencode",
      (program) => ["mcp", "add", "--global", NAME, "--", ...program],
      [],
    ),
    add: (program) =>
      run("opencode", ["mcp", "add", "--global", NAME, "--", ...program])
        .worked,
    remove: () =>
      console.log(`OpenCode: take ${NAME} out of its settings by hand.`),
  },
  byFile("Cursor", home(".cursor"), home(".cursor", "mcp.json")),
  byFile(
    "Windsurf",
    home(".codeium", "windsurf"),
    home(".codeium", "windsurf", "mcp_config.json"),
  ),
  byFile(
    "Copilot CLI",
    home(".copilot"),
    home(".copilot", "mcp-config.json"),
    "mcpServers",
    { type: "local", tools: ["*"] },
  ),
  byFile("VS Code", CODE, join(CODE, "mcp.json"), "servers", { type: "stdio" }),
];

/** Where each agent keeps its skills. */
const SKILLS = [home(".claude"), home(".codex")];

export async function setup() {
  const from = join(dirname(SELF), "..");
  if (!existsSync(join(from, "dist", "rain.js")))
    throw new Error("Build it first: npm run build");
  await stop();
  if (from !== APP) {
    rmSync(APP, { recursive: true, force: true });
    mkdirSync(APP, { recursive: true });
    for (const part of ["dist", "skills", "demo", "package.json"])
      cpSync(join(from, part), join(APP, part), { recursive: true });
  }

  const program = [node(), PROGRAM, "mcp"];
  const found = AGENTS.filter((agent) => agent.here());
  for (const agent of found)
    console.log(
      agent.add(program)
        ? `Connected ${agent.name}`
        : `Could not connect ${agent.name}. Add the server below by hand.`,
    );
  for (const folder of SKILLS) {
    if (!existsSync(folder)) continue;
    const file = join(folder, SKILL);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, readFileSync(join(APP, SKILL)));
  }

  const [command, ...args] = program;
  console.log(
    `\nAny other agent that speaks MCP:\n${JSON.stringify({ mcpServers: { [NAME]: { command, args } } }, null, 2)}`,
  );
  // Started by the copy that stays, not by the one npx throws away.
  spawn(node(), [PROGRAM, "serve"], {
    detached: true,
    stdio: "ignore",
  }).unref();
  const address = await findOrStart(false);
  console.log(`\nThe page is running: ${address}`);
  console.log(
    "Agents that run now are in the list. The ones you start from now on also share pictures.",
  );
  return address;
}

export async function remove() {
  await stop();
  for (const agent of AGENTS) if (agent.here()) agent.remove();
  for (const folder of SKILLS)
    rmSync(dirname(join(folder, SKILL)), { recursive: true, force: true });
  rmSync(APP, { recursive: true, force: true });
  console.log(`Removed. Your photos are still in ${HOME}`);
}

export function openPage(address: string) {
  const [command, ...args] =
    process.platform === "darwin"
      ? ["open", address]
      : process.platform === "win32"
        ? ["cmd", "/c", "start", "", address]
        : ["xdg-open", address];
  run(command!, args);
}
