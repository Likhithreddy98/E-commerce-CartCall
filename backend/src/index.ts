import "./instrument.js";
import { createMongoClient } from "./db/client.js";
import { createApp } from "./app.js";

const client = createMongoClient();
await client.connect();
const app = await createApp(client.db());
const port = Number(process.env.PORT ?? 3001);
const server = app.listen(port, () => console.log("CartCall listening on", port));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close(() => void client.close()));
}
