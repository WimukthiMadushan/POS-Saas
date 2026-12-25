// After `next build` (static export to out/), list every app file and write it,
// with a content hash as the cache version, into out/sw.js.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
const SKIP = new Set(["sw.js", "robots.txt", "404.html"]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const hash = createHash("sha256");
const urls = [];
for (const file of walk(OUT).sort()) {
  const rel = relative(OUT, file).split(sep).join("/");
  if (SKIP.has(rel) || rel.endsWith(".map")) continue;
  hash.update(rel).update(readFileSync(file));
  // Pages are served at their folder URL (trailingSlash: true).
  urls.push("/" + (rel === "index.html" ? "" : rel.endsWith("/index.html") ? rel.slice(0, -"index.html".length) : rel));
}

const version = `kade-${hash.digest("hex").slice(0, 12)}`;
const swPath = join(OUT, "sw.js");
const sw = readFileSync(swPath, "utf8")
  .replace(/const VERSION = "[^"]*";/, `const VERSION = ${JSON.stringify(version)};`)
  .replace(/const PRECACHE = \[\];/, `const PRECACHE = ${JSON.stringify(urls)};`);
if (!sw.includes(version)) throw new Error("generate-sw: could not inject the precache list into out/sw.js");
writeFileSync(swPath, sw);
console.log(`generate-sw: ${urls.length} files precached, version ${version}`);
