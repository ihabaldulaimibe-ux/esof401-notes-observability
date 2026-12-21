// Prometheus metrics, served on GET /metrics and scraped by Prometheus every 5 seconds.
const client = require("prom-client");

const register = new client.Registry();
register.setDefaultLabels({ service: "notes-api" });
client.collectDefaultMetrics({ register }); // CPU, memory, event loop lag, ...

// How many requests, per route and status code.
const httpRequests = new client.Counter({
  name: "http_requests_total",
  help: "Number of HTTP requests",
  labelNames: ["method", "route", "status"],
  registers: [register],
});

// How long each request took. Buckets go from 5 ms to 5 s.
const httpDuration = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "route", "status"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

// A business metric: how many notes are stored right now.
const notesGauge = new client.Gauge({
  name: "notes_stored",
  help: "Number of notes currently stored",
  registers: [register],
});

module.exports = { register, httpRequests, httpDuration, notesGauge };
