import { build, log } from "./create.js";

const { cfg, app } = await build();
const server = app.listen(cfg.port, () => log("info", "listening", { port: cfg.port, env: cfg.isProd ? "production" : "development" }));
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;

let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  log("info", "shutting down", { signal });
  server.close(() => process.exit(0));
  server.closeIdleConnections?.();
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (e) => log("error", "unhandledRejection", { err: String(e?.stack || e) }));
process.on("uncaughtException", (e) => {
  log("error", "uncaughtException", { err: String(e?.stack || e) });
  shutdown("uncaughtException");
});
