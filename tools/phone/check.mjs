#!/usr/bin/env node
// Opens viz/index.html as emulated phones and checks what docs/MOBILE.md says
// "done" means. Development only: the page loads nothing from here.
//
//   cd tools/phone && npm install && npx playwright install webkit
//   node tools/phone/check.mjs                  # every device
//   node tools/phone/check.mjs "iPhone SE"      # one
//   node tools/phone/check.mjs --page old.html  # another copy of the page
//   node tools/phone/check.mjs --baseline HEAD~1  # desktop compared with that commit
//
// Chrome is the installed one, WebKit is Playwright's: the nearest thing to
// Safari here, and not iOS Safari (docs/MOBILE.md, What emulation cannot tell
// us). Screenshots go to tools/phone/shots/, and are for a person to look at.
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit, devices } from "playwright";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const VIZ = join(ROOT, "viz");
const SHOTS = join(HERE, "shots");

const LIMITS = { drawMs: 5000, heapMB: 200, canvasPx: 16.7e6, target: 44, nodePx: 12, tapPx: 15 };
const PHONES = ["iPhone 15", "iPhone SE", "iPhone 15 landscape", "Pixel 7"];

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? null : args.splice(i, 2)[1];
};
const pageFile = option("--page") || join(VIZ, "index.html");
const baseline = option("--baseline") || "origin/main";
const wanted = args.length ? args : PHONES.concat("desktop");

if (!existsSync(join(VIZ, "graph.data.js"))) {
  console.error("viz/graph.data.js is missing: run the export, or copy a build's data files in");
  process.exit(2);
}
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

function serve(html) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path === "/") {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(html);
    }
    const file = normalize(join(VIZ, path));
    if (!file.startsWith(VIZ + sep) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": extname(file) === ".js" ? "text/javascript" : "text/html" });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () =>
    ok({ url: "http://127.0.0.1:" + server.address().port + "/", close: () => server.close() })));
}

async function openPage(page, url) {
  const t = Date.now();
  await page.goto(url, { waitUntil: "commit" });
  await page.waitForFunction(() => {
    const e = document.getElementById("load-status");
    if (e && e.classList.contains("failed")) throw new Error(e.textContent);
    return e && (e.hidden || getComputedStyle(e).display === "none");
  }, null, { timeout: 90000, polling: 50 });
  const ms = Date.now() - t;
  await sleep(500);
  return ms;
}

