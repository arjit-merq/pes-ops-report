/* Standalone PES Mar→Aug trends page */

const ASSET_VERSION = "20260827v";

const COLORS = {
  before: "#94a3b8",
  after: "#0f7a3a",
  afterSoft: "rgba(15, 122, 58, 0.18)",
  ink: "#212322",
  muted: "#727a7d",
  blue: "#335cad",
  amber: "#b45309",
  line: "rgba(33, 35, 34, 0.1)",
};

const chartRegistry = [];

function fmtHours(v) {
  if (v == null || Number.isNaN(Number(v))) return "—";
  return `${Number(v).toFixed(1)}h`;
}

function fmtPct(v) {
  return v == null ? "—" : `${v}%`;
}

function destroyCharts() {
  while (chartRegistry.length) {
    try {
      chartRegistry.pop().destroy();
    } catch (_) {
      /* ignore */
    }
  }
}

function chart(canvas, config) {
  const instance = new Chart(canvas, config);
  chartRegistry.push(instance);
  return instance;
}

function phaseColors(rows) {
  return rows.map((r) => (r.phase === "after" ? COLORS.after : COLORS.before));
}

function commonScales(yTitle) {
  return {
    x: {
      ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 14, color: COLORS.muted, font: { size: 11 } },
      grid: { display: false },
    },
    y: {
      title: { display: !!yTitle, text: yTitle, color: COLORS.muted, font: { size: 11 } },
      ticks: { color: COLORS.muted, font: { size: 11 } },
      grid: { color: COLORS.line },
    },
  };
}

