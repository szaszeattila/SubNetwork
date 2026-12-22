# Making the viewer work on phones

A plan, written 2026-10-18 and **revised 2026-12-22** against
`viz/index.html` as on `main` at `d38351c`. **Adopted and built 2026-12-22**,
all three decisions as recommended; not yet deployed. What was built, and where
it differs from this plan, is under [As built](#as-built). It
answers the open item in [HOSTING-REVIEW.md](HOSTING-REVIEW.md), *Decide on
phones: make it responsive or state that it is desktop-only*.

The revision does two things: it corrects the first version against
measurements, and it needs **no physical phone at any step**. Every check runs
in emulation on one computer. What emulation cannot show is listed under
[What emulation cannot tell us](#what-emulation-cannot-tell-us), each with
what the plan does instead. Code is cited by function or selector name, since
the first version's line numbers had all moved within two months.

## As built

Steps 1 to 7 are done, and `node tools/phone/check.mjs` passes on all four
phones with the desktop page unchanged. The rules are in
[VIEWER.md](VIEWER.md), *Phones and touch*. Different from the plan below:

- **One box for every explanation**, filled by a tap, rather than pinned hover
  boxes for some and tooltips for others. The pinned boxes remain for a narrow
  window with a mouse.
- **WebKit moves taps.** A tap on "Approved" opened the disease link above it
  on the smallest phone, because WebKit aims a tap at the nearest thing it
  believes clickable. Everything that explains itself now has a click listener.
- **On its side, a phone has the view switch beside the view**, not over it,
  since height is what runs out.
- **Back closes one layer a press**: a sheet over the map, then the map.
- **The dark spots**: the keyboard check shortens the page, which is harsher than
  a real keyboard, and WebKit gets synthetic pointer events for its one drag.
  "Slow 4G" and the optional iOS Simulator session were not run.

## Three layouts on trial

2026-12-22, after the user tried the first version on a phone. It replaces
"Details and Map take turns" and "Details first" below: the page opens on the
map, and both can be seen at once. The top bar is one row, with the rest behind
☰, and so is the switch between the three:

1. **Sheet**: the details slide over a still map, and rest at three stops. Opens
   down, showing the map.
2. **Long page**: the map above, the details below, one scroll. The map folds to
   its bar at the top. The bar is not dragged.
3. **Split**: a divider that stays where it is put; near an end it hides one side.

On its side, a phone has 1 and 3 side by side. The two arrows on the bar do in
every layout what the drag does. Back undoes one step at a time, selections and
views alike.

**Open:** which layout stays (the other two are then removed, before
production), and after that whether the disclaimer moves into About, which the
user has asked for. `check.mjs` runs every phone in every layout; `--layout`
runs one. Once, on the long page sideways, it found the selected node out of
sight at opening; 24 more openings and three reruns did not repeat it.

## What was wrong with the first version

| It said | What is true now |
|---|---|
| Start by measuring on a real phone; if slow, ship precomputed node positions | That remedy exists: `layout.data.js`, since 2026-11-10. The page draws in about 3 s on an emulated Pixel 7 at a 4× CPU slowdown |
| Help boxes open on hover, "which a tap does not trigger" | **Wrong.** A tap applies `:hover`, so help and legend boxes open, and a tap elsewhere closes them. The fault is where they open: partly or wholly off the screen |
| Making hover explanations tappable is the largest piece | For help boxes it is a few lines of CSS. The real gap is `title=` tooltips: 8 places in the code, 462 of them in caffeine's panel alone |
| Seven kinds of `title=` carry content | Eight in the panels, plus the count box and Display options |
| Let Back close a sheet by pushing one history entry | On its own that is a bug: going back also restores the old address, and the page then **undoes the reader's last selection** |
| Panel first, on the ground that a small graph is hard to read | Right, and stronger than stated: at the opening zoom a node is about **half a pixel** wide |
| Tests come last, as step 8 | They have to come first, because they are what replaces the phone |

It also left out: iOS zooming the page when a small text box is focused; the
panel hiding the graph while the graph is being sized; labels that both
explain and fold; landscape; and any measurable definition of done.

## What was measured

2026-12-22, on an Apple M5 Mac, with Playwright 1.66.1: its WebKit 27.2 as
*iPhone 15*, *iPhone SE* (320 px) and *iPhone 15 landscape*, and installed
Chrome as *Pixel 7*. Data was the live build of 2026-10-16. "+ viewport" is
the same page with only the viewport tag added.

| | Today | + viewport |
|---|---|---|
| Layout width, iPhone 15 | 980 px, shrunk to 40% | 393 px, content 656 px wide, so it scrolls sideways |
| Graph / panel width, iPhone 15 | 568 / 412 (of 980) | 228 / 165 |
| Legend | 427 px wide | 427 px: wider than the screen, over the panel |
| Time to draw, Pixel 7, CPU 4× / 6× slower | 3.1 s / not run | 3.0 s / 4.5 s |
| JavaScript heap, Pixel 7 | 129 MB | 128 MB |
| First help box, iPhone 15 | not measured | runs from 243 to 543 px on a 393 px screen |
| Legend explanation, iPhone 15 | not measured | starts at 441 px: entirely off screen |

So **the viewport tag cannot ship alone**: it makes the page worse until the
reflow lands with it.

Also found, on the page with the viewport tag:

- **A drag that starts on a node moves the node**, not the view, once zoomed
  in (0.6× and 1×). At the opening zoom nodes are too small to catch, so it
  pans.
- **Panning was smooth**: a median and 95th percentile of 17 ms a frame. This
  is weak evidence. The slowdown applies to the CPU, not to painting.
- **Tapping a heading's label does two things**: it folds the section and opens
  the help box over it.
- **Pinning help boxes to the bottom of the screen in CSS works** in both
  engines: a throwaway version sat at 12–381 px of 393, with no sideways
  scrolling.
- Of 704 clickable rows, buttons, links and text boxes, 181 were under 44 px
  tall and 107 under 24 px (iPhone 15).

Load was measured from a local server, so it leaves out the download:
`graph.data.js` is 9.9 MB, 2.1 MB gzipped.

## The emulation setup

Three layers, cheapest first. Only the first two are required.

1. **Node tests (existing).** `tests/*.test.mjs` on the `vm` harness, which
   has no layout. They cover logic: touch tolerance, history, which `title`s
   remain.
2. **Playwright (new, dev-only).** Real layout, touch events and screenshots.
   - *Chrome as Pixel 7* (412 px): touch, CPU and network throttling, heap.
   - *WebKit as iPhone 15* (393 px), *iPhone SE* (320 px, the narrowest) and
     *iPhone 15 landscape* (734 × 343). This is the nearest thing to Safari
     without Apple's tools; it is not iOS Safari.
   - *Desktop Chrome, 1440 × 900*, so that the desktop page is shown not to
     have changed.
3. **Vendor simulators (optional, free, still no phone).** Apple's iOS
   Simulator, which needs the full Xcode, runs real mobile Safari with its
   address bar, on-screen keyboard and edge swipe. Android Studio's emulator
   does the same for Chrome. Several gigabytes each. Worth one session before
   production, not needed for development.

Playwright goes in `tools/phone/` with its own pinned `package.json`, its
`node_modules/` and screenshots gitignored. The page keeps no dependency and no
build step, and the two existing suites still run without it. One command,
`node tools/phone/check.mjs`, serves `viz/`, runs every device, writes
screenshots and exits non-zero on a failed check. Without map data it says
so and stops.

## The steps

### 1. Build the check, and record today's page

Write `tools/phone/check.mjs` with the checks in
[Done means](#done-means). Run it on the unchanged page: most should fail, which
shows that they detect the problems above.

### 2. The narrow layout, in one change

Everything here ships together, under `@media (max-width: 760px)`, with
`(max-height: 480px)` added so that landscape phones get it too.

- **Viewport tag**, `width=device-width, initial-scale=1`. Never
  `maximum-scale` or `user-scalable=no`: readers need pinch zoom.
- **Two views, Details and Map**, with a visible switch. Details opens first.
  The panel is laid **over** the graph, which keeps its size underneath.
  Hiding the graph instead would have vis fit the network to a zero-sized box.
  The existing `sidebarOpen` state and toggle drive it, including the
  toggle's selection name ("‹ Panel · CAFFEINE").
- **Map frames the selection.** Switching to it zooms to the selected molecule
  and its direct neighbours, because the whole network is half-pixel dots. A
  tap on a node selects it and updates the name on the toggle; it does not
  throw the reader back to Details.
- **Top bar** wraps: search on its own row, the other buttons on a second.
- **Display options and About** become full-width sheets.
- **Legend** starts folded, in one column. A stored choice still wins.
- **Count box** goes to one line, clear of the panel controls.
- **Text boxes at 16 px.** iOS zooms the page in when a smaller one is
  focused; `#search` and `#panel-filter` are 11–13 px.
- **Heights** in `dvh`, with `env(safe-area-inset-*)` padding and
  `viewport-fit=cover`.
- **The disclaimer stays permanent.** It may be set smaller, not shortened or
  hidden.
- **Wide score tables** scroll inside their own box.

### 3. Explanations by tap

- **Help and legend boxes**: on narrow screens, pinned to the bottom of the
  screen at full width, in CSS. No change on desktop.
- **Labels that also fold a section**: the tap folds, and only that. The
  explanation moves to a small "?" beside the label on touch screens.
- **The eight `title=` tooltips and the count box's**: a tap shows the same
  text in the same pinned box. Desktop keeps `title`. Several viewer rules
  promise these facts are "on hover" (an Approved's source, a withdrawal's
  events, the trial countries), so this is what makes those rules true on a
  phone.

### 4. The graph by touch

- `dragNodes` off when the pointer is coarse, so a pan is always a pan.
- `pickLit`'s reach (`PICK_EDGE_PX`, 8) becomes about 20 px for a touch. A
  node must still win over a line at the same step.
- Two fingers zoom the graph, not the page, when they start on it.

### 5. Tap targets

Under `@media (pointer: coarse)`: buttons, chips, fold headings and rows at
least 44 px tall. Links inside running text are exempt, and keep at least
24 px of line height.

### 6. The back gesture

Last, because it is a decision (below) and the one step that can break
something that works. If adopted: opening Map or a sheet pushes one entry, and
Back closes it. **Closing must keep the current selection**, by rewriting the
address after the pop and before `onHashChange` reads it. That amends the
**Links** rule in [../CLAUDE.md](../CLAUDE.md), which says the page adds no
history.

### 7. Documents

A phones section in [VIEWER.md](VIEWER.md); "on hover" to "on hover or tap" in
the viewer rules; the item closed in HOSTING-REVIEW and the Not-done list; the
check added to the ones to run before a deploy.

## Done means

Each of these is a check in `tools/phone/check.mjs`, on every phone device
unless it names one.

| Check | Passes when |
|---|---|
| No sideways scrolling | content is no wider than the screen, in Details, Map, and with each sheet open |
| Nothing collides | legend, count box and controls do not overlap one another |
| Explanations on screen | every kind of help, legend and `title` text opens on a tap, fully inside the screen, and closes on a tap elsewhere |
| Folding is only folding | tapping a fold heading opens no help box |
| No focus zoom | every text box is at least 16 px |
| Tap targets | none under 44 px outside running text |
| Pan | a drag starting on a node leaves the node where it was and moves the view |
| Tap accuracy | a tap 15 px from a lit line opens that line's claim |
| Map | after switching, the selected node is on screen and at least 12 px wide |
| Selection kept | Details → Map → Details, a rotation, and Back (if step 6 is adopted) all keep it |
| Disclaimer | visible in every view |
| Load | Pixel 7 at 4× slowdown draws within 5 s from the local server (3.0 s now) |
| Memory | Pixel 7 heap within 200 MB (128 MB now) |
| Desktop unchanged | the 1440 × 900 screenshots match those from before |

The 5 s, 200 MB, 15 px and 12 px limits are chosen, not derived. A person
still looks at the screenshots: these checks find breakage, not ugliness.

Run it once more over a throttled connection (Chrome's "Slow 4G") and record
the time. If the download dominates, a progress line is the remedy, not a
layout change.

## What emulation cannot tell us

| Not covered | What the plan does |
|---|---|
| iOS closing the tab for using too much memory | the heap limit above, and one canvas-size check: every canvas under 16.7 million pixels, iOS's long-standing limit. Neither is proof |
| The speed of a phone's graphics chip | nothing reliable. Fewer lines are on screen once Map frames a selection, which should help |
| The address bar sliding, and the on-screen keyboard | `dvh`, and a check at a shortened height (half the screen) with search open. The iOS Simulator shows the real thing |
| The edge swipe itself | the check calls the browser's Back, which is what the swipe triggers |
| iOS sometimes spending the first tap on `:hover` and needing a second to click | step 3 removes hover from labels that are also controls. The iOS Simulator would confirm it |
| Finger size and comfort | 44 px targets |

So the honest claim at release is "tested in emulated iPhone and Android
browsers". Reports from readers with real phones come in through the GitHub
issues link the page already carries.

## Decisions for the user

1. **What a phone opens on.** Recommended: Details, with Map one tap away. The
   alternative, the map with a sheet over it, keeps the project's picture
   first, but opens on half-pixel dots.
2. **Whether Back closes Map or a sheet.** Recommended: yes, as step 6, after
   the rest has shipped. Without it, Back leaves the site.
3. **Whether to add Playwright as a dev-only tool.** Recommended: yes. It is
   the whole substitute for a phone. The WebKit download is about 310 MB
   on disk, outside the repository.

## Order

1, then 2 and 3 together as the first version worth shipping, then 4 and 5,
then 6 if adopted. Documents go with each step. Each goes to staging
(`scripts/deploy_cloudflare.sh --preview`) before production, where the check
can be pointed at the page as served, with its content security policy. A
change to the page's script also makes the solved layout stale, which the
deploy fixes by solving again; on a Mac, `$CHROME` has to name Chrome for that.
