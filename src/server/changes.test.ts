import assert from "node:assert/strict";
import {
  chmod,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { createApp } from "./app.ts";
import { findUnwritableFolders } from "./writable.ts";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

let houseDir: string;
let server: ReturnType<typeof createApp>;
let baseUrl: string;

beforeEach(async () => {
  houseDir = await mkdtemp(join(tmpdir(), "house-docs-"));
  await cp("examples/demo-house", houseDir, { recursive: true });
  server = createApp({ houseDir, webDir: "dist", allowedHosts: new Set(["127.0.0.1"]) });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  server.close();
  await rm(houseDir, { recursive: true });
});

async function loadedHouse() {
  return (await fetch(`${baseUrl}/api/v1/house`)).json();
}

function put(path: string, body: BodyInit, headers: Record<string, string>): Promise<Response> {
  return fetch(`${baseUrl}/api/v1/${path}`, { method: "PUT", body, headers });
}

function putDesign(room: string, design: unknown, revision: string, headers = {}) {
  return put(`designs/${room}`, JSON.stringify(design), {
    "Content-Type": "application/json",
    "If-Match": `"${revision}"`,
    ...headers,
  });
}

const sofa = { type: "sofa", position: [200, 100], size: [200, 90, 80] };

test("a saved design is in its file and is delivered afterwards", async () => {
  const { revisions } = await loadedHouse();
  const design = {
    room: "kitchen",
    walls: { B: { type: "paint", color: "#aabbcc" } },
    furniture: [sofa],
  };
  const response = await putDesign("kitchen", design, revisions.kitchen);
  assert.equal(response.status, 200);

  const after = await loadedHouse();
  const saved = after.house.designs.find(
    (candidate: { room: string }) => candidate.room === "kitchen",
  );
  assert.equal(saved.furniture.length, 1);
  assert.equal(after.revisions.kitchen, (await response.json()).revision);
  const text = await readFile(join(houseDir, "design/kitchen.yaml"), "utf8");
  assert.match(text, /- \{ type: sofa, position: \[ 200, 100 \], size: \[ 200, 90, 80 \] \}/);
});

test("variants are saved in the file of their room", async () => {
  const { revisions } = await loadedHouse();
  const design = {
    room: "kitchen",
    name: "Heute",
    variants: [{ name: "Idee", furniture: [sofa] }],
  };
  assert.equal((await putDesign("kitchen", design, revisions.kitchen)).status, 200);
  const text = await readFile(join(houseDir, "design/kitchen.yaml"), "utf8");
  assert.match(text, /^room: kitchen\nname: Heute\nvariants:\n {2}- name: Idee\n {4}furniture:\n/);
  assert.equal((await loadedHouse()).issues.filter(isDesignError).length, 0);
});

function isDesignError({ severity, subject }: { severity: string; subject: string }): boolean {
  return severity === "error" && subject === "kitchen";
}

test("both sides of a drywall are saved, without empty lists", async () => {
  const { revisions } = await loadedHouse();
  const drywall = {
    type: "drywall",
    position: [200, 100],
    size: [150, 10, 250],
    front: { finish: { type: "paint", color: "#aabbcc" } },
    back: { sockets: [{ offset: 40, height: 30 }] },
  };
  const design = { room: "kitchen", furniture: [drywall] };
  assert.equal((await putDesign("kitchen", design, revisions.kitchen)).status, 200);

  const text = await readFile(join(houseDir, "design/kitchen.yaml"), "utf8");
  assert.match(text, /front: \{ finish: \{ type: paint, color: "#aabbcc" \} \}/);
  assert.match(text, /back: \{ sockets: \[ \{ offset: 40, height: 30 \} \] \}/);
});

test("only a drywall can have sockets and a finish on its sides", async () => {
  const { revisions } = await loadedHouse();
  const design = { room: "kitchen", furniture: [{ ...sofa, front: { sockets: [] } }] };
  const { status } = await putDesign("kitchen", design, revisions.kitchen);
  assert(status >= 400 && status < 500, `answered ${status}`);
});

test("the comment at the top of the file survives", async () => {
  const file = join(houseDir, "design/kitchen.yaml");
  await writeFile(file, `# Unsere Küche\n${await readFile(file, "utf8")}`);
  const { revisions } = await loadedHouse();
  await putDesign("kitchen", { room: "kitchen" }, revisions.kitchen);
  assert.match(await readFile(file, "utf8"), /^# Unsere Küche\n/);
});

test("a room without design gets its own file", async () => {
  assert.equal(
    (await putDesign("landing", { room: "landing", furniture: [sofa] }, "new")).status,
    200,
  );
  assert((await readdir(join(houseDir, "design"))).includes("landing.yaml"));
});

test("a file named after the room but used for another one is not overwritten", async () => {
  const design = join(houseDir, "design");
  await rename(join(design, "hall.yaml"), join(design, "landing.yaml"));
  assert.equal((await putDesign("landing", { room: "landing" }, "new")).status, 200);
  assert.match(await readFile(join(design, "landing.yaml"), "utf8"), /room: hall/);
  assert.match(await readFile(join(design, "landing-2.yaml"), "utf8"), /room: landing/);
});

test("of two changes with the same basis only the first is saved", async () => {
  const { revisions } = await loadedHouse();
  const results = await Promise.all(
    [100, 200].map((x) =>
      putDesign(
        "kitchen",
        { room: "kitchen", furniture: [{ ...sofa, position: [x, 100] }] },
        revisions.kitchen,
      ),
    ),
  );
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 412]);
});

