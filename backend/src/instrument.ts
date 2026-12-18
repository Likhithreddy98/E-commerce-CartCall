import * as Sentry from "@sentry/node-core";
import { existsSync } from "node:fs";

if (existsSync("backend/.env")) process.loadEnvFile("backend/.env");
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || "development",
    enableLogs: true,
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
  });
}
