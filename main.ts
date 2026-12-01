// Tidewrack Isle — hand-in program.
//
// Runs the game in a headless browser, photographs four staged moments of
// it, and hands the whole entry over: game files, screenshots and the
// dossier the kit library writes from them.
//
// The entry directory this writes is MAKEFUN_OUTPUT_DIR when set, else
// /output (the grader's directory). The layout it produces is:
//
//   <out>/game/          the playable game, copied from the repository
//   <out>/screenshots/   four JPEGs, first by name the cover
//   <out>/dossier.json   what buildDossier writes from the two above
//
// Screenshots come from a live headless Chromium when one can be found on
// this machine: the game is served locally, each staged scene is loaded by
// its ?shot= name, and the frozen frame is captured. The scenes are staged
// by the game's own shots module, so the frame never changes while the
// browser sits on it — the same run twice writes the same bytes. When no
// browser is around (the grader's sandbox has none), the committed
// screenshots/ are copied instead, which are renders of the same scenes,
// so the hand-in is identical either way.
//
// Only the Node standard library is used, plus the kit's dossier library.

import { spawn } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer as createNetServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 800;
const GAME_SEED = 1;
const SHOT_QUALITY = 80;
const SETTLE_MS = 350;
const CHROME_START_MS = 10000;
const SHOT_READY_MS = 8000;
const CAPTURE_BUDGET_MS = 7500;

// The four staged moments, in cover order. The file names sort the cover
// first, and the shot names are the ones the game's staging module knows.
const SHOTS = [
  { name: "surge", file: "1-surge.jpg" },
  { name: "day", file: "2-day.jpg" },
  { name: "dusk", file: "3-dusk.jpg" },
  { name: "night", file: "4-night.jpg" },
];

// The caps the scorer hands to buildDossier: the dossier text cap, the
// screenshot count and size, and the game tree limits.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const MIME_BY_EXT: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

