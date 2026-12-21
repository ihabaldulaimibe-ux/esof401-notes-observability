// Notes API: 4 note endpoints, a health check, metrics, and two demo routes that create
// a slow request and a server error on purpose, so the dashboards have something to show.
const express = require("express");
const logger = require("./logger");
const { register, httpRequests, httpDuration, notesGauge } = require("./metrics");
const { createStore } = require("./store");

const STARTED = Date.now();

function createApp({ store = createStore(), debugRoutes = process.env.ENABLE_DEBUG_ROUTES !== "false" } = {}) {
  const app = express();
  app.use(express.json({ limit: "10kb" }));

  // Measure and log every request (except the metrics scrape itself).
  app.use((req, res, next) => {
    const end = httpDuration.startTimer();
    res.on("finish", () => {
      if (req.path === "/metrics") return;
      const route = req.route ? req.baseUrl + req.route.path : "unmatched";
      const labels = { method: req.method, route, status: String(res.statusCode) };
      const seconds = end(labels);
      httpRequests.inc(labels);
      const entry = { method: req.method, route, path: req.originalUrl, status: res.statusCode, durationMs: Math.round(seconds * 1000) };
      if (res.statusCode >= 500) logger.error(entry, "request failed");
      else if (res.statusCode >= 400) logger.warn(entry, "request rejected");
      else if (req.path === "/health") logger.debug(entry, "health check"); // Docker polls it every 10 s
      else logger.info(entry, "request handled");
    });
    next();
  });

  app.get("/health", (req, res) => {
    res.json({ status: "ok", service: "notes-api", uptimeSeconds: Math.round((Date.now() - STARTED) / 1000), notes: store.count() });
  });

  app.get("/metrics", async (req, res) => {
    notesGauge.set(store.count());
    res.set("Content-Type", register.contentType);
    res.send(await register.metrics());
  });

  // GET /notes?q=text  -> list (optionally filtered)
  app.get("/notes", (req, res) => {
    res.json({ notes: store.list(typeof req.query.q === "string" ? req.query.q : "") });
  });

  // POST /notes { title, content } -> 201 created note
  app.post("/notes", (req, res) => {
    const { title, content } = req.body || {};
    const errors = [];
    if (typeof title !== "string" || !title.trim()) errors.push("title is required");
    else if (title.length > 100) errors.push("title must be at most 100 characters");
    if (typeof content !== "string") errors.push("content must be a string");
    else if (content.length > 2000) errors.push("content must be at most 2000 characters");
    if (errors.length) {
      logger.warn({ errors }, "invalid note rejected");
      return res.status(400).json({ error: "Validation failed", details: errors });
    }
    const note = store.add({ title: title.trim(), content });
    logger.info({ noteId: note.id }, "note created");
    res.status(201).json(note);
  });

  // GET /notes/:id -> one note or 404
  app.get("/notes/:id", (req, res) => {
    const note = store.get(req.params.id);
    if (!note) return res.status(404).json({ error: "Note not found" });
    res.json(note);
  });

  // DELETE /notes/:id -> 204 or 404
  app.delete("/notes/:id", (req, res) => {
    if (!store.remove(req.params.id)) return res.status(404).json({ error: "Note not found" });
    logger.info({ noteId: req.params.id }, "note deleted");
    res.status(204).end();
  });

  if (debugRoutes) {
    // Demo only: a request that takes 0.5-2 s, to see it in the response-time panel.
    app.get("/debug/slow", async (req, res) => {
      const ms = 500 + Math.floor(Math.random() * 1500);
      await new Promise((r) => setTimeout(r, ms));
      logger.warn({ delayMs: ms }, "slow request simulated");
      res.json({ delayedMs: ms });
    });
    // Demo only: an unexpected failure, to see an error log and the error-rate alert.
    app.get("/debug/fail", () => {
      throw new Error("Simulated failure while exporting notes");
    });
  }

  app.use((req, res) => res.status(404).json({ error: "Not found" }));

  // Last error handler: log the stack, hide it from the client.
  app.use((err, req, res, _next) => {
    logger.error({ err: { message: err.message, stack: err.stack }, path: req.originalUrl }, "unhandled error");
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}

module.exports = { createApp };
