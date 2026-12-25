// Plain helpers for the library's tools, with nothing from OpenWick (comment.mjs and likes.mjs need
// no copy of the app).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Where index.json and scripts/ are: this repository, or OW_LIBRARY_DIR (the tests use a copy).
export const libraryDir = () => path.resolve(process.env.OW_LIBRARY_DIR || REPO_ROOT);
export const outDir = () => {
  const d = path.join(libraryDir(), "out");
  fs.mkdirSync(d, { recursive: true });
  return d;
};
export const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
export const today = (d = new Date()) => d.toISOString().slice(0, 10);
export const readJson = (file, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
};
export const writeJson = (file, v) => fs.writeFileSync(file, JSON.stringify(v, null, 1) + "\n");
export const readIndex = () => {
  const i = readJson(path.join(libraryDir(), "index.json"), null);
  return i && Array.isArray(i.scripts) ? i : { scripts: [] };
};
export const writeIndex = (index) => {
  index.scripts.sort((a, b) => a.id.localeCompare(b.id));
  writeJson(path.join(libraryDir(), "index.json"), index);
};
export const readEvent = () => readJson(process.env.GITHUB_EVENT_PATH || "", null);
// True when the file is the one Node was started with (so it runs as a command, not as an import).
export const isMain = (url) => process.argv[1] && url === pathToFileURL(path.resolve(process.argv[1])).href;
