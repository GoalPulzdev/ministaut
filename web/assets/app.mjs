// Connects the data, the map, the timeline and the pages. Calculations live in models.mjs,
// reads in data.mjs, and each drawing in its own module.
import {
  HOUR,
  fmt,
  date,
  comparable,
  overdue,
  ageLabel,
  categoryFor,
  venueFor,
  isPlayed,
  teamFromURL,
  median,
  paceToZero12h,
  dailyPulse,
  weeklyPulse,
  historical24,
  sectionDeltaLabel,
  STAND_GROUPS,
  opponentName,
  sectionName,
  curve,
  valueAt,
  trialForecast,
  rankFastSections,
  seasonRecords,
  runs,
  pressureIndex,
  fullVerdict,
  seatsTogether,
  standTiming,
  matchdaySummary,
} from "./models.mjs";
import {
  expectedInterval,
  isSeasonPass,
  matchNote,
  mergeVenues,
  onSale,
  referenceScans,
  seatsOnSale,
} from "./events.mjs";
import {
  allScans,
  currentScans,
  entrances,
  latestScans,
  loadMatches,
  sectionHistory,
  sectionsOf,
} from "./data.mjs";
import { activeNav, readRoute, routeHref } from "./routes.mjs";
import { drawMap, fieldText } from "./stadium-map.mjs";
import {
  clock,
  drawTimeline,
  filmScans,
  leadTime,
  longDay,
  momentLabel,
  shortDay,
} from "./timeline.mjs";
import { compareSpan, drawCompare } from "./compare-chart.mjs";
import { createMatchRow } from "./match-card.mjs";
import {
  alertStatus,
  connectAlerts,
  loadPushState,
  renderAlerts,
  renderSectionAlert,
  toggleRelease,
} from "./alerts.mjs";
import { shareImage } from "./share.mjs";

const $ = (id) => document.getElementById(id);
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const list = new Intl.ListFormat("nb-NO", { type: "conjunction" });
const listed = (words) => list.format(words);
const noTrial = (reason) => ({ status: "unavailable", reason });
const SEATS = { lerkendal: 19015, koteng_arena: 601 };
// Ordinary seats on sale, used until the map has loaded.
const SEATS_ON_SALE = { lerkendal: 17862, koteng_arena: 601 };

let allMatches = [],
  matches = [],
  team = "men",
  route = readRoute(window.location.search),
  started = false,
  refreshPromise = null;
// The open event. `version` guards against late answers for an event that was left.
let match = null,
  version = 0,
  records = [],
  trial = noTrial("Regner ut"),
  pressure = null,
  latestRows = [];
// The scan in the map. null follows the newest one.
let shown = null,
  shownRows = [],
  shownDeltas = new Map(),
  mapMode = "free",
  mapRequest = 0,
  selectedCode = null,
  rangeHours = 0,
  timeline = null,
  timelineRecords = [];
let rows = new Map();

const teamMatches = (wanted) =>
  allMatches.filter((m) => categoryFor(m) === wanted);
const eventTitle = (m) => (isSeasonPass(m) ? m.title : opponentName(m.title));
const latest = () => records.at(-1) || null;
const viewed = () => shown || latest();
const outdated = (m, last) =>
  overdue(last?.observed_at, expectedInterval(m));

// --- The open event ------------------------------------------------------

function renderAge() {
  const last = latest(),
    badge = $("age");
  const live = match && !isPlayed(match) && !shown;
  badge.hidden = !live;
  if (!live) return;
  const interval = expectedInterval(match);
  badge.textContent = ageLabel(last?.observed_at, interval);
  badge.dataset.stale = String(overdue(last?.observed_at, interval));
}

function changeText(difference, when) {
  return difference < 0
    ? [fmt(-difference), " færre " + when]
    : difference > 0
      ? [fmt(difference), " flere " + when]
      : ["Uendret", " " + when];
}
function renderFacts() {
  const last = latest();
  const scoped = last ? records.filter((r) => comparable(r, last)) : [];
  const show = !!match && !isPlayed(match) && !shown;
  for (const [id, pulse, when] of [
    ["dailyPulse", dailyPulse(scoped), "siste døgn"],
    ["weekPulse", weeklyPulse(scoped), "siste 7 døgn"],
  ]) {
    const item = $(id);
    item.hidden = !show || !pulse;
    if (item.hidden) continue;
    const [number, text] = changeText(pulse.difference, when);
    item.replaceChildren(make("strong", number), text);
  }
}

/** Headline number, caption and labels for the scan in the map. */
function renderMoment() {
  const scan = viewed();
  $("available").textContent = scan ? fmt(scan.available_seated) : "–";
  $("backToLatest").hidden = !shown;
  $("shareMatch").disabled = !scan;
  if (!scan) {
    $("availabilityCaption").textContent = "Ingen målinger ennå";
  } else if (shown || isPlayed(match)) {
    $("availabilityCaption").textContent =
      "ledige sitteplasser " + momentLabel(scan.observed_at, match.kickoff_at);
  } else {
    $("availabilityCaption").textContent = "ledige sitteplasser";
  }
  renderAge();
  renderFacts();
}

