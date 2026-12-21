const { createApp } = require("./app");
const logger = require("./logger");

const port = Number(process.env.PORT) || 3000;
const server = createApp().listen(port, () => {
  logger.info({ port, student: process.env.STUDENT || "Ihab Luay ALDULAIMI (20222022817)" }, "notes-api started");
});

// Docker sends SIGTERM on "docker compose down": finish open requests, then exit.
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    logger.info({ signal }, "shutting down");
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
