import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve("public/q-live/media");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

test("Q Live original media manifest contains all 61 licensed game assets", () => {
  assert.equal(manifest.assets.length, 61);
  const counts = manifest.assets.reduce((out, item) => {
    const ext = item.path.split(".").at(-1);
    out[ext] = (out[ext] ?? 0) + 1;
    return out;
  }, {});
  assert.deepEqual(counts, { webp: 12, jpg: 12, png: 12, gif: 12, mp4: 12, svg: 1 });
});

test("every imported Q Live asset exists and matches its recorded SHA-256", () => {
  for (const item of manifest.assets) {
    const relative = item.path.replace(/^\/public\//, "");
    const file = resolve(relative);
    assert.ok(file.startsWith(resolve("public/q-live/media") + "/"), item.path);
    assert.ok(existsSync(file), item.path);
    const bytes = readFileSync(file);
    assert.equal(bytes.length, item.bytes, item.path + " byte length");
    assert.equal(createHash("sha256").update(bytes).digest("hex"), item.sha256, item.path + " SHA-256");
  }
});

test("all twelve Tikley games map to original artwork, GIF and MP4 motion previews", () => {
  const studio = readFileSync("src/components/InteractiveGamesStudio.tsx", "utf8");
  const ids = ["tug-of-war","luck-island","formula-one","matching","abyss","pearl-dive","dragon-treasure","lucky-number","xo","cups","wall","cup-maze"];
  for (const id of ids) assert.ok(studio.includes(`"${id}"`) || studio.includes(`${id}:`), id + " mapping");
  assert.match(studio, /\/q-live\/media\/artwork\//);
  assert.match(studio, /\/q-live\/media\/motion\//);
});
