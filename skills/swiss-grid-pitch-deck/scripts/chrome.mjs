// sketo-shared chrome 1.1.0 sha256:e8ac349975c14b5b0f126d01761cf38cba5d54d3f41d863b502a7b1c4e21ad4e: copied from skills/_shared; edit there and re-sync
// A minimal Chrome DevTools Protocol client on Node's built-in WebSocket (Node 22+), plus
// launching the user's own Chrome. No npm dependencies.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const CHROMES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);

export const findChrome = () => CHROMES.find((p) => existsSync(p)) ?? null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Launch Chrome with its own profile folder and open a CDP session on its first tab.
 * headless: true for recording; false for the sign-in window. scale: device pixel ratio.
 * extraArgs: more Chrome switches (e.g. software WebGL). startSeconds: how long to wait for Chrome to
 * open its debugging port (default 30; a cold first start on a slow machine can take a while). Inside
 * Codex's sandbox, which usually blocks Chrome, the default is 10 and the error says why.
 * killOnExit: false leaves ending Chrome to the script when it exits or gets Ctrl-C, e.g. to stop a
 * saved sign-in profile gently (SIGTERM) so Chrome writes its cookies; close() still ends it.
 */
export async function launch({ chrome, profile, width, height, scale = 2, headless = true, url = "about:blank", extraArgs = [], startSeconds, killOnExit = true }) {
  const args = [
    `--user-data-dir=${profile}`,
    "--remote-debugging-port=0",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-features=Translate,MediaRouter",
    "--hide-scrollbars",
    `--window-size=${width},${height}`,
    ...extraArgs,
  ];
  if (headless) args.push("--headless=new", `--force-device-scale-factor=${scale}`, "--mute-audio");
  args.push(url);
  // detached: Chrome leads its own process group, so close() can end the browser and every helper
  // (GPU, renderer, network) together. Killing only the main process can leave helpers running.
  const proc = spawn(chrome, args, { stdio: "ignore", detached: true });
  let spawnError = null;
  proc.on("error", (e) => { spawnError = e; });
  const portFile = join(profile, "DevToolsActivePort");
  const sandbox = process.env.CODEX_SANDBOX;
  const wait = startSeconds ?? (sandbox ? 10 : 30);
  const inSandbox = (why) => `${why}. Codex's sandbox (CODEX_SANDBOX=${sandbox}) usually stops Chrome: run the same command again with permission to run outside the sandbox, or start Codex with --sandbox danger-full-access`;
  let port = null;
  for (let i = 0; i < wait * 10 && !port; i++) {
    await sleep(100);
    if (spawnError) throw new Error(`Chrome couldn't be started (${spawnError.message})`);
    if (proc.exitCode !== null || proc.signalCode !== null) {
      const why = `Chrome exited during start (${proc.exitCode !== null ? `code ${proc.exitCode}` : proc.signalCode})`;
      throw new Error(sandbox ? inSandbox(why) : why);
    }
    try {
      port = Number(readFileSync(portFile, "utf8").split("\n")[0]) || null;
    } catch {}
  }
  if (!port) {
    try { process.kill(-proc.pid, "SIGKILL"); } catch { proc.kill(); }
    const why = `Chrome didn't open its debugging port in ${wait} seconds`;
    throw new Error(sandbox ? inSandbox(why) : why);
  }
  let page = null;
  for (let i = 0; i < 50 && !page; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      page = tabs.find((t) => t.type === "page");
    } catch {}
    if (!page) await sleep(100);
  }
  if (!page) {
    try { process.kill(-proc.pid, "SIGKILL"); } catch { proc.kill(); }
    throw new Error("Chrome started but no tab was found");
  }
  const session = await connect(page.webSocketDebuggerUrl);
  // never leave a headless Chrome running if the script exits early
  const kill = () => {
    try { process.kill(-proc.pid, "SIGTERM"); } catch {}
    try { proc.kill("SIGTERM"); } catch {}
    // anything that ignores SIGTERM goes a moment later
    setTimeout(() => { try { process.kill(-proc.pid, "SIGKILL"); } catch {} }, 1500).unref();
  };
  const hardKill = () => { try { process.kill(-proc.pid, "SIGKILL"); } catch {} };
  // Ctrl-C in the terminal no longer reaches Chrome (own process group), so end it on SIGINT and
  // SIGTERM too, then let the signal stop the script as before unless the script handles it itself.
  const onSignal = (sig) => { hardKill(); if (process.listenerCount(sig) === 0) process.kill(process.pid, sig); };
  if (killOnExit) {
    process.once("exit", hardKill);
    process.once("SIGINT", onSignal);
    process.once("SIGTERM", onSignal);
  }
  const unhook = () => { process.off("exit", hardKill); process.off("SIGINT", onSignal); process.off("SIGTERM", onSignal); };
  return { proc, session, close: () => { session.close(); kill(); unhook(); } };
}

/**
 * Stop Chrome and delete a throwaway profile folder, synchronously, so it also works inside a
 * process "exit" handler (where timers never fire). Chrome can still write for a moment after
 * the signal, so delete until the folder stays gone. Returns false if it never did.
 */
export function removeProfileSync(proc, dir) {
  if (proc?.pid) { try { process.kill(-proc.pid, "SIGKILL"); } catch {} }
  try { proc?.kill("SIGKILL"); } catch {}
  const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  for (let i = 0; i < 30; i++) {
    try { rmSync(dir, { recursive: true, force: true }); } catch {}
    nap(150);
    if (!existsSync(dir)) {
      nap(250);
      if (!existsSync(dir)) return true;
    }
  }
  return false;
}

export async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) {
      const p = pending.get(d.id);
      pending.delete(d.id);
      if (!p) return;
      if (d.error) p.reject(new Error(`${p.method}: ${d.error.message}`));
      else p.resolve(d.result);
    } else for (const fn of listeners.get(d.method) ?? []) fn(d.params);
  };
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("couldn't connect to Chrome"));
  });
  ws.onclose = () => { for (const p of pending.values()) p.reject(new Error("Chrome closed the connection")); pending.clear(); };
  return {
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        pending.set(++id, { resolve, reject, method });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, new Set());
      listeners.get(method).add(fn);
      return () => listeners.get(method).delete(fn);
    },
    /** Run our own helper expression in the page via CDP Runtime.evaluate (not JS eval) and return its value. */
    async evaluate(expression) {
      const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    close: () => ws.close(),
  };
}
