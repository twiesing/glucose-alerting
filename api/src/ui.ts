export const HTML = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Glucose Alarm</title>
<style>
  :root {
    --bg: #0e0e10; --fg: #e8e8ea; --muted: #888;
    --card: #1a1a1d; --border: #2a2a2e;
    --good: #7bd389; --warn: #f5b041; --bad: #e74c3c;
  }
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 0 auto;
         padding: 1.5rem 1rem; background: var(--bg); color: var(--fg); }
  h1 { margin: 0 0 1.5rem; font-size: 1.3rem; font-weight: 500; }
  h2 { margin: 0 0 .6rem; font-size: .85rem; text-transform: uppercase; color: var(--muted);
       letter-spacing: .05em; font-weight: 500; }
  .card { background: var(--card); border: 1px solid var(--border); border-radius: 10px;
          padding: 1rem; margin-bottom: 1rem; }
  .big { font-size: 2.5rem; font-weight: 600; line-height: 1; }
  .row { display: flex; gap: 1rem; align-items: baseline; flex-wrap: wrap; }
  .muted { color: var(--muted); font-size: .9rem; }
  button { background: var(--fg); color: var(--bg); border: 0; padding: .5rem 1rem;
           border-radius: 6px; cursor: pointer; font-size: .9rem; }
  button:disabled { opacity: .5; cursor: wait; }
  ul { list-style: none; padding: 0; margin: 0; font-family: ui-monospace, monospace;
       font-size: .8rem; color: var(--muted); }
  ul li { padding: .15rem 0; border-bottom: 1px solid var(--border); }
  ul li:last-child { border: 0; }
  svg { width: 100%; height: 120px; display: block; }
  .status-ok { color: var(--good); } .status-warn { color: var(--warn); } .status-bad { color: var(--bad); }
  .pill { display: inline-block; padding: .15rem .5rem; border-radius: 999px;
          font-size: .75rem; background: var(--border); }
</style>
</head>
<body>
<h1>Glucose Alarm</h1>
<main id="app" hidden>
  <section class="card">
    <h2>Aktuell</h2>
    <div class="row">
      <div class="big" id="current">—</div>
      <div>
        <div id="trend">—</div>
        <div class="muted" id="age">—</div>
      </div>
    </div>
    <p id="recommendation" class="muted" style="margin: .8rem 0 0;">—</p>
  </section>
  <section class="card">
    <h2>Letzte 24 Stunden</h2>
    <svg id="chart" viewBox="0 0 600 120" preserveAspectRatio="none"></svg>
    <div class="muted" id="day-stats" style="margin-top: .5rem;">—</div>
  </section>
  <section class="card">
    <h2>Status</h2>
    <div class="row" style="margin-bottom: .8rem;">
      <span class="pill" id="cooldown">—</span>
      <span class="muted" id="last-alarm">—</span>
    </div>
    <button id="test-alarm">Testanruf</button>
  </section>
  <section class="card">
    <h2>Anrufhistorie</h2>
    <ul id="calls"><li>—</li></ul>
  </section>
