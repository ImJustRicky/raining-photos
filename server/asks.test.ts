import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { claudeAsks, noteAsk, notedAsks, pluginFor } from "./asks.ts";
import { changeHooks } from "./setup.ts";

const home = mkdtempSync(join(tmpdir(), "raining-photos-"));
after(() => rmSync(home, { recursive: true }));
const ID = "01a2b3bf-ae86-7aa3-a6d3-8a51e717b4f4";

test("Claude Code: only a session that lives and waits for the person", () => {
  const folder = join(home, "sessions");
  mkdirSync(folder);
  const session = (name: string, more: object) =>
    writeFileSync(
      join(folder, `${name}.json`),
      JSON.stringify({ pid: process.pid, sessionId: name, ...more }),
    );
  session("1", { status: "waiting", waitingFor: "permission prompt" });
  session("2", { status: "busy" });
  session("3", { status: "waiting", waitingFor: "dialog open" });
  session("4", { status: "waiting", waitingFor: "x", pid: 2 ** 30 });
  assert.deepEqual([...claudeAsks([folder, "/nowhere"]).keys()], ["1"]);
});

test("Codex: the hook notes the question", () => {
  const input = {
    session_id: ID,
    tool_input: { description: "May I build it?" },
  };
  noteAsk(JSON.stringify(input), home);
  assert.equal(notedAsks(home).get(ID)?.what, "May I build it?");
  assert.equal(notedAsks(home).get(ID)?.untilLog, true);
});

test("the hook of Codex comes and goes, others stay", () => {
  const theirs = { hooks: [{ command: "theirs" }] };
  const before = { hooks: { Stop: [theirs], PermissionRequest: [theirs] } };
  const ours = '"node" "rain.js" "raining-photos-asked"';
  const once = changeHooks(before, ours);
  assert.deepEqual(changeHooks(once, ours), once);
  assert.equal(once.hooks["PermissionRequest"]?.length, 2);
  assert.deepEqual(changeHooks(once), before);
  assert.deepEqual(changeHooks(changeHooks({}, ours)), { hooks: {} });
});

test("OpenCode: the plugin notes a question until it is answered", async () => {
  const file = join(home, "plugin.mjs");
  const asks = join(home, "asks");
  writeFileSync(file, pluginFor(asks));
  const plugin = (await import(pathToFileURL(file).href)) as {
    default: { setup: (ctx: unknown) => () => void };
  };
  const seen: boolean[] = [];
  const has = () => notedAsks(home).has("ses_1");
  let finished = () => {};
  const done = new Promise<void>((resolve) => (finished = resolve));
  async function* subscribe() {
    yield { type: "permission.asked", data: { id: "a", sessionID: "ses_1" } };
    yield { type: "permission.asked", data: { id: "b", sessionID: "ses_1" } };
    seen.push(has());
    yield {
      type: "permission.replied",
      data: { requestID: "a", sessionID: "ses_1" },
    };
    seen.push(has());
    yield {
      type: "permission.replied",
      data: { requestID: "b", sessionID: "ses_1" },
    };
    seen.push(has());
    finished();
  }
  plugin.default.setup({ event: { subscribe } });
  await done;
  assert.deepEqual(seen, [true, true, false]);
});