test("invalid designs are refused and change nothing", async () => {
  const before = await loadedHouse();
  const revision = before.revisions.kitchen;
  const invalid: [unknown, number][] = [
    [{ room: "kitchen", secret: true }, 400],
    [{ room: "bathroom" }, 400],
    [
      {
        room: "kitchen",
        floor: { type: "image", file: "../../etc/passwd.png", width: 1, height: 1 },
      },
      400,
    ],
  ];
  for (const [design, status] of invalid) {
    assert.equal((await putDesign("kitchen", design, revision)).status, status);
  }
  assert.equal((await putDesign("cellar", { room: "cellar" }, "new")).status, 404);
  assert.deepEqual(await loadedHouse(), before);
});

test("changes need a revision, the right type and must come from the own page", async () => {
  const json = { "Content-Type": "application/json" };
  assert.equal((await put("designs/kitchen", "{}", json)).status, 428);
  assert.equal((await put("designs/kitchen", "{}", { "If-Match": "x" })).status, 415);
  const foreign = { "Sec-Fetch-Site": "cross-site" };
  assert.equal((await putDesign("kitchen", { room: "kitchen" }, "x", foreign)).status, 403);
});

test("nothing is saved while another file contains errors", async () => {
  await writeFile(join(houseDir, "floors/ground.yaml"), "id: [");
  assert.equal((await putDesign("kitchen", { room: "kitchen" }, "x")).status, 409);
});

test("an uploaded texture can be used, but never replaces another one", async () => {
  const headers = { "Content-Type": "image/jpeg" };
  assert.equal((await put("textures/tapete.jpg", JPEG, headers)).status, 201);
  assert((await loadedHouse()).textures.includes("textures/tapete.jpg"));
  assert.equal((await put("textures/tapete.jpg", JPEG, headers)).status, 409);
});

test("uploads are refused if name, content or size are not allowed", async () => {
  const headers = { "Content-Type": "image/jpeg" };
  assert.equal((await put("textures/..%2F..%2Fhouse.jpg", JPEG, headers)).status, 405);
  assert.equal((await put("textures/house.yaml", JPEG, headers)).status, 400);
  assert.equal((await put("textures/fake.jpg", "<svg/>", headers)).status, 400);
  const tooLarge = Buffer.concat([JPEG, Buffer.alloc(10_000_001)]);
  const status = await put("textures/big.jpg", tooLarge, headers).then(
    (response) => response.status,
    // The server may close the connection before the client has sent everything.
    () => 413,
  );
  assert.equal(status, 413);
  assert(!(await loadedHouse()).textures.includes("textures/big.jpg"));
});

// root may write everywhere, so there is nothing to test then.
const isRoot = process.getuid?.() === 0;

test("missing rights are named as the reason", { skip: isRoot }, async () => {
  const texturesDir = join(houseDir, "assets/textures");
  await mkdir(texturesDir, { recursive: true });
  await chmod(texturesDir, 0o555);
  assert.deepEqual(await findUnwritableFolders(houseDir), ["assets/textures"]);
  const response = await put("textures/tapete.jpg", JPEG, { "Content-Type": "image/jpeg" });
  assert.equal(response.status, 503);
  await chmod(texturesDir, 0o755);
});