</main>
<script>
(() => {
  let token = localStorage.getItem("glucose-token");
  if (!token) {
    token = prompt("API_TOKEN?");
    if (!token) { document.body.innerHTML = "<p>Kein Token angegeben.</p>"; return; }
    localStorage.setItem("glucose-token", token);
  }
  document.getElementById("app").hidden = false;
  const headers = { Authorization: "Bearer " + token };

  async function api(path) {
    const r = await fetch(path, { headers });
    if (r.status === 401) { localStorage.removeItem("glucose-token"); location.reload(); return null; }
    if (!r.ok) throw new Error(path + ": " + r.status);
    return r.json();
  }

  function fmtRelative(ts) {
    const diff = Math.round((Date.now() - ts) / 1000);
    if (diff < 60) return diff + "s her";
    if (diff < 3600) return Math.round(diff / 60) + "min her";
    return Math.round(diff / 3600) + "h her";
  }

  function bandFor(mgdl) {
    if (mgdl < 70 || mgdl > 250) return "status-bad";
    if (mgdl > 180) return "status-warn";
    return "status-ok";
  }

  function renderState(s) {
    const c = s.current;
    const el = document.getElementById("current");
    el.textContent = c ? c.mgdl + " mg/dL" : "—";
    el.className = "big " + (c ? bandFor(c.mgdl) : "");
    document.getElementById("trend").textContent = c ? "Trend: " + c.trend : "—";
    document.getElementById("age").textContent = c ? fmtRelative(c.when) : "—";
    document.getElementById("recommendation").textContent = s.recommendation || "";
    const cd = document.getElementById("cooldown");
    if (s.cooldown.active) {
      cd.textContent = "Cooldown noch " + Math.ceil(s.cooldown.remainingSec / 60) + "min";
    } else {
      cd.textContent = "Alarm bereit";
    }
    const la = document.getElementById("last-alarm");
    if (s.lastAlarm) {
      la.textContent =
        "Letzter Alarm: " + new Date(s.lastAlarm.at).toLocaleString("de-DE") +
        " (" + s.lastAlarm.reason + ", " +
        (s.lastAlarm.answered ? "via " + s.lastAlarm.reachedVia : "nicht erreicht") + ")";
    } else {
      la.textContent = "Noch kein Alarm";
    }
  }

  function renderChart(ann) {
    const W = 600, H = 120;
    const svg = document.getElementById("chart");
    if (!ann.history || !ann.history.length) { svg.innerHTML = ""; return; }
    const xs = ann.history.map(p => p.t);
    const ys = ann.history.map(p => p.v);
    const xMin = Math.min(...xs), xMax = Math.max(...xs);
    const yMin = Math.min(50, ...ys) - 10;
    const yMax = Math.max(250, ...ys) + 10;
    const sx = x => ((x - xMin) / (xMax - xMin || 1)) * W;
    const sy = y => H - ((y - yMin) / (yMax - yMin)) * H;
    const path = ann.history.map((p, i) => (i === 0 ? "M" : "L") + sx(p.t).toFixed(1) + " " + sy(p.v).toFixed(1)).join(" ");
    const targetTop = sy(180), targetBottom = sy(70);
    svg.innerHTML =
      '<rect x="0" y="' + targetTop + '" width="' + W + '" height="' + (targetBottom - targetTop) +
      '" fill="#1e3a1e" opacity="0.4" />' +
      '<path d="' + path + '" stroke="#7bd389" stroke-width="2" fill="none" />';
    const lo = Math.min(...ys), hi = Math.max(...ys);
    const avg = Math.round(ys.reduce((a, b) => a + b, 0) / ys.length);
    const inRange = ys.filter(v => v >= 70 && v <= 180).length;
    const tir = Math.round((inRange / ys.length) * 100);
    document.getElementById("day-stats").textContent =
      "Min " + lo + " · Max " + hi + " · Avg " + avg + " · TIR " + tir + "% · " + ys.length + " Werte";
  }

  function escapeHtml(s) {
    return s.replace(/[<>&]/g, ch => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[ch]));
  }

  function renderCalls(c) {
    const ul = document.getElementById("calls");
    if (!c.lines || !c.lines.length) { ul.innerHTML = "<li>—</li>"; return; }
    ul.innerHTML = c.lines.slice(-20).reverse().map(l => "<li>" + escapeHtml(l) + "</li>").join("");
  }

  async function refresh() {
    try {
      const [s, ann, calls] = await Promise.all([api("/state"), api("/announcement"), api("/calls")]);
      if (s) renderState(s);
      if (ann) renderChart(ann);
      if (calls) renderCalls(calls);
    } catch (err) { console.error(err); }
  }

  document.getElementById("test-alarm").addEventListener("click", async () => {
    if (!confirm("Testanruf jetzt auslösen?")) return;
    const btn = document.getElementById("test-alarm");
    btn.disabled = true; btn.textContent = "Anruf läuft...";
    try {
      const r = await fetch("/alarm", { method: "POST", headers });
      const j = await r.json();
      alert(j.answered ? "Erreicht via " + j.reachedVia : "Niemand erreicht");
    } catch (err) {
      alert("Fehler: " + err.message);
    } finally {
      btn.disabled = false; btn.textContent = "Testanruf";
      refresh();
    }
  });

  refresh();
  setInterval(refresh, 30_000);
})();
</script>
</body></html>`;