// Read in the page. Everything here is about what is on the screen.
function installProbe() {
  const shown = (e) => {
    if (!e || !e.getClientRects().length) return false;
    const s = getComputedStyle(e);
    if (s.visibility === "hidden" || s.display === "none") return false;
    for (let d = e.parentElement && e.parentElement.closest("details:not([open])"); d;
      d = d.parentElement && d.parentElement.closest("details:not([open])")) {
      const sum = d.querySelector(":scope > summary");
      if (!sum || !sum.contains(e)) return false;
    }
    return true;
  };
  const rect = (e) => {
    const r = e.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
  };
  const TIPS = "#tap-tip, .help-text, #legend-tip";
  window.__probe = {
    shown, rect,
    tips: () => [...document.querySelectorAll(TIPS)].filter(shown)
      .map((e) => ({ text: e.textContent, ...rect(e) })),
    // The point of an element a finger can land on, or null when covered.
    point(e) {
      e.scrollIntoView({ block: "center", inline: "nearest" });
      for (const r of e.getClientRects()) {
        for (const f of [0.5, 0.2, 0.8]) {
          const x = r.left + r.width * f, y = r.top + r.height / 2;
          const at = document.elementFromPoint(x, y);
          if (at && (at === e || e.contains(at))) return { x, y };
        }
      }
      return null;
    },
    wide(device) {
      const out = [];
      if (device && innerWidth !== device) out.push("laid out " + innerWidth + " px wide and shrunk to " + device);
      if (document.documentElement.scrollWidth > innerWidth + 1) {
        out.push("content is " + document.documentElement.scrollWidth + " px on a " + innerWidth + " px screen");
      }
      for (const e of document.querySelectorAll("#topbar > *, #topbar summary, #sidebar, #panel-controls > *, #legend, #graph-counts, #disclaimer, #filters, #about-body")) {
        if (!shown(e)) continue;
        const r = rect(e);
        if (r.l < -1 || r.r > innerWidth + 1) {
          out.push((e.id || e.tagName) + " spans " + Math.round(r.l) + "–" + Math.round(r.r));
        }
      }
      return out;
    },
    small(min) {
      const out = new Map();
      for (const e of document.querySelectorAll("button, summary, input, select, .row-item[data-select]")) {
        if (!shown(e)) continue;
        const r = rect(e);
        if (r.h >= min - 0.5) continue;
        const name = e.id || e.className || e.tagName.toLowerCase();
        if (!out.has(name)) out.set(name, Math.round(r.h));
      }
      return [...out].map(([k, h]) => k + " " + h + " px");
    },
    disclaimer() {
      const e = document.getElementById("disclaimer"), r = rect(e);
      if (r.t < 0 || r.b > innerHeight + 1) return "disclaimer runs off the screen";
      for (const y of [r.t + 3, r.b - 3]) {
        const at = document.elementFromPoint(innerWidth / 2, y);
        if (!at || !e.contains(at)) return "disclaimer is covered by " + (at && (at.id || at.className || at.tagName));
      }
      return null;
    },
    overlaps(ids) {
      const on = ids.map((id) => document.getElementById(id)).filter(shown);
      const out = [];
      on.forEach((a, i) => on.slice(i + 1).forEach((b) => {
        const p = rect(a), q = rect(b);
        if (Math.min(p.r, q.r) - Math.max(p.l, q.l) > 1 && Math.min(p.b, q.b) - Math.max(p.t, q.t) > 1) {
          out.push(a.id + " over " + b.id);
        }
      }));
      return out;
    },
    selection: () => { const s = getSelection(); return s.kind + "|" + s.id + "|" + s.extra; },
  };
  // The page's own getSelection is a script function that shadows the browser's.
}

