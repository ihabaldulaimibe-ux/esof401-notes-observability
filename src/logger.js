// Structured JSON logs on stdout. Docker keeps them, Grafana Alloy ships them to Loki.
// Every line carries the level as text ("info", "warn", "error") so Loki can filter on it.
const pino = require("pino");

const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  base: {
    service: "notes-api",
    student: process.env.STUDENT || "Ihab Luay ALDULAIMI (20222022817)",
  },
  formatters: {
    level: (label) => ({ level: label }),
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  messageKey: "msg",
});

module.exports = logger;
