import { MongoClient } from "mongodb";

export function createMongoClient(uri = process.env.MONGODB_URI) {
  if (!uri) throw new Error("Set MONGODB_URI in backend/.env");
  return new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
    // Wait for journal persistence before acknowledging checkout and webhook writes.
    writeConcern: { w: "majority", journal: true },
  });
}
