import { existsSync } from "node:fs";
import { createMongoClient } from "./db/client.js";
import { seed, catalog } from "./catalog.js";

if (existsSync("backend/.env")) process.loadEnvFile("backend/.env");
const client = createMongoClient();
try {
  await catalog(client.db());
  await seed(client.db());
} finally {
  await client.close();
}
