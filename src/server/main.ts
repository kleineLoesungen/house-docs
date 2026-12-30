/** Starts the server: read settings, listen, stop cleanly. */
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { log } from "./log.ts";

const config = readConfig(process.env);
const webDir = fileURLToPath(new URL("../../dist", import.meta.url));
const server = createApp({ ...config, webDir });

server.listen(config.port, config.host, () => {
  log("info", "Listening", {
    url: `http://${config.host}:${config.port}`,
    houseDir: config.houseDir,
  });
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    log("info", "Stopping", { signal });
    server.close();
    server.closeIdleConnections();
  });
}
