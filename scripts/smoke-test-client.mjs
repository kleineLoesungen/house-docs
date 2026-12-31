/** Requests of the smoke test, see smoke-test.sh. */
import assert from "node:assert/strict";
import { request } from "node:http";

/** Uses node:http because fetch does not allow a custom Host header. */
function send(path, { method = "GET", host = "house.test", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const options = { host: "house-docs", port: 8080, path, method, headers: { host, ...headers } };
    const outgoing = request(options, async (response) => {
      const text = (await response.toArray()).join("");
      resolve({ status: response.statusCode, text });
    });
    outgoing.on("error", reject);
    outgoing.end(body);
  });
}

assert.equal((await send("/")).status, 200);
assert.equal((await send("/api/v1/house", { host: "evil.test" })).status, 421);

const { house, revisions } = JSON.parse((await send("/api/v1/house")).text);
const design = house.designs.find(({ room }) => room === "hall");
design.furniture[0].name = "Smoke-Test";
const saved = await send("/api/v1/designs/hall", {
  method: "PUT",
  headers: { "content-type": "application/json", "if-match": revisions.hall },
  body: JSON.stringify(design),
});
assert.equal(saved.status, 200, saved.text);