function renderForecast() {
  const panel = document.querySelector(".forecast-panel"),
    last = latest();
  const open = !!match && !isPlayed(match) && !isSeasonPass(match);
  panel.hidden = !open;
  if (!open) return;
  const projected = trial.status === "projected";
  $("projection-label").textContent = projected
    ? trial.stale
      ? "Prøveprognose, ikke oppdatert"
      : "Prøveprognose ved avspark"
    : "";
  $("projection-value").textContent = projected
    ? fmt(trial.low) + "–" + fmt(trial.high) + " ledige"
    : "";
  $("projection-range").textContent = projected
    ? "Bygger på " +
      (trial.basis.length === 1 ? "kampen" : "kampene") +
      " mot " +
      listed(trial.basis.map((b) => b.title)) +
      "." +
      (trial.stale ? " Fra måling " + date(trial.measuredAt) + "." : "") +
      " Vi prøver den ut, og den kan bomme."
    : trial.reason + ".";
  const verdict =
    last && !outdated(match, last)
      ? fullVerdict({
          available: last.available_seated,
          mapped: latestRows.length
            ? seatsOnSale(latestRows)
            : SEATS_ON_SALE[venueFor(match)],
          forecast: trial,
          hist: null,
          pace: paceToZero12h(records, match.kickoff_at),
          played: false,
        })
      : null;
  $("fullVerdict").hidden = !verdict;
  if (verdict) {
    $("fullVerdictAnswer").textContent = verdict.answer;
    $("fullVerdictReason").textContent = verdict.reason;
  }
  const pace = paceToZero12h(records, match.kickoff_at),
    soon = pace?.status === "before_kickoff";
  $("paceForecast").hidden = !soon;
  if (soon)
    $("paceForecast").textContent =
      "Med tempoet de siste 12 timene kan plassene være borte " +
      date(pace.zeroAt) +
      ".";
}
function updateTrial(next) {
  trial = next;
  renderForecast();
  renderTimeline();
}

// --- Map -----------------------------------------------------------------

const compactMap = window.matchMedia("(max-width: 640px)");
function renderMap() {
  const target = $("stadiumMap"),
    scan = viewed();
  if (!match || !scan || !shownRows.length) {
    target.textContent = records.length
      ? "Kartet er ikke tilgjengelig for denne målingen."
      : "Kartet kommer når vi har en måling.";
    return;
  }
  const focused = document.activeElement?.closest?.(".field")?.dataset.code;
  target.replaceChildren(
    drawMap({
      venue: venueFor(match),
      rows: shownRows,
      locked: scan.locked_fields || [],
      mode: mapMode,
      deltas: shownDeltas,
      size: compactMap.matches ? "compact" : "full",
      onSelect: selectField,
    }),
  );
  markField();
  if (focused)
    target
      .querySelector('[data-code="' + CSS.escape(focused) + '"]')
      ?.focus({ preventScroll: true });
}
function markField() {
  for (const node of document.querySelectorAll(
    "#stadiumMap [data-code], #sectionGrid [data-code]",
  ))
    node.setAttribute(
      "aria-pressed",
      String(node.dataset.code === selectedCode),
    );
}
function selectField(code, { scroll = false } = {}) {
  selectedCode = code;
  markField();
  renderField();
  if (scroll)
    $("stadiumMap").scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "center",
    });
}
function renderField() {
  const card = $("sectionDetail"),
    title = $("sectionTitle");
  $("sectionAlert").hidden = true;
  if (!selectedCode || !shownRows.length) {
    title.textContent = "Velg et felt";
    card.textContent = "Trykk i kartet for å se ledige plasser og inngang.";
    return;
  }
  const code = selectedCode,
    row = shownRows.find((r) => r.section_code === code),
    locked = (viewed()?.locked_fields || []).includes(code);
  title.textContent = sectionName(code);
  const past = shown || isPlayed(match);
  const text = [];
  if (row && onSale(row) && !locked) {
    text.push(
      fmt(row.free) +
        " av " +
        fmt(row.capacity) +
        " plasser " +
        (past ? "var" : "er") +
        " ledige.",
    );
    const day = shownDeltas.get(code)?.day;
    if (day != null)
      text.push(
        (day === 0
          ? "Uendret"
          : sectionDeltaLabel(day)[0].toUpperCase() +
            sectionDeltaLabel(day).slice(1)) + " på ett døgn.",
      );
  } else {
    const state = fieldText(row, locked);
    text.push("Feltet " + (past ? "var" : "er") + " " + state + ".");
  }
  card.textContent = text.join(" ");
  if (venueFor(match) === "lerkendal")
    void entrances().then((all) => {
      if (selectedCode !== code || !all.size) return;
      const entrance = all.get(code);
      card.textContent =
        text.join(" ") +
        (entrance ? " Inngang " + entrance + "." : " Inngang ikke oppgitt.");
    });
  if (!shown) renderSectionAlert(code);
}
const standGroups = () =>
  venueFor(match) === "koteng_arena"
    ? [
        {
          name: "Sittefeltene",
          codes: ["FELT-1", "FELT-2", "FELT-3", "FELT-4", "FELT-5"],
        },
        { name: "VIP", codes: ["VIP"] },
      ]
    : STAND_GROUPS.map((g) => ({ ...g, name: g.name.replace(/-tribunen$/, "") }));
