/* The mountain explorer: one WebGL stage that rebuilds real terrain per resort, plus the detail tabs. */
SKI.initMountains = function (data, terrain) {
  "use strict";
  const S = SKI, $ = S.$, esc = S.esc;
  const stage = $("#stage"), canvas = $("#terrain"), labelHost = $("#labels");
  const TABS = [["verdict", "The verdict"], ["stay", "Where to stay"], ["school", "Kids' ski school"], ["travel", "Getting there"], ["days", "Day by day"], ["said", "Reviews and catches"]];
  const KIND = { centre: ["--ink", "village centre"], stay: ["--accent", "stay"], school: ["--g", "ski school"], beginner: ["--g", "nursery slope"], lift: ["--b", "lift"], food: ["--agp", "food"] };
  const PRIORITY = ["centre", "stay", "school", "beginner", "lift", "food"];
  const SIZE = 100, EX = 1.5;
  let cur = data.resorts[0], tab = "verdict", hot = null, gl = null;

  /* ---------- rail, title, ticket, tabs ---------- */
  $("#rail").innerHTML = data.resorts.map(r => `<button type="button" data-id="${esc(r.id)}" aria-pressed="false"><b>${r.rank}. ${esc(r.name)}</b><span>${esc(r.country)} · ${r.scores.overall}</span></button>`).join("");
  $("#rail").addEventListener("click", e => { const b = e.target.closest("button"); if (b) S.showResort(b.dataset.id); });
  $("#tabs").innerHTML = TABS.map(t => `<button type="button" role="tab" data-tab="${t[0]}" aria-selected="false">${t[1]}</button>`).join("");
  $("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { tab = b.dataset.tab; pane(); } });

  S.showResort = function (id) {
    const r = data.resorts.find(x => x.id === id); if (!r) return;
    cur = r; hot = null;
    $("#rail").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.id === id));
    $("#mrk").textContent = r.rank; $("#mname").textContent = r.name; $("#marea").textContent = `${r.country} · ${r.area || ""}`; $("#mwhen").textContent = r.dates;
    const t = terrain[r.id];
    $("#msrc").textContent = t ? `Real terrain, ${(t.size_m / 1000).toFixed(1)} km across, ${t.min.toLocaleString("en-GB")} to ${t.max.toLocaleString("en-GB")} m. Heights stretched 1.5 times.` : "";
    $("#ticket").innerHTML = [
      ["Per adult", r.cost.adult_text, "whole stay, plus flights"], ["Per child", r.cost.child_text, "with lessons, plus flights"], ["Flights, for 7", r.flights_total, "base fares, plus Basti from London"],
      ["Transfer", r.gateway.transfer_text, "from " + r.gateway.city], ["Kids' school", r.scores.kids_school + "/10", r.school.short], ["For the dads", r.scores.strong_skiers + "/10", r.stats.area_text], ["My verdict", r.scores.overall, "out of 10"]
    ].map(([l, v, n], i) => `<div><span class="cardh">${l}</span><span class="v${i === 6 ? " glow" : ""}">${esc(v)}</span><span class="n">${esc(n)}</span></div>`).join("");
    $("#pins").innerHTML = r.places.map((p, i) => `<button type="button" data-i="${i}"><span class="dot" style="background:var(${(KIND[p.kind] || KIND.centre)[0]})"></span>${esc(p.name)}</button>`).join("");
    pane();
    if (gl) gl.load(r);
  };
  const setHot = i => { hot = i; $("#pins").querySelectorAll("button").forEach(b => b.classList.toggle("hot", +b.dataset.i === i)); if (gl) gl.poke(); };
  $("#pins").addEventListener("pointerover", e => { const b = e.target.closest("button"); if (b) setHot(+b.dataset.i); });
  $("#pins").addEventListener("focusin", e => { const b = e.target.closest("button"); if (b) setHot(+b.dataset.i); });
  $("#pins").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { setHot(+b.dataset.i); if (gl) gl.zoom(); } });

  const quote = q => `<div class="quote">“${esc(q.text)}”<cite>${q.url ? `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.source)}</a>` : esc(q.source)}</cite></div>`;
  function pane() {
    const r = cur; let h = "";
    $("#tabs").querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
    if (tab === "verdict") {
      h = `<p class="whyday"><b>${esc(r.dates)}</b>${esc(r.dates_why || "")}</p><p class="verdict">${esc(r.verdict)}</p>
      <div class="cols" style="margin-top:20px">
        <div class="card"><h4 class="cardh">Scorecard</h4>
          ${S.SCORE_KEYS.map(k => `<div class="srow"><span>${k[1]}</span><span class="tr"><i style="width:${r.scores[k[0]] * 10}%"></i></span><span>${r.scores[k[0]]}</span></div>`).join("")}
          ${r.score_notes ? `<ul class="plain note">${r.score_notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}</div>
        <div class="card"><h4 class="cardh">The mountain</h4>
          <div class="stats">${r.stats.items.map(s => `<div><div class="v">${esc(s.v)}</div><div class="n">${esc(s.n)}</div></div>`).join("")}</div>
          ${r.stats.split ? `<div><div class="split">${["green", "blue", "red", "black"].map((c, i) => `<i style="width:${r.stats.split[c] || 0}%;background:var(--${"gbrk"[i]})"></i>`).join("")}</div><p class="note" style="margin-top:6px">Pistes by colour: ${["green", "blue", "red", "black"].filter(c => r.stats.split[c]).map(c => `${c} ${r.stats.split[c]}%`).join(" · ")}</p></div>` : ""}
          ${r.stats.snow ? `<p class="note"><b>Snow.</b> ${esc(r.stats.snow)}</p>` : ""}${r.stats.crowds ? `<p class="note"><b>Crowds.</b> ${esc(r.stats.crowds)}</p>` : ""}${r.lift_pass ? `<p class="note"><b>Lift pass.</b> ${esc(r.lift_pass)}</p>` : ""}</div>
      </div>`;
    } else if (tab === "stay") {
      h = `<div class="cols">${r.stays.map(s => `<div class="card stay"><span class="tier">${esc(s.tier)} · ${esc(s.type)}</span>
        <h3>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</h3>
        <dl><dt>Price</dt><dd>${esc(s.price)}</dd><dt>Our dates</dt><dd>${esc(s.availability)}</dd><dt>To the lift</dt><dd>${esc(s.ski_in)}</dd><dt>Has</dt><dd>${esc(s.facilities)}</dd>${s.rating ? `<dt>Rated</dt><dd>${esc(s.rating)}</dd>` : ""}</dl>
        ${s.quote ? quote(s.quote) : ""}${s.lat != null ? `<a class="note" href="${S.gmaps(s.lat, s.lng, s.name)}" target="_blank" rel="noopener">Open in Google Maps</a>` : ""}</div>`).join("")}</div>
        <div class="card plan2d" style="margin-top:16px"><h4 class="cardh">Village plan, to scale</h4><div id="plan2d"></div>
        <p class="note"><span class="dot" style="background:var(--accent)"></span> stay &nbsp; <span class="dot" style="background:var(--g)"></span> ski school or nursery slope &nbsp; <span class="dot" style="background:var(--b)"></span> lift</p></div>`;
    } else if (tab === "school") {
      const s = r.school;
      h = `<div class="cols"><div class="card"><h3>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</h3><p>${esc(s.why)}</p>
        <p class="note"><b>Format.</b> ${esc(s.format)}</p><p class="note"><b>Price.</b> ${esc(s.price)}</p>${s.rating ? `<p class="note"><b>Rated.</b> ${esc(s.rating)}</p>` : ""}${(s.quotes || []).map(quote).join("")}</div>
        ${r.kids_fun && r.kids_fun.length ? `<div class="card"><h4 class="cardh">Off the slopes, for 8-year-olds</h4><ul class="plain">${r.kids_fun.map(d => `<li>${esc(d)}</li>`).join("")}</ul></div>` : ""}</div>`;
    } else if (tab === "travel") {
      const f = r.flights, rows = list => (list || []).map(x => `<div class="row"><b>${esc(x.date)}</b><span>${esc(x.text)}</span></div>`).join("");
      h = `<div class="cols"><div class="card"><h4 class="cardh"><span class="dot" style="background:var(--agp)"></span> From Málaga</h4><div class="bp">${rows(f.malaga)}</div></div>
        <div class="card"><h4 class="cardh"><span class="dot" style="background:var(--lon)"></span> From London</h4><div class="bp">${rows(f.london)}</div></div>
        <div class="card"><h4 class="cardh">${esc(r.gateway.city)} airport to the resort</h4><p><b>${esc(r.gateway.transfer_text)}</b></p><p>${esc(r.gateway.transfer_detail || "")}</p>${f.note ? `<p class="note">${esc(f.note)}</p>` : ""}</div></div>`;
    } else if (tab === "days") {
      h = `<div class="card" style="max-width:860px"><div class="plan">${(r.day_plan || []).map(d => `<div><b>${esc(d.day)}</b><span>${esc(d.plan)}</span></div>`).join("")}</div></div>`;
    } else {
      h = `<div class="cols"><div class="card"><h4 class="cardh">What people say</h4>${r.reviews.map(quote).join("")}</div>
        <div class="card"><h4 class="cardh">The catches</h4><ul class="plain">${r.downsides.map(d => `<li>${esc(d)}</li>`).join("")}</ul>${r.unverified ? `<p class="flag">Not yet confirmed: ${esc(r.unverified)}</p>` : ""}</div>
        <div class="card"><h4 class="cardh">Every place on Google Maps</h4><div class="places">${r.places.map(p => `<a href="${S.gmaps(p.lat, p.lng, p.name)}" target="_blank" rel="noopener">${esc(p.name)}</a>`).join("")}</div></div></div>`;
    }
    $("#pane").innerHTML = h;
    if (tab === "stay") { const v = plan2d(r); if (v) $("#plan2d").appendChild(v); }
  }

  /* flat, to-scale plan with collision-free labels */
  function plan2d(r) {
    const pts = r.places.filter(p => p.lat != null && p.lng != null); if (pts.length < 2) return null;
    const W = 760, H = 420;
    const proj = d3.geoMercator().fitExtent([[90, 44], [W - 90, H - 50]], { type: "MultiPoint", coordinates: pts.map(p => [p.lng, p.lat]) });
    const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", `Plan of ${r.name}: stays, ski school and lifts`);
    svg.append("rect").attr("width", W).attr("height", H).style("fill", "var(--panel2)");
    const mPer100 = d3.geoDistance(proj.invert([0, H]), proj.invert([100, H])) * 6371000;
    const nice = [50, 100, 200, 250, 500, 1000, 2000, 5000].find(v => v / mPer100 * 100 > 70) || 5000, px = nice / mPer100 * 100;
    const xy = pts.map(p => proj([p.lng, p.lat])), boxes = [];
    const hits = b => b.x0 < 4 || b.x1 > W - 4 || b.y0 < 4 || b.y1 > H - 30 || boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) || xy.some(([dx, dy]) => dx > b.x0 - 5 && dx < b.x1 + 5 && dy > b.y0 - 5 && dy < b.y1 + 5);
    const dots = svg.append("g"), labs = svg.append("g");
    pts.map((p, i) => i).sort((i, j) => PRIORITY.indexOf(pts[i].kind) - PRIORITY.indexOf(pts[j].kind)).forEach(i => {
      const p = pts[i], [x, y] = xy[i], w = p.name.length * 7.5 + 6, h = 15;
      dots.append("circle").attr("cx", x).attr("cy", y).attr("r", p.kind === "stay" ? 6.5 : 5).style("fill", `var(${(KIND[p.kind] || KIND.centre)[0]})`).style("stroke", "var(--panel2)").style("stroke-width", 2);
      let best = null;
      for (const dist of [0, 18, 36, 54, 72, 90]) {
        for (const [sx, sy] of [[1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]) {
          if (sx === 0 && dist === 0) continue;
          const lx = sx === 0 ? x - w / 2 : sx > 0 ? x + 9 + dist * 0.6 : x - 9 - dist * 0.6 - w, ly = sy === 0 ? y - h / 2 : sy < 0 ? y - 12 - h - dist : y + 12 + dist;
          const b = { x0: lx, x1: lx + w, y0: ly, y1: ly + h }; if (!hits(b)) { best = b; break; }
        }
        if (best) break;
      }
      if (!best) best = { x0: x + 9, x1: x + 9 + w, y0: y - h / 2, y1: y + h / 2 };
      boxes.push(best);
      const cy = (best.y0 + best.y1) / 2, ex = best.x0 > x ? best.x0 - 2 : best.x1 < x ? best.x1 + 2 : x;
      if (Math.hypot(ex - x, cy - y) > 16) labs.append("line").attr("x1", x).attr("y1", y).attr("x2", ex).attr("y2", cy).style("stroke", "var(--muted)").style("stroke-width", 1);
      labs.append("g").attr("class", "pin").append("text").attr("x", best.x0 + 3).attr("y", best.y1 - 3).text(p.name);
    });
    const sb = svg.append("g").attr("transform", `translate(18,${H - 16})`);
    sb.append("line").attr("x2", px).style("stroke", "var(--ink)").style("stroke-width", 2);
    sb.append("text").attr("y", -6).style("font-family", "var(--mono)").style("font-size", "11px").style("fill", "var(--ink)").text(nice >= 1000 ? nice / 1000 + " km" : nice + " m");
    return svg.node();
  }

  /* ---------- WebGL terrain ---------- */
  function makeGL() {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 1, 1500), group = new THREE.Group(); scene.add(group);
    const probe = document.createElement("canvas").getContext("2d"); probe.canvas.width = probe.canvas.height = 1;
    const rgba = tok => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = S.css(tok); probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    let W = 1, H = 1, on = false, raf = 0, spin = !S.reduced, last = 0, pins = [], T = null, hgt = null;
    const orbit = { th: 0.6, ph: 0.5, rho: 175, target: new THREE.Vector3() }, fly = { t0: 0, dur: 0 };
    const village = new THREE.Vector3(), whole = new THREE.Vector3(); let zoomed = false;
    const goal = () => ({ rho: zoomed ? 50 : 175, t: zoomed ? village : whole });
    let dragging = false, start = null;

    const sample = (u, v) => { const n = T.n, x = Math.max(0, Math.min(n - 1.001, u * (n - 1))), y = Math.max(0, Math.min(n - 1.001, v * (n - 1))), i = x | 0, j = y | 0, fx = x - i, fy = y - j, a = hgt[j * n + i], b = hgt[j * n + i + 1], c = hgt[(j + 1) * n + i], d = hgt[(j + 1) * n + i + 1]; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; };
    const toY = h => (h - T.min) * (SIZE / T.size_m) * EX;
    const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
    const uv = (lat, lng) => [(lng - T.west) / (T.east - T.west), (merc(T.north) - merc(lat)) / (merc(T.north) - merc(T.south))];

    function texture() {
      const TS = 768, cv = document.createElement("canvas"); cv.width = cv.height = TS;
      const cx = cv.getContext("2d"), img = cx.createImageData(TS, TS), px = img.data, n = T.n, cell = T.size_m / (n - 1);
      const hi = rgba("--snow-hi"), lo = rgba("--snow-lo"), fo = rgba("--forest"), ro = rgba("--rock"), co = rgba("--contour"), g1 = rgba("--glow1"), g2 = rgba("--glow2"), night = +S.css("--star-a") || 0;
      const L = [-0.52, 0.72, -0.46], G = [-0.85, 0.3, 0.2], prev = new Float32Array(TS); let left = 0;
      const span = Math.max(1, T.max - T.min), step = (n - 1) / (TS - 1), sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let y = 0; y < TS; y++) {
        const v = y / (TS - 1);
        for (let x = 0; x < TS; x++) {
          const u = x / (TS - 1), h = sample(u, v), e = 1.2 / (n - 1);
          const gx = (sample(u + e, v) - sample(u - e, v)) / (2.4 * cell), gz = (sample(u, v + e) - sample(u, v - e)) / (2.4 * cell);
          let nx = -gx * EX, ny = 1, nz = -gz * EX; const il = 1 / Math.hypot(nx, ny, nz); nx *= il; ny *= il; nz *= il;
          const shade = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), slope = Math.atan(Math.hypot(gx, gz)) * 57.3, k = Math.min(1, 0.12 + shade * 1.05);
          let r = lo[0] + (hi[0] - lo[0]) * k, g = lo[1] + (hi[1] - lo[1]) * k, b = lo[2] + (hi[2] - lo[2]) * k;
          const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, rnd = hash - Math.floor(hash);
          const f = sm(2020, 1700, h) * sm(6, 16, slope) * (0.72 + 0.2 * rnd), fs = 0.55 + 0.7 * shade;
          r += (fo[0] * fs - r) * f; g += (fo[1] * fs - g) * f; b += (fo[2] * fs - b) * f;
          const rk = sm(38, 54, slope) * 0.85, rs = 0.5 + 0.75 * shade;
          r += (ro[0] * rs - r) * rk; g += (ro[1] * rs - g) * rk; b += (ro[2] * rs - b) * rk;
          const gl = sm(0.5, 1, (h - T.min) / span) * Math.max(0, nx * G[0] + ny * G[1] + nz * G[2]) * (0.25 + 0.75 * night), gm = sm(0.6, 1, (h - T.min) / span);
          r += ((g1[0] + (g2[0] - g1[0]) * gm) - r) * gl; g += ((g1[1] + (g2[1] - g1[1]) * gm) - g) * gl; b += ((g1[2] + (g2[2] - g1[2]) * gm) - b) * gl;
          const up = y ? prev[x] : h, lf = x ? left : h;
          let ca = 0; if (Math.floor(h / 500) !== Math.floor(up / 500) || Math.floor(h / 500) !== Math.floor(lf / 500)) ca = Math.min(1, co[3] * 2.4); else if (Math.floor(h / 100) !== Math.floor(up / 100) || Math.floor(h / 100) !== Math.floor(lf / 100)) ca = co[3];
          r += (co[0] - r) * ca; g += (co[1] - g) * ca; b += (co[2] - b) * ca;
          const o = (y * TS + x) * 4; px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255; prev[x] = h; left = h;
        }
      }
      cx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(cv); tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); return tex;
    }

    function clear() { while (group.children.length) { const m = group.children.pop(); if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } } labelHost.innerHTML = ""; pins = []; }

    function build(r, keepView) {
      T = terrain[r.id]; if (!T) return; village.set(0, 0, 0);
      const bin = atob(T.b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      hgt = new Uint16Array(buf.buffer); clear();
      const n = T.n, pos = new Float32Array(n * n * 3), uvs = new Float32Array(n * n * 2), idx = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i; pos[o * 3] = (i / (n - 1) - 0.5) * SIZE; pos[o * 3 + 1] = toY(hgt[o]); pos[o * 3 + 2] = (j / (n - 1) - 0.5) * SIZE; uvs[o * 2] = i / (n - 1); uvs[o * 2 + 1] = 1 - j / (n - 1); }
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2)); geo.setIndex(idx);
      group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture() })));
      /* side walls, so it reads as a cut block of mountain */
      const base = -7, wp = [], wc = [], wi = [], blk = rgba("--block"), top = [blk[0] / 255, blk[1] / 255, blk[2] / 255], bot = top.map(x => x * 0.55);
      const edge = (get) => { const s = wp.length / 3; for (let k = 0; k < n; k++) { const [x, y, z] = get(k); wp.push(x, y, z, x, base, z); wc.push(...top, ...bot); if (k < n - 1) { const a = s + k * 2; wi.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } };
      const at = (i, j) => { const o = j * n + i; return [pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]]; };
      edge(k => at(k, 0)); edge(k => at(k, n - 1)); edge(k => at(0, k)); edge(k => at(n - 1, k));
      const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute("color", new THREE.Float32BufferAttribute(wc, 3)); wg.setIndex(wi);
      group.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
      /* pins */
      const lp = [], ink = rgba("--hero-ink");
      r.places.forEach((p, i) => {
        if (p.lat == null) return; const [u, v] = uv(p.lat, p.lng); if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return;
        const x = (u - 0.5) * SIZE, z = (v - 0.5) * SIZE, y = toY(sample(u, v)), topY = y + 5 + (i % 4) * 2.4, kind = KIND[p.kind] || KIND.centre, col = rgba(kind[0]);
        lp.push(x, y, z, x, topY, z);
        const dc = document.createElement("canvas"); dc.width = dc.height = 64; const d = dc.getContext("2d");
        d.fillStyle = `rgb(${ink[0]},${ink[1]},${ink[2]})`; d.beginPath(); d.arc(32, 32, 30, 0, 6.3); d.fill(); d.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; d.beginPath(); d.arc(32, 32, 23, 0, 6.3); d.fill();
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(dc), sizeAttenuation: false, depthTest: false })); sp.position.set(x, topY, z); sp.renderOrder = 5; group.add(sp);
        const el = document.createElement("div"); el.className = "pinlab"; el.textContent = p.name; labelHost.appendChild(el);
        pins.push({ i, p, sp, el, pos: new THREE.Vector3(x, topY, z), pr: PRIORITY.indexOf(p.kind) });
        if (p.kind === "centre") village.set(x, y + 3, z);
      });
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
      group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(ink[0] / 255, ink[1] / 255, ink[2] / 255) })));
      whole.set(0, toY(T.max) * 0.3, 0); if (!village.lengthSq()) village.copy(whole);
      if (!keepView) { setZoom(false); orbit.rho = 175; orbit.target.copy(whole); fly.t0 = performance.now(); fly.dur = S.reduced ? 0 : 1900; }
    }

    const tmp = new THREE.Vector3();
    function setZoom(z) { zoomed = z; const b = $("#mzoom"); if (b) { b.textContent = z ? "Whole mountain" : "Fly to the village"; b.setAttribute("aria-pressed", z); } }
    function render(t) {
      const dt = Math.min(0.05, (t - last) / 1000) || 0; last = t;
      if (spin && !dragging) orbit.th += dt * 0.09;
      const g = goal(), k = S.reduced ? 1 : 1 - Math.exp(-dt * 3.2); orbit.rho += (g.rho - orbit.rho) * k; orbit.target.lerp(g.t, k);
      const settling = Math.abs(g.rho - orbit.rho) > 0.3;
      const u = fly.dur ? Math.min(1, (t - fly.t0) / fly.dur) : 1, e = 1 - Math.pow(1 - u, 3);
      const rho = orbit.rho * Math.max(1, 1.3 / (W / H)) * (1 + (1 - e) * 1.1), ph = orbit.ph + (1 - e) * 0.55, th = orbit.th - (1 - e) * 1.2;
      cam.position.set(orbit.target.x + rho * Math.cos(ph) * Math.sin(th), orbit.target.y + rho * Math.sin(ph), orbit.target.z + rho * Math.cos(ph) * Math.cos(th));
      cam.lookAt(orbit.target); renderer.render(scene, cam);
      $("#mnorth").style.transform = `rotate(${th * 57.2958}deg)`;
      const placed = [];
      pins.slice().sort((a, b) => (b.i === hot) - (a.i === hot) || a.pr - b.pr).forEach(pn => {
        tmp.copy(pn.pos).project(cam); const x = (tmp.x * 0.5 + 0.5) * W, y = (-tmp.y * 0.5 + 0.5) * H, isHot = pn.i === hot;
        const s = (isHot ? 0.026 : 0.017) * (zoomed ? 1.25 : 1); pn.sp.scale.set(s, s, 1);
        const w = pn.p.name.length * 6.8 + 16, b = [x - w / 2, y - 30, x + w / 2, y - 8];
        const clash = !isHot && placed.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
        const show = tmp.z < 1 && !clash && x > 40 && x < W - 40 && y > 40 && y < H - 30 && u > 0.75;
        pn.el.hidden = !show; pn.el.classList.toggle("hot", isHot);
        if (show) { placed.push(b); pn.el.style.transform = `translate(${x.toFixed(1)}px, ${(y - 9).toFixed(1)}px) translate(-50%, -100%)`; }
      });
      if (on && (spin || u < 1 || dragging || settling)) raf = requestAnimationFrame(render);
    }
    const kick = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); };
    function size() { const r = stage.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }

    canvas.addEventListener("pointerdown", e => { dragging = true; start = { x: e.clientX, y: e.clientY, th: orbit.th, ph: orbit.ph }; try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } kick(); });
    canvas.addEventListener("pointermove", e => { if (!dragging) return; orbit.th = start.th - (e.clientX - start.x) * 0.006; orbit.ph = Math.max(0.2, Math.min(1.25, start.ph + (e.clientY - start.y) * 0.004)); });
    const end = () => { dragging = false; kick(); };
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
    $("#mspin").addEventListener("click", () => { spin = !spin; $("#mspin").textContent = spin ? "Pause spin" : "Spin"; $("#mspin").setAttribute("aria-pressed", spin); kick(); });
    $("#mzoom").addEventListener("click", () => { setZoom(!zoomed); kick(); });
    if (!spin) { $("#mspin").textContent = "Spin"; $("#mspin").setAttribute("aria-pressed", false); }
    new ResizeObserver(() => { size(); kick(); }).observe(stage);
    S.onTheme(() => { build(cur, true); kick(); });
    S.watch(stage, v => { on = v; if (v) kick(); });
    size();
    return { load: r => { build(r, false); kick(); }, poke: kick, zoom: () => { setZoom(true); kick(); } };
  }

  try { if (window.THREE) gl = makeGL(); } catch (e) { console.error("WebGL unavailable", e); gl = null; }
  if (!gl) { canvas.hidden = true; $("#mspin").hidden = true; $("#mzoom").hidden = true; $("#msrc").textContent = "The 3D model needs WebGL, which this browser has switched off. Everything else on the page still works."; }
  S.showResort(cur.id);
};
