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

  test("a phone opens on Details with the legend folded, whatever a desktop kept", () => {
    const storage = memoryStorage();
    storage.setItem("sidebarOpen", "0");
    const v = phone({ storage });
    assert.equal(v.isSidebarOpen(), true);
    assert.match(v.legendHTML(), /▸/);
    // And the switch between views is not written over the desktop's choice.
    v.setSidebarOpen(false);
    v.setSidebarOpen(true);
    assert.equal(storage.getItem("sidebarOpen"), "0");
    // A legend the reader opened stays open.
    storage.setItem("legendOpen", "1");
    assert.match(phone({ storage }).legendHTML(), /▾/);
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

describe("Back closes what is open and keeps the selection", () => {
  const open = () => phone({ hash: "", entries: true });

  test("the map holds one entry, and selecting on it adds none", () => {
    const v = open();
    assert.equal(v.__entries.length, 1);
    v.showView(false);
    assert.equal(v.__entries.length, 2);
    v.select("molecule", 8);
    assert.equal(v.__entries.length, 2);
  });

  test("the older address does not bring the older selection back", () => {
    const v = open();
    v.showView(false);
    v.select("molecule", 8);
    assert.match(v.window.location.hash, /CHEMBL190/);
    v.__travel(-1);
    assert.equal(v.isSidebarOpen(), true);
    assert.equal(v.getSelection().id, 8);
    assert.match(v.window.location.hash, /CHEMBL190/);
  });

  test("a sheet over the map goes first", () => {
    const v = open();
    v.showView(false);
    const sheet = v.document.getElementById("about");
    sheet.open = true;
    v.syncLayers();
    assert.equal(v.__entries.length, 3);
    v.__travel(-1);
    assert.equal(sheet.open, false);
    assert.equal(v.isSidebarOpen(), false);
    v.__travel(-1);
    assert.equal(v.isSidebarOpen(), true);
  });

  test("closed by hand, its entry is taken back", () => {
    const v = open();
    v.showView(false);
    v.showView(true);
    assert.deepEqual([...v.__goes], [-1]);
    v.__travel(-1);
    v.showView(false);
    assert.equal(v.__entries.length, 2);
  });

  test("a link typed over the open map is followed, not taken for Back", () => {
    const v = open();
    v.showView(false);
    // What a browser does for a new fragment: an entry with no state.
    v.__entries.push({ state: null, href: "file:///viz/index.html#m=CHEMBL190" });
    v.__travel(1);
    assert.equal(v.getSelection().id, 8);
  });

  test("a desktop's fold adds no history", () => {
    const v = loadViewer(catalogue(), { hash: "", entries: true });
    v.showView(false);
    assert.equal(v.__entries.length, 1);
  });
});