function renderStands() {
  const byCode = new Map(shownRows.map((r) => [r.section_code, r]));
  $("standSummary").replaceChildren(
    ...standGroups().flatMap((group) => {
      const parts = group.codes
        .map((code) => byCode.get(code))
        .filter((r) => r && onSale(r));
      const seats = parts.reduce((sum, r) => sum + r.capacity, 0);
      if (!seats) return [];
      const free = parts.reduce((sum, r) => sum + r.free, 0);
      const item = make("li");
      item.append(
        make("span", group.name),
        make("strong", fmt(free)),
        make("span", Math.round((100 * free) / seats) + " %"),
      );
      return [item];
    }),
  );
}
function renderFieldGrid() {
  $("sectionGrid").replaceChildren(
    ...shownRows
      .slice()
      .sort((a, b) => a.section_code.localeCompare(b.section_code, "nb"))
      .map((row) => {
        const button = make("button");
        button.type = "button";
        button.dataset.code = row.section_code;
        button.append(
          sectionName(row.section_code),
          make(
            "span",
            onSale(row)
              ? fmt(row.free) + " av " + fmt(row.capacity)
              : "ikke i salg",
          ),
        );
        button.addEventListener("click", () =>
          selectField(row.section_code, { scroll: true }),
        );
        return button;
      }),
  );
  markField();
}
/** Reads the fields of the scan in view, and the scan a day earlier to compare with. */
async function loadMap() {
  const scan = viewed(),
    request = ++mapRequest,
    asked = version,
    target = $("stadiumMap");
  if (!scan) {
    shownRows = [];
    renderMap();
    renderField();
    $("standSummary").replaceChildren();
    $("sectionGrid").replaceChildren();
    $("sectionStatus").textContent = "";
    return;
  }
  target.setAttribute("aria-busy", "true");
  const day = historical24(records, scan);
  let now = null,
    before = null;
  try {
    [now, before] = await Promise.all([
      sectionsOf(match, scan),
      day ? sectionsOf(match, day).catch(() => null) : null,
    ]);
  } catch {
    if (request !== mapRequest || asked !== version) return;
    target.removeAttribute("aria-busy");
    // Never leave another moment's map under the chosen number.
    shownRows = [];
    renderMap();
    renderField();
    $("standSummary").replaceChildren();
    $("sectionGrid").replaceChildren();
    $("sectionStatus").textContent =
      "Får ikke hentet kartet nå. Prøv Oppdater.";
    return;
  }
  if (request !== mapRequest || asked !== version) return;
  target.removeAttribute("aria-busy");
  shownRows = now || [];
  if (scan === latest()) latestRows = shownRows;
  const earlier = new Map((before || []).map((r) => [r.section_code, r]));
  shownDeltas = new Map(
    shownRows.map((r) => {
      const b = earlier.get(r.section_code);
      return [
        r.section_code,
        { day: b && b.capacity === r.capacity ? r.free - b.free : null },
      ];
    }),
  );
  $("sectionStatus").textContent = !shownRows.length
    ? ""
    : (mapMode === "change" ? "Endring på ett døgn fram til " : "Kartet viser ") +
      date(scan.observed_at) +
      ".";
  renderMap();
  renderField();
  renderStands();
  renderFieldGrid();
}
function setMapMode(mode) {
  mapMode = mode;
  $("viewAvailability").setAttribute("aria-pressed", String(mode === "free"));
  $("viewHeat").setAttribute("aria-pressed", String(mode === "change"));
  $("legendAvailability").hidden = mode !== "free";
  $("legendHeat").hidden = mode !== "change";
  void loadMap();
}

// --- Timeline ------------------------------------------------------------

let mapTimer = 0;
function showScan(scan, { wait = 0 } = {}) {
  shown = scan === latest() ? null : scan;
  renderMoment();
  markFilm();
  clearTimeout(mapTimer);
  mapTimer = setTimeout(() => void loadMap(), wait);
}
function renderTimeline() {
  const target = $("timeline"),
    last = latest();
  document.querySelector(".time").hidden = records.length < 2;
  if (records.length < 2 || !target.clientWidth) return;
  const from = rangeHours
    ? Date.parse(last.observed_at) - rangeHours * HOUR
    : -Infinity;
  timelineRecords = records.filter((r) => Date.parse(r.observed_at) >= from);
  if (timelineRecords.length < 2) timelineRecords = records.slice(-2);
  let index = timelineRecords.indexOf(viewed());
  if (index < 0) {
    index = timelineRecords.length - 1;
    showScan(last);
  }
  // A hole in the scans, or a change in closed fields, breaks the line.
  const parts = runs(
    timelineRecords.map((r) => Date.parse(r.observed_at)),
    expectedInterval(match),
  ).flatMap(([a, b]) => {
    const cuts = [a];
    for (let i = a + 1; i < b; i++)
      if (!comparable(timelineRecords[i - 1], timelineRecords[i])) cuts.push(i);
    return cuts.map((c, i) => [c, cuts[i + 1] ?? b]);
  });
  const focused = target.contains(document.activeElement);
  timeline = drawTimeline(target, {
    records: timelineRecords,
    parts,
    kickoff: match.kickoff_at,
    forecast: rangeHours && rangeHours < 168 ? null : trial,
    seats: SEATS[venueFor(match)],
    index,
    fmt,
    onPick: (i) => showScan(timelineRecords[i], { wait: 140 }),
  });
  if (focused) target.querySelector("input").focus({ preventScroll: true });
  $("axisNote").textContent =
    (timeline.lo > 0
      ? "Dra i linjen. Den starter på " +
        fmt(Math.round(timeline.lo)) +
        ", så fallet ser større ut enn det er."
      : "Dra i linjen.") +
    (parts.length > 1 ? " Der den er brutt, mangler det målinger." : "");
  for (const b of document.querySelectorAll("[data-chart-hours]"))
    b.setAttribute(
      "aria-pressed",
      String(Number(b.dataset.chartHours) === rangeHours),
    );
}
let filmed = [];
function markFilm() {
  const scan = viewed();
  [...$("film").children].forEach((button, i) =>
    button.setAttribute("aria-pressed", String(filmed[i] === scan)),
  );
}
/** The same map at up to six moments, spread over the fall in free seats. */
function renderFilm() {
  const box = $("film"),
    asked = version,
    open = match;
  const until = isPlayed(match) ? Date.parse(match.kickoff_at) : Infinity;
  filmed = filmScans(
    records.filter((r) => Date.parse(r.observed_at) <= until),
    6,
  );
  box.hidden = !filmed.length;
  box.dataset.venue = venueFor(match);
  box.replaceChildren(
    ...filmed.map((scan) => {
      const button = make("button"),
        slot = make("span", undefined, "map-slot");
      button.type = "button";
      button.setAttribute(
        "aria-label",
        "Vis kartet " +
          momentLabel(scan.observed_at, open.kickoff_at) +
          ", " +
          fmt(scan.available_seated) +
          " ledige",
      );
      button.append(
        slot,
        make("b", fmt(scan.available_seated)),
        shortDay(scan.observed_at),
      );
      button.addEventListener("click", () => {
        if (!timelineRecords.includes(scan)) {
          rangeHours = 0;
          shown = scan === latest() ? null : scan;
        }
        showScan(scan);
        renderTimeline();
      });
      return button;
    }),
  );
  markFilm();
  if (!filmed.length) return;
  void whenNear(box).then(() =>
    filmed.forEach((scan, i) => {
      if (asked !== version) return;
      void sectionsOf(open, scan)
        .then((fields) => {
          if (asked !== version || !fields) return;
          box.children[i]
            ?.querySelector(".map-slot")
            .replaceChildren(
              drawMap({
                venue: venueFor(open),
                rows: fields,
                locked: scan.locked_fields || [],
                size: "mini",
                label: "Kart " + shortDay(scan.observed_at),
              }),
            );
        })
        .catch(() => {});
    }),
  );
}

