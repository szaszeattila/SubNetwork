// "Find in this panel" (2026-11-14): a box over the side panel that narrows it,
// letter by letter, to the rows containing what is typed. It hides rows and
// never claims, so every test here reads the rendered panel rather than any
// count, and the last ones check that nothing outside the panel moved.

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { loadViewer, buildData, molecule, target, claim, viewerHtml } from "./cohort_harness.mjs";

// A minimal DOM, built from the panel's own HTML: just what applyPanelFilter
// walks (childNodes, parentNode, classList, attributes, open). The page's HTML
// is generated, so a tag tokenizer is enough to read it.
const VOID = new Set(["br", "img", "input", "hr", "wbr"]);
function decode(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}
function element(tag, attrs) {
  const classes = new Set((attrs.class || "").split(/\s+/).filter(Boolean));
  return {
    nodeType: 1, tagName: tag.toUpperCase(), childNodes: [], parentNode: null,
    attrs, open: Object.prototype.hasOwnProperty.call(attrs, "open"),
    classList: {
      contains: (c) => classes.has(c), add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
    },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
  };
}
function parse(html) {
  const root = element("div", { id: "detail" });
  let cur = root;
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z0-9]+)([^>]*)>|[^<]+/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith("<!--")) continue;
    if (m[2] === undefined) {
      cur.childNodes.push({ nodeType: 3, nodeValue: decode(m[0]), parentNode: cur });
      continue;
    }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      for (let p = cur; p; p = p.parentNode) {
        if (p.tagName === tag.toUpperCase()) { cur = p.parentNode; break; }
      }
      continue;
    }
    const attrs = {};
    const ar = /([a-zA-Z_:][-a-zA-Z0-9_:]*)(?:="([^"]*)")?/g;
    let a;
    while ((a = ar.exec(m[3]))) attrs[a[1]] = a[2] === undefined ? "" : decode(a[2]);
    const el = element(tag, attrs);
    el.parentNode = cur;
    cur.childNodes.push(el);
    if (!VOID.has(tag) && !m[3].trim().endsWith("/")) cur = el;
  }
  return root;
}
function* elements(node) {
  for (const c of node.childNodes || []) {
    if (c.nodeType !== 1) continue;
    yield c;
    yield* elements(c);
  }
}
function shown(root, el) {
  for (let p = el; p && p !== root; p = p.parentNode) {
    if (p.classList.contains("pf-hidden")) return false;
    // A row inside a folded section is not on screen either.
    if (p !== el && p.tagName === "DETAILS" && !p.open) {
      const inSummary = el.parentNode === p && el.tagName === "SUMMARY";
      if (!inSummary) return false;
    }
  }
  return true;
}
function text(node) {
  if (node.nodeType === 3) return node.nodeValue;
  return (node.childNodes || []).map(text).join("");
}
function claimRows(root) {
  // A target's name is a link to the same pair, inside the row it names.
  return [...elements(root)].filter((e) => e.getAttribute("data-select") === "edge" && e.tagName !== "A");
}
function visibleClaimNames(root) {
  return claimRows(root).filter((e) => shown(root, e))
    .map((e) => text(e.childNodes[0]).trim());
}

function caffeine() {
  return buildData({
    molecules: [molecule({ id: 1, chembl_id: "CHEMBL113", name: "CAFFEINE",
                           n_claims_supported: 3 })],
    targets: [
      target({ chembl_id: "T_ATM", name: "Serine-protein kinase ATM" }),
      target({ chembl_id: "T_PIM", name: "Serine/threonine-protein kinase PIM1" }),
      target({ chembl_id: "T_A1", name: "Adenosine receptor A1" }),
    ],
    claims: [
      claim({ id: 1, molecule: 1, target: "T_ATM" }),
      claim({ id: 2, molecule: 1, target: "T_PIM" }),
      claim({ id: 3, molecule: 1, target: "T_A1", role: "curated", action_type: "ANTAGONIST",
              tier_reason: "curated_support", curated_support: 1, multiple_study_support: 0,
              endpoints: [], supporting_endpoint_class: null }),
    ],
  });
}

function panel(v) {
  return parse(v.showMolecule(v.lookupMolecule(1)));
}

