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
    // Scrolled to only if it has to be: on the long page that moves the map.
    point(e) {
      for (const scroll of [false, true]) {
        if (scroll) e.scrollIntoView({ block: "center", inline: "nearest" });
        for (const r of e.getClientRects()) {
          for (const f of [0.5, 0.2, 0.8]) {
            const x = r.left + r.width * f, y = r.top + r.height / 2;
            const at = document.elementFromPoint(x, y);
            if (at && (at === e || e.contains(at))) return { x, y };
          }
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
    const view = () => page.evaluate(() => getPhoneView());
    // By the bar's own arrows, as a reader would.
    const toView = async (want) => {
      const order = ["map", "both", "details"];
      for (let i = 0; i < 3 && await view() !== want; i++) {
        await tap(order.indexOf(await view()) < order.indexOf(want) ? "#bar-up" : "#bar-down");
        await sleep(450);
      }
      if (await view() !== want) throw new Error("could not reach " + want + ", at " + await view());
    };
    const showMap = () => toView("map");
    const showDetails = () => toView("details");
    const openSheet = async (id) => { await tap("#menu-btn"); await tap("#" + id + " > summary"); };
    // How much of each can be seen, along the way the bar moves.
    const shares = () => page.evaluate(() => {
      const r = (id) => __probe.rect(document.getElementById(id));
      const m = r("main"), b = r("panel-controls");
      return isSideways() ? { map: b.l - m.l, details: m.r - b.r, all: m.w } : { map: b.t - m.t, details: m.b - b.b, all: m.h };
    });
    // The selected node, in the part of the map that is not covered.
    const nodeSeen = (min) => page.evaluate((min) => {
      const n = network.body.nodes["m" + getSelection().id];
      const g = __probe.rect(document.getElementById("graph")), b = __probe.rect(document.getElementById("panel-controls"));
      const m = __probe.rect(document.getElementById("main"));
      const p = network.canvasToDOM({ x: n.x, y: n.y }), x = g.l + p.x, y = g.t + p.y;
      const out = [];
      if (x < m.l || y < m.t || x > (isSideways() ? b.l : m.r) || y > (isSideways() ? m.b : b.t)) {
        out.push("the selected node is out of sight, at " + Math.round(x) + ", " + Math.round(y) +
          " with the bar at " + Math.round(b.l) + ", " + Math.round(b.t));
      }
      const w = n.shape.width * network.getScale();
      if (w < min) out.push("the selected node is " + w.toFixed(1) + " px wide");
      return out;
    }, min);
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
    await check("opens on the map, the selection in sight", async () => {
      const out = await nodeSeen(LIMITS.nodePx);
      if (await view() !== "map") out.push("opened on " + await view());
      const s = await shares();
      if (s.map < s.all * 0.3) out.push("the map is " + Math.round(s.map) + " of " + Math.round(s.all) + " px");
      return out;
    });
    await look("opening");
    await check("the map and the details at once", async () => {
      await toView("both");
      await look("both");
      const s = await shares(), out = await nodeSeen(LIMITS.nodePx);
      if (s.map < 80) out.push("the map is " + Math.round(s.map) + " px");
      if (s.details < 60) out.push("the details are " + Math.round(s.details) + " px");
      return out.concat(await page.evaluate((i) => __probe.overlaps(i), ["legend", "graph-counts", "panel-controls", "topbar"]));
    });
    await check("either can be hidden", async () => {
      const out = [];
      await showDetails();
      if ((await shares()).map > 1) out.push("Details leaves " + Math.round((await shares()).map) + " px of map");
      await showMap();
      if ((await shares()).details > 1) out.push("Map leaves " + Math.round((await shares()).details) + " px of details");
      return out;
    });
    await showDetails();
    await look("details");
    await openFolds();
    await look("details-open");
    for (const [sheet, body] of [["view-options", "filters"], ["about", "about-body"]]) {
      await check(sheet + " sheet opens, fits and closes", async () => {
        await openSheet(sheet);
        await look(sheet);
        const r = await page.evaluate((b) => __probe.rect(document.getElementById(b)), body);
        const out = [];
        if (!(r.h > 0)) out.push("did not open");
        const lit = () => page.evaluate((s) => getComputedStyle(document.querySelector("#" + s + " > summary")).backgroundColor, sheet);
        const open = await lit();
        const ih = await page.evaluate(() => innerHeight);
        if (r.b > ih + 1) out.push("runs to " + Math.round(r.b) + " of " + ih);
        await tap("#" + sheet + " > summary");
        if (await page.evaluate((s) => document.getElementById(s).open, sheet)) out.push("did not close");
        if (await lit() === open) out.push("its button looks the same open and closed");
        await tap("#menu-btn");
        if (await page.evaluate(() => __probe.shown(document.getElementById("topbar-more")))) out.push("the menu stayed open");
        return out;
      });
    }
    await check("map frames the selection", async () => {
      await go("molecule", "CHEMBL113");
      await showMap();
      await sleep(700);
      await look("map");
      return nodeSeen(LIMITS.nodePx);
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
    const drag = async (from, dx, dy, rest) => {
      const steps = 20;
      const at = (i) => ({ x: from.x + dx * i / steps, y: from.y + dy * i / steps });
      if (cdp) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0)] });
        for (let i = 1; i <= steps; i++) {
          await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(i)] });
          await sleep(12);
        }
        if (rest) {
          await sleep(120);
          await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: at(steps).x + 0.5, y: at(steps).y + 0.5 }] });
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.evaluate(async ([pts, rest]) => {
          const el = document.elementFromPoint(pts[0].x, pts[0].y);
          const send = (type, p, buttons) => el.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch",
            isPrimary: true, clientX: p.x, clientY: p.y, button: type === "pointermove" ? -1 : 0, buttons }));
          send("pointerdown", pts[0], 1);
          for (const p of pts.slice(1)) { send("pointermove", p, 1); await new Promise((r) => setTimeout(r, 12)); }
          if (rest) { await new Promise((r) => setTimeout(r, 120)); send("pointermove", pts[pts.length - 1], 1); }
          send("pointerup", pts[pts.length - 1], 0);
        }, [Array.from({ length: steps + 1 }, (_, i) => at(i)), rest]);
      }
      await sleep(300);
    };
    await check("the bar stays where it is put, and the map never moves for it", async () => {
      const out = [];
      const grip = () => page.evaluate(() => {
        const r = __probe.rect(document.getElementById("sidebar-toggle"));
        return { x: r.l + r.w / 2, y: r.t + r.h / 2, side: isSideways() };
      });
      const camera = () => page.evaluate(() => {
        const v = network.getViewPosition(), g = __probe.rect(document.getElementById("graph"));
        return [v.x, v.y, network.getScale(), g.l, g.t, g.w, g.h].map((n) => n.toFixed(2)).join(" ");
      });
      // `by` is how far toward more map; a rest before letting go makes it no flick.
      const pull = async (by, rest = true) => {
        const g = await grip();
        await drag(g, g.side ? by : 0, g.side ? 0 : by, rest);
        await sleep(400);
      };
      await toView("map");
      const all = (await shares()).all, was = await camera();
      const still = async (when) => { if (await camera() !== was) out.push("the map moved " + when); };
      for (const [by, left] of [[-0.3, null], [-0.17, null], [0.1, null], [-0.6, "details"], [0.95, "map"]]) {
        const before = (await shares()).map;
        await pull(all * by);
        const now = (await shares()).map;
        if (left ? await view() !== left : Math.abs(now - before - all * by) > 4) {
          out.push("a pull of " + Math.round(all * by) + " from " + Math.round(before) + " left it at " +
            Math.round(now) + ", " + await view());
        }
        await still("on a pull of " + by);
      }
      // A selection made with the map covered is placed then, not on uncovering.
      await toView("details");
      await go("molecule", "CHEMBL70");
      await sleep(500);
      const placed = await camera();
      await toView("both");
      out.push(...await nodeSeen(0));
      await toView("map");
      if (await camera() !== placed) out.push("the map moved on being uncovered");
      await go("molecule", "CHEMBL113");
      await sleep(400);
      return out;
    });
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
      if (await view() === "map") out.push("left the details out of sight");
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
    await check("Back returns to the selection before, by the button and by the browser", async () => {
      const out = [];
      const at = () => page.evaluate(() => [selectionName(), getPhoneView(), location.hash.split("&")[0]].join(" "));
      const swipe = async () => { await page.evaluate(() => { history.back(); }); await sleep(500); };
      const button = async () => { await tap("#back-btn"); await sleep(500); };
      const want = async (what, s) => { const now = await at(); if (now !== s) out.push(what + ": " + now + ", not " + s); };
      await showDetails();
      await go("molecule", "CHEMBL113");
      for (const [how, back] of [["swipe", swipe], ["button", button]]) {
        await go("molecule", "CHEMBL70");
        await go("molecule", "CHEMBL190");
        // The bar moved since is left where it is.
        await toView("map");
        await back(); await want(how + ", once", "MORPHINE map #m=CHEMBL70");
        await toView("details");
        await back(); await want(how + ", twice", "CAFFEINE details #m=CHEMBL113");
      }
      // A sheet closes first, and nothing under it moves.
      await openSheet("about");
      await swipe();
      if (await page.evaluate(() => document.getElementById("about").open)) out.push("the sheet stayed open");
      await want("after the sheet", "CAFFEINE details #m=CHEMBL113");
      const [steps, layer] = await page.evaluate(() => [selectionHistoryLength(), history.state.layer]);
      if (steps !== layer) out.push(steps + " steps but " + layer + " browser entries");
      return out;
    });

    await check("the strip is one line, and opens About", async () => {
      const out = [];
      const h = await page.evaluate(() => document.getElementById("disclaimer").getBoundingClientRect().height);
      if (h > 30) out.push("it is " + Math.round(h) + " px tall");
      if (await page.evaluate(() => { const e = document.getElementById("disclaimer"); return e.scrollWidth > e.clientWidth; })) out.push("it runs off the side");
      await tap("#strip-about");
      if (!await page.evaluate(() => __probe.shown(document.getElementById("about-body")))) out.push("About did not open");
      await tap("#about > summary");
      await tap("#menu-btn");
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