/** Resolves once the reader is close to an element, so heavy reads can wait. */
const nearby = new Map();
function whenNear(element) {
  if (typeof IntersectionObserver === "undefined") return Promise.resolve();
  if (!nearby.has(element))
    nearby.set(
      element,
      new Promise((resolve) => {
        const observer = new IntersectionObserver(
          (entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            observer.disconnect();
            resolve();
          },
          { rootMargin: "500px 0px" },
        );
        observer.observe(element);
      }),
    );
  return nearby.get(element);
}

// --- Earlier matches, advice and match day -------------------------------

const others = () =>
  allMatches.filter(
    (m) =>
      m.id !== match.id &&
      venueFor(m) === venueFor(match) &&
      !isSeasonPass(m) &&
      isPlayed(m),
  );
let comparison = null;
async function renderComparison(asked) {
  const panel = $("comparePanel"),
    open = match;
  const mine = curve(records, open.kickoff_at);
  comparison = null;
  const candidates = isSeasonPass(open) ? [] : others();
  if (!candidates.length || mine.length < 2) {
    panel.hidden = true;
    updateTrial(noTrial("Ingen tidligere kamp å sammenligne med ennå"));
    return;
  }
  let refs;
  try {
    refs = await Promise.all(
      candidates.map(async (m) => ({
        match: m,
        title: opponentName(m.title),
        scans: await allScans(m),
      })),
    );
  } catch {
    if (asked !== version) return;
    panel.hidden = true;
    updateTrial(noTrial("Kunne ikke hente tidligere kamper"));
    return;
  }
  if (asked !== version) return;
  refs = refs
    .map((r) => ({ ...r, points: curve(r.scans, r.match.kickoff_at) }))
    .filter((r) => r.points.length > 1)
    .sort(
      (a, b) => Date.parse(b.match.kickoff_at) - Date.parse(a.match.kickoff_at),
    );
  updateTrial(
    trialForecast(
      records,
      open.kickoff_at,
      refs
        .map((r) => ({
          title: r.title,
          points: curve(referenceScans(r.match, r.scans), r.match.kickoff_at),
        }))
        .filter((r) => r.points.length > 1),
    ),
  );
  panel.hidden = !refs.length;
  if (!refs.length) return;
  const now = mine.at(-1),
    lines = [
      { title: opponentName(open.title), points: mine, mine: true },
      ...refs.slice(0, 3),
    ];
  comparison = { lines, span: compareSpan(lines) };
  drawComparison();
  const same = refs
    .slice(0, 3)
    .map((r) => ({ title: r.title, v: valueAt(r.points, now.h) }))
    .filter((r) => r.v !== null);
  $("compareNow").textContent = isPlayed(open)
    ? ""
    : same.length
      ? "Like lenge før avspark var det " +
        listed(same.map((r) => fmt(r.v) + " ledige mot " + r.title)) +
        ". Nå er det " +
        fmt(now.v) +
        "."
      : "Vi har ingen måling fra de tidligere kampene så lenge før avspark.";
  const usable = refs.filter((r) => referenceScans(r.match, r.scans).length);
  $("fastSections").hidden = true;
  $("timingBlock").hidden = true;
  if (!usable.length || isPlayed(open)) return;
  try {
    await whenNear(panel);
    if (asked !== version) return;
    const history = await Promise.all(
      usable.map(async (r) => ({
        title: r.title,
        sections: await sectionHistory(r.match, r.scans),
      })),
    );
    if (asked !== version) return;
    renderFastSections(
      rankFastSections(history),
      history.map((r) => r.title),
    );
    renderTiming(history);
  } catch {
    /* Extra detail only; the page is complete without it. */
  }
}
function drawComparison() {
  if (comparison && !$("comparePanel").hidden)
    drawCompare(
      $("compareChart"),
      $("compareLegend"),
      comparison.lines,
      comparison.span,
    );
}
const latestRow = (code) =>
  latestRows.find((r) => r.section_code === code) || null;
