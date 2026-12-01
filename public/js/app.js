/* Allan Ramos, palestras. Reads data/talks.json and data/world-110m.json, then wires the
   year chart, the filters, the archive list and the globe to one shared state. */
(async function () {
  "use strict";

  const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let DATA, WORLD;
  try {
    [DATA, WORLD] = await Promise.all([
      fetch("data/talks.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
      fetch("data/world-110m.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    ]);
  } catch (err) {
    $("list").innerHTML = `<p class="sub">Não foi possível carregar as palestras. Recarregue a página para tentar de novo.</p>`;
    return;
  }

  const PLACES = DATA.places;
  const TOPICS = DATA.topics;
  const HOME_KEY = DATA.home;
  const TALKS = DATA.talks.map((t) => ({
    ...t,
    year: +t.date.slice(0, 4),
    mode: t.format === "presencial" ? "p" : "o",
  }));
  const YEARS = [...new Set(TALKS.map((t) => t.year))].sort();

  const placeName = (k) => { const p = PLACES[k]; return p.region ? `${p.name}, ${p.region}` : p.name; };
  const fmtDate = (iso) => { const [, m, d] = iso.split("-"); return `${d} ${MONTHS[+m - 1]}`; };

  const state = { year: null, mode: "all", topic: null, place: null, sel: null };
  const matches = (t, skip) =>
    (skip === "year" || state.year == null || t.year === state.year) &&
    (skip === "mode" || state.mode === "all" || t.mode === state.mode) &&
    (skip === "topic" || state.topic == null || t.topic === state.topic) &&
    (skip === "place" || state.place == null || t.place === state.place);
  const anyFilter = () => state.year != null || state.mode !== "all" || state.topic || state.place;
  function clearFilters() { Object.assign(state, { year: null, mode: "all", topic: null, place: null }); render(); }

  /* ---------- tally ---------- */
  {
    const pres = TALKS.filter((t) => t.mode === "p");
    const cities = new Set(pres.map((t) => t.place));
    const regions = new Set([...cities].map((k) => PLACES[k].region));
    const onl = TALKS.length - pres.length;
    $("tally").innerHTML = `
      <div><b>${TALKS.length}</b><span>palestras desde ${YEARS[0]}</span></div>
      <div class="p"><b>${pres.length}</b><span>presenciais, em ${cities.size} cidades de ${regions.size} estados</span></div>
      <div class="o"><b>${onl}</b><span>online, do Brasil à Espanha e a eventos globais</span></div>`;
  }

  /* ---------- year chart ---------- */
  const cols = $("cols"), peek = $("peek");
  cols.style.setProperty("--n", YEARS.length);
  YEARS.forEach((y) => {
    const col = document.createElement("div"); col.className = "col";
    const stack = document.createElement("div"); stack.className = "stack";
    const ofYear = TALKS.filter((t) => t.year === y);
    ofYear.slice().reverse().forEach((t) => {
      const b = document.createElement("button");
      b.className = `sq ${t.mode}`; b.dataset.id = t.id;
      b.setAttribute("aria-label", `${t.title}, ${fmtDate(t.date)} de ${y}, ${t.format}`);
      const show = () => { peek.textContent = `${fmtDate(t.date)} ${y}: ${t.title}`; };
      b.addEventListener("mouseenter", show);
      b.addEventListener("focus", show);
      b.addEventListener("click", () => selectTalk(t.id, true));
      stack.appendChild(b);
    });
    const yb = document.createElement("button");
    yb.className = "yr"; yb.dataset.year = y;
    yb.innerHTML = `<b>${y}</b><span>${ofYear.length}</span>`;
    yb.setAttribute("aria-label", `Filtrar por ${y}, ${ofYear.length} palestras`);
    yb.addEventListener("click", () => { state.year = state.year === y ? null : y; render(); });
    col.append(stack, yb); cols.appendChild(col);
  });
  cols.addEventListener("mouseleave", () => { peek.textContent = ""; });

  /* ---------- filters ---------- */
  const seg = $("seg");
  [["all", "Todas", ""], ["p", "Presenciais", "p"], ["o", "Online", "o"]].forEach(([v, l, m]) => {
    const b = document.createElement("button"); b.dataset.mode = v;
    b.innerHTML = (m ? `<i class="mk ${m}" aria-hidden="true"></i>` : "") + l;
    b.addEventListener("click", () => { state.mode = v; render(); });
    seg.appendChild(b);
  });
  const chips = $("chips");
  Object.entries(TOPICS).forEach(([k, l]) => {
    const b = document.createElement("button"); b.className = "chip"; b.dataset.topic = k;
    b.innerHTML = `${esc(l)} <span></span>`;
    b.addEventListener("click", () => { state.topic = state.topic === k ? null : k; render(); });
    chips.appendChild(b);
  });

  /* ---------- places index ---------- */
  const placesEl = $("places");
  const countAt = (k) => TALKS.filter((t) => t.place === k).length;
  Object.keys(PLACES).filter(countAt).sort((a, b) => countAt(b) - countAt(a)).forEach((k) => {
    const li = document.createElement("li");
    const b = document.createElement("button"); b.dataset.place = k;
    b.addEventListener("click", () => togglePlace(k));
    li.appendChild(b); placesEl.appendChild(li);
  });
  function togglePlace(k) {
    state.place = state.place === k ? null : k;
    if (state.place && PLACES[k].coords) flyTo(PLACES[k].coords);
    render();
  }

  /* ---------- list ---------- */
  const listEl = $("list"), statusEl = $("status");
  function renderList(vis) {
    const parts = [];
    if (state.place) parts.push(placeName(state.place));
    if (state.year) parts.push(String(state.year));
    if (state.topic) parts.push(TOPICS[state.topic]);
    if (state.mode !== "all") parts.push(state.mode === "p" ? "presenciais" : "online");
    statusEl.innerHTML = `<span>Mostrando ${vis.length} de ${TALKS.length} palestras${parts.length ? ": " + esc(parts.join(", ")) : ""}</span>`;
    if (anyFilter()) {
      const c = document.createElement("button"); c.className = "linkbtn"; c.textContent = "Limpar filtros";
      c.addEventListener("click", clearFilters); statusEl.appendChild(c);
    }

    if (!vis.length) {
      listEl.innerHTML = `<div class="empty"><p>Nenhuma palestra combina com esses filtros.</p><button class="linkbtn" type="button">Limpar filtros</button></div>`;
      listEl.querySelector("button").addEventListener("click", clearFilters);
      return;
    }
    const frag = document.createDocumentFragment();
    [...new Set(vis.map((t) => t.year))].sort((a, b) => b - a).forEach((y) => {
      const g = document.createElement("div"); g.className = "group";
      g.innerHTML = `<h3>${y}</h3>`;
      const ul = document.createElement("ul"); ul.className = "talks";
      vis.filter((t) => t.year === y).forEach((t) => {
        const open = state.sel === t.id;
        const li = document.createElement("li");
        li.className = "talk" + (open ? " sel" : ""); li.id = "t" + t.id;
        const links = (t.links || []).map((l) =>
          `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("");
        li.innerHTML = `<time datetime="${t.date}">${fmtDate(t.date)}</time>
          <div><button class="t" type="button" aria-expanded="${open}">${esc(t.title)}</button>
          <div class="meta"><span class="where"><i class="mk ${t.mode}" aria-hidden="true"></i>${esc(placeName(t.place))}<span class="sr">, ${t.format}</span></span>${t.host ? `<span>${esc(t.host)}</span>` : ""}${links}</div>
          ${open && t.description ? `<p class="desc">${esc(t.description)}</p>` : ""}</div>`;
        li.querySelector(".t").addEventListener("click", () => selectTalk(t.id, false));
        ul.appendChild(li);
      });
      g.appendChild(ul); frag.appendChild(g);
    });
    listEl.replaceChildren(frag);
  }

  function selectTalk(id, scroll) {
    state.sel = state.sel === id ? null : id;
    const t = TALKS.find((x) => x.id === id);
    if (state.sel != null) {
      if (!matches(t)) Object.assign(state, { year: null, mode: "all", topic: null, place: null });
      if (PLACES[t.place].coords) flyTo(PLACES[t.place].coords);
    }
    render();
    if (scroll && state.sel != null) {
      const el = $("t" + id);
      if (el) el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
  }

  /* ---------- globe ---------- */
  const svg = d3.select("#globe");
  const R = 268, C = 300;
  const HOME = PLACES[HOME_KEY].coords;
  const proj = d3.geoOrthographic().scale(R).translate([C, C]).clipAngle(90).rotate([-HOME[0] - 3, -HOME[1] - 3]);
  const path = d3.geoPath(proj);
  const countries = topojson.feature(WORLD, WORLD.objects.countries).features;
  const brazil = countries.find((f) => f.properties.name === "Brazil");

  const ring = svg.append("circle").attr("class", "ring").attr("cx", C).attr("cy", C).attr("r", R + 14)
    .attr("role", "button").attr("tabindex", 0)
    .attr("aria-label", `${PLACES.global ? PLACES.global.name : "Eventos globais"}: ${countAt("global")} palestras`);
  const gBase = svg.append("g");
  gBase.append("path").datum({ type: "Sphere" }).attr("class", "sphere");
  gBase.append("path").datum(d3.geoGraticule10()).attr("class", "grat");
  gBase.append("path").datum({ type: "FeatureCollection", features: countries.filter((f) => f !== brazil) }).attr("class", "land");
  if (brazil) gBase.append("path").datum(brazil).attr("class", "br");

  const located = Object.keys(PLACES).filter((k) => PLACES[k].coords && countAt(k));
  const placeMode = (k) => (TALKS.some((t) => t.place === k && t.mode === "p") ? "p" : "o");
  const arcWidth = (a) => (a.mode === "p" ? 1.4 + Math.sqrt(a.n) * 1.2 : 2);

  const gArcs = svg.append("g");
  const arcData = located.filter((k) => k !== HOME_KEY).map((k) => {
    const a = { k, mode: placeMode(k), n: countAt(k), geo: { type: "LineString", coordinates: [HOME, PLACES[k].coords] } };
    a.g = gArcs.append("g");
    if (a.mode === "p") a.g.append("path").attr("class", "arc case").attr("stroke-width", 3 + Math.sqrt(a.n) * 1.6);
    a.g.append("path").attr("class", `arc ${a.mode}`).attr("stroke-width", arcWidth(a));
    return a;
  });

  const gPts = svg.append("g");
  const beacon = svg.append("circle").attr("class", "beacon").attr("r", 0).attr("opacity", 0);
  const pts = located.map((k) => {
    const p = PLACES[k], n = countAt(k), mode = placeMode(k);
    const g = gPts.append("g").attr("class", "pt").attr("tabindex", 0).attr("role", "button")
      .attr("aria-label", `${placeName(k)}: ${n} palestra${n > 1 ? "s" : ""}`);
    g.append("circle").attr("class", "hit").attr("r", 14);
    g.append("circle").attr("class", `dot ${mode}`).attr("r", k === HOME_KEY ? 9 : 3.5 + Math.sqrt(n) * 1.3);
    const [dx, dy, anchor] = p.label || [10, 4, "start"];
    g.append("text").attr("x", dx).attr("y", dy).attr("text-anchor", anchor).text(p.name);
    g.on("click", () => { if (!dragMoved) togglePlace(k); });
    g.on("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePlace(k); } });
    return { k, p, g };
  });
  ring.on("click", () => togglePlace("global"))
    .on("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePlace("global"); } });
  if (!countAt("global")) ring.attr("display", "none");

  function drawGlobe() {
    gBase.selectAll("path").attr("d", path);
    arcData.forEach((a) => a.g.selectAll("path").attr("d", path(a.geo) || ""));
    const r = proj.rotate(), center = [-r[0], -r[1]];
    pts.forEach(({ p, g }) => {
      const visible = d3.geoDistance(p.coords, center) < Math.PI / 2 - 0.02;
      const [x, y] = proj(p.coords);
      g.attr("transform", `translate(${x},${y})`).attr("display", visible ? null : "none");
    });
    const [hx, hy] = proj(HOME); beacon.attr("cx", hx).attr("cy", hy);
  }

  function renderGlobe() {
    const counts = {};
    TALKS.forEach((t) => { if (matches(t, "place")) counts[t.place] = (counts[t.place] || 0) + 1; });
    const selT = state.sel != null ? TALKS.find((t) => t.id === state.sel) : null;
    const focus = state.place || (selT && selT.place);
    arcData.forEach((a) => {
      const on = counts[a.k] && (!focus || focus === a.k || focus === HOME_KEY);
      a.g.classed("dim", !on);
      a.g.selectAll(".arc:not(.case)").attr("stroke-width", (focus === a.k ? 2 : 1) * arcWidth(a));
    });
    pts.forEach(({ k, p, g }) => {
      const on = counts[k] && (!focus || focus === k || k === HOME_KEY);
      g.classed("dim", !on).classed("sel", focus === k);
      g.select("text").attr("display", p.quietLabel && focus !== k ? "none" : null);
    });
    ring.classed("dim", !counts.global || (focus && focus !== "global"))
      .attr("stroke-width", focus === "global" ? 4 : 2);
  }

  function flyTo(coord) {
    const to = [-coord[0] - 3, Math.max(-50, Math.min(50, -coord[1] + 6))];
    if (reduce) { proj.rotate(to); drawGlobe(); return; }
    const it = d3.interpolate(proj.rotate(), to);
    d3.select(svg.node()).interrupt("fly").transition("fly").duration(850).ease(d3.easeCubicInOut)
      .tween("rot", () => (t) => { proj.rotate(it(t)); drawGlobe(); });
  }

  /* drag to rotate; horizontal drags on touch, both axes with a mouse */
  let drag = null, dragMoved = false;
  const node = svg.node();
  node.addEventListener("pointerdown", (e) => {
    d3.select(node).interrupt("fly");
    drag = { x: e.clientX, y: e.clientY, r: proj.rotate().slice() }; dragMoved = false;
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const k = (600 / node.getBoundingClientRect().width) * 0.28;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragMoved && Math.hypot(dx, dy) < 4) return;
    dragMoved = true; node.classList.add("dragging");
    proj.rotate([drag.r[0] + dx * k, Math.max(-60, Math.min(60, drag.r[1] - dy * k)), 0]);
    drawGlobe();
  });
  const endDrag = () => {
    if (!drag) return;
    drag = null; node.classList.remove("dragging");
    setTimeout(() => { dragMoved = false; }, 0);
  };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  /* ---------- render all ---------- */
  const srOnly = (s) => `<span class="sr"> ${s}</span>`;
  function render() {
    const vis = TALKS.filter((t) => matches(t));
    cols.querySelectorAll(".sq").forEach((b) => {
      const t = TALKS.find((x) => x.id === +b.dataset.id);
      b.classList.toggle("dim", !matches(t));
      b.classList.toggle("sel", state.sel === t.id);
    });
    cols.querySelectorAll(".yr").forEach((b) => b.setAttribute("aria-pressed", String(state.year === +b.dataset.year)));
    seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(state.mode === b.dataset.mode)));
    chips.querySelectorAll(".chip").forEach((b) => {
      const k = b.dataset.topic;
      b.setAttribute("aria-pressed", String(state.topic === k));
      b.querySelector("span").textContent = TALKS.filter((t) => t.topic === k && matches(t, "topic")).length;
    });
    placesEl.querySelectorAll("button").forEach((b) => {
      const k = b.dataset.place;
      const ts = TALKS.filter((t) => t.place === k && matches(t, "place"));
      const p = ts.filter((t) => t.mode === "p").length, o = ts.length - p;
      b.setAttribute("aria-pressed", String(state.place === k));
      b.disabled = !ts.length && state.place !== k;
      b.innerHTML = `<span>${esc(placeName(k))}</span><span class="n">` +
        (p ? `<i><i class="mk p" aria-hidden="true"></i>${p}${srOnly("presenciais")}</i>` : "") +
        (o ? `<i><i class="mk o" aria-hidden="true"></i>${o}${srOnly("online")}</i>` : "") + `</span>`;
    });
    renderList(vis);
    renderGlobe();
  }

  /* ---------- events organised ---------- */
  $("events").innerHTML = DATA.events.map((e) => {
    const link = e.links && e.links[0] ? `<a href="${esc(e.links[0].href)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title);
    return `<li><time datetime="${e.date}">${fmtDate(e.date)} ${e.date.slice(2, 4)}</time><div><b>${link}</b><span>${esc(e.where)}</span></div></li>`;
  }).join("");

  drawGlobe();
  render();

  /* one load moment: the beams leave João Pessoa */
  if (!reduce) {
    beacon.attr("opacity", 1).attr("r", 9)
      .transition().duration(1400).ease(d3.easeCubicOut).attr("r", 60).attr("opacity", 0);
    gArcs.selectAll("path").each(function (_, i) {
      const el = this, len = el.getTotalLength ? el.getTotalLength() : 0;
      if (!len || el.classList.contains("o")) return;
      d3.select(el).attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
        .transition().delay(250 + i * 70).duration(900).ease(d3.easeCubicOut).attr("stroke-dashoffset", 0)
        .on("end", () => d3.select(el).attr("stroke-dasharray", null).attr("stroke-dashoffset", null));
    });
  }
})();
