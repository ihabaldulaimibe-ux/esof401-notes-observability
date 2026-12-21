// Runs in the pipeline with "npm test" (Node's built-in test runner, no extra packages).
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

process.env.LOG_LEVEL = "silent"; // keep test output readable
const { createApp } = require("../src/app");

let server, base;
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const json = (method, path, body) =>
  fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

test("GET /health reports ok", async () => {
  const res = await fetch(base + "/health");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, "ok");
  assert.equal(body.service, "notes-api");
});

test("a note can be created, read, searched and deleted", async () => {
  const created = await json("POST", "/notes", { title: "Deploy checklist", content: "build, test, package" });
  assert.equal(created.status, 201);
  const note = await created.json();
  assert.ok(note.id);

  const one = await fetch(`${base}/notes/${note.id}`);
  assert.equal(one.status, 200);
  assert.equal((await one.json()).title, "Deploy checklist");

  const search = await (await fetch(base + "/notes?q=package")).json();
  assert.equal(search.notes.length, 1);

  assert.equal((await json("DELETE", `/notes/${note.id}`)).status, 204);
  assert.equal((await fetch(`${base}/notes/${note.id}`)).status, 404);
});

test("an invalid note is rejected with 400", async () => {
  const res = await json("POST", "/notes", { title: "", content: 42 });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.deepEqual(body.details, ["title is required", "content must be a string"]);
});

test("a server error returns 500 without the stack trace", async () => {
  const res = await fetch(base + "/debug/fail");
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: "Internal server error" });
});

test("GET /metrics exposes request counters", async () => {
  const text = await (await fetch(base + "/metrics")).text();
  assert.match(text, /http_requests_total\{.*route="\/notes".*\}/);
  assert.match(text, /http_request_duration_seconds_bucket/);
  assert.match(text, /notes_stored/);
});
