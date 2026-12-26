import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { makeApp } from "./app.ts";
import { openStore, type Agent, type News, type Photo } from "./store.ts";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const home = mkdtempSync(join(tmpdir(), "raining-photos-"));
const store = openStore(home);
const app = makeApp(store);
const address = await app.listen(0);
after(() => {
  app.close();
  rmSync(home, { recursive: true });
});

const post = (body: unknown, headers = {}) =>
  fetch(`${address}/api/photos`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

test("an agent keeps its paper and its job", async () => {
  const first = store.add({
    agent: "Juniper",
    job: "Landing page",
    message: "a",
  });
  const other = store.add({ agent: "Otis", message: "b" });
  const again = store.add({ agent: "juniper", message: "c" });
  assert.equal(again.paper, first.paper);
  assert.equal(again.job, "Landing page");
  assert.notEqual(other.paper, first.paper);
});

test("a picture comes back as it was sent", async () => {
  const path = join(home, "one.png");
  writeFileSync(path, PNG);
  const response = await post({ agent: "Wren", image_path: path });
  assert.equal(response.status, 201);
  const { id } = (await response.json()) as Photo;
  const picture = await fetch(`${address}/api/pictures/${id}`);
  assert.equal(picture.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), PNG);
});

test("files that are no picture are refused", async () => {
  const path = join(home, "secret.png");
  writeFileSync(path, "this is only called a picture");
  assert.equal((await post({ agent: "Wren", image_path: path })).status, 400);
  assert.equal(
    (await post({ agent: "Wren", image_path: join(home, "no.png") })).status,
    404,
  );
});

test("other websites and other names for this computer stay out", async () => {
  const note = { agent: "Wren", message: "hello" };
  assert.equal(
    (await post(note, { origin: "https://example.com" })).status,
    403,
  );
  const status = await new Promise((resolve) =>
    request(
      `${address}/api/photos`,
      { headers: { host: "example.com" } },
      (response) => resolve(response.statusCode),
    ).end(),
  );
  assert.equal(status, 403);
  assert.equal((await fetch(`${address}/..%2fpackage.json`)).status, 404);
});

test("an agent can say how far it is without a photo", async () => {
  const before = store.all().length;
  const report = (body: unknown) =>
    fetch(`${address}/api/agents`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  await report({ agent: "Atlas", job: "Map", message: "Roads", progress: 40 });
  await report({ agent: "atlas", message: "Rivers", progress: 900 });
  assert.equal(store.all().length, before);
  const agents = (await (
    await fetch(`${address}/api/agents`)
  ).json()) as Agent[];
  const atlas = agents.filter(({ name }) => /atlas/i.test(name));
  assert.equal(atlas.length, 1);
  assert.equal(atlas[0]?.job, "Map");
  assert.equal(atlas[0]?.doing, "Rivers");
  assert.equal(atlas[0]?.progress, 100);
  assert.equal(atlas[0]?.state, "working");
});

test("photos can be put away and brought back", async () => {
  const heard: News[] = [];
  const stop = store.listen((news) => heard.push(news));
  const before = store.all().length;
  const { id } = store.add({ agent: "Wren", message: "oops" });
  await fetch(`${address}/api/photos/${id}`, { method: "DELETE" });
  assert.equal(store.all().length, before);
  await fetch(`${address}/api/clear`, { method: "POST" });
  assert.equal(store.all().length, 0);
  await fetch(`${address}/api/back`, { method: "POST" });
  assert.equal(store.all().length, before);
  assert.deepEqual(
    heard.map(({ kind }) => kind),
    ["agent", "new", "gone", "gone", "back"],
  );
  stop();
});

test("only the newest photos are kept", () => {
  const small = join(home, "small");
  const few = openStore(small, 5);
  for (let turn = 0; turn < 9; turn++)
    few.add({ agent: "Many", message: `${turn}` });
  assert.equal(few.all().length, 5);
  assert.equal(few.all()[0]?.message, "4");
});

test("the album keeps what was cleared, not what was thrown away", async () => {
  const kept = store.add({ agent: "Wren", message: "keep" });
  const bad = store.add({ agent: "Wren", message: "bad" });
  await fetch(`${address}/api/photos/${bad.id}`, { method: "DELETE" });
  await fetch(`${address}/api/clear`, { method: "POST" });
  const album = (await (await fetch(`${address}/api/album`)).json()) as Photo[];
  assert.ok(album.some(({ id }) => id === kept.id));
  assert.ok(!album.some(({ id }) => id === bad.id));
  await fetch(`${address}/api/back`, { method: "POST" });
});

test("an agent can connect, share and look", async () => {
  const client = new Client({ name: "test", version: "1" });
  const transport = new StreamableHTTPClientTransport(
    new URL(`${address}/mcp`),
  );
  await client.connect(
    transport as unknown as Parameters<typeof client.connect>[0],
  );
  assert.match(client.getInstructions() ?? "", /share_progress/);
  await client.callTool({
    name: "share_progress",
    arguments: {
      agent: "Otis",
      job: "Charts",
      message: "First chart",
      image_base64: PNG.toString("base64"),
    },
  });
  assert.equal(store.all().at(-1)?.message, "First chart");
  await client.callTool({
    name: "report_status",
    arguments: { agent: "Otis", message: "All done", state: "done" },
  });
  assert.equal(
    store.agents().find(({ name }) => name === "Otis")?.state,
    "done",
  );
  const list = await client.callTool({ name: "list_photos", arguments: {} });
  assert.match(JSON.stringify(list), /Otis \(Charts\): First chart/);
  await client.close();
});