function executable(path: string): boolean {
  try {
    return (statSync(path).mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

// Find a Chromium binary on this machine, if there is one. The Playwright
// browser cache is checked first (it is where this machine keeps one),
// then the usual names on PATH, then the usual install paths.
function findBrowser(): string | null {
  const fromEnv = process.env.CHROME_PATH ?? process.env.CHROME_BIN;
  if (fromEnv && executable(fromEnv)) return fromEnv;

  const cache = join(homedir(), ".cache", "ms-playwright");
  const full: Array<{ path: string; mtime: number }> = [];
  const shells: Array<{ path: string; mtime: number }> = [];
  try {
    for (const entry of readdirSync(cache, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const root = join(cache, entry.name);
      const candidates: Array<{ path: string; list: typeof full }> = [];
      if (entry.name.startsWith("chromium-")) {
        candidates.push(
          { path: join(root, "chrome-linux", "chrome"), list: full },
          { path: join(root, "chrome-linux64", "chrome"), list: full },
        );
      } else if (entry.name.startsWith("chromium_headless_shell-")) {
        candidates.push({ path: join(root, "chrome-linux", "headless_shell"), list: shells });
      }
      for (const c of candidates) {
        if (executable(c.path)) c.list.push({ path: c.path, mtime: statSync(c.path).mtimeMs });
      }
    }
  } catch {
    // No Playwright cache here; fall through to PATH.
  }
  full.sort((a, b) => b.mtime - a.mtime);
  shells.sort((a, b) => b.mtime - a.mtime);
  if (full.length > 0) return full[0].path;
  if (shells.length > 0) return shells[0].path;

  const pathDirs = (process.env.PATH ?? "").split(":");
  for (const name of ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable"]) {
    for (const dir of pathDirs) {
      const p = join(dir, name);
      if (p && executable(p)) return p;
    }
  }
  for (const p of ["/usr/bin/chromium", "/usr/bin/google-chrome", "/opt/google/chrome/chrome"]) {
    if (executable(p)) return p;
  }
  return null;
}

// Copy a tree of plain files. A symlink or anything stranger is refused:
// the gate refuses those too, so failing here is failing early.
function copyTree(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) copyFileSync(from, to);
    else throw new Error(`refusing to copy non-regular entry: ${from}`);
  }
}

// Ask the OS for a free loopback port, then give it back.
async function freePort(): Promise<number> {
  const probe = createNetServer();
  await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
  const address = probe.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  await new Promise<void>((done) => probe.close(() => done()));
  return port;
}

// A tiny static server for the game directory. The game loads nothing over
// the network, so everything it asks for is a file under game/; the browser
// also asks for a favicon, which is answered with no content.
function serveGame(gameDir: string): Promise<{ port: number; close: () => Promise<void> }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const server = createHttpServer((req, res) => {
      try {
        const raw = decodeURIComponent(new URL(req.url ?? "/", "http://127.0.0.1").pathname);
        if (raw === "/favicon.ico") {
          res.writeHead(204);
          res.end();
          return;
        }
        const rel = normalize(raw).replace(/^([/\\])+/, "");
        const file = join(gameDir, rel);
        if (!file.startsWith(gameDir + sep) && file !== gameDir) {
          res.writeHead(403);
          res.end();
          return;
        }
        const data = readFileSync(file);
        const ext = file.slice(file.lastIndexOf("."));
        res.writeHead(200, { "content-type": MIME_BY_EXT[ext] ?? "application/octet-stream" });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    server.once("error", rejectPromise);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      resolvePromise({
        port,
        close: () =>
          new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

// A small client for the DevTools protocol: one WebSocket, numbered calls,
// and a listener table for the events the page throws.
class DevTools {
  private socket: WebSocket;
  private nextId = 1;
  private pending = new Map<number, (value: any) => void>();
  private failed = new Map<number, (error: Error) => void>();
  private handlers = new Map<string, Array<(params: any) => void>>();

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener("message", (event) => {
      let msg: any;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (typeof msg.id === "number") {
        const done = this.pending.get(msg.id);
        const fail = this.failed.get(msg.id);
        this.pending.delete(msg.id);
        this.failed.delete(msg.id);
        if (msg.error) fail?.(new Error(`DevTools ${msg.error.message ?? "error"}`));
        else done?.(msg.result);
      } else if (typeof msg.method === "string") {
        for (const fn of this.handlers.get(msg.method) ?? []) fn(msg.params ?? {});
      }
    });
  }

  static async open(url: string): Promise<DevTools> {
    const socket = new WebSocket(url);
    await new Promise<void>((done, fail) => {
      socket.addEventListener("open", () => done(), { once: true });
      socket.addEventListener("error", () => fail(new Error("DevTools socket failed to open")), {
        once: true,
      });
    });
    return new DevTools(socket);
  }

  on(method: string, fn: (params: any) => void): void {
    const list = this.handlers.get(method) ?? [];
    list.push(fn);
    this.handlers.set(method, list);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = this.nextId++;
    return new Promise((done, fail) => {
      this.pending.set(id, done);
      this.failed.set(id, fail);
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  waitFor(method: string, timeoutMs: number): Promise<any> {
    return new Promise((done, fail) => {
      const drop = () => {
        const list = this.handlers.get(method) ?? [];
        this.handlers.set(
          method,
          list.filter((fn) => fn !== handler),
        );
      };
      const timer = setTimeout(() => {
        drop();
        fail(new Error(`timed out waiting for ${method}`));
      }, timeoutMs);
      const handler = (params: any) => {
        clearTimeout(timer);
        drop();
        done(params);
      };
      this.on(method, handler);
    });
  }

  close(): void {
    try {
      this.socket.close();
    } catch {
      // Already gone.
    }
  }
}

async function evaluate(devtools: DevTools, expression: string, awaitPromise = false): Promise<any> {
  const out = await devtools.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise,
  });
  if (out.exceptionDetails) {
    throw new Error(`evaluate failed: ${out.exceptionDetails.text ?? "exception"}`);
  }
  return out.result?.value;
}

// Wait until the game's boot flag is set, polling gently.
async function waitReady(devtools: DevTools, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const ready = await evaluate(devtools, "window.__test === true").catch(() => false);
    if (ready === true) return;
    if (Date.now() >= deadline) throw new Error("game did not report ready in time");
    await sleep(50);
  }
}

// Launch headless Chromium on the first shot's page and hand back the
// DevTools client for its tab, already listening for page trouble.
async function launchBrowser(
  exe: string,
  firstUrl: string,
  problems: string[],
): Promise<{ devtools: DevTools; stop: () => Promise<void> }> {
  const cdpPort = await freePort();
  const profile = mkdtempSync(join(tmpdir(), "tidewrack-chrome-"));
  const child = spawn(
    exe,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--window-size=${VIEW_WIDTH},${VIEW_HEIGHT}`,
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
      "--mute-audio",
      firstUrl,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString("utf-8");
  });
  const stop = async (): Promise<void> => {
    try {
      child.kill("SIGTERM");
    } catch {
      // Already gone.
    }
    const gone = await Promise.race([
      new Promise<boolean>((done) => child.once("exit", () => done(true))),
      sleep(2000).then(() => false),
    ]);
    if (!gone) {
      try {
        child.kill("SIGKILL");
      } catch {
        // Already gone.
      }
    }
    rmSync(profile, { recursive: true, force: true });
  };

  try {
    const base = `http://127.0.0.1:${cdpPort}`;
    const deadline = Date.now() + CHROME_START_MS;
    let targets: any[] = [];
    for (;;) {
      try {
        const res = await fetch(`${base}/json/list`);
        if (res.ok) targets = await res.json();
      } catch {
        // Not up yet.
      }
      const page = targets.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        const devtools = await DevTools.open(page.webSocketDebuggerUrl);
        devtools.on("Runtime.exceptionThrown", (params) => {
          problems.push(`page exception: ${params.exceptionDetails?.text ?? "uncaught"}`);
        });
        devtools.on("Runtime.consoleAPICalled", (params) => {
          if (params.type === "error") {
            const text = (params.args ?? [])
              .map((a: any) => a.value ?? a.description ?? "")
              .join(" ");
            problems.push(`console error: ${text}`);
          }
        });
        devtools.on("Network.responseReceived", (params) => {
          const response = params.response ?? {};
          if (
            response.status >= 400 &&
            !String(response.url ?? "").endsWith("/favicon.ico")
          ) {
            problems.push(`request failed: ${response.url} -> ${response.status}`);
          }
        });
        devtools.on("Network.loadingFailed", (params) => {
          if (params.errorText && params.errorText !== "net::ERR_ABORTED") {
            problems.push(`request failed: ${params.errorText}`);
          }
        });
        await devtools.send("Page.enable");
        await devtools.send("Runtime.enable");
        await devtools.send("Network.enable");
        await devtools.send("Emulation.setDeviceMetricsOverride", {
          width: VIEW_WIDTH,
          height: VIEW_HEIGHT,
          deviceScaleFactor: 1,
          mobile: false,
        });
        return { devtools, stop };
      }
      if (Date.now() >= deadline) {
        throw new Error("headless browser did not open its DevTools port in time");
      }
      await sleep(100);
    }
  } catch (error) {
    await stop();
    if (stderr.trim()) console.error(`[tidewrack] browser stderr:\n${stderr.trim()}`);
    throw error;
  }
}

// Photograph every staged scene and return the JPEG bytes. The whole pass
// has a budget: when it runs out, the caller falls back to the committed
// screenshots instead of handing in a half-done set.
async function captureScreenshots(gameDir: string): Promise<Array<{ file: string; data: Buffer }>> {
  const exe = findBrowser();
  if (!exe) throw new Error("no headless browser found on this machine");
  console.error(`[tidewrack] capturing with ${exe}`);

  const started = Date.now();
  const budgetLeft = () => CAPTURE_BUDGET_MS - (Date.now() - started);
  const problems: string[] = [];
  const server = await serveGame(gameDir);
  const shots: Array<{ file: string; data: Buffer }> = [];
  let browser: { devtools: DevTools; stop: () => Promise<void> } | null = null;
  try {
    const pageUrl = (name: string) =>
      `http://127.0.0.1:${server.port}/index.html?seed=${GAME_SEED}&shot=${name}`;
    browser = await launchBrowser(exe, pageUrl(SHOTS[0].name), problems);

    for (let i = 0; i < SHOTS.length; i++) {
      if (budgetLeft() < 1200) throw new Error("capture budget ran out");
      const shot = SHOTS[i];
      if (i > 0) {
        const loaded = browser.devtools.waitFor("Page.loadEventFired", SHOT_READY_MS);
        await browser.devtools.send("Page.navigate", { url: pageUrl(shot.name) });
        await loaded;
      }
      await waitReady(browser.devtools, Math.min(SHOT_READY_MS, Math.max(500, budgetLeft())));
      await sleep(SETTLE_MS);
      const size = await evaluate(
        browser.devtools,
        "window.innerWidth + 'x' + window.innerHeight",
      );
      if (size !== `${VIEW_WIDTH}x${VIEW_HEIGHT}`) {
        throw new Error(`unexpected viewport ${size}, wanted ${VIEW_WIDTH}x${VIEW_HEIGHT}`);
      }
      const snap = await browser.devtools.send("Page.captureScreenshot", {
        format: "jpeg",
        quality: SHOT_QUALITY,
      });
      shots.push({ file: shot.file, data: Buffer.from(snap.data, "base64") });
      console.error(`[tidewrack] shot ${shot.name}: ${shots[i].data.length} bytes`);
      if (problems.length > 0) {
        throw new Error(`game reported problems: ${problems.join("; ")}`);
      }
    }
    return shots;
  } finally {
    browser?.devtools.close();
    if (browser) await browser.stop();
    await server.close();
  }
}

async function main(): Promise<void> {
  const started = Date.now();
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
  if (outDir === sep || outDir === repoRoot) {
    throw new Error(`refusing to use ${outDir} as the output directory`);
  }
  const gameDir = join(repoRoot, "game");
  const shotsDir = join(repoRoot, "screenshots");
  const outGame = join(outDir, "game");
  const outShots = join(outDir, "screenshots");

  // The output directory may be a mounted directory (the grader mounts an
  // empty /output), so never remove it itself — removing a mount point
  // throws. Create it if missing, then clear only its contents.
  mkdirSync(outDir, { recursive: true });
  for (const child of readdirSync(outDir)) {
    rmSync(join(outDir, child), { recursive: true, force: true });
  }
  mkdirSync(outGame, { recursive: true });
  mkdirSync(outShots, { recursive: true });

  copyTree(gameDir, outGame);

  let live = false;
  try {
    const shots = await captureScreenshots(gameDir);
    for (const shot of shots) writeFileSync(join(outShots, shot.file), shot.data);
    live = true;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[tidewrack] live capture failed (${reason}); using committed screenshots`);
    copyTree(shotsDir, outShots);
  }

  const dossier = buildDossier(outDir, DOSSIER_CAPS);
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.error(
    `[tidewrack] wrote ${outDir} in ${Date.now() - started} ms ` +
      `(screenshots ${live ? "captured live" : "committed copies"}, ` +
      `dossier ${dossier.length} bytes)`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