describe("find in this panel", () => {
  test("the whole name leaves that one claim, and opens the sections it sits in", () => {
    const v = loadViewer(caffeine());
    const root = panel(v);
    assert.equal(visibleClaimNames(root).length, 0, "claim sections open folded");
    const rows = v.applyPanelFilter(root, "Serine-protein kinase ATM");
    assert.equal(rows, 1);
    assert.deepEqual(visibleClaimNames(root), ["Serine-protein kinase ATM"]);
  });

  test("a word keeps every row containing it, letter by letter", () => {
    const v = loadViewer(caffeine());
    const root = panel(v);
    v.applyPanelFilter(root, "s");
    v.applyPanelFilter(root, "se");
    v.applyPanelFilter(root, "serine");
    assert.deepEqual(visibleClaimNames(root).sort(),
                     ["Serine-protein kinase ATM", "Serine/threonine-protein kinase PIM1"]);
    v.applyPanelFilter(root, "serine-protein k");
    assert.deepEqual(visibleClaimNames(root), ["Serine-protein kinase ATM"]);
  });

  test("case, spacing and hyphens are not differences", () => {
    const v = loadViewer(caffeine());
    const root = panel(v);
    v.applyPanelFilter(root, "  SERINE   protein kinase atm ");
    assert.deepEqual(visibleClaimNames(root), ["Serine-protein kinase ATM"]);
  });

  test("a matching section heading keeps its whole section", () => {
    const v = loadViewer(caffeine());
    v.setClaimGrouping("mechanism");
    const root = panel(v);
    v.applyPanelFilter(root, "antagonist");
    assert.deepEqual(visibleClaimNames(root), ["Adenosine receptor A1"]);
  });

  test("nothing matching says so, and hides every row", () => {
    const v = loadViewer(caffeine());
    const root = panel(v);
    const rows = v.applyPanelFilter(root, "zzzz");
    assert.equal(rows, 0);
    assert.equal(visibleClaimNames(root).length, 0);
    assert.match(v.panelFilterStatusText("zzzz", rows), /Nothing in this panel matches/);
    assert.equal(v.panelFilterStatusText("", null), "");
  });

  test("clearing puts the panel and every fold back as the reader left them", () => {
    const v = loadViewer(caffeine());
    const root = panel(v);
    const openBefore = [...elements(root)].filter((e) => e.tagName === "DETAILS")
      .map((e) => e.open);
    v.applyPanelFilter(root, "ATM");
    assert.equal(v.applyPanelFilter(root, ""), null);
    assert.equal([...elements(root)].filter((e) => e.classList.contains("pf-hidden")).length, 0);
    assert.deepEqual([...elements(root)].filter((e) => e.tagName === "DETAILS")
      .map((e) => e.open), openBefore);
    // Opened in the page only: the remembered folds were never written.
    assert.equal(v.sectionOpen("claims_supported", false), false);
  });

  test("help text hidden in a label is not searched", () => {
    const v = loadViewer(caffeine());
    const root = parse('<details class="section"><summary>Coverage' +
      '<span class="help-text">explains receptors</span></summary>' +
      '<div class="small">nothing here</div></details>');
    assert.equal(v.panelFilterText(root).includes("receptors"), false);
    v.applyPanelFilter(root, "receptors");
    assert.equal(root.childNodes[0].classList.contains("pf-hidden"), true);
  });

  test("a new selection clears what was typed for the last panel", () => {
    const v = loadViewer(caffeine());
    v.setSelection("molecule", 1);
    v.setPanelFilter("ATM");
    v.setSelection("molecule", 1);
    assert.equal(v.getPanelFilter(), "ATM", "the same selection keeps it");
    v.setSelection("target", "T_ATM");
    assert.equal(v.getPanelFilter(), "");
  });

  test("the box sits outside the re-rendered panel, so typing keeps focus", () => {
    const html = viewerHtml();
    const box = html.indexOf('id="panel-filter"');
    const detail = html.indexOf('<div id="detail"');
    assert.ok(box > 0 && detail > box, "the input comes before #detail, not inside it");
    assert.ok(html.indexOf('<div id="sidebar">') < box);
  });
});
