import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createApp } from "./app.ts";

const DEMO_HOUSE = "examples/demo-house";

let folder: string;
const servers: ReturnType<typeof createApp>[] = [];

before(async () => {
  folder = await mkdtemp(join(tmpdir(), "house-docs-"));
  await mkdir(join(folder, "assets"));
  await writeFile(join(folder, "secret.png"), "outside of assets");
  await symlink(join(folder, "secret.png"), join(folder, "assets", "link.png"));
  await writeFile(join(folder, "assets", "notes.txt"), "not an image");
  await writeFile(join(folder, "house.yaml"), "name: Broken\ncolour: red\n");
});

after(async () => {
  for (const server of servers) server.close();
  await rm(folder, { recursive: true });
});

async function startServer(houseDir: string): Promise<number> {
  const server = createApp({ houseDir, webDir: "dist", allowedHosts: new Set(["127.0.0.1"]) });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

/** Uses node:http because fetch normalises "../" and does not allow a custom Host header. */
function get(port: number, path: string, options: { method?: string; host?: string } = {}) {
  return new Promise<{ status?: number; type?: string; body: string }>((resolve, reject) => {
    const headers = { host: options.host ?? "127.0.0.1" };
    const outgoing = request(
      { host: "127.0.0.1", port, path, method: options.method, headers },
      (response) => {
        let body = "";
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () =>
          resolve({ status: response.statusCode, type: response.headers["content-type"], body }),
        );
      },
    );
    outgoing.on("error", reject);
    outgoing.end();
  });
}

test("the demo house is delivered without errors", async () => {
  const { status, body } = await get(await startServer(DEMO_HOUSE), "/api/v1/house");
  const { house, issues } = JSON.parse(body);
  assert.equal(status, 200);
  assert.equal(house.floors.length, 2);
  assert.deepEqual(
    issues.filter((issue: { severity: string }) => issue.severity === "error"),
    [],
  );
});

test("a mistyped field is reported with file and field, and no house is shown", async () => {
  const { body } = await get(await startServer(folder), "/api/v1/house");
  const { house, issues } = JSON.parse(body);
  assert.equal(house, undefined);
  assert.equal(issues[0].subject, "house.yaml");
  assert.match(issues[0].detail, /colour/);
});

test("images are delivered, everything outside of assets is not", async () => {
  const demo = await startServer(DEMO_HOUSE);
  assert.equal((await get(demo, "/files/textures/oak.png")).type, "image/png");

  const port = await startServer(folder);
  const forbidden = ["../secret.png", "..%2fsecret.png", "link.png", "notes.txt", "missing.png"];
  for (const path of forbidden) {
    assert.equal((await get(port, `/files/${path}`)).status, 404, path);
  }
});

test("requests for a foreign host name are rejected", async () => {
  const port = await startServer(DEMO_HOUSE);
  const { status, type } = await get(port, "/api/v1/house", { host: "evil.example" });
  assert.equal(status, 421);
  assert.equal(type, "application/problem+json");
});

test("changing requests are rejected", async () => {
  const port = await startServer(DEMO_HOUSE);
  assert.equal((await get(port, "/api/v1/house", { method: "POST" })).status, 405);
});

test("an unreadable house folder gives an error without internal details", async () => {
  const { status, body } = await get(await startServer("does-not-exist"), "/api/v1/house");
  assert.equal(status, 500);
  assert.doesNotMatch(body, /does-not-exist/);
});

test("the sketches of the walls are delivered as a PDF, for the house or for one room", async () => {
  const port = await startServer(DEMO_HOUSE);
  const house = await get(port, "/api/v1/wall-sheets.pdf");
  assert.equal(house.status, 200);
  assert.equal(house.type, "application/pdf");
  assert.match(house.body, /^%PDF-/);
  const room = await get(port, "/api/v1/wall-sheets.pdf?room=kitchen");
  assert.equal(room.status, 200);
  assert(room.body.length < house.body.length);
  assert.equal((await get(port, "/api/v1/wall-sheets.pdf?room=nothing")).status, 404);
});

test("there is no PDF of a house with broken files", async () => {
  assert.equal((await get(await startServer(folder), "/api/v1/wall-sheets.pdf")).status, 409);
});