async function phone(name, url) {
  const isWebKit = devices[name].defaultBrowserType === "webkit";
  const browser = await (isWebKit ? webkit.launch() : chromium.launch({ channel: "chrome" }));
  const results = [];
  const shot = (page, what) =>
    page.screenshot({ path: join(SHOTS, name.replace(/\W+/g, "-") + "-" + what + ".png") });
  try {
    const context = await browser.newContext({ ...devices[name] });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const cdp = isWebKit ? null : await context.newCDPSession(page);
    if (cdp) {
      await cdp.send("Performance.enable");
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    }
    const drawMs = await openPage(page, url);
    if (cdp) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await page.evaluate(installProbe);

    const check = async (label, fn) => {
      let bad;
      try { bad = await fn(); } catch (e) { bad = "could not run: " + e.message.split("\n")[0]; }
      const list = [].concat(bad || []).filter(Boolean);
      results.push({ label, bad: list });
    };
    const tapAt = (p) => page.touchscreen.tap(p.x, p.y);
    const tap = async (selector) => {
      const p = await page.evaluate((s) => {
        const e = [...document.querySelectorAll(s)].find(__probe.shown);
        return e ? __probe.point(e) : null;
      }, selector);
      if (!p) throw new Error(selector + " cannot be tapped");
      await tapAt(p);
      await sleep(250);
    };
    const sideOpen = () => page.evaluate(() => __probe.shown(document.getElementById("sidebar")));
    const showMap = async () => { if (await sideOpen()) { await tap("#sidebar-toggle"); await sleep(500); } };
    const showDetails = async () => { if (!await sideOpen()) { await tap("#sidebar-toggle"); await sleep(200); } };
    const go = (kind, id, extra) => page.evaluate(([k, i, x]) => {
      const mol = (c) => moleculeByChembl.get(c).id;
      if (k === "target" || k === "condition") select(k, i);
      else select(k, mol(i), k === "pair" ? mol(x) : x);
    }, [kind, id, extra]);
    const openFolds = () => page.evaluate(() => {
      for (const d of document.querySelectorAll("#detail details")) d.open = true;
    });

    // Each view, and each sheet, is looked at once for everything that only
    // needs looking.
    const seen = { wide: [], disc: [], small: [] };
    const look = async (view) => {
      const r = await page.evaluate(([min, w]) =>
        ({ wide: __probe.wide(w), disc: __probe.disclaimer(), small: __probe.small(min) }),
      [LIMITS.target, page.viewportSize().width]);
      for (const w of r.wide) seen.wide.push(view + ": " + w);
      if (r.disc) seen.disc.push(view + ": " + r.disc);
      for (const s of r.small) seen.small.push(view + ": " + s);
      await shot(page, view);
    };
    await check("opens on Details", async () => (await page.evaluate(() => {
      const r = __probe.rect(document.getElementById("sidebar"));
      return __probe.shown(document.getElementById("sidebar")) && r.w >= innerWidth * 0.8 ? null
        : "the panel is " + Math.round(r.w) + " of " + innerWidth + " px";
    })));
    await look("details");
    await openFolds();
    await look("details-open");
    for (const [sheet, body] of [["view-options", "filters"], ["about", "about-body"]]) {
      await check(sheet + " sheet opens, fits and closes", async () => {
        await tap("#" + sheet + " > summary");
        await look(sheet);
        const r = await page.evaluate((b) => __probe.rect(document.getElementById(b)), body);
        const out = [];
        if (!(r.h > 0)) out.push("did not open");
        const ih = await page.evaluate(() => innerHeight);
        if (r.b > ih + 1) out.push("runs to " + Math.round(r.b) + " of " + ih);
        await tap("#" + sheet + " > summary");
        if (await page.evaluate((s) => document.getElementById(s).open, sheet)) out.push("did not close");
        return out;
      });
    }
    await check("map frames the selection", async () => {
      await go("molecule", "CHEMBL113");
      await showMap();
      await sleep(700);
      await look("map");
      return page.evaluate((min) => {
        const n = network.body.nodes["m" + getSelection().id];
        const g = document.getElementById("graph").getBoundingClientRect();
        const p = network.canvasToDOM({ x: n.x, y: n.y });
        const w = n.shape.width * network.getScale();
        const out = [];
        if (p.x < 0 || p.y < 0 || p.x > g.width || p.y > g.height) out.push("the selected node is off screen");
        if (w < min) out.push("the selected node is " + w.toFixed(1) + " px wide");
        return out;
      }, LIMITS.nodePx);
    });
    await check("nothing collides on the map", async () => {
      const ids = ["legend", "graph-counts", "panel-controls", "disclaimer", "topbar"];
      const out = await page.evaluate((i) => __probe.overlaps(i), ids);
      await tap("[data-legend-toggle]");
      await look("map-legend");
      out.push(...(await page.evaluate((i) => __probe.overlaps(i), ids)).map((x) => "legend toggled: " + x));
      return out;
    });
    await check("legend explanation on screen", async () => {
      if (!await page.evaluate(() => __probe.shown(document.querySelector("[data-legend-help]")))) await tap("[data-legend-toggle]");
      await tap("[data-legend-help]");
      const out = await explained(null);
      await tapAt(await page.evaluate(() => __probe.point(document.querySelector("#topbar h1"))));
      await sleep(200);
      if ((await page.evaluate(() => __probe.tips())).length) out.push("stays open after a tap elsewhere");
      if (await page.evaluate(() => __probe.shown(document.querySelector("[data-legend-help]")))) await tap("[data-legend-toggle]");
      return out;
    });
    async function explained(text) {
      const { tips, w, h } = await page.evaluate(() => ({ tips: __probe.tips(), w: innerWidth, h: innerHeight }));
      if (!tips.length) return ["nothing opened"];
      const out = [];
      if (tips.length > 1) out.push(tips.length + " boxes at once");
      const t = tips[0];
      if (t.l < 0 || t.r > w || t.t < 0 || t.b > h) {
        out.push("box spans " + Math.round(t.l) + "–" + Math.round(t.r) + " × " +
          Math.round(t.t) + "–" + Math.round(t.b) + " on " + w + " × " + h);
      }
      if (text && !t.text.includes(text)) out.push("says something else");
      return out;
    }

    // Gestures on the canvas. CDP's touches are the browser's own; WebKit has
    // none, so the pointer events a finger makes are sent there instead.
    const drag = async (from, dx, dy) => {
      const steps = 20;
      const at = (i) => ({ x: from.x + dx * i / steps, y: from.y + dy * i / steps });
      if (cdp) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0)] });
        for (let i = 1; i <= steps; i++) {
          await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(i)] });
          await sleep(12);
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.evaluate(async (pts) => {
          const el = document.elementFromPoint(pts[0].x, pts[0].y);
          const send = (type, p, buttons) => el.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch",
            isPrimary: true, clientX: p.x, clientY: p.y, button: type === "pointermove" ? -1 : 0, buttons }));
          send("pointerdown", pts[0], 1);
          for (const p of pts.slice(1)) { send("pointermove", p, 1); await new Promise((r) => setTimeout(r, 12)); }
          send("pointerup", pts[pts.length - 1], 0);
        }, Array.from({ length: steps + 1 }, (_, i) => at(i)));
      }
      await sleep(300);
    };
    await check("a drag on a node pans", async () => {
      const n = await page.evaluate(() => {
        const key = "m" + getSelection().id, nd = network.body.nodes[key];
        network.moveTo({ position: { x: nd.x, y: nd.y }, scale: 1, animation: false });
        const g = document.getElementById("graph").getBoundingClientRect();
        const p = network.canvasToDOM({ x: nd.x, y: nd.y });
        return { key, x: g.left + p.x, y: g.top + p.y, nx: nd.x, ny: nd.y, v: network.getViewPosition() };
      });
      await sleep(200);
      await drag(n, 60, 30);
      return page.evaluate((n) => {
        const nd = network.body.nodes[n.key], v = network.getViewPosition();
        const out = [];
        if (Math.hypot(nd.x - n.nx, nd.y - n.ny) > 1) out.push("the node moved");
        if (Math.hypot(v.x - n.v.x, v.y - n.v.y) < 20) out.push("the view did not move");
        return out;
      }, n);
    });
    await check("a tap near a lit line opens it", async () => {
      const spot = await page.evaluate((off) => {
        const id = getSelection().id, nd = network.body.nodes["m" + id];
        const h = highlightFor("molecule", id);
        const canvas = document.querySelector("#graph canvas");
        const lit = [...h.edges].filter((e) => e[1] <= 1).map((e) => network.body.edges[e[0]]).filter((e) => e && e.connected);
        const g = document.getElementById("graph").getBoundingClientRect();
        for (const scale of [1.5, 1, 0.7]) {
          network.moveTo({ position: { x: nd.x, y: nd.y }, scale, animation: false });
          const at = (x, y) => { const p = network.canvasToDOM({ x, y }); return { x: g.left + p.x, y: g.top + p.y }; };
          const lines = lit.map((e) => ({ id: e.id, a: at(e.from.x, e.from.y), b: at(e.to.x, e.to.y) }));
          const nodes = [...h.nodes.keys()].map((k) => network.body.nodes[k]).filter(Boolean).map((n) => at(n.x, n.y));
          for (const line of lines) {
            const len = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y);
            for (let d = 40; d < Math.min(len - 30, 260); d += 10) {
              for (const side of [1, -1]) {
                const ux = (line.b.x - line.a.x) / len, uy = (line.b.y - line.a.y) / len;
                const x = line.a.x + ux * d - uy * off * side, y = line.a.y + uy * d + ux * off * side;
                if (document.elementFromPoint(x, y) !== canvas) continue;
                if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 30)) continue;
                const nearer = lines.some((o) => o !== line &&
                  distanceToSegment(x, y, o.a.x, o.a.y, o.b.x, o.b.y) < off + 6);
                if (!nearer) return { x, y, id: line.id };
              }
            }
          }
        }
        return null;
      }, LIMITS.tapPx);
      if (!spot) return "found no line with room beside it";
      await sleep(400);
      await tapAt(spot);
      await sleep(600);
      const got = await page.evaluate(() => {
        const s = getSelection();
        if (s.kind !== "edge") return s.kind;
        const e = catalogueGraph().byPair.get("m" + s.id + "|" + targetNodeKey(lookupTarget(s.extra)));
        return e && e.id;
      });
      return got === spot.id ? null : "opened " + got + " instead";
    });
    await check("two fingers stay on the graph", async () => page.evaluate(() => {
      const a = getComputedStyle(document.querySelector("#graph canvas")).touchAction;
      const b = getComputedStyle(document.querySelector("#graph .vis-network")).touchAction;
      return a === "none" || b === "none" ? null : "the canvas leaves pinches to the page (" + a + ")";
    }));
    await check("canvas within iOS's limit", async () => page.evaluate((max) =>
      [...document.querySelectorAll("canvas")].filter((c) => c.width * c.height > max)
        .map((c) => c.width + " × " + c.height), LIMITS.canvasPx));

    // Explanations: one of each distinct text, in the three panels that
    // between them carry every kind.
    await showDetails();
    await check("every explanation opens on a tap", async () => {
      const out = [];
      let n = 0;
      for (const sel of [["molecule", "CHEMBL113"], ["pair", "CHEMBL113", "CHEMBL190"], ["edge", "CHEMBL113", "CHEMBL251"]]) {
        await go(...sel);
        await sleep(300);
        await openFolds();
        const found = await page.evaluate(() => {
          const kinds = new Map();
          let i = 0;
          for (const e of document.querySelectorAll("#detail .help, #detail [title]")) {
            if (!__probe.shown(e)) continue;
            const help = e.classList.contains("help");
            const text = help ? e.querySelector(".help-text").textContent : e.getAttribute("title");
            // A tooltip's words differ row by row; its place in the markup does not.
            const sum = e.closest("summary");
            const kind = help ? (sum ? "fold: " : "") + text : "title: " + e.tagName + "." + e.className;
            if (kinds.has(kind)) continue;
            e.setAttribute("data-probe", String(i));
            kinds.set(kind, { i: i++, text, fold: !!sum, name: e.firstChild ? e.firstChild.textContent.slice(0, 30) : kind });
          }
          return [...kinds.values()];
        });
        for (const f of found) {
          n++;
          const p = await page.evaluate((f) => {
            const e = document.querySelector('[data-probe="' + f.i + '"]');
            if (!e) return null;
            const aim = e.querySelector("a") ? e.nextElementSibling
              : f.fold ? e.closest("summary").querySelector(":scope > .help-q:not([data-explains])") : e;
            return aim ? __probe.point(aim) : null;
          }, f);
          if (!p) { out.push(sel[0] + " " + f.name + ": nothing to tap"); continue; }
          const before = await page.evaluate(() => __probe.selection());
          await tapAt(p);
          await sleep(120);
          for (const bad of await explained(f.text.slice(0, 40))) out.push(sel[0] + " " + f.name + ": " + bad);
          if (await page.evaluate(() => __probe.selection()) !== before) {
            out.push(sel[0] + " " + f.name + ": changed the selection");
            break;
          }
          await tapAt(await page.evaluate(() => __probe.point(document.querySelector("#topbar h1"))));
          await sleep(60);
          if ((await page.evaluate(() => __probe.tips())).length) out.push(sel[0] + " " + f.name + ": stays open");
        }
      }
      if (n < 15) out.push("only " + n + " explanations found");
      return out.length > 8 ? out.slice(0, 8).concat("… and " + (out.length - 8) + " more of " + n) : out;
    });
    await check("a fold heading only folds", async () => {
      await go("molecule", "CHEMBL113");
      await sleep(200);
      await tapAt(await page.evaluate(() => __probe.point(document.querySelector("h1"))));
      const q = "#detail summary.section-toggle";
      const state = () => page.evaluate((s) => document.querySelector(s).parentNode.open, q);
      const was = await state();
      await tap(q + " .help");
      const out = [];
      if (await state() === was) out.push("the tap did not fold it");
      if ((await page.evaluate(() => __probe.tips())).length) out.push("the tap also opened its help box");
      return out;
    });
    await check("text boxes do not zoom the page", async () => page.evaluate(() =>
      [...document.querySelectorAll("input, select")].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
        .map((e) => (e.id || e.tagName) + " is " + getComputedStyle(e).fontSize)));

    await check("search opens what it finds, above a keyboard", async () => {
      await showMap();
      const size = page.viewportSize();
      await tap("#search");
      // A keyboard takes about half the height; the page is told by a resize.
      await page.setViewportSize({ width: size.width, height: Math.max(200, Math.round(size.height * 0.55)) });
      await page.fill("#search", "morphine");
      await sleep(300);
      const out = await page.evaluate(() => {
        const r = __probe.rect(document.getElementById("search-results"));
        if (!(r.h > 60)) return ["the list is " + Math.round(r.h) + " px tall"];
        return r.b > innerHeight + 1 ? ["the list runs to " + Math.round(r.b) + " of " + innerHeight] : [];
      });
      out.push(...(await page.evaluate(() => __probe.overlaps(["graph-counts", "disclaimer"])
        .filter(() => __probe.disclaimer()))).map((x) => x + " with the keyboard up"));
      await shot(page, "search");
      await tap("#search-results [data-select]");
      await page.setViewportSize(size);
      await sleep(300);
      if (!await page.evaluate(() => /MORPHINE/.test(selectionName()))) out.push("did not select morphine");
      if (!await sideOpen()) out.push("left the reader on the map");
      return out;
    });
    await check("the selection survives both views and a turn", async () => {
      await go("molecule", "CHEMBL113");
      const want = await page.evaluate(() => __probe.selection());
      const out = [];
      const same = async (when) => { if (await page.evaluate(() => __probe.selection()) !== want) out.push("lost " + when); };
      await showMap(); await same("on the map");
      const size = page.viewportSize();
      await page.setViewportSize({ width: size.height, height: size.width });
      await sleep(400); await same("on turning");
      if ((await page.evaluate(() => __probe.wide())).length) out.push("too wide once turned");
      await page.setViewportSize(size);
      await sleep(400);
      await showDetails(); await same("back on Details");
      return out;
    });
    await check("Back closes the map or a sheet, and keeps the selection", async () => {
      const out = [];
      const name = () => page.evaluate(() => selectionName() + "|" + location.hash.split("&")[0]);
      const back = async () => { await page.evaluate(() => { history.back(); }); await sleep(500); };
      await go("molecule", "CHEMBL113");
      await showMap();
      await go("molecule", "CHEMBL70");
      await back();
      if (!await sideOpen()) out.push("the map stayed open");
      if (await name() !== "MORPHINE|#m=CHEMBL70") out.push("the selection became " + await name());
      await tap("#about > summary");
      await back();
      if (await page.evaluate(() => document.getElementById("about").open)) out.push("the sheet stayed open");
      if (await name() !== "MORPHINE|#m=CHEMBL70") out.push("after the sheet it became " + await name());
      // Both at once, a layer a press.
      await showMap();
      await tap("#view-options > summary");
      await back();
      if (await page.evaluate(() => document.getElementById("view-options").open)) out.push("the sheet over the map stayed open");
      if (await sideOpen()) out.push("one press closed both");
      await back();
      if (!await sideOpen()) out.push("the second press left the map open");
      // Closed by hand, the entry goes too: nothing is left for Back to undo.
      const before = await page.evaluate(() => history.state);
      await showMap(); await showDetails(); await sleep(400);
      if (JSON.stringify(await page.evaluate(() => history.state)) !== JSON.stringify(before)) out.push("closing by hand left its entry");
      return out;
    });

    results.push({ label: "no sideways scrolling", bad: seen.wide });
    results.push({ label: "disclaimer always visible", bad: seen.disc });
    results.push({ label: "tap targets " + LIMITS.target + " px", bad: seen.small });
    results.push({ label: "no script errors", bad: errors });
    if (cdp) {
      const { metrics } = await cdp.send("Performance.getMetrics");
      const heap = metrics.find((m) => m.name === "JSHeapUsedSize").value / 1e6;
      results.push({ label: "draws within 5 s at 4× slowdown (" + (drawMs / 1000).toFixed(1) + " s)",
        bad: drawMs > LIMITS.drawMs ? ["too slow"] : [] });
      results.push({ label: "heap within 200 MB (" + Math.round(heap) + " MB, after all of the above)",
        bad: heap > LIMITS.heapMB ? ["too much"] : [] });
    }
  } finally {
    await browser.close();
  }
  return { name, results };
}

