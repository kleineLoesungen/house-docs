/** Starts the server: read settings, listen, stop cleanly. */
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { log } from "./log.ts";
import { findUnwritableFolders } from "./writable.ts";

const config = readConfig(process.env);
const webDir = fileURLToPath(new URL("../../dist", import.meta.url));
const server = createApp({ ...config, webDir });

server.listen(config.port, config.host, () => {
  log("info", "Listening", {
    url: `http://${config.host}:${config.port}`,
    houseDir: config.houseDir,
  });
});

const unwritable = await findUnwritableFolders(config.houseDir);
if (unwritable.length > 0) {
  const user = { uid: process.getuid?.(), gid: process.getgid?.() };
  log("warn", "Folders are not writable, saving will fail", { folders: unwritable, ...user });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    log("info", "Stopping", { signal });
    server.close();
    server.closeIdleConnections();
  });
}
