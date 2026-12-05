/* The flight globe: an orthographic canvas globe with lifted great-circle arcs and moving planes. */
SKI.initGlobe = function (world, europe, flights, data) {
  "use strict";
  const S = SKI, $ = S.$, esc = S.esc;
  const box = $("#globebox"), c = $("#globe"), ctx = c.getContext("2d"), tip = $("#gtip"), info = $("#ginfo");
  const land = document.createElement("canvas"), lctx = land.getContext("2d");
  const proj = d3.geoOrthographic().clipAngle(90).precision(0.5);
  const graticule = d3.geoGraticule10();
  const RAD = Math.PI / 180, CENTRE = [8, 45.5];
  let W = 0, H = 0, dpr = 1, R0 = 100, rEur = 300, pal = {};
  let view = { l: -CENTRE[0], p: -CENTRE[1], r: 300 }, drawT = 1, mode = "both", sel = null, hover = null;
  let on = false, raf = 0, tween = null, landKey = "", played = false, wide = false, hits = [];
  const word = { yes: "Direct", partial: "With a catch", pricey: "Pricey", no: "No flight" };
  const byO = Object.fromEntries(flights.origins.map(o => [o.id, o]));
  const resortAt = data.resorts.map(r => { const p = r.places.find(x => x.kind === "centre") || r.places[0]; return { r, lng: p.lng, lat: p.lat }; });

  /* arcs, sampled once: [lng, lat, lift] */
  const arcs = [];
  flights.gateways.forEach((g, gi) => [["AGP", "agp"], ["LON", "lon"]].forEach(([oid, cls]) => {
    const st = g[cls]; if (st === "no") return;
    const o = byO[oid], it = d3.geoInterpolate([o.lng, o.lat], [g.lng, g.lat]), dist = d3.geoDistance([o.lng, o.lat], [g.lng, g.lat]);
    const h = Math.min(0.15, dist * 0.42), N = 48;
    arcs.push({ g, cls, st, pts: d3.range(N + 1).map(i => { const t = i / N, p = it(t); return [p[0], p[1], 1 + h * Math.sin(Math.PI * t)]; }), phase: (gi * 0.37 + (cls === "agp" ? 0 : 0.5)) % 1, speed: 0.00005 / Math.max(0.12, dist) });
  }));

  const palette = () => { ["ocean0", "ocean1", "land", "land-line", "grat", "halo", "agp", "lon", "ink", "muted", "accent", "bg", "panel"].forEach(k => pal[k] = S.css("--" + k)); landKey = ""; };
  function size() {
    const r = box.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
    [c, land].forEach(cv => { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R0 = Math.min(W, H) * 0.44; rEur = Math.min(1.5 * W, 2.15 * H);
    if (!tween) view.r = wide ? R0 : rEur;
    landKey = "";
  }
  /* manual projection so arcs can float above the surface */
  let rot = d3.geoRotation([0, 0]);
  const P = (lng, lat, lift) => { const q = rot([lng, lat]), l = q[0] * RAD, p = q[1] * RAD, cp = Math.cos(p), k = view.r * (lift || 1); return [W / 2 + k * cp * Math.sin(l), H / 2 - k * Math.sin(p), cp * Math.cos(l)]; };

  function drawLand(moving) {
    const key = [view.l.toFixed(2), view.p.toFixed(2), view.r.toFixed(1), W, H, moving].join("|");
    if (key === landKey) return; landKey = key;
    lctx.clearRect(0, 0, W, H);
    proj.rotate([view.l, view.p]).scale(view.r).translate([W / 2, H / 2]);
    const path = d3.geoPath(proj, lctx);
    lctx.beginPath(); path(graticule); lctx.strokeStyle = pal.grat; lctx.lineWidth = 1; lctx.stroke();
    const detail = !moving && view.r > R0 * 1.6;
    lctx.beginPath(); path(world); lctx.fillStyle = pal.land; lctx.fill();
    if (!detail) { lctx.strokeStyle = pal["land-line"]; lctx.lineWidth = 0.5; lctx.stroke(); }
    else { lctx.beginPath(); path(europe); lctx.fillStyle = pal.land; lctx.fill(); lctx.strokeStyle = pal["land-line"]; lctx.lineWidth = 0.7; lctx.stroke(); }
  }

  function draw(t) {
    rot = d3.geoRotation([view.l, view.p]);
    const cx = W / 2, cy = H / 2, R = view.r, moving = !!tween || dragging;
    ctx.clearRect(0, 0, W, H);
    const halo = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.16); halo.addColorStop(0, pal.halo); halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R * 1.16, 0, 6.3); ctx.fill();
    const sea = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R); sea.addColorStop(0, pal.ocean0); sea.addColorStop(1, pal.ocean1);
    ctx.fillStyle = sea; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.3); ctx.fill();
    drawLand(moving); ctx.drawImage(land, 0, 0, W, H);

    /* arcs */
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    arcs.forEach(a => {
      if (mode !== "both" && a.cls !== mode) return;
      let alpha = 0.9;
      if (mode === "both" && a.cls === "lon" && a.g.agp === "no") alpha = 0.16;
      if (sel && a.g.iata !== sel.iata) alpha = Math.min(alpha, 0.1);
      const hot = sel && a.g.iata === sel.iata;
      const n = Math.max(1, Math.floor(a.pts.length * drawT)), pts = a.pts.slice(0, n).map(p => P(p[0], p[1], p[2]));
      ctx.globalAlpha = alpha; ctx.strokeStyle = pal[a.cls]; ctx.lineWidth = hot ? 3 : 1.5;
      ctx.setLineDash(a.st === "yes" ? [] : [1.5, 5]);
      ctx.beginPath(); let pen = false;
      pts.forEach(p => { if (p[2] > -0.05) { pen ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); pen = true; } else pen = false; });
      ctx.stroke(); ctx.setLineDash([]);
      if (!S.reduced && drawT >= 1 && alpha > 0.5) { // a plane on the route
        const u = (t * a.speed + a.phase) % 1, i = Math.min(pts.length - 1, Math.floor(u * (pts.length - 1)));
        for (let k = 5; k >= 0; k--) { const q = pts[Math.max(0, i - k)]; if (q[2] <= 0) continue; ctx.globalAlpha = alpha * (1 - k / 6); ctx.fillStyle = pal[a.cls]; ctx.beginPath(); ctx.arc(q[0], q[1], k === 0 ? 3 : 1.6, 0, 6.3); ctx.fill(); }
      }
    });
    ctx.globalAlpha = 1;

    /* gateways */
    hits = [];
    const zoomed = view.r > R0 * 1.6, boxes = [];
    ctx.font = "500 11px " + (S.css("--mono") || "monospace"); ctx.textBaseline = "middle";
    const place = (x, y, w) => { for (const [dx, dy] of [[9, 0], [-9 - w, 0], [-w / 2, -13], [-w / 2, 13], [9, -11], [9, 11], [-9 - w, -11], [-9 - w, 11]]) { const b = [x + dx, y + dy - 7, x + dx + w, y + dy + 7]; if (b[0] > 2 && b[2] < W - 2 && !boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) { boxes.push(b); return [x + dx, y + dy]; } } return null; };
    const gw = flights.gateways.map(g => ({ g, p: P(g.lng, g.lat) })).filter(o => o.p[2] > 0);
    gw.forEach(o => boxes.push([o.p[0] - 6, o.p[1] - 6, o.p[0] + 6, o.p[1] + 6]));
    gw.sort((a, b) => (a.g.agp === "no") - (b.g.agp === "no")).forEach(({ g, p }) => {
      const isSel = sel && sel.iata === g.iata, isHover = hover && hover.ref === g;
      const col = g.agp === "yes" ? pal.ink : g.agp === "no" ? pal.muted : pal.agp, r = (g.agp === "yes" ? 5 : 4) * (zoomed ? 1 : 0.6);
      if (isSel || isHover) { ctx.strokeStyle = pal.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0], p[1], r + 5, 0, 6.3); ctx.stroke(); }
      ctx.fillStyle = col; ctx.strokeStyle = pal.land; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 6.3); ctx.fill(); ctx.stroke();
      hits.push({ type: "gw", x: p[0], y: p[1], ref: g });
      if (zoomed && drawT > 0.6) { const w = ctx.measureText(g.iata).width + 2, at = place(p[0], p[1], w); if (at) { ctx.lineWidth = 3; ctx.strokeStyle = pal.land; ctx.fillStyle = g.agp === "no" ? pal.muted : pal.ink; ctx.strokeText(g.iata, at[0], at[1]); ctx.fillText(g.iata, at[0], at[1]); } }
    });
    /* the six resorts */
    if (zoomed && drawT >= 1) resortAt.forEach(o => {
      const p = P(o.lng, o.lat); if (p[2] <= 0) return;
      ctx.fillStyle = pal.accent; ctx.strokeStyle = pal.land; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p[0], p[1] - 8); ctx.lineTo(p[0] + 7, p[1] + 5); ctx.lineTo(p[0] - 7, p[1] + 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      hits.push({ type: "resort", x: p[0], y: p[1], ref: o.r });
    });
    /* home cities */
    ctx.font = "800 17px " + (S.css("--display") || "sans-serif");
    flights.origins.forEach(o => {
      const p = P(o.lng, o.lat); if (p[2] <= 0) return; const col = pal[o.id === "AGP" ? "agp" : "lon"];
      ctx.globalAlpha = 0.25; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], zoomed ? 15 : 8, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(p[0], p[1], zoomed ? 7 : 4, 0, 6.3); ctx.fill();
      if (zoomed) { const name = o.name.toUpperCase(), left = o.id !== "AGP"; ctx.textAlign = left ? "right" : "left"; ctx.lineWidth = 4; ctx.strokeStyle = pal.land; ctx.strokeText(name, p[0] + (left ? -13 : 13), p[1] + 1); ctx.fillText(name, p[0] + (left ? -13 : 13), p[1] + 1); ctx.textAlign = "left"; }
    });
  }

  function frame(t) {
    if (tween) {
      const u = Math.min(1, (t - tween.t0) / tween.dur), e = d3.easeCubicInOut(u);
      view.l = tween.a.l + (tween.b.l - tween.a.l) * e; view.p = tween.a.p + (tween.b.p - tween.a.p) * e; view.r = tween.a.r * Math.pow(tween.b.r / tween.a.r, e);
      if (tween.arcs) drawT = Math.max(0, Math.min(1, (u - 0.45) / 0.55));
      if (u >= 1) { tween = null; drawT = 1; }
    }
    draw(t);
    if (on && (!S.reduced || tween)) raf = requestAnimationFrame(frame);
  }
  const kick = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };
  const flyTo = (b, dur, arcsToo) => { tween = { a: { l: view.l, p: view.p, r: view.r }, b, dur, t0: performance.now(), arcs: arcsToo }; kick(); };
  const home = () => ({ l: -CENTRE[0], p: -CENTRE[1], r: rEur });
  function intro() { wide = false; $("#gview").textContent = "Whole globe"; view = { l: 38, p: -18, r: R0 }; drawT = 0; flyTo(home(), 2800, true); }

  /* ---------- side panel ---------- */
  function panel() {
    const reach = flights.gateways.filter(g => g.agp !== "no");
    const clean = flights.gateways.filter(g => g.agp === "yes" && g.lon === "yes").length;
    const quick = `<div><div class="city" style="margin-bottom:8px">Airports Málaga can reach</div><div class="gquick">${reach.map(g => `<button type="button" data-g="${esc(g.iata)}" aria-pressed="${!!sel && sel.iata === g.iata}">${esc(g.iata)}</button>`).join("")}</div></div>`;
    if (!sel) { info.innerHTML = `<div class="city">26 airports checked</div><p style="margin:0;font-size:17px"><b>${reach.length}</b> have a direct Málaga flight on these dates, and <b>${clean}</b> of those work cleanly for both cities.</p>${quick}`; return; }
    const g = sel, uses = data.resorts.filter(r => r.gateway.iata === g.iata);
    info.innerHTML = `<div><div class="iata">${esc(g.iata)}</div><div class="city">${esc(g.city)}</div></div>
      <div class="leg"><span class="dot" style="background:var(--agp)"></span><div><span class="status ${g.agp}">${word[g.agp]}</span> from Málaga<small>${esc(g.agpText)}</small></div></div>
      <div class="leg"><span class="dot" style="background:var(--lon)"></span><div><span class="status ${g.lon}">${word[g.lon]}</span> from London<small>${esc(g.lonText)}</small></div></div>
      <dl>${g.combo && g.combo !== "–" ? `<dt>Best days</dt><dd>${esc(g.combo)}</dd>` : ""}${g.total && g.total !== "–" ? `<dt>For 7</dt><dd class="mono">${esc(g.total)}</dd>` : ""}<dt>Verdict</dt><dd>${esc(g.verdict)}</dd>${g.serves ? `<dt>For</dt><dd>${esc(g.serves)}</dd>` : ""}</dl>
      ${uses.map(r => `<button type="button" class="pill" data-r="${esc(r.id)}" style="justify-self:start">See ${esc(r.name)} (#${r.rank})</button>`).join("")}
      ${quick}`;
  }
  const select = g => { sel = g; panel(); kick(); };
  info.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.r) S.openResort(b.dataset.r, true);
    else if (b.dataset.g) { const g = flights.gateways.find(x => x.iata === b.dataset.g); select(sel && sel.iata === g.iata ? null : g); }
  });

  /* ---------- pointer ---------- */
  let dragging = false, moved = false, start = null;
  const local = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const hit = (x, y) => { let best = null, bd = 18; hits.forEach(h => { const d = Math.hypot(h.x - x, h.y - y) - (h.type === "resort" ? 3 : 0); if (d < bd) { bd = d; best = h; } }); return best; };
  c.addEventListener("pointerdown", e => { dragging = true; moved = false; const [x, y] = local(e); start = { x, y, l: view.l, p: view.p }; tween = null; drawT = 1; try { c.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } });
  c.addEventListener("pointermove", e => {
    const [x, y] = local(e);
    if (dragging) {
      const dx = x - start.x, dy = y - start.y; if (Math.hypot(dx, dy) > 4) moved = true;
      if (moved) { view.l = start.l + dx / view.r / RAD; view.p = Math.max(-80, Math.min(20, start.p - dy / view.r / RAD)); tip.style.opacity = 0; kick(); }
      return;
    }
    const h = hit(x, y); if (h !== hover && !(h && hover && h.ref === hover.ref)) { hover = h; kick(); }
    if (h) { tip.textContent = h.type === "gw" ? `${h.ref.city} · ${h.ref.agp === "no" ? "no Málaga flight" : word[h.ref.agp].toLowerCase() + " from Málaga"}` : `#${h.ref.rank} ${h.ref.name}`; tip.style.left = Math.max(70, Math.min(W - 70, h.x)) + "px"; tip.style.top = Math.max(34, h.y) + "px"; tip.style.opacity = 1; c.style.cursor = "pointer"; }
    else { tip.style.opacity = 0; c.style.cursor = ""; }
  });
  const up = e => { if (!dragging) return; dragging = false; landKey = ""; if (!moved) { const [x, y] = local(e), h = hit(x, y); if (h && h.type === "resort") S.openResort(h.ref.id, true); else select(h ? (sel && sel.iata === h.ref.iata ? null : h.ref) : null); } kick(); };
  c.addEventListener("pointerup", up); c.addEventListener("pointercancel", () => { dragging = false; landKey = ""; kick(); });
  c.addEventListener("pointerleave", () => { hover = null; tip.style.opacity = 0; });

  box.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => { mode = b.dataset.mode; box.querySelectorAll("[data-mode]").forEach(x => x.setAttribute("aria-pressed", x === b)); kick(); }));
  $("#gview").addEventListener("click", () => { wide = !wide; $("#gview").textContent = wide ? "Zoom to the Alps" : "Whole globe"; flyTo(wide ? { l: -CENTRE[0], p: -38, r: R0 } : home(), 1400, false); });
  $("#greplay").addEventListener("click", intro);

  new ResizeObserver(() => { size(); kick(); }).observe(box);
  S.onTheme(() => { palette(); kick(); });
  palette(); size();
  sel = flights.gateways.find(g => g.iata === data.resorts[0].gateway.iata) || null;
  panel(); draw(0);
  S.watch(box, v => { on = v; if (v && !played && !S.reduced) { played = true; intro(); } else kick(); });
};
