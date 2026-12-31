import assert from "node:assert/strict";
import { test } from "node:test";
import { isTextureName } from "../../server/textures.ts";
import { fileNameFor } from "./api.ts";

test("file names of photos become names that the server accepts", () => {
  assert.equal(fileNameFor("Tapete Grün (2).PNG"), "tapete-grun-2");
  for (const name of ["IMG_0815.HEIC", "../../x.jpg", "???.png", `${"a".repeat(49)} b c.jpg`]) {
    assert(isTextureName(`${fileNameFor(name)}.jpg`), name);
  }
});
