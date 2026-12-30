// Renders the wall texture tiles (assets/walls/<kind>.png) from wallTile() in ornaments.mjs: transparent
// PNGs of the specks, granules, fibres and marker ghosts, laid over the palette's ground colour in CSS.
// A maintainer tool, run after changing wallTile(); builds only read the PNGs.
//   node scripts/tools/gen-walls.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { findChrome } from "../chrome.mjs";
import { wallTile, WALLS } from "../ornaments.mjs";

const chrome = findChrome();
if (!chrome) { console.error("Chrome not found"); process.exit(2); }
const dir = mkdtempSync(join(tmpdir(), "sn-walls-"));
const source = {}; // sha256 of each wallTile() drawing the PNGs were rendered from (checked by the tests)
try {
  for (const kind of WALLS) {
    const svg = wallTile(kind);
    const size = Number(/width="(\d+)"/.exec(svg)[1]);
    const page = join(dir, `${kind}.html`), out = join(import.meta.dirname, "../../assets/walls", `${kind}.png`);
    writeFileSync(page, `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block}</style></head><body>${svg}</body></html>`);
    rmSync(out, { force: true });
    try {
      execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000", `--user-data-dir=${join(dir, `p-${kind}`)}`, `--window-size=${size},${size}`, "--force-device-scale-factor=1", `--screenshot=${out}`, `file://${page}`], { stdio: "ignore", timeout: 90000 });
    } catch (e) {
      if (!existsSync(out)) throw e; // Chrome sometimes exits non-zero after writing the screenshot
    }
    source[kind] = createHash("sha256").update(svg).digest("hex");
    console.log(`wrote ${out}`);
  }
  writeFileSync(join(import.meta.dirname, "../../assets/walls/SOURCE.json"), JSON.stringify(source, null, 2) + "\n");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
