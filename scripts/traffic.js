// Generates realistic traffic for the dashboards: normal requests plus some 4xx, 5xx and slow ones.
// Usage: node scripts/traffic.js [seconds=120] [baseUrl=http://localhost:8080]
const seconds = Number(process.argv[2] || 120);
const base = process.argv[3] || "http://localhost:8080";
const stopAt = Date.now() + seconds * 1000;
const titles = ["Sprint review", "Deploy checklist", "Grafana panels", "Loki queries", "Dockerfile notes", "Exam topics"];
const ids = [];
const counts = {};

async function call(method, path, body) {
  try {
    const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    counts[res.status] = (counts[res.status] || 0) + 1;
    return res.headers.get("content-type")?.includes("json") ? res.json() : null;
  } catch {
    counts.network = (counts.network || 0) + 1;
  }
}

async function step() {
  const r = Math.random();
  if (r < 0.30) {
    const t = titles[Math.floor(Math.random() * titles.length)];
    const note = await call("POST", "/notes", { title: t, content: `Written at ${new Date().toISOString()}` });
    if (note?.id) ids.push(note.id);
  } else if (r < 0.55) await call("GET", "/notes");
  else if (r < 0.70) await call("GET", "/notes?q=deploy");
  else if (r < 0.80 && ids.length) await call("GET", `/notes/${ids[Math.floor(Math.random() * ids.length)]}`);
  else if (r < 0.85 && ids.length > 5) await call("DELETE", `/notes/${ids.shift()}`);
  else if (r < 0.90) await call("GET", "/notes/does-not-exist");   // 404 -> warn log
  else if (r < 0.94) await call("POST", "/notes", { title: "" });  // 400 -> warn log
  else if (r < 0.97) await call("GET", "/debug/slow");             // slow request
  else await call("GET", "/debug/fail");                           // 500 -> error log
  if (Math.random() < 0.2) await call("GET", "/health");
}

(async () => {
  console.log(`Sending traffic to ${base} for ${seconds}s ...`);
  const workers = Array.from({ length: 4 }, async () => {
    while (Date.now() < stopAt) {
      await step();
      await new Promise((r) => setTimeout(r, 100 + Math.random() * 300));
    }
  });
  await Promise.all(workers);
  console.log("Responses by status:", counts);
})();
