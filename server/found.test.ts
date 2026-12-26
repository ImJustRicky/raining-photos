import assert from "node:assert/strict";
import { test } from "node:test";
import { fresh } from "./found.ts";
import { claude, codex, copilot, cursor, gemini, type Read } from "./logs.ts";

function after(read: Read, records: Record<string, unknown>[]) {
  const session = fresh("Test");
  for (const record of records) read(record, session);
  return session;
}
const said = (text: string, end: string | null = null) => ({
  type: "assistant",
  timestamp: "2026-01-02T10:00:00Z",
  cwd: "/work/shop",
  message: { stop_reason: end, content: [{ type: "text", text }] },
});
const used = (name: string, input: unknown) => ({
  type: "assistant",
  message: { content: [{ type: "tool_use", name, input }] },
});
const asked = (content: unknown) => ({ type: "user", message: { content } });

test("Claude Code: title, words, plan and end", () => {
  const start = [
    { type: "custom-title", customTitle: "Shop website" },
    asked("Build the shop. Make it blue."),
    said("I'll draw the front page first. Then the rest."),
  ];
  const busy = after(claude, [
    ...start,
    used("Bash", { command: "ls" }),
    used("TodoWrite", {
      todos: [
        { status: "completed" },
        { status: "completed" },
        { status: "in_progress" },
        { status: "pending" },
      ],
    }),
  ]);
  assert.equal(busy.title, "Shop website");
  assert.equal(busy.asked, "Build the shop.");
  assert.equal(busy.folder, "/work/shop");
  assert.equal(busy.doing, "I'll draw the front page first.");
  assert.equal(busy.progress, 50);
  assert.equal(busy.state, "working");
  assert.equal(
    after(claude, [...start, said("All done.", "end_turn")]).state,
    "done",
  );
});

test("Claude Code: a question waits for the person", () => {
  const session = after(claude, [
    used("AskUserQuestion", { questions: [{ question: "Blue or green?" }] }),
  ]);
  assert.equal(session.state, "waiting");
  assert.equal(session.doing, "Blue or green?");
  assert.equal(
    after(claude, [
      used("AskUserQuestion", {}),
      asked([{ type: "tool_result", content: "Blue" }]),
    ]).state,
    "working",
  );
});

test("Claude Code: the picture it looks at, and the name it uses here", () => {
  const session = after(claude, [
    used("mcp__raining-photos__share_progress", { agent: "Juniper" }),
    asked([
      {
        type: "tool_result",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              data: Buffer.from("hi").toString("base64"),
            },
          },
        ],
      },
    ]),
  ]);
  assert.equal(session.picture?.data?.toString(), "hi");
  assert.deepEqual([...session.names], ["Juniper"]);
});

test("Codex: a turn with a plan, from start to end", () => {
  const event = (payload: unknown) => ({ type: "event_msg", payload });
  const item = (payload: unknown) => ({ type: "response_item", payload });
  const busy = [
    { type: "session_meta", payload: { cwd: "/work/map" } },
    event({ type: "task_started" }),
    item({
      type: "custom_tool_call",
      name: "exec",
      input:
        'await tools.update_plan({plan:[{step:"a",status:"completed"},{step:"b",status:"pending"}]})',
    }),
    event({ type: "agent_message", message: "The route is drawn." }),
  ];
  const session = after(codex, busy);
  assert.equal(session.folder, "/work/map");
  assert.equal(session.progress, 50);
  assert.equal(session.doing, "The route is drawn.");
  assert.equal(session.state, "working");
  assert.equal(
    after(codex, [...busy, event({ type: "task_complete" })]).state,
    "done",
  );
});

test("Gemini CLI, Cursor and Copilot CLI: working, then done", () => {
  const calls = [{ name: "read_file", args: { absolute_path: "/a/map.ts" } }];
  const look = after(gemini, [
    { type: "gemini", content: "", toolCalls: calls },
  ]);
  assert.equal(look.state, "working");
  assert.equal(look.doing, "Reading map.ts");
  assert.equal(
    after(gemini, [{ type: "gemini", content: "It is ready." }]).state,
    "done",
  );

  const part = (role: string, ...content: unknown[]) => ({
    role,
    message: { content },
  });
  const question = part("user", {
    type: "text",
    text: "<user_query>Fix the map</user_query>",
  });
  const typing = after(cursor, [
    question,
    part("assistant", { type: "tool_use", name: "Shell", input: {} }),
  ]);
  assert.equal(typing.asked, "Fix the map");
  assert.equal(typing.state, "working");
  assert.equal(
    after(cursor, [
      question,
      part("assistant", { type: "text", text: "Fixed." }),
    ]).state,
    "done",
  );

  const events = [
    { type: "session.start", data: { context: { cwd: "/work/map" } } },
    { type: "user.message", data: { content: "Fix the map" } },
    {
      type: "tool.execution_start",
      data: { toolName: "bash", arguments: { description: "Run the tests" } },
    },
  ];
  assert.equal(after(copilot, events).doing, "Run the tests");
  assert.equal(after(copilot, events).state, "working");
  assert.equal(
    after(copilot, [...events, { type: "assistant.turn_end" }]).state,
    "done",
  );
});
