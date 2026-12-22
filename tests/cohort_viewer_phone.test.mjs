// The parts of phone and touch support that are decisions rather than layout.
// What needs a real browser - sizes, taps, the canvas - is tools/phone/check.mjs.

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  loadViewer, buildData, molecule, target, claim, viewerHtml, viewerSource, memoryStorage,
} from "./cohort_harness.mjs";

function catalogue() {
  return buildData({
    molecules: [molecule({ id: 7, chembl_id: "CHEMBL113", name: "CAFFEINE" }),
                molecule({ id: 8, chembl_id: "CHEMBL190", name: "THEOPHYLLINE" })],
    targets: [target({ chembl_id: "CHEMBL251", name: "Receptor one" })],
    claims: [claim({ id: 1, molecule: 7, target: "CHEMBL251" }),
             claim({ id: 2, molecule: 8, target: "CHEMBL251" })],
  });
}
const PHONE = { media: () => true };
const phone = (options = {}) => loadViewer(catalogue(), { ...PHONE, ...options });

describe("the page tells a phone from a desktop", () => {
  test("the viewport tag is there, and never stops a reader zooming", () => {
    const tag = viewerHtml().match(/<meta name="viewport" content="([^"]*)">/);
    assert.ok(tag, "no viewport tag");
    assert.match(tag[1], /width=device-width/);
    assert.ok(!/maximum-scale|user-scalable/.test(tag[1]));
  });

  test("the script and the stylesheet ask the same question", () => {
    const query = viewerSource().match(/const PHONE_QUERY = "([^"]+)"/)[1];
    assert.ok(viewerHtml().includes("@media " + query + " {"));
  });

  test("a phone opens on the map with the legend folded, whatever a desktop kept", () => {
    const storage = memoryStorage();
    storage.setItem("sidebarOpen", "1");
    const v = phone({ storage });
    assert.equal(v.getPhoneView(), "map");
    assert.equal(v.isSidebarOpen(), false);
    assert.match(v.legendHTML(), /▸/);
    // And where the bar is is not written over the desktop's choice.
    v.changeView("both");
    v.changeView("map");
    assert.equal(storage.getItem("sidebarOpen"), "1");
    // A legend the reader opened stays open.
    storage.setItem("legendOpen", "1");
    assert.match(phone({ storage }).legendHTML(), /▾/);
  });

  test("the sideways query is the stylesheet's too", () => {
    const query = viewerSource().match(/const SIDEWAYS_QUERY = "([^"]+)"/)[1];
    assert.ok(viewerHtml().includes("@media " + query + " {"));
  });

  test("without matchMedia it is the desktop page", () => {
    const v = loadViewer(catalogue());
    assert.equal(v.isPhone(), false);
    assert.equal(v.isTouch(), false);
    assert.match(v.legendHTML(), /▾/);
    assert.equal(v.graphOptions(true).interaction.dragNodes, true);
  });
});

describe("a finger on the graph", () => {
  test("a pan that starts on a node does not carry it off", () => {
    assert.equal(phone().graphOptions(true).interaction.dragNodes, false);
  });

  test("a tap reaches further than a click", () => {
    const v = phone();
    assert.equal(v.byFinger({ event: { pointerType: "touch" } }), true);
    assert.equal(v.byFinger({ event: { srcEvent: { pointerType: "touch" } } }), true);
    assert.equal(v.byFinger({ event: { pointerType: "mouse" } }), false);
    assert.equal(v.byFinger({}), false);
  });
});

describe("what is said on hover is said on a tap", () => {
  // An element inside the ancestors named, each a selector it answers to.
  const el = (chain) => ({
    closest(sel) {
      for (const [s, node] of chain) if (sel.split(",").some((x) => x.trim() === s)) return node;
      return null;
    },
  });
  const attrs = (a) => ({ getAttribute: (k) => (k in a ? a[k] : null) });

  test("a help label, a legend row and a tooltip each give their words", () => {
    const v = phone();
    assert.equal(v.tapExplanation(el([[".help", { querySelector: () => ({ textContent: "why" }) }]])), "why");
    assert.equal(v.tapExplanation(el([["[data-legend-help]", attrs({ "data-legend-help": "row" })]])), "row");
    assert.equal(v.tapExplanation(el([["#detail [title]", attrs({ title: "source" })]])), "source");
    assert.equal(v.tapExplanation(el([])), "");
  });

  test("a tap on a fold heading, a link or a button is theirs", () => {
    const v = phone();
    const help = [".help", { querySelector: () => ({ textContent: "why" }) }];
    for (const owner of ["summary", "a", "button"]) {
      assert.equal(v.tapExplanation(el([[owner, {}], help])), "", owner);
    }
  });

  test("on touch an explained tap goes no further; with a mouse nothing changes", () => {
    const t = el([[".help", { querySelector: () => ({ textContent: "why" }) }]]);
    const click = () => {
      const e = { target: t, stopped: false, preventDefault() {}, stopPropagation() { this.stopped = true; } };
      return e;
    };
    const v = phone();
    const tip = v.document.getElementById("tap-tip");
    let e = click();
    v.onDocumentClick(e);
    assert.equal(e.stopped, true);
    assert.equal(tip.textContent, "why");
    assert.equal(tip.hidden, false);
    v.onDocumentClick(click());
    assert.equal(tip.hidden, true, "a second tap puts it away");
    e = click();
    loadViewer(catalogue()).onDocumentClick(e);
    assert.equal(e.stopped, false);
  });
});

