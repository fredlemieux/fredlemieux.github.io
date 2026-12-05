/* Shared helpers, the hero scene, and the data-driven sections that are plain DOM. */
window.SKI = (function () {
  "use strict";
  const S = {};
  const $ = (s, el) => (el || document).querySelector(s);
  S.$ = $;
  S.esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  S.css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  S.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  S.gmaps = (lat, lng, name) => (lat != null && lng != null) ? `https://maps.google.com/?q=${lat},${lng}` : `https://maps.google.com/?q=${encodeURIComponent(name)}`;
  S.SCORE_KEYS = [["travel", "Ease of travel", "Travel"], ["kids_school", "Kids' ski school", "Kids' school"], ["beginner", "Beginner slopes", "Beginner slopes"], ["strong_skiers", "Terrain for the dads", "For the dads"], ["snow", "Snow, late Jan", "Snow"], ["accommodation", "Ski-in stay + pool", "Stay + pool"], ["value", "Value", "Value"]];
  S.mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  const themeCbs = [];
  S.onTheme = cb => themeCbs.push(cb);
  const fireTheme = () => themeCbs.forEach(cb => { try { cb(); } catch (e) { /* keep the rest alive */ } });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", fireTheme);
  new MutationObserver(fireTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  /* run cb(true/false) as el enters or leaves the viewport */
  S.watch = (el, cb) => {
    if (!("IntersectionObserver" in window)) { cb(true); return; }
    new IntersectionObserver(es => es.forEach(e => cb(e.isIntersecting)), { rootMargin: "80px" }).observe(el);
  };

  /* Which resorts were checked for which travel days */
  S.DAYS = [
    { id: "any", label: "Show all seven", sub: "any days" },
    { id: "thu-mon", label: "Thu 28 Jan → Mon 1 Feb", sub: "4 nights", ok: { avoriaz: "Catered chalet", "les-gets": "Catered chalet", flaine: "One flat for 8, 1 km from the ski schools" } },
    { id: "fri-mon", label: "Fri 29 Jan → Mon 1 Feb", sub: "3 nights", ok: { sestriere: "", borovets: "", kitzbuhel: "", flaine: "One flat for 8, 1 km from the ski schools" } },
    { id: "fri-tue", label: "Fri 29 Jan → Tue 2 Feb", sub: "4 nights", ok: { flaine: "Two flats a minute from ski school", warth: "", avoriaz: "At Hôtel MiL8 instead of the chalet", kitzbuhel: "" } }
  ];
  const OFF_WHY = {
    avoriaz: "The chalet starts on a Thursday. The hotel option was checked for Fri to Tue.",
    "les-gets": "The catered chalet starts on a Thursday.",
    sestriere: "Málaga to Turin only flies Friday out, Monday back.",
    borovets: "Málaga to Sofia only flies Friday out, Monday back.",
    warth: "Flights run other days too, but this was priced for Fri to Tue.",
    kitzbuhel: "This was checked for a Friday start."
  };

  S.boot = function () {
    initHero();
    initProgress();
    Promise.all(["flights.json", "resorts.json", "world.json", "europe.json", "terrain.json"].map(f => fetch(f).then(r => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); })))
      .then(([flights, data, world, europe, terrain]) => {
        S.data = data; S.flights = flights;
        const safe = (name, fn) => { try { fn(); } catch (e) { console.error(name, e); } };
        safe("tally", () => initTally(data, flights));
        safe("podium", () => initPodium(data));
        safe("globe", () => S.initGlobe && S.initGlobe(world, europe, flights, data));
        safe("board", () => initBoard(flights));
        safe("decide", () => initDecide(data));
        safe("versus", () => initVersus(data));
        safe("mountains", () => S.initMountains && S.initMountains(data, terrain));
        safe("end", () => initEnd(data));
        safe("hash", () => { const go = () => { const id = location.hash.slice(1); if (id && data.resorts.some(r => r.id === id)) S.openResort(id, true); }; window.addEventListener("hashchange", go); go(); });
      })
      .catch(err => { $("#ginfo").innerHTML = `<p>The data didn't load (${S.esc(err.message)}). Reload the page to try again.</p>`; });
  };

  S.openResort = function (id, scroll) {
    if (S.showResort) S.showResort(id);
    if (scroll) $("#mountains").scrollIntoView({ behavior: S.reduced ? "auto" : "smooth", block: "start" });
  };

  function initProgress() {
    const bar = $("#prog");
    const upd = () => { const h = document.documentElement; const max = h.scrollHeight - h.clientHeight; bar.style.width = (max > 0 ? Math.min(1, h.scrollTop / max) * 100 : 0) + "%"; };
    window.addEventListener("scroll", upd, { passive: true }); upd();
  }

  /* ---------- hero: a drawn alpine scene (ridgelines, gondola, snow) ---------- */
  function initHero() {
    const c = $("#scene"), hero = c.parentElement, ctx = c.getContext("2d");
    let W = 0, H = 0, pal = {}, mx = 0, tmx = 0, on = false, raf = 0;
    const R = S.mulberry(11);
    const noise = seed => { const r = S.mulberry(seed), g = Array.from({ length: 64 }, () => r()); return x => { let v = 0, a = 1, f = 1, n = 0; for (let o = 0; o < 5; o++) { const xx = x * f, i = Math.floor(xx), fr = xx - i, s = fr * fr * (3 - 2 * fr); v += a * (g[i & 63] * (1 - s) + g[(i + 1) & 63] * s); n += a; a *= 0.5; f *= 2.03; } return v / n; }; };
    const stars = Array.from({ length: 150 }, () => ({ x: R(), y: R() * 0.6, r: R() * 1.1 + 0.3, p: R() * 6.28 }));
    const flakes = Array.from({ length: 140 }, () => ({ x: R(), y: R(), z: R() * 0.8 + 0.2, p: R() * 6.28 }));
    const layers = [0, 1, 2, 3, 4].map(i => ({ n: noise(23 + i * 7), base: 0.56 + i * 0.1, amp: 0.34 - i * 0.05, f: 1.5 + i * 0.6, ridged: i < 3, i }));
    const palette = () => { ["sky0", "sky1", "sky2", "orb", "flake", "ridge0", "ridge1", "ridge2", "ridge3", "ridge4", "cable", "glow1", "glow2", "bg"].forEach(k => pal[k] = S.css("--" + k)); pal.night = +S.css("--star-a") || 0; };
    const size = () => { const r = hero.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const ridgeY = (L, x) => { let v = L.n((x + mx * (L.i + 1) * 16) / Math.max(W, 700) * L.f + L.i * 3.1); if (L.ridged) v = Math.pow(1 - Math.abs(2 * v - 1), 1.2); return H * (L.base - L.amp * v); };
    const ridgePath = L => { ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W + 6; x += 6) ctx.lineTo(x, ridgeY(L, x)); ctx.lineTo(W, H); ctx.closePath(); };
    function draw(t) {
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.8);
      sky.addColorStop(0, pal.sky0); sky.addColorStop(0.55, pal.sky1); sky.addColorStop(1, pal.sky2);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      if (pal.night) { ctx.fillStyle = pal.orb; stars.forEach(s => { ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 0.0006 + s.p)); ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 6.3); ctx.fill(); }); ctx.globalAlpha = 1; }
      const ox = W * 0.82, oy = H * 0.2, og = ctx.createRadialGradient(ox, oy, 0, ox, oy, 150);
      og.addColorStop(0, pal.orb); og.addColorStop(0.16, pal.orb); og.addColorStop(0.17, "rgba(255,255,255,.22)"); og.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, 150, 0, 6.3); ctx.fill();
      layers.forEach(L => {
        if (L.i === 3) cable(t);
        ridgePath(L);
        const g = ctx.createLinearGradient(0, H * (L.base - L.amp), 0, H);
        g.addColorStop(0, pal["ridge" + L.i]); g.addColorStop(1, pal["ridge" + Math.min(4, L.i + 1)]);
        ctx.fillStyle = g; ctx.fill();
        if (L.i === 0) { // alpenglow on the highest tops
          ctx.save(); ridgePath(L); ctx.clip();
          const a = ctx.createLinearGradient(0, H * (L.base - L.amp), 0, H * (L.base - L.amp * 0.45));
          a.addColorStop(0, pal.glow2); a.addColorStop(0.5, pal.glow1); a.addColorStop(1, "rgba(255,150,80,0)");
          ctx.globalAlpha = 0.45 + 0.45 * pal.night; ctx.fillStyle = a; ctx.fillRect(0, 0, W, H); ctx.restore();
        }
      });
      const fade = ctx.createLinearGradient(0, H - 110, 0, H); fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, pal.bg);
      ctx.save(); ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = fade; ctx.fillRect(0, H - 110, W, 110); ctx.fillStyle = pal.bg; ctx.fillRect(0, H - 2, W, 2); ctx.restore();
      ctx.fillStyle = pal.flake;
      flakes.forEach(f => { const y = ((f.y + t * 0.00003 * (0.5 + f.z)) % 1) * H, x = ((f.x + Math.sin(t * 0.0004 + f.p) * 0.012 + mx * 0.02 * f.z) % 1 + 1) % 1 * W; ctx.globalAlpha = 0.25 + 0.6 * f.z; ctx.beginPath(); ctx.arc(x, y, 0.6 + f.z * 1.9, 0, 6.3); ctx.fill(); });
      ctx.globalAlpha = 1;
    }
    function cable(t) {
      const y = x => H * (0.86 - 0.34 * (x / W)) + 16 * Math.sin(Math.PI * x / W);
      ctx.strokeStyle = pal.cable; ctx.lineWidth = 1; ctx.globalAlpha = 0.7; ctx.beginPath();
      for (let x = 0; x <= W; x += 12) ctx.lineTo(x, y(x)); ctx.stroke(); ctx.globalAlpha = 1;
      for (let k = 0; k < 4; k++) {
        const x = ((t * 0.000012 + k / 4) % 1) * (W + 40) - 20, cy = y(x);
        ctx.strokeStyle = pal.cable; ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x, cy + 9); ctx.stroke();
        ctx.fillStyle = pal.glow1; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 7, cy + 9, 14, 11, 3) : ctx.rect(x - 7, cy + 9, 14, 11); ctx.fill();
        ctx.fillStyle = pal.sky2; ctx.fillRect(x - 5, cy + 11, 10, 4);
      }
    }
    const frame = t => { mx += (tmx - mx) * 0.05; draw(t); if (on && !S.reduced) raf = requestAnimationFrame(frame); };
    const kick = () => { cancelAnimationFrame(raf); if (S.reduced || !on) draw(40000); else raf = requestAnimationFrame(frame); };
    hero.addEventListener("pointermove", e => { tmx = e.clientX / Math.max(1, W) - 0.5; });
    new ResizeObserver(() => { size(); kick(); }).observe(hero);
    S.onTheme(() => { palette(); kick(); });
    palette(); size();
    S.watch(hero, v => { on = v; kick(); });
    draw(40000);
  }

  function initTally(data, flights) {
    const weighed = data.resorts.length + 16; // the seven, plus the 16 resorts named in "ruled out"
    $("#tally").innerHTML = [[flights.gateways.length, "airports checked"], [weighed, "resorts weighed"], [data.resorts.length, "made the cut"]].map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join("");
  }

  function initPodium(data) {
    $("#podium").innerHTML = data.resorts.slice(0, 3).map(r => `
      <a class="pass" href="#${S.esc(r.id)}">
        <span class="hole"></span>
        <span class="rk glow">${r.rank}</span>
        <span class="nm">${S.esc(r.name)}</span>
        <span class="meta">${S.esc(r.country)} · fly to ${S.esc(r.gateway.city)} · ${S.esc(r.gateway.transfer_text)} transfer</span>
        <span class="when">${S.esc(r.dates)}</span>
        <span>${S.esc(r.headline)}</span>
        <span class="foot"><span class="meta mono">${S.esc(r.cost.adult_text)} per adult<br>plus flights</span><b>${r.scores.overall}</b></span>
      </a>`).join("");
  }

  function initBoard(flights) {
    const word = { yes: "Direct", partial: "With a catch", pricey: "Pricey", no: "No flight" };
    const rows = flights.gateways.map(g => `
      <tr class="${g.agp === "no" ? "fail" : ""}">
        <td><span class="ia">${S.esc(g.iata)}</span><span class="sub">${S.esc(g.city)}</span></td>
        <td><span class="lamp ${g.agp}">${word[g.agp]}</span><span class="sub">${S.esc(g.agpText)}</span></td>
        <td><span class="lamp ${g.lon}">${word[g.lon]}</span><span class="sub">${S.esc(g.lonText)}</span></td>
        <td class="mono">${S.esc(g.combo)}</td>
        <td class="mono">${S.esc(g.total)}</td>
        <td>${S.esc(g.verdict)}${g.serves ? `<span class="sub">For ${S.esc(g.serves)}</span>` : ""}</td>
      </tr>`).join("");
    $("#matrix").innerHTML = `<thead><tr><th>Airport</th><th>From Málaga</th><th>From London</th><th>Best dates</th><th>Flights, for 7</th><th>Verdict</th></tr></thead><tbody>${rows}</tbody>`;
  }

  /* ---------- re-rank ---------- */
  function initDecide(data) {
    const st = { day: "any", w: Object.fromEntries(S.SCORE_KEYS.map(k => [k[0], 3])) };
    const PRESETS = [
      ["Balanced", {}],
      ["Kids first", { kids_school: 5, beginner: 5, accommodation: 4, travel: 3, strong_skiers: 1, snow: 2, value: 2 }],
      ["Dads first", { strong_skiers: 5, snow: 5, kids_school: 2, beginner: 1, accommodation: 2, travel: 2, value: 2 }],
      ["Easy trip", { travel: 5, accommodation: 4, kids_school: 3, beginner: 2, strong_skiers: 2, snow: 2, value: 2 }],
      ["Best value", { value: 5, travel: 3, kids_school: 2, beginner: 2, strong_skiers: 2, snow: 2, accommodation: 2 }]
    ];
    const words = ["Ignore", "A little", "Some", "Matters", "A lot", "Most"];
    $("#dayopt").innerHTML = S.DAYS.map(d => `<button type="button" data-day="${d.id}" aria-pressed="${d.id === st.day}">${d.label}<small>${d.sub}</small></button>`).join("");
    $("#presets").innerHTML = PRESETS.map((p, i) => `<button type="button" data-p="${i}">${p[0]}</button>`).join("");
    $("#sliders").innerHTML = S.SCORE_KEYS.map(k => `<div class="sl"><label for="w-${k[0]}">${k[1]}</label><output id="o-${k[0]}">${words[3]}</output><input type="range" id="w-${k[0]}" min="0" max="5" step="1" value="3"></div>`).join("");
    const host = $("#rank");
    const rows = {};
    data.resorts.forEach(r => {
      const b = document.createElement("button"); b.type = "button"; b.className = "rrow";
      b.addEventListener("click", () => S.openResort(r.id, true));
      rows[r.id] = b; host.appendChild(b);
    });
    function update(animate) {
      const tot = Object.values(st.w).reduce((a, b) => a + b, 0);
      const day = S.DAYS.find(d => d.id === st.day);
      const list = data.resorts.map(r => {
        const mine = tot ? S.SCORE_KEYS.reduce((a, k) => a + st.w[k[0]] * r.scores[k[0]], 0) / tot : r.scores.overall;
        const ok = !day.ok || (r.id in day.ok);
        return { r, mine, ok, how: day.ok && day.ok[r.id] };
      }).sort((a, b) => (b.ok - a.ok) || (b.mine - a.mine) || (a.r.rank - b.r.rank));
      const first = {}; if (animate && !S.reduced) list.forEach(x => first[x.r.id] = rows[x.r.id].getBoundingClientRect().top);
      list.forEach((x, i) => {
        const b = rows[x.r.id], r = x.r;
        b.className = "rrow" + (i === 0 && x.ok ? " first" : "") + (x.ok ? "" : " off");
        b.innerHTML = `<span class="pos">${x.ok ? i + 1 : "–"}</span>
          <span class="nm">${S.esc(r.name)} <small>${S.esc(r.dates)} · ${S.esc(r.cost.adult_text)} per adult</small></span>
          <span class="sc">${x.mine.toFixed(1)}<small>my verdict ${r.scores.overall}</small></span>
          <span class="track"><i style="width:${x.mine * 10}%"></i></span>
          <span class="why">${x.ok ? S.esc(x.how || r.headline) : S.esc(OFF_WHY[r.id])}</span>`;
        host.appendChild(b);
      });
      if (animate && !S.reduced) list.forEach(x => { const b = rows[x.r.id], dy = first[x.r.id] - b.getBoundingClientRect().top; if (dy && b.animate) b.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.2,.8,.2,1)" }); });
    }
    const setW = (k, v) => { st.w[k] = v; $("#w-" + k).value = v; $("#o-" + k).textContent = words[v]; };
    $("#dayopt").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; st.day = b.dataset.day; $("#dayopt").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); update(true); });
    $("#presets").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const p = PRESETS[+b.dataset.p][1]; S.SCORE_KEYS.forEach(k => setW(k[0], p[k[0]] != null ? p[k[0]] : 3)); update(true); });
    $("#sliders").addEventListener("input", e => { const k = e.target.id.slice(2); setW(k, +e.target.value); update(true); });
    update(false);
  }

  /* ---------- head to head ---------- */
  function initVersus(data) {
    const A = $("#va"), B = $("#vb");
    const opts = data.resorts.map(r => `<option value="${S.esc(r.id)}">${r.rank}. ${S.esc(r.name)}</option>`).join("");
    A.innerHTML = opts; B.innerHTML = opts; A.value = data.resorts[0].id; B.value = data.resorts[1].id;
    const W = 520, H = 380, cx = W / 2, cy = H / 2 + 6, RAD = 128, n = S.SCORE_KEYS.length;
    const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * RAD * v / 10, cy + Math.sin(a) * RAD * v / 10]; };
    function draw() {
      const a = data.resorts.find(r => r.id === A.value), b = data.resorts.find(r => r.id === B.value);
      const svg = d3.create("svg").attr("class", "radar").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", `Radar chart comparing ${a.name} and ${b.name} on seven scores`);
      [2, 4, 6, 8, 10].forEach(v => svg.append("polygon").attr("points", d3.range(n).map(i => pt(i, v)).join(" ")).style("fill", "none").style("stroke", "var(--rule)").style("stroke-width", v === 10 ? 1.5 : 1));
      S.SCORE_KEYS.forEach((k, i) => {
        const [x, y] = pt(i, 10), [lx, ly] = pt(i, 11.6);
        svg.append("line").attr("x1", cx).attr("y1", cy).attr("x2", x).attr("y2", y).style("stroke", "var(--rule)");
        svg.append("text").attr("x", lx).attr("y", ly + 4).attr("text-anchor", Math.abs(lx - cx) < 8 ? "middle" : lx > cx ? "start" : "end").text(k[2]);
      });
      [[b, "var(--cmp)"], [a, "var(--accent)"]].forEach(([r, col]) => {
        const pts = S.SCORE_KEYS.map((k, i) => pt(i, r.scores[k[0]]));
        svg.append("polygon").attr("points", pts.join(" ")).style("fill", col).style("fill-opacity", 0.16).style("stroke", col).style("stroke-width", 2.5).style("stroke-linejoin", "round");
        pts.forEach(p => svg.append("circle").attr("cx", p[0]).attr("cy", p[1]).attr("r", 3.5).style("fill", col));
      });
      const host = $("#radar"); host.innerHTML = ""; host.appendChild(svg.node());
      let wa = 0, wb = 0; S.SCORE_KEYS.forEach(k => { if (a.scores[k[0]] > b.scores[k[0]]) wa++; else if (a.scores[k[0]] < b.scores[k[0]]) wb++; });
      $("#vsum").innerHTML = a.id === b.id ? "Pick two different resorts to compare." : `<b style="color:var(--accent)">${S.esc(a.name)}</b> scores higher on ${wa} of 7, <b style="color:var(--cmp)">${S.esc(b.name)}</b> on ${wb}${7 - wa - wb ? `, and they're level on ${7 - wa - wb}` : ""}.`;
      const row = (label, fa, fb) => `<tr><td>${label}</td><td>${fa}</td><td>${fb}</td></tr>`;
      const sc = k => { const x = a.scores[k], y = b.scores[k]; return [`<span class="${x > y ? "win" : ""}">${x}</span>`, `<span class="${y > x ? "win" : ""}">${y}</span>`]; };
      $("#vt").innerHTML = `<thead><tr><th></th><th style="color:var(--accent)">${S.esc(a.name)}</th><th style="color:var(--cmp)">${S.esc(b.name)}</th></tr></thead><tbody>
        ${row("My verdict", ...sc("overall"))}
        ${row("Days", S.esc(a.dates), S.esc(b.dates))}
        ${row("Fly to", `${S.esc(a.gateway.city)}, then ${S.esc(a.gateway.transfer_text)}`, `${S.esc(b.gateway.city)}, then ${S.esc(b.gateway.transfer_text)}`)}
        ${row("Flights, for 7", S.esc(a.flights_total), S.esc(b.flights_total))}
        ${row("Per adult", S.esc(a.cost.adult_text), S.esc(b.cost.adult_text))}
        ${row("Per child", S.esc(a.cost.child_text), S.esc(b.cost.child_text))}
        ${row("Kids' school", S.esc(a.school.short), S.esc(b.school.short))}
        ${row("For the dads", S.esc(a.stats.area_text), S.esc(b.stats.area_text))}
        ${row("Top stay", S.esc(a.stays[0].name), S.esc(b.stays[0].name))}
        ${row("Main catch", S.esc(a.downsides[0]), S.esc(b.downsides[0]))}
      </tbody>`;
    }
    A.addEventListener("change", draw); B.addEventListener("change", draw); draw();
  }

  function initEnd(data) {
    $("#dropped").innerHTML = data.dropped.map(d => `<div class="card"><h3>${S.esc(d.name)}</h3><p class="note">${S.esc(d.where)}</p><p>${S.esc(d.reason)}</p></div>`).join("");
    $("#steps").innerHTML = data.next_steps.map(s => `<li><span>${S.esc(s)}</span></li>`).join("");
    $("#method").textContent = data.method;
  }

  return S;
})();
