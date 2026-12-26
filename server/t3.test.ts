import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { idIn, readThreads } from "./t3.ts";

const ID = "01a2b3bf-ae86-7aa3-a6d3-8a51e717b4f4";

test("T3 Code: who runs, who asks, and what they are called", () => {
  const database = new DatabaseSync(":memory:");
  const T = "orchestration_v2_projection_";
  database.exec(`
    create table ${T}runs (run_id, thread_id, provider_thread_id, status, requested_at);
    create table ${T}threads (thread_id, project_id, title, updated_at, deleted_at);
    create table projection_projects (project_id, title);
    create table ${T}provider_threads (provider_thread_id, thread_id, driver, updated_at, payload_json);
    create table ${T}runtime_requests (thread_id, kind, status);
    create table ${T}plans (run_id, payload_json);
    create table ${T}messages (run_id, role, created_at, payload_json);
    insert into projection_projects values ('p', 'Shop');
    insert into ${T}threads values
      ('a', 'p', 'Front page', '2026-01-01', null),
      ('b', 'p', 'Checkout', '2026-01-01', null),
      ('c', 'p', 'Old one', '2026-01-01', null);
    insert into ${T}provider_threads values
      ('pa', 'a', 'codex', '2026-01-02', '{"nativeThreadRef":{"nativeId":"${ID}"}}'),
      ('pb', 'b', 'antigravity', '2026-01-02', '{}'),
      ('pc', 'c', 'codex', '2025-01-02', '{}');
    insert into ${T}runs values
      ('ra', 'a', 'pa', 'running', '2026-01-02'),
      ('rb', 'b', 'pb', 'running', '2026-01-02'),
      ('rc', 'c', 'pc', 'completed', '2026-01-02');
    insert into ${T}runtime_requests values
      ('a', 'command', 'resolved'), ('b', 'command', 'pending');
    insert into ${T}plans values
      ('ra', '{"steps":[{"status":"completed"},{"status":"running"}]}');
    insert into ${T}messages values
      ('ra', 'assistant', '1', '{"text":"First"}'),
      ('ra', 'assistant', '2', '{"text":"Second"}');
  `);
  const threads = readThreads(database);
  const [front, checkout, ...rest] = threads.active();
  assert.equal(rest.length, 0);
  assert.equal(front?.native, ID);
  assert.equal(front?.title, "Front page");
  assert.equal(front?.project, "Shop");
  assert.equal(front?.program, "Codex");
  assert.equal(front?.progress, 50);
  assert.equal(front?.said, "Second");
  assert.equal(front?.state, "working");
  assert.equal(checkout?.state, "waiting");
  assert.equal(checkout?.asks, "permission");
  assert.equal(
    threads.names(Date.parse("2026-01-01")).get(ID)?.title,
    "Front page",
  );
});

test("the id in the name of a log", () => {
  assert.equal(idIn(`rollout-2026-01-02T10-00-00-${ID}.jsonl`), ID);
  assert.equal(idIn(`agent-${ID}`), ID);
  assert.equal(idIn("ses_abc123"), "ses_abc123");
  assert.equal(idIn("events.jsonl"), "");
});