function junePlugin() {
  return {
    id: "juneMarker",
    afterDraw(c) {
      const meta = c.getDatasetMeta(0);
      if (!meta?.data?.length) return;
      const labels = c.data.labels || [];
      let idx = -1;
      for (let i = 0; i < labels.length; i++) {
        const lab = String(labels[i]);
        if (lab.startsWith("2026-06") || lab === "W23") {
          idx = i;
          break;
        }
      }
      if (idx < 0 && c.$phaseFlags) {
        idx = c.$phaseFlags.findIndex((p) => p === "after");
      }
      if (idx < 0) return;
      const pt = meta.data[idx];
      if (!pt) return;
      const { ctx, chartArea } = c;
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = COLORS.after;
      ctx.lineWidth = 1.5;
      ctx.moveTo(pt.x, chartArea.top);
      ctx.lineTo(pt.x, chartArea.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.after;
      ctx.font = "600 11px IBM Plex Sans, sans-serif";
      ctx.fillText("Jun →", pt.x + 6, chartArea.top + 12);
      ctx.restore();
    },
  };
}

function strengthLabel(s) {
  if (s === "strongest") return "Strongest signal";
  if (s === "strong") return "Strong";
  return "Supporting";
}

function renderStories(stories) {
  return `<div class="impact-grid">${stories
    .map(
      (s) => `<article class="impact-card ${s.strength}">
      <span class="tag">${strengthLabel(s.strength)}</span>
      <h3>${s.title}</h3>
      <p class="why">${s.why}</p>
      <div class="impact-delta">
        <div class="before"><div>Mar–May</div><div>${s.before_label}</div></div>
        <div class="arrow">${s.delta_label}</div>
        <div class="after"><div>Jun–Aug</div><div>${s.after_label}</div></div>
      </div>
      ${s.detail ? `<p class="detail">${s.detail}</p>` : ""}
    </article>`
    )
    .join("")}</div>`;
}

function phaseLegend() {
  return `<div class="phase-note">
    <span class="dot before"></span> Mar–May (before)
    <span class="dot after" style="margin-left:12px"></span> Jun–Aug (after ~June)
  </div>`;
}

function renderSlaTable(rows) {
  if (!rows?.length) return "";
  return `<table class="sla-table"><thead><tr><th>Priority</th><th>Resolution SLA (how we score)</th><th>In meet rate?</th></tr></thead><tbody>${rows
    .map(
      (r) => `<tr>
        <td>${r.priority}</td>
        <td>${r.label}</td>
        <td>${r.included_in_meet_rate ? "Yes" : "No"}</td>
      </tr>`
    )
    .join("")}</tbody></table>`;
}

function renderIstBarChart(canvasId, buckets, color, title) {
  chart(document.getElementById(canvasId), {
    type: "bar",
    data: {
      labels: buckets.map((b) => b.bucket.replace(" IST", "")),
      datasets: [
        {
          label: "Opened",
          data: buckets.map((b) => b.opened),
          backgroundColor: color,
          borderRadius: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        title: { display: !!title, text: title, color: COLORS.ink, font: { size: 13, weight: "600" } },
      },
      scales: commonScales("Tickets"),
    },
  });
}

function peakIstBucket(buckets) {
  if (!buckets?.length) return null;
  return buckets.reduce((a, b) => (b.opened > a.opened ? b : a), buckets[0]);
}

function buildPage(data) {
  const weekly = data.weekly.by_priority["Highest+High"];
  const weeklyAll = data.weekly.all;
  const monthly = data.monthly.all;
  const impact = data.impact_jun.by_priority;
  const ist = data.ist_by_priority || { all: data.ist_buckets || [] };
  const peak = peakIstBucket(ist.all);

  const root = document.getElementById("trends-main");
  root.innerHTML = `
    <p class="trends-lead">
      Created-cohort trends for PES tickets from <strong>${data.window_label}</strong>.
      Impact cards compare <strong>Mar–May vs Jun–Aug</strong> (tickets that arrived after ~June).
    </p>

    <section class="section-block">
      <h2>Impact summary</h2>
      <p class="sub">Four metrics that best show improvement on urgent work and responsiveness after June.</p>
      ${renderStories(data.impact_stories)}
      <p class="caveat">${data.definition.join_framing} Closed-at = first terminal changelog transition; first response = first human non-reporter comment.</p>
    </section>

    <section class="section-block">
      <h2>Cases opened by month</h2>
      <p class="sub">Created month in IST — demand stayed steady after June (${impact.all.before.n_opened} Mar–May → ${impact.all.after.n_opened} Jun–Aug).</p>
      ${phaseLegend()}
      <div class="chart-row">
        <div class="chart-box"><canvas id="chart-monthly-in"></canvas></div>
      </div>
    </section>

    <section class="section-block">
      <h2>When cases arrive (IST)</h2>
      <p class="sub">Created timestamps in Asia/Kolkata, grouped into 3-hour windows. Peak overall: <strong>${peak ? peak.bucket.replace(" IST", "") : "—"}</strong> (${peak ? peak.opened : "—"} tickets, ${peak ? peak.share_pct : "—"}%). Evening IST into US hours carries the largest share.</p>
      <div class="ist-chart-grid">
        <div class="chart-box hero"><canvas id="chart-ist-all"></canvas></div>
        <div class="ist-priority-row">
          <div class="chart-box"><canvas id="chart-ist-highest"></canvas></div>
          <div class="chart-box"><canvas id="chart-ist-high"></canvas></div>
          <div class="chart-box"><canvas id="chart-ist-medium"></canvas></div>
        </div>
      </div>
    </section>

    <section class="section-block">
      <h2>Resolution time</h2>
      <p class="sub">Highest + High tickets by <em>created</em> week — mean &amp; median hours to first terminal status, plus resolution SLA meet %.</p>
      ${renderSlaTable(data.resolution_sla)}
      <p class="caveat">${data.definition.resolution_sla_source || ""} Closed-at = first changelog transition to a terminal status. TTR uses elapsed calendar hours; business-day SLAs use IST Mon–Fri counts.</p>
      ${phaseLegend()}
      <div class="kpi-row">
        <div class="kpi"><div class="label">Highest mean TTR</div><div class="value">${fmtHours(impact.Highest.after.mean_ttr_h)}</div><div class="hint">${impact.Highest.mean_ttr_change_pct}% vs Mar–May</div></div>
        <div class="kpi"><div class="label">Highest reso. SLA</div><div class="value">${fmtPct(impact.Highest.after.resolution_meet_pct)}</div><div class="hint">+${impact.Highest.resolution_meet_pp} pp</div></div>
        <div class="kpi"><div class="label">H+H reso. SLA</div><div class="value">${fmtPct(impact["Highest+High"].after.resolution_meet_pct)}</div><div class="hint">+${impact["Highest+High"].resolution_meet_pp} pp</div></div>
      </div>
      <div class="chart-row two">
        <div class="chart-box"><canvas id="chart-ttr"></canvas></div>
        <div class="chart-box"><canvas id="chart-reso-sla"></canvas></div>
      </div>
    </section>

    <section class="section-block">
      <h2>First response</h2>
      <p class="sub">Hours to first human PE reply (all priorities, created week) and response SLA meet %.</p>
      ${phaseLegend()}
      <div class="kpi-row">
        <div class="kpi"><div class="label">Mean first response</div><div class="value">${fmtHours(impact.all.after.mean_first_response_h)}</div><div class="hint">${impact.all.mean_first_response_change_pct}% vs Mar–May</div></div>
        <div class="kpi"><div class="label">Median first response</div><div class="value">${fmtHours(impact.all.after.median_first_response_h)}</div><div class="hint">${impact.all.median_first_response_change_pct}% vs Mar–May</div></div>
        <div class="kpi"><div class="label">Response SLA</div><div class="value">${fmtPct(impact.all.after.response_meet_pct)}</div><div class="hint">${impact.all.response_meet_pp >= 0 ? "+" : ""}${impact.all.response_meet_pp} pp</div></div>
      </div>
      <div class="chart-row two">
        <div class="chart-box"><canvas id="chart-fr"></canvas></div>
        <div class="chart-box"><canvas id="chart-resp-sla"></canvas></div>
      </div>
    </section>
  `;

  document.getElementById("trends-meta").textContent =
    `${data.cohort.n} tickets · ${data.window_label} · generated ${data.generated_at.slice(0, 10)}`;

  // Monthly opened
  {
    const c = chart(document.getElementById("chart-monthly-in"), {
      type: "bar",
      data: {
        labels: monthly.map((r) => r.label),
        datasets: [
          {
            label: "Opened",
            data: monthly.map((r) => r.n_opened),
            backgroundColor: phaseColors(monthly),
            borderRadius: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          title: { display: true, text: "Opened by created month", color: COLORS.ink },
        },
        scales: commonScales("Tickets"),
      },
      plugins: [junePlugin()],
    });
    c.$phaseFlags = monthly.map((r) => r.phase);
  }

  // IST demand timing — all + by priority
  renderIstBarChart("chart-ist-all", ist.all || [], COLORS.blue, "All priorities");
  renderIstBarChart("chart-ist-highest", ist.Highest || [], "#be123c", "Highest");
  renderIstBarChart("chart-ist-high", ist.High || [], COLORS.amber, "High");
  renderIstBarChart("chart-ist-medium", ist.Medium || [], COLORS.after, "Medium");

  // TTR mean/median H+H
  {
    const labels = weekly.map((r) => r.label);
    const c = chart(document.getElementById("chart-ttr"), {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Mean TTR (h)",
            data: weekly.map((r) => r.mean_ttr_h),
            borderColor: COLORS.after,
            backgroundColor: COLORS.afterSoft,
            tension: 0.25,
            spanGaps: true,
          },
          {
            label: "Median TTR (h)",
            data: weekly.map((r) => r.median_ttr_h),
            borderColor: COLORS.blue,
            borderDash: [5, 4],
            tension: 0.25,
            spanGaps: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12, color: COLORS.muted } },
          title: { display: true, text: "Highest+High resolution time", color: COLORS.ink },
        },
        scales: commonScales("Hours"),
      },
      plugins: [junePlugin()],
    });
    c.$phaseFlags = weekly.map((r) => r.phase);
  }

  // Resolution SLA H+H
  {
    const labels = weekly.map((r) => r.label);
    const c = chart(document.getElementById("chart-reso-sla"), {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Resolution SLA meet %",
            data: weekly.map((r) => r.resolution_meet_pct),
            borderColor: COLORS.after,
            backgroundColor: COLORS.afterSoft,
            fill: true,
            tension: 0.25,
            spanGaps: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          title: { display: true, text: "Highest+High resolution SLA %", color: COLORS.ink },
        },
        scales: {
          ...commonScales("%"),
          y: { ...commonScales("%").y, min: 0, max: 100 },
        },
      },
      plugins: [junePlugin()],
    });
    c.$phaseFlags = weekly.map((r) => r.phase);
  }

  // First response
  {
    const labels = weeklyAll.map((r) => r.label);
    const c = chart(document.getElementById("chart-fr"), {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Mean first response (h)",
            data: weeklyAll.map((r) => r.mean_first_response_h),
            borderColor: COLORS.amber,
            tension: 0.25,
            spanGaps: true,
          },
          {
            label: "Median first response (h)",
            data: weeklyAll.map((r) => r.median_first_response_h),
            borderColor: COLORS.blue,
            borderDash: [5, 4],
            tension: 0.25,
            spanGaps: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12, color: COLORS.muted } },
          title: { display: true, text: "First response time (all priorities)", color: COLORS.ink },
        },
        scales: commonScales("Hours"),
      },
      plugins: [junePlugin()],
    });
    c.$phaseFlags = weeklyAll.map((r) => r.phase);
  }

  {
    const labels = weeklyAll.map((r) => r.label);
    const c = chart(document.getElementById("chart-resp-sla"), {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Response SLA meet %",
            data: weeklyAll.map((r) => r.response_meet_pct),
            borderColor: COLORS.blue,
            backgroundColor: "rgba(51, 92, 173, 0.12)",
            fill: true,
            tension: 0.25,
            spanGaps: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          title: { display: true, text: "Response SLA meet %", color: COLORS.ink },
        },
        scales: {
          ...commonScales("%"),
          y: { ...commonScales("%").y, min: 0, max: 100 },
        },
      },
      plugins: [junePlugin()],
    });
    c.$phaseFlags = weeklyAll.map((r) => r.phase);
  }
}

async function main() {
  try {
    const res = await fetch(`./data/trends.json?v=${ASSET_VERSION}`);
    if (!res.ok) throw new Error(`Could not load trends.json (${res.status})`);
    const data = await res.json();
    destroyCharts();
    buildPage(data);
  } catch (err) {
    document.getElementById("trends-main").innerHTML = `
      <div class="boot-card"><p>${err.message || err}</p></div>`;
  }
}

main();