function fieldRow(code, note) {
  const item = make("li"),
    button = make("button", undefined, "row"),
    row = latestRow(code);
  button.type = "button";
  button.append(
    make("strong", sectionName(code)),
    make("b", row ? fmt(row.free) : "–"),
    make("span", note),
    make("span", "ledige nå"),
  );
  button.addEventListener("click", () => {
    if (shown) {
      showScan(latest());
      renderTimeline();
    }
    selectField(code, { scroll: true });
  });
  item.append(button);
  return item;
}
function renderFastSections(ranked, titles) {
  const top = ranked.slice(0, 6);
  $("fastSections").hidden = !top.length;
  $("fastSectionList").replaceChildren(
    ...top.map((s) =>
      fieldRow(
        s.code,
        s.emptyCount
          ? "Tomt " +
              leadTime(s.emptyHours) +
              " før avspark" +
              (s.n > 1 ? " i " + s.emptyCount + " av " + s.n + " kamper" : "")
          : Math.round(s.finalShare * 100) + " % ledig ved avspark",
      ),
    ),
  );
  $("fastSectionsNote").textContent =
    "Bygger på kampene mot " + listed(titles) + ".";
}
function renderTiming(history) {
  const all = history.flatMap((r) =>
    standTiming(r.sections, standGroups()).map((t) => ({
      ...t,
      title: r.title,
    })),
  );
  $("timingBlock").hidden = !all.length;
  if (!all.length) return;
  $("timingList").replaceChildren(
    ...all.slice(0, 6).map((t) => {
      const item = make("li"),
        line = make("div", undefined, "row");
      line.append(
        make("strong", t.name + " mot " + t.title),
        make(
          "b",
          t.finalShare < 0.01 ? "0 %" : Math.round(t.finalShare * 100) + " %",
        ),
        make(
          "span",
          t.share24 === null || t.share24 < 0.01
            ? ""
            : Math.round(t.share24 * 100) + " % av nedgangen siste døgn",
        ),
        make("span", "ledig ved avspark"),
      );
      item.append(line);
      return item;
    }),
  );
  const fullest = all[0],
    late = all.filter((t) => t.share24 !== null);
  $("timingAdvice").textContent = [
    fullest.finalShare < 0.15
      ? "Vil du sitte på " +
        fullest.name +
        ", bør du være tidlig ute. Mot " +
        fullest.title +
        " var det " +
        (fullest.finalShare < 0.01
          ? "nesten ingen plasser igjen."
          : "bare " + Math.round(fullest.finalShare * 100) + " % igjen.")
      : "",
    late.length && median(late.map((t) => t.share24)) >= 0.4
      ? "Mange av plassene forsvinner det siste døgnet."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}
function renderTogether() {
  const block = $("togetherBlock");
  block.hidden =
    !match || isPlayed(match) || isSeasonPass(match) || !latestRows.length;
  if (block.hidden) return;
  const size = Number($("togetherSize").dataset.size || 4),
    best = seatsTogether(latestRows, size);
  $("togetherList").replaceChildren(
    ...(best.length
      ? best.map((r) =>
          fieldRow(
            r.section_code,
            standGroups().find((g) => g.codes.includes(r.section_code))?.name ||
              "",
          ),
        )
      : [make("li", "Ingen felt har " + size + " ledige plasser nå.")]),
  );
}
const tile = (label, value, note) => {
  const box = make("div"),
    number = make("dd", value);
  if (note) number.append(make("small", note));
  box.append(make("dt", label), number);
  return box;
};
function renderMatchday() {
  const s = isPlayed(match)
    ? matchdaySummary(curve(records, match.kickoff_at))
    : null;
  // Nothing to tell when the seats were gone before the last day.
  $("matchdayBlock").hidden = !(s?.sold24 > 0);
  if ($("matchdayBlock").hidden) return;
  const fewer = (n) => (n === null ? "–" : fmt(Math.max(0, n)));
  $("matchdayTiles").replaceChildren(
    tile("Færre ledige siste døgn", fewer(s.sold24)),
    tile("Færre ledige siste tre timer", fewer(s.sold3)),
    tile(
      "Travleste time",
      s.busiest ? fmt(Math.round(s.busiest.perHour)) : "–",
      s.busiest
        ? "færre ledige i timen, " +
            leadTime(Math.max(0, s.busiest.h)) +
            " før avspark"
        : "",
    ),
  );
}
async function renderPressure(asked) {
  const el = $("pressureIndex"),
    open = match;
  el.hidden = true;
  pressure = null;
  if (isPlayed(open) || isSeasonPass(open) || outdated(open, latest())) return;
  try {
    const all = await Promise.all(
      others().map(async (m) => ({
        match: m,
        title: opponentName(m.title),
        scans: await allScans(m),
      })),
    );
    if (asked !== version) return;
    const { drops } = seasonRecords([
      ...all,
      { match: open, title: opponentName(open.title), scans: records },
    ]);
    pressure = pressureIndex(records, drops);
  } catch {
    return;
  }
  el.hidden = !pressure;
  if (!pressure) return;
  el.replaceChildren(
    "Trøkk: ",
    make("strong", pressure.label.toLowerCase()),
    ". På et vanlig døgn blir det " + fmt(pressure.base) + " færre.",
  );
}

// --- Opening an event ----------------------------------------------------

function resetEvent(next) {
  match = next;
  records = [];
  latestRows = [];
  shownRows = [];
  shownDeltas = new Map();
  shown = null;
  selectedCode = null;
  rangeHours = 0;
  pressure = null;
  comparison = null;
  trial = noTrial("Regner ut");
  $("error").textContent = "";
  const played = isPlayed(next),
    pass = isSeasonPass(next);
  $("selectedMatchTitle").textContent = next.title;
  $("kickoff").hidden = pass;
  $("kickoff").textContent = pass
    ? ""
    : next.kickoff_at
      ? (played ? "Spilt " : "Avspark ") +
        longDay(next.kickoff_at) +
        (played ? " " + new Date(next.kickoff_at).getFullYear() : "") +
        " kl. " +
        clock(next.kickoff_at)
      : "Avspark er ikke satt";
  $("ticketLabel").textContent = pass
    ? "Se sesongkort hos RBK"
    : "Finn billetter";
  $("tickets").hidden = played;
  const key = String(next.event_key || "");
  $("tickets").href = /^[A-Za-z0-9_-]{8,100}$/.test(key)
    ? "https://billett.rbk.no/checkout/" + key
    : "https://billett.rbk.no/";
  $("available").textContent = "–";
  $("availabilityCaption").textContent = "Henter …";
  $("age").textContent = "";
  $("stadiumMap").textContent = "Henter tribunekartet …";
  $("standSummary").replaceChildren();
  $("sectionGrid").replaceChildren();
  $("sectionStatus").textContent = "";
  $("film").replaceChildren();
  $("film").hidden = true;
  for (const id of [
    "backToLatest",
    "dailyPulse",
    "weekPulse",
    "pressureIndex",
    "comparePanel",
    "fastSections",
    "togetherBlock",
    "timingBlock",
    "matchdayBlock",
  ])
    $(id).hidden = true;
  document.querySelector(".time").hidden = true;
  $("timeline").replaceChildren();
  alertStatus("");
  renderField();
  renderForecast();
}
async function openEvent(next) {
  const changed = match?.id !== next.id,
    asked = ++version;
  if (changed) resetEvent(next);
  else match = next;
  markCurrent();
  renderAlerts();
  try {
    const all = await currentScans(next);
    if (asked !== version) return;
    const newest = records.at(-1)?.id,
      first = !records.length;
    // Keep the reader's chosen moment when new scans arrive.
    const keep = shown && all.find((r) => r.id === shown.id);
    records = all;
    shown = keep || null;
    renderMoment();
    if (!first && records.at(-1)?.id === newest && shownRows.length) {
      renderForecast();
      return;
    }
    renderTimeline();
    renderMatchday();
    renderFilm();
    await loadMap();
    if (asked !== version) return;
    if (!latestRows.length && shown)
      latestRows = (await sectionsOf(next, latest()).catch(() => null)) || [];
    if (asked !== version) return;
    renderTogether();
    renderForecast();
    if (!shown && selectedCode) renderSectionAlert(selectedCode);
    void renderComparison(asked);
    void renderPressure(asked);
  } catch {
    if (asked !== version) return;
    $("error").textContent = "Får ikke hentet tallene nå. Prøv Oppdater.";
    if (!records.length) {
      $("availabilityCaption").textContent = "Tallene er ikke tilgjengelige";
      $("stadiumMap").textContent = "";
    }
  }
}

// --- Lists ---------------------------------------------------------------

function markCurrent() {
  for (const [id, row] of rows)
    if (id === match?.id && route.page === "event")
      row.link.setAttribute("aria-current", "true");
    else row.link.removeAttribute("aria-current");
}
function renderLists() {
  const upcoming = matches.filter((m) => !isSeasonPass(m) && !isPlayed(m)),
    passes = matches.filter(isSeasonPass),
    played = matches.filter((m) => !isSeasonPass(m) && isPlayed(m)).reverse();
  rows = new Map();
  const list = (target, items) =>
    target.replaceChildren(
      ...items.map((m) => {
        const row = createMatchRow(m, {
          href: routeHref({ page: "event", key: m.event_key }, team),
          title: eventTitle(m),
          when: isSeasonPass(m)
            ? venueFor(m) === "koteng_arena"
              ? "Koteng Arena"
              : "Lerkendal"
            : m.kickoff_at
              ? date(m.kickoff_at)
              : "Avspark er ikke satt",
          onSelect: () => navigate({ page: "event", key: m.event_key }),
        });
        rows.set(m.id, row);
        return row.link;
      }),
    );
  list($("matchCards"), upcoming);
  if (!upcoming.length)
    $("matchCards").replaceChildren(
      make("p", "Ingen kamper er registrert ennå.", "meta"),
    );
  list($("seasonPassCards"), passes);
  list($("playedCards"), played);
  $("seasonPassSection").hidden = !passes.length;
  $("playedSection").hidden = !played.length;
  document.querySelector('[data-nav="sesongkort"]').hidden = !passes.length;
  markCurrent();
}
async function refreshRows() {
  await Promise.all(
    matches.map(async (m) => {
      const row = rows.get(m.id);
      if (!row) return;
      try {
        const scans = await latestScans(m);
        if (rows.get(m.id) !== row) return;
        if (!scans.length) {
          row.foot.textContent = isPlayed(m)
            ? "ingen målinger"
            : "tall kommer snart";
          return;
        }
        row.value.textContent = fmt(scans[0].available_seated);
        const pulse = dailyPulse(scans);
        row.foot.textContent = isPlayed(m)
          ? "ledige ved avspark"
          : outdated(m, scans[0])
            ? "oppdatert " + date(scans[0].observed_at)
            : pulse
              ? changeText(pulse.difference, "siste døgn").join("").toLowerCase()
              : "ledige nå";
      } catch {
        row.foot.textContent = "får ikke hentet tall";
      }
    }),
  );
}

// --- History -------------------------------------------------------------

let history = [],
  chosen = new Set(),
  historyTeam = null;
const HISTORY_COLUMNS = [
  [672, "28 dager før"],
  [336, "14 dager før"],
  [168, "7 dager før"],
  [72, "3 dager før"],
  [24, "1 dag før"],
  [0, "Avspark"],
];
async function renderHistory() {
  const asked = team,
    played = matches.filter((m) => !isSeasonPass(m) && isPlayed(m)).reverse();
  if (historyTeam === team && history.length === played.length) {
    drawHistory();
    return;
  }
  $("historyCompare").hidden = !played.length;
  $("seasonBoard").hidden = true;
  if (!played.length) return;
  let all;
  try {
    all = await Promise.all(
      played.map(async (m) => ({
        match: m,
        title: opponentName(m.title),
        scans: await allScans(m),
      })),
    );
  } catch {
    $("historyNote").textContent = "Får ikke hentet historikken nå.";
    return;
  }
  if (asked !== team) return;
  historyTeam = team;
  history = all
    .map((r) => ({ ...r, points: curve(r.scans, r.match.kickoff_at) }))
    .filter((r) => r.points.length > 1);
  chosen = new Set(history.slice(0, 4).map((r) => r.match.id));
  const { bestDay, moved } = seasonRecords(all);
  const lowest = history.reduce(
    (a, r) => (!a || r.points.at(-1).v < a.v ? { title: r.title, v: r.points.at(-1).v } : a),
    null,
  );
  $("seasonBoard").hidden = !bestDay && !moved;
  $("seasonTiles").replaceChildren(
    ...[
      bestDay?.sold > 0 &&
        tile("Største fall på ett døgn", fmt(bestDay.sold), "mot " + bestDay.title),
      moved?.n > 0 &&
        tile("Største fall fra første til siste måling", fmt(moved.n), "mot " + moved.title),
      lowest && tile("Færrest ledige ved avspark", fmt(lowest.v), "mot " + lowest.title),
    ].filter(Boolean),
  );
  const left = history.filter((r) => !referenceScans(r.match, r.scans).length);
  $("seasonNote").textContent = left.length
    ? "Fallene regner ikke med kampen mot " +
      listed(left.map((r) => r.title)) +
      ", der mange plasser var holdt av til gratisbilletter."
    : "";
  $("historyChoices").replaceChildren(
    ...history.map((r) => {
      const label = make("label"),
        box = make("input");
      box.type = "checkbox";
      box.value = r.match.id;
      box.checked = chosen.has(r.match.id);
      box.addEventListener("change", () => {
        if (box.checked) chosen.add(r.match.id);
        else chosen.delete(r.match.id);
        drawHistory();
      });
      label.append(
        box,
        r.title + " " + new Date(r.match.kickoff_at).getFullYear(),
      );
      return label;
    }),
  );
  drawHistory();
}
function drawHistory() {
  if ($("history").hidden || !history.length) return;
  const picked = history.filter((r) => chosen.has(r.match.id));
  // Two to four at a time: more lines cannot be told apart.
  for (const box of $("historyChoices").querySelectorAll("input"))
    box.disabled = box.checked ? picked.length <= 2 : picked.length >= 4;
  const lines = picked.map((r, i) => ({
    title: r.title,
    points: r.points,
    mine: i === 0,
  }));
  drawCompare($("historyChart"), $("historyLegend"), lines, compareSpan(lines));
  const head = make("tr");
  const corner = make("th", "Kamp mot");
  corner.scope = "col";
  head.append(
    corner,
    ...HISTORY_COLUMNS.map(([, label]) => {
      const th = make("th", label);
      th.scope = "col";
      return th;
    }),
  );
  $("historyTable").tHead.replaceChildren(head);
  $("historyTable").tBodies[0].replaceChildren(
    ...picked.map((r) => {
      const tr = make("tr"),
        th = make("th", r.title);
      th.scope = "row";
      tr.append(
        th,
        ...HISTORY_COLUMNS.map(([h]) => {
          const v = h ? valueAt(r.points, h) : r.points.at(-1).v;
          return make("td", v === null ? "–" : fmt(Math.round(v)));
        }),
      );
      return tr;
    }),
  );
  $("historyNote").textContent = [
    "En strek betyr at vi ikke har måling fra det tidspunktet.",
    ...picked.map((r) => matchNote(r.match)).filter(Boolean),
  ].join(" ");
}

// --- Share ---------------------------------------------------------------

const shareURL = () =>
  new URL(
    match?.event_key ? "?kamp=" + encodeURIComponent(match.event_key) : "",
    window.location.origin + window.location.pathname,
  ).href;
function shareLines() {
  if (isPlayed(match) || shown) return [];
  const day = dailyPulse(records.filter((r) => comparable(r, latest())));
  return [
    day?.difference < 0 && !outdated(match, latest())
      ? fmt(-day.difference) + " færre siste døgn"
      : "",
    pressure ? "Trøkk: " + pressure.label.toLowerCase() : "",
  ].filter(Boolean);
}
const shareCaption = () =>
  shown || isPlayed(match) || outdated(match, latest())
    ? "ledige sitteplasser " +
      momentLabel(viewed().observed_at, match.kickoff_at)
    : "ledige sitteplasser nå";
function sharePicture() {
  const scan = viewed();
  return shareImage({
    title: match.title,
    when: $("kickoff").textContent,
    value: fmt(scan.available_seated),
    caption: shareCaption(),
    lines: shareLines(),
    venue: venueFor(match),
    rows: shownRows,
    locked: scan.locked_fields || [],
    host: window.location.host,
  });
}
async function openShare() {
  const scan = viewed();
  if (!scan) return;
  $("shareText").value = [
    match.title + (match.kickoff_at ? ", " + date(match.kickoff_at) : ""),
    fmt(scan.available_seated) + " " + shareCaption(),
    ...shareLines(),
    shareURL(),
  ].join("\n");
  $("shareStatus").textContent = "";
  await document.fonts?.ready;
  $("sharePreview").src = sharePicture().toDataURL("image/png");
  $("shareDialog").showModal?.();
}

// --- Pages ---------------------------------------------------------------

/** The event that matters most now: next match, then season pass, then the last one played. */
const defaultEvent = () =>
  matches.find((m) => !isSeasonPass(m) && !isPlayed(m)) ||
  matches.find(isSeasonPass) ||
  matches.at(-1) ||
  null;
function eventFor() {
  if (route.page === "sesongkort") return matches.find(isSeasonPass) || null;
  return (
    (route.key && matches.find((m) => m.event_key === route.key)) ||
    defaultEvent()
  );
}
function renderPage({ data = true } = {}) {
  const next = eventFor();
  const list = route.page === "kamper",
    past = route.page === "historikk",
    single = !list && !past;
  document.body.dataset.page = route.page;
  $("match-details").hidden = !single || !next;
  $("matchLists").hidden = past || (single && !!route.key);
  $("listTitle").hidden = !list;
  $("history").hidden = !past;
  const active = activeNav(route, !!next && isSeasonPass(next));
  for (const link of document.querySelectorAll("[data-nav]")) {
    const page = link.dataset.nav;
    link.href =
      page === "oversikt"
        ? routeHref({ page: "event", key: null }, team)
        : routeHref({ page, key: null }, team);
    if (page === active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  $("teamMen").setAttribute("aria-pressed", String(team === "men"));
  $("teamWomen").setAttribute("aria-pressed", String(team === "women"));
  document.title =
    (list
      ? "Kamper"
      : past
        ? "Historikk"
        : route.key || route.page === "sesongkort"
          ? next?.title || "Ministaut"
          : "Følg billettsalget") + " | Ministaut";
  markCurrent();
  if (single && next) {
    const reopen = match?.id === next.id;
    if (!reopen || data) void openEvent(next);
    else requestAnimationFrame(redraw);
  }
  if (past) void renderHistory();
}
/** Moves to a page and keeps the browser's back button working. */
function navigate(next, { replace = false } = {}) {
  route = next;
  const url = window.location.pathname + routeHref(route, team);
  window.history[replace ? "replaceState" : "pushState"](null, "", url);
  renderPage({ data: false });
  if (!replace) {
    window.scrollTo(0, 0);
    $("content").focus({ preventScroll: true });
  }
}
function setTeam(next) {
  team = next;
  matches = teamMatches(team);
  historyTeam = null;
  renderLists();
  void refreshRows();
}
for (const [id, value] of [
  ["teamMen", "men"],
  ["teamWomen", "women"],
])
  $(id).addEventListener("click", () => {
    if (team === value) return;
    setTeam(value);
    navigate({
      page: route.page === "sesongkort" && !matches.some(isSeasonPass) ? "event" : route.page,
      key: null,
    });
  });
document.querySelector(".nav").addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  event.preventDefault();
  const page = link.dataset.nav;
  navigate({ page: page === "oversikt" ? "event" : page, key: null });
});
window.addEventListener("popstate", () => {
  route = readRoute(window.location.search);
  const next = teamFromURL(allMatches, window.location.search);
  if (next !== team) setTeam(next);
  renderPage({ data: false });
});

async function refresh() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const merged = mergeVenues(await loadMatches(), allMatches);
    if (merged.failed.length === 2 && !allMatches.length)
      throw new Error("Ingen kamper");
    const before = JSON.stringify(matches);
    allMatches = merged.matches;
    if (!started) {
      team = teamFromURL(allMatches, window.location.search);
      started = true;
    }
    matches = teamMatches(team);
    if (before !== JSON.stringify(matches) || !rows.size) renderLists();
    renderPage();
    $("error").textContent = merged.failed.length
      ? "Får ikke hentet nye tall fra " + merged.failed.join(" og ") + " nå."
      : "";
    $("retryLoad").hidden = !merged.failed.length;
    if (merged.failed.length && !matches.length)
      $("matchCards").textContent =
        "Billettoversikten er midlertidig utilgjengelig.";
    await refreshRows();
  })()
    .catch(() => {
      $("error").textContent = "Får ikke hentet billettallene nå.";
      $("retryLoad").hidden = false;
      $("match-details").hidden = !match;
      if (!allMatches.length)
        $("matchCards").textContent =
          "Billettoversikten er midlertidig utilgjengelig.";
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

// --- Controls ------------------------------------------------------------

$("viewAvailability").addEventListener("click", () => setMapMode("free"));
$("viewHeat").addEventListener("click", () => setMapMode("change"));
$("backToLatest").addEventListener("click", () => {
  showScan(latest());
  renderTimeline();
  $("available").scrollIntoView({ block: "nearest" });
});
for (const b of document.querySelectorAll("[data-chart-hours]"))
  b.addEventListener("click", () => {
    rangeHours = Number(b.dataset.chartHours);
    renderTimeline();
  });
for (const b of document.querySelectorAll("#togetherSize button"))
  b.addEventListener("click", () => {
    $("togetherSize").dataset.size = b.dataset.size;
    for (const o of document.querySelectorAll("#togetherSize button"))
      o.setAttribute("aria-pressed", String(o === b));
    renderTogether();
  });
$("alertRelease").addEventListener("click", () => void toggleRelease());
connectAlerts(() => ({ match, row: latestRow, code: shown ? null : selectedCode }));
$("shareMatch").addEventListener("click", () => void openShare());
$("shareClose").addEventListener("click", () => $("shareDialog").close());
$("shareCopy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("shareText").value);
    $("shareStatus").textContent = "Teksten er kopiert.";
  } catch {
    $("shareText").select();
    $("shareStatus").textContent = "Marker teksten og kopier den selv.";
  }
});
$("shareDownload").addEventListener("click", () => {
  const a = make("a");
  a.href = $("sharePreview").src;
  a.download = "ministaut-" + (match?.event_key || "kamp") + ".png";
  a.click();
});
$("shareNative").addEventListener("click", async () => {
  try {
    const blob = await new Promise((r) => sharePicture().toBlob(r, "image/png"));
    const data = {
      text: $("shareText").value,
      files: [new File([blob], "ministaut.png", { type: "image/png" })],
    };
    if (navigator.canShare?.(data)) await navigator.share(data);
    else await navigator.share({ text: data.text });
  } catch (error) {
    if (error?.name !== "AbortError")
      $("shareStatus").textContent =
        "Deling virker ikke her. Bruk Kopier tekst og Last ned bilde.";
  }
});
$("refresh").addEventListener("click", () => {
  const button = $("refresh");
  button.disabled = true;
  $("refreshLabel").textContent = "Henter …";
  void refresh().finally(() => {
    button.disabled = false;
    $("refreshLabel").textContent = "Oppdater";
  });
});
$("retryLoad").addEventListener("click", () => void refresh());

// Text in the drawings follows the real width, also after rotation.
let drawnWidth = 0;
function redraw() {
  if (!match) return;
  renderTimeline();
  drawComparison();
  drawHistory();
}
new ResizeObserver(() => {
  const width = document.documentElement.clientWidth;
  if (width === drawnWidth) return;
  drawnWidth = width;
  requestAnimationFrame(redraw);
}).observe(document.body);
compactMap.addEventListener("change", renderMap);

void refresh();
void loadPushState();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void refresh();
});
setInterval(() => {
  renderAge();
  if (!document.hidden) void refresh();
}, 60000);
