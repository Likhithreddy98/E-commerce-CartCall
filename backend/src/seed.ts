import { existsSync } from "node:fs";
import { MongoClient } from "mongodb";
import { seed, catalog } from "./catalog.js";

if (existsSync("backend/.env")) process.loadEnvFile("backend/.env");
if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI");
const client = new MongoClient(process.env.MONGODB_URI);
try {
  await catalog(client.db());
  await seed(client.db());
} finally {
  await client.close();
}