describe("the map and the details share the screen", () => {
  test("a dragged bar stays where it is left, and an end takes it when near", () => {
    const v = phone();
    const space = { size: 556, bar: 56 };
    for (const at of [100, 180, 333, 420]) {
      assert.equal(v.restBar(at, 0, space), "both");
      assert.equal(v.barStop("both", space), at);
    }
    assert.equal(v.restBar(470, 0, space), "map");
    assert.equal(v.restBar(30, 0, space), "details");
    // Hiding a side does not forget where the bar stood.
    assert.equal(v.barStop("both", space), 420);
    // Thrown at an end, it goes there; a short flick off one opens again.
    v.changeView("both");
    assert.equal(v.restBar(380, 1.5, space), "map");
    v.changeView("map");
    assert.equal(v.restBar(480, -1.5, space), "both");
    assert.equal(v.barStop("both", space), 420);
  });

  test("the one-line strip says it is not advice, and About says the rest", () => {
    const html = viewerHtml();
    const short = html.match(/<span id="strip-short">([\s\S]*?)<\/span>/)[1];
    assert.match(short, /not medical advice/);
    assert.match(short, /id="strip-about"/);
    const about = html.slice(html.indexOf('<div id="about-body">'), html.indexOf('<div id="about-cite">')).replace(/\s+/g, " ");
    assert.match(about, /not substitutes/);
    assert.match(about, /does not cover interactions/);
    assert.match(about, /SubNetwork\/issues/);
  });

  test("a row found from the map brings the details up, in one step", () => {
    const v = phone();
    v.openRow("molecule", "8");
    assert.equal(v.getPhoneView(), "both");
    assert.equal(v.selectionHistoryLength(), 1);
    v.goBack();
    assert.equal(v.getPhoneView(), "map");
    assert.equal(v.getSelection().id, 7);
  });

  test("a tap on the map names what it hit and leaves the bar alone", () => {
    const v = phone();
    v.onGraphClick({ nodes: ["m8"], edges: [] });
    assert.equal(v.getSelection().id, 8);
    assert.equal(v.getPhoneView(), "map");
    assert.equal(v.document.getElementById("sidebar-toggle").textContent, "THEOPHYLLINE");
  });
});

describe("on a phone Back undoes the last step, the button and the browser alike", () => {
  const open = () => phone({ hash: "", entries: true });
  const where = (v) => [v.getSelection().id, v.getPhoneView()];

  test("each selection and each view holds one entry; the opening holds none", () => {
    const v = open();
    assert.equal(v.__entries.length, 1);
    v.changeView("both");
    v.select("molecule", 8);
    assert.equal(v.__entries.length, 3);
    // Neither again is a step.
    v.changeView("both");
    v.select("molecule", 8);
    assert.equal(v.__entries.length, 3);
  });

  test("the browser's Back walks up them, whatever address it brings back", () => {
    const v = open();
    v.changeView("details");
    v.changeView("map");
    v.setFilter("tier", "supported");
    v.select("molecule", 8);
    assert.deepEqual(where(v), [8, "map"]);
    v.__travel(-1);
    assert.deepEqual(where(v), [7, "map"]);
    // The filter set since is the reader's, not the old address's.
    assert.match(v.window.location.hash, /CHEMBL113.*tier=supported/);
    v.__travel(-1);
    assert.deepEqual(where(v), [7, "details"]);
    v.__travel(-1);
    assert.deepEqual(where(v), [7, "map"]);
    assert.equal(v.selectionHistoryLength(), 0);
  });

  test("the page's own button takes its entry back with it", () => {
    const v = open();
    v.changeView("details");
    assert.equal(v.document.getElementById("back-btn").disabled, false);
    v.goBack();
    assert.deepEqual(where(v), [7, "map"]);
    assert.deepEqual([...v.__goes], [-1]);
    v.__travel(-1);
    // Which undoes nothing further, and the next step holds one again.
    assert.deepEqual(where(v), [7, "map"]);
    v.changeView("both");
    assert.equal(v.__entries.length, 2);
  });

  test("a sheet goes first, and what is under it stays", () => {
    const v = open();
    v.changeView("details");
    const sheet = v.document.getElementById("about");
    sheet.open = true;
    v.syncLayers();
    assert.equal(v.__entries.length, 3);
    v.__travel(-1);
    assert.equal(sheet.open, false);
    assert.deepEqual(where(v), [7, "details"]);
    v.__travel(-1);
    assert.deepEqual(where(v), [7, "map"]);
  });

  test("a link typed over the page is followed, and is itself a step", () => {
    const v = open();
    v.changeView("both");
    // What a browser does for a new fragment: an entry with no state.
    v.__entries.push({ state: null, href: "file:///viz/index.html#m=CHEMBL190" });
    v.__travel(1);
    assert.equal(v.getSelection().id, 8);
    assert.equal(v.__entries.length, 3);
    v.__travel(-1);
    assert.deepEqual(where(v), [7, "both"]);
  });

  test("an entry from before a reload is a place, not a step", () => {
    const v = open();
    v.__entries.unshift({ state: { layer: 4, load: "earlier" }, href: "file:///viz/index.html#m=CHEMBL190" });
    v.__travel(0);
    assert.equal(v.getSelection().id, 8);
    assert.equal(v.selectionHistoryLength(), 0);
    assert.deepEqual([...v.__goes], []);
  });

  test("a desktop's fold adds no history", () => {
    const v = loadViewer(catalogue(), { hash: "", entries: true });
    v.showView(false);
    assert.equal(v.__entries.length, 1);
  });
});