// The desktop page beside the one at --baseline, pixel for pixel.
async function desktop(html) {
  const old = execFileSync("git", ["show", baseline + ":viz/index.html"],
    { cwd: ROOT, maxBuffer: 64e6 });
  const browser = await chromium.launch({ channel: "chrome" });
  const results = [];
  try {
    const shots = [];
    for (const body of [old, html]) {
      const site = await serve(body);
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await openPage(page, site.url);
      const set = { opening: await page.screenshot() };
      await page.hover("#detail .help");
      set["help on hover"] = await page.screenshot();
      await page.click("#view-options > summary");
      set["display options"] = await page.screenshot();
      await page.click("#about > summary");
      set.about = await page.screenshot();
      await page.click("#about > summary");
      await page.click("#sidebar-toggle");
      await sleep(400);
      set["panel folded"] = await page.screenshot();
      shots.push(set);
      await page.close();
      site.close();
    }
    const page = await browser.newPage();
    for (const view of Object.keys(shots[0])) {
      const changed = await page.evaluate(async ([a, b]) => {
        const read = async (s) => {
          const img = await createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob());
          const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
          c.drawImage(img, 0, 0);
          return c.getImageData(0, 0, img.width, img.height).data;
        };
        const [p, q] = [await read(a), await read(b)];
        let n = 0;
        for (let i = 0; i < p.length; i += 4) {
          if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++;
        }
        return n;
      }, [shots[0][view].toString("base64"), shots[1][view].toString("base64")]);
      results.push({ label: "unchanged from " + baseline + ": " + view,
        bad: changed > 50 ? [changed + " pixels differ"] : [] });
    }
  } finally {
    await browser.close();
  }
  return { name: "desktop", results };
}

const html = readFileSync(resolve(pageFile));
const site = await serve(html);
// The timed one alone first, so the others do not slow it.
const timed = wanted.filter((d) => d === "Pixel 7");
const rest = wanted.filter((d) => d !== "Pixel 7");
const run = (d) => (d === "desktop" ? desktop(html) : phone(d, site.url))
  .catch((e) => ({ name: d, results: [{ label: "ran", bad: [e.message.split("\n")[0]] }] }));
const all = [];
for (const d of timed) all.push(await run(d));
all.push(...await Promise.all(rest.map(run)));
site.close();
let failed = 0;
for (const { name, results } of all) {
  console.log("\n" + name);
  for (const r of results) {
    if (r.bad.length) failed++;
    console.log((r.bad.length ? "  ✗ " : "  ✓ ") + r.label);
    for (const b of r.bad.slice(0, 12)) console.log("      " + b);
  }
}
console.log("\n" + (failed ? failed + " failed" : "all passed") + "; screenshots in tools/phone/shots/");
process.exitCode = failed ? 1 : 0;
