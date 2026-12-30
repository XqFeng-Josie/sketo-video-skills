// Apple Books has no export file. On a Mac its highlights live in two SQLite stores inside the app's
// container; this reads them, read-only, with the system sqlite3 command (macOS ships it).
//   ~/Library/Containers/com.apple.iBooksX/Data/Documents/AEAnnotation/AEAnnotation*.sqlite  (ZAEANNOTATION)
//   ~/Library/Containers/com.apple.iBooksX/Data/Documents/BKLibrary/BKLibrary*.sqlite         (ZBKLIBRARYASSET)
// Nothing is written to them; the query opens both in read-only mode.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const APPLE_DIR = join(homedir(), "Library/Containers/com.apple.iBooksX/Data/Documents");

export const QUERY = `SELECT a.ZANNOTATIONSELECTEDTEXT AS text, a.ZANNOTATIONNOTE AS note, a.ZANNOTATIONSTYLE AS style,
  a.ZANNOTATIONLOCATION AS location, a.ZANNOTATIONCREATIONDATE AS created, b.ZTITLE AS title, b.ZAUTHOR AS author
FROM ZAEANNOTATION a LEFT JOIN lib.ZBKLIBRARYASSET b ON a.ZANNOTATIONASSETID = b.ZASSETID
WHERE a.ZANNOTATIONDELETED = 0 AND a.ZANNOTATIONSELECTEDTEXT IS NOT NULL AND TRIM(a.ZANNOTATIONSELECTEDTEXT) != ''
ORDER BY b.ZTITLE, a.ZANNOTATIONLOCATION;`;

const newest = (dir, prefix) => {
  if (!existsSync(dir)) return null;
  const f = readdirSync(dir).filter((n) => n.startsWith(prefix) && n.endsWith(".sqlite")).sort().at(-1);
  return f ? join(dir, f) : null;
};

export function findStores(base = APPLE_DIR) {
  return { annotations: newest(join(base, "AEAnnotation"), "AEAnnotation"), library: newest(join(base, "BKLibrary"), "BKLibrary") };
}

/** Rows [{ text, note, style, location, created, title, author }] from the two stores. Throws with a clear message. */
export function readAppleBooks({ annotations, library } = findStores(), sqlite = "sqlite3") {
  if (!annotations || !library) throw Object.assign(new Error("Apple Books stores not found (is this a Mac with Apple Books highlights? macOS may also ask to allow Terminal access to the Books container)."), { code: 1 });
  const uri = (p) => `file:${p}?mode=ro`;
  const r = spawnSync(sqlite, ["-json", "-cmd", `ATTACH DATABASE '${uri(library).replace(/'/g, "''")}' AS lib;`, uri(annotations), QUERY], { encoding: "utf8", maxBuffer: 64 << 20 });
  if (r.error) throw Object.assign(new Error("sqlite3 is not installed (macOS ships it; on other systems install it)."), { code: 2 });
  if (r.status !== 0) throw Object.assign(new Error(`sqlite3 failed: ${r.stderr.trim()}`), { code: 1 });
  return r.stdout.trim() ? JSON.parse(r.stdout) : [];
}
