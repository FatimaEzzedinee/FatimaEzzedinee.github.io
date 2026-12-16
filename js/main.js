const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/* ---------- Publications: map and list ---------- */
{
  const THEMES = [["all", "All"], ["privacy", "Privacy"], ["explainability", "Explainability"], ["fairness", "Fairness"], ["usecases", "Trustworthiness in use cases"], ["online", "Online behaviour"]];
  const paperUrl = p => p.doi ? `https://doi.org/${p.doi}` : p.url;
  const on = new Set();
  const label = Object.fromEntries(THEMES);

  $("#themes").innerHTML = THEMES.map(([k, n]) => `<button type="button" id="theme-${k}" data-k="${k}">${n}</button>`).join("");
  $("#dots").innerHTML = PUBLICATIONS.map((p, i) =>
    `<g class="dot" data-i="${i}" tabindex="0" role="button" aria-label="${esc(p.title)}, ${p.year}"><title>${esc(p.title)} (${p.year})</title><circle class="hit" cx="${p.at[0]}" cy="${p.at[1]}" r="18"/><circle class="pt" cx="${p.at[0]}" cy="${p.at[1]}" r="${p.award ? 12 : 9}"/></g>`).join("");
  $("#list").innerHTML = PUBLICATIONS.map((p, i) => {
    const url = paperUrl(p);
    return `<li id="paper-${i}" data-i="${i}"><span class="year">${p.year}</span><div>
      <h3><a href="${url}" target="_blank" rel="noopener">${esc(p.title)}</a></h3>
      <p>${esc(p.authors).replace("Fatima Ezzeddine", "<b>Fatima Ezzeddine</b>")}</p>
      <p>${esc(p.venue)}</p>
      <p class="meta">${p.award ? `<mark>${esc(p.award)}</mark>` : ""}<span>${p.type}</span><a href="${url}" target="_blank" rel="noopener">${p.doi ? "DOI" : esc(p.source)}</a><button type="button" data-cite="${i}">Copy citation</button></p></div></li>`;
  }).join("");

  const render = () => {
    const words = $("#search").value.trim().toLowerCase().split(/\s+/);
    let n = 0;
    PUBLICATIONS.forEach((p, i) => {
      const text = [p.title, p.authors, p.venue, p.year, p.type, p.award || "", ...p.topics.map(t => label[t])].join(" ").toLowerCase();
      const show = [...on].every(t => p.topics.includes(t)) && words.every(w => text.includes(w));
      if (show) n++;
      $(`#paper-${i}`).hidden = !show;
      const dot = $(`.dot[data-i="${i}"]`);
      dot.classList.toggle("off", !show);
      dot.setAttribute("tabindex", show ? 0 : -1);
    });
    document.querySelectorAll("#themes button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === "all" ? !on.size : on.has(b.dataset.k)));
    document.querySelectorAll(".ring").forEach(r => r.classList.toggle("on", on.has(r.dataset.k)));
    const names = [...on].map(t => label[t].toLowerCase()).join(" and ");
    $("#count").textContent = n ? `${n} ${n === 1 ? "paper" : "papers"}${names ? " on " + names : ""}` : "No paper matches. Remove a theme or change the search.";
  };
  const toggle = k => {
    if (k === "all") on.clear();
    else if (on.has(k)) on.delete(k);
    else on.add(k);
    render();
  };

  $("#themes").addEventListener("click", e => { const b = e.target.closest("button"); if (b) toggle(b.dataset.k); });
  document.querySelectorAll(".ring").forEach(r => r.addEventListener("click", () => toggle(r.dataset.k)));
  $("#search").addEventListener("input", render);

  const go = i => {
    const li = $(`#paper-${i}`);
    document.querySelectorAll("#list .hot").forEach(x => x.classList.remove("hot"));
    li.classList.add("hot");
    li.scrollIntoView({ block: "center" });
    li.querySelector("a").focus({ preventScroll: true });
  };
  $("#dots").addEventListener("click", e => { const d = e.target.closest(".dot"); if (d) go(d.dataset.i); });
  $("#dots").addEventListener("keydown", e => { const d = e.target.closest(".dot"); if (d && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(d.dataset.i); } });
  const link = (e, v) => { const li = e.target.closest("[data-i]"); if (li) $(`.dot[data-i="${li.dataset.i}"]`).classList.toggle("hot", v); };
  $("#list").addEventListener("mouseover", e => link(e, true));
  $("#list").addEventListener("mouseout", e => link(e, false));
  $("#list").addEventListener("click", async e => {
    const b = e.target.closest("[data-cite]");
    if (!b) return;
    const p = PUBLICATIONS[b.dataset.cite];
    const cite = `${p.authors} (${p.year}). ${p.title}. ${p.venue}. ${paperUrl(p)}`;
    try { await navigator.clipboard.writeText(cite); b.textContent = "Copied"; } catch { prompt("Copy this citation:", cite); }
    setTimeout(() => { b.textContent = "Copy citation"; }, 1600);
  });
  render();
}

/* ---------- The lab: a toy classifier that explains itself, and an attacker who listens ---------- */
{
  const svg = $("#field");
  // Seeded random numbers, so every visitor sees the same people.
  let seed = 5;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const clamp = v => Math.min(.97, Math.max(.03, v));

  // The secret decision rule: approved when x is to the right of this curve.
  const border = y => .47 + .15 * Math.sin(3.6 * y + .5);
  const approved = p => p.x >= border(p.y);

  // Nearest approved point, with a small safety margin.
  const counterfactual = p => {
    let best, d = 9;
    for (let y = .03; y <= .97; y += .004) {
      const x = border(y) + .012, k = Math.hypot(x - p.x, y - p.y);
      if (k < d) { d = k; best = { x, y }; }
    }
    return best;
  };

  // Squares tend to start further from approval than circles.
  const people = [];
  for (let i = 0; i < 48; i++) {
    const square = i % 2 === 1;
    for (let t = 0; t < 60; t++) {
      const y = .06 + rnd() * .84;
      const p = { x: border(y) + (square ? -.44 + rnd() * .74 : -.3 + rnd() * .56), y, square };
      if (p.x < .05 || p.x > .95 || Math.abs(p.x - border(y)) < .04 || people.some(o => Math.hypot(o.x - p.x, o.y - p.y) < .075)) continue;
      p.denied = !approved(p);
      if (p.denied) { p.cf = counterfactual(p); p.n = [gauss(), gauss()]; }
      people.push(p);
      break;
    }
  }
  const denied = people.filter(p => p.denied);
  let asked = [];
  const start = () => { asked = [denied.find(p => !p.square), denied.find(p => p.square)]; };
  start();

  const release = p => {
    const s = $("#noise").value / 100 * .4;
    return { x: clamp(p.cf.x + p.n[0] * s), y: clamp(p.cf.y + p.n[1] * s) };
  };

  // Attacker: ridge regression on cubic features, fitted only to the released explanations.
  // Each answer tells it one denied point and one point that should lie on the border.
  const feats = (x, y) => { x = x * 2 - 1; y = y * 2 - 1; return [1, x, y, x * x, x * y, y * y, x * x * y, x * y * y, y * y * y]; };
  const fit = rel => {
    const n = 9;
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i === j ? (i < 3 ? .0005 : .004) : 0));
    const add = (x, y, t) => {
      const f = feats(x, y);
      for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += f[i] * f[j]; A[i][n] += f[i] * t; }
    };
    asked.forEach((p, i) => {
      const c = rel[i], d = Math.hypot(c.x - p.x, c.y - p.y);
      add(p.x, p.y, -d); add(c.x, c.y, 0);
    });
    for (let i = 0; i < n; i++) {
      let m = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
      [A[i], A[m]] = [A[m], A[i]];
      for (let r = 0; r < n; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= k * A[i][c]; }
    }
    const w = A.map((r, i) => r[n] / r[i]);
    return (x, y) => feats(x, y).reduce((s, v, i) => s + v * w[i], 0);
  };

  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const X = v => (v * W).toFixed(1), Y = v => (v * H).toFixed(1);
    const rel = asked.map(release);
    let edge = "";
    for (let i = 0; i <= 60; i++) edge += `${i ? "L" : "M"}${X(border(i / 60))} ${Y(i / 60)}`;

    // Share of the map where the copy agrees with the model, and the line where the copy changes its mind.
    const f = fit(rel), N = 44, v = [];
    let ok = 0, guess = "";
    for (let j = 0; j <= N; j++) {
      v.push([]);
      for (let i = 0; i <= N; i++) { v[j].push(f(i / N, j / N)); if ((v[j][i] >= 0) === (i / N >= border(j / N))) ok++; }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = [[i, j, v[j][i]], [i + 1, j, v[j][i + 1]], [i + 1, j + 1, v[j + 1][i + 1]], [i, j + 1, v[j + 1][i]]], pts = [];
      for (let k = 0; k < 4; k++) {
        const a = c[k], b = c[(k + 1) % 4];
        if ((a[2] < 0) !== (b[2] < 0)) { const t = a[2] / (a[2] - b[2]); pts.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
      }
      for (let k = 0; k + 1 < pts.length; k += 2) guess += `M${X(pts[k][0] / N)} ${Y(pts[k][1] / N)}L${X(pts[k + 1][0] / N)} ${Y(pts[k + 1][1] / N)}`;
    }

    const mark = (p, i) => {
      const x = +X(p.x), y = +Y(p.y), r = 7, cls = p.denied ? (asked.includes(p) ? "no asked" : "no") : "yes";
      const shape = p.square ? `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="1.5"/>` : `<circle cx="${x}" cy="${y}" r="${r + .5}"/>`;
      return `<g class="who ${cls}" data-p="${i}">${p.denied ? `<circle class="hit" cx="${x}" cy="${y}" r="16"/>` : ""}${shape}</g>`;
    };
    const arrows = asked.map((p, i) => `<path class="arrow" d="M${X(p.x)} ${Y(p.y)}L${X(rel[i].x)} ${Y(rel[i].y)}"/><circle class="cf" cx="${X(rel[i].x)}" cy="${Y(rel[i].y)}" r="4.5"/>`).join("");
    svg.innerHTML = `<path class="ok" d="${edge}L${W} ${H}L${W} 0Z"/><path class="guess" d="${guess}"/>${arrows}${people.map(mark).join("")}<text x="16" y="${H - 14}" class="t-no">Denied</text><text x="${W - 16}" y="${H - 14}" class="t-yes" text-anchor="end">Approved</text>`;

    const cost = square => {
      const d = asked.flatMap((p, i) => p.square === square ? [Math.hypot(rel[i].x - p.x, rel[i].y - p.y)] : []);
      return Math.round(100 * d.reduce((a, b) => a + b, 0) / d.length);
    };
    $("#r-leak").textContent = Math.round(100 * ok / (N + 1) ** 2) + "%";
    $("#r-valid").textContent = Math.round(100 * rel.filter(approved).length / asked.length) + "%";
    $("#r-fair").textContent = `${cost(false)} vs ${cost(true)}`;
    $("#asked").textContent = `${asked.length} of ${denied.length} denied people have an explanation`;
    $("#ask").disabled = $("#all").disabled = asked.length === denied.length;
  };

  const ask = p => { if (p && p.denied && !asked.includes(p)) { asked.push(p); draw(); } };
  svg.addEventListener("click", e => { const g = e.target.closest(".who"); if (g) ask(people[g.dataset.p]); });
  $("#ask").addEventListener("click", () => ask(denied.find(p => !asked.includes(p))));
  $("#all").addEventListener("click", () => { asked = [...denied]; draw(); });
  $("#reset").addEventListener("click", () => { $("#noise").value = 0; start(); draw(); });
  $("#noise").addEventListener("input", draw);
  const ro = new ResizeObserver(draw);
  ro.observe(svg);
  draw();
}

/* ---------- Photo viewer ---------- */
{
  const links = [...document.querySelectorAll("#photos a")];
  const viewer = $("#viewer");
  let at = 0;
  const show = i => {
    at = (i + links.length) % links.length;
    const img = links[at].querySelector("img");
    $("#v-img").src = links[at].href;
    $("#v-img").alt = img.alt;
    $("#v-cap").textContent = links[at].closest("figure").querySelector("figcaption").textContent;
  };
  links.forEach((a, i) => a.addEventListener("click", e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); show(i); viewer.showModal();
  }));
  $("#v-prev").addEventListener("click", () => show(at - 1));
  $("#v-next").addEventListener("click", () => show(at + 1));
  $("#v-close").addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener("keydown", e => { if (e.key === "ArrowLeft") show(at - 1); if (e.key === "ArrowRight") show(at + 1); });
}
