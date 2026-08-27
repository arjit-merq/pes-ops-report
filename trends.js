/* Standalone PES Mar→Aug trends page */

const ASSET_VERSION = "20260827t";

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
      // first label after May — weekly labels are Wxx; monthly are 2026-0x
      let idx = -1;
      for (let i = 0; i < labels.length; i++) {
        const lab = String(labels[i]);
        if (lab.startsWith("2026-06") || lab === "W23" || lab === "W24") {
          // prefer first June week; W23 is ~Jun 1 2026
          if (lab.startsWith("2026-06") || lab === "W23") {
            idx = i;
            break;
          }
        }
      }
      // fallback: first point with after phase stored on chart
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
  if (s === "personal") return "Personal";
  if (s === "supporting") return "Supporting";
  return "Context";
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

function buildPage(data) {
  const weekly = data.weekly.by_priority["Highest+High"];
  const weeklyAll = data.weekly.all;
  const monthly = data.monthly.all;
  const impact = data.impact_jun.by_priority;
  const personal = data.personal_impact;

  const root = document.getElementById("trends-main");
  root.innerHTML = `
    <p class="trends-lead">
      Created-cohort trends for PES tickets from <strong>${data.window_label}</strong>.
      The impact split is <strong>Mar–May vs Jun–Aug</strong> (tickets that arrived after ~June join).
      Charts below are week-on-week; cards are the talking points for today.
    </p>

    <section class="section-block">
      <h2>Ways to show impact</h2>
      <p class="sub">Pick 2–3 cards for the conversation. Speed + SLA on urgent work is the team story; closer share is the personal story. Incoming volume is context so gains aren’t misread as “fewer tickets.”</p>
      ${renderStories(data.impact_stories)}
      <p class="caveat">${data.definition.join_framing} Closed-at = first terminal changelog transition; first response = first human non-reporter comment.</p>
    </section>

    <section class="section-block">
      <h2>1 · Cases incoming</h2>
      <p class="sub">Tickets created each week (all priorities). Demand stayed high after June — speed improvements happened while intake held.</p>
      ${phaseLegend()}
      <div class="kpi-row">
        <div class="kpi"><div class="label">Opened Mar–May</div><div class="value">${impact.all.before.n_opened}</div></div>
        <div class="kpi"><div class="label">Opened Jun–Aug</div><div class="value">${impact.all.after.n_opened}</div><div class="hint">${impact.all.opened_change_pct >= 0 ? "+" : ""}${impact.all.opened_change_pct}% vs before</div></div>
        <div class="kpi"><div class="label">Still open (cohort)</div><div class="value">${impact.all.after.n_open + impact.all.before.n_open}</div></div>
      </div>
      <div class="chart-row">
        <div class="chart-box tall"><canvas id="chart-incoming"></canvas></div>
      </div>
    </section>

    <section class="section-block">
      <h2>2 · Resolution time</h2>
      <p class="sub">Highest + High tickets by <em>created</em> week — mean &amp; median hours to first terminal status, plus resolution SLA meet %.</p>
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
      <h2>3 · First response</h2>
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

    <section class="section-block">
      <h2>4 · Personal closer share</h2>
      <p class="sub">${personal.definition}</p>
      <div class="kpi-row">
        <div class="kpi"><div class="label">Closes Mar–May</div><div class="value">${personal.before.person_closed}</div><div class="hint">${fmtPct(personal.before.person_share_pct)} of closings</div></div>
        <div class="kpi"><div class="label">Closes Jun–Aug</div><div class="value">${personal.after.person_closed}</div><div class="hint">${fmtPct(personal.after.person_share_pct)} of closings</div></div>
        <div class="kpi"><div class="label">Delta</div><div class="value">+${personal.person_closed_change}</div><div class="hint">share ${personal.person_share_pp >= 0 ? "+" : ""}${personal.person_share_pp} pp</div></div>
      </div>
      <div class="chart-row">
        <div class="chart-box"><canvas id="chart-personal"></canvas></div>
      </div>
    </section>

    <section class="section-block">
      <h2>Monthly snapshot</h2>
      <p class="sub">Same metrics rolled up by created month — useful if weekly noise is too busy in the room.</p>
      <div class="chart-row two">
        <div class="chart-box"><canvas id="chart-monthly-in"></canvas></div>
        <div class="chart-box"><canvas id="chart-monthly-ttr"></canvas></div>
      </div>
    </section>
  `;

  document.getElementById("trends-meta").textContent =
    `${data.cohort.n} tickets · ${data.window_label} · generated ${data.generated_at.slice(0, 10)}`;

  // Incoming weekly
  {
    const labels = weeklyAll.map((r) => r.label);
    const c = chart(document.getElementById("chart-incoming"), {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Opened",
            data: weeklyAll.map((r) => r.n_opened),
            backgroundColor: phaseColors(weeklyAll),
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, title: { display: true, text: "Incoming by created week", color: COLORS.ink } },
        scales: commonScales("Tickets"),
      },
      plugins: [junePlugin()],
    });
    c.$phaseFlags = weeklyAll.map((r) => r.phase);
  }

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

  // Personal weekly closes
  {
    const rows = personal.weekly_person_closed;
    const nice = rows.map((r) => {
      const [y, m, day] = r.week_monday.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, day));
      return `W${String(getISOWeek(dt)).padStart(2, "0")}`;
    });
    const phases = rows.map((r) => (r.week_monday >= "2026-06-01" ? "after" : "before"));
    const c = chart(document.getElementById("chart-personal"), {
      type: "bar",
      data: {
        labels: nice,
        datasets: [
          {
            label: "arjit closes",
            data: rows.map((r) => r.person_closed),
            backgroundColor: phases.map((p) => (p === "after" ? COLORS.after : COLORS.before)),
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          title: { display: true, text: "Weekly closes by arjit (closed week)", color: COLORS.ink },
        },
        scales: commonScales("Closes"),
      },
      plugins: [junePlugin()],
    });
    c.$phaseFlags = phases;
  }

  // Monthly
  {
    chart(document.getElementById("chart-monthly-in"), {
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
          title: { display: true, text: "Opened by month", color: COLORS.ink },
        },
        scales: commonScales("Tickets"),
      },
    });

    const hhMonthly = data.monthly.by_priority["Highest+High"];
    chart(document.getElementById("chart-monthly-ttr"), {
      type: "line",
      data: {
        labels: hhMonthly.map((r) => r.label),
        datasets: [
          {
            label: "Mean TTR (h)",
            data: hhMonthly.map((r) => r.mean_ttr_h),
            borderColor: COLORS.after,
            tension: 0.25,
          },
          {
            label: "Median TTR (h)",
            data: hhMonthly.map((r) => r.median_ttr_h),
            borderColor: COLORS.blue,
            borderDash: [5, 4],
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12, color: COLORS.muted } },
          title: { display: true, text: "Highest+High TTR by month", color: COLORS.ink },
        },
        scales: commonScales("Hours"),
      },
    });
  }
}

function getISOWeek(d) {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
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
