/* =========================================================
   Renewable Energy Monitoring - Common JS Utilities
   - Mock data generators
   - Chart helpers (Chart.js)
   - Quiz framework
   ========================================================= */

const REM = {
  // Chart.js default options tuned for our dark theme
  chartDefaults() {
    const grid = "rgba(60, 70, 100, 0.25)";
    const tick = "#a8b0c5";
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600 },
      interaction: { intersect: false, mode: "index" },
      plugins: {
        legend: { labels: { color: tick, font: { size: 12 } } },
        tooltip: {
          backgroundColor: "#111726",
          borderColor: "#2c3656",
          borderWidth: 1,
          titleColor: "#e8ecf5",
          bodyColor: "#a8b0c5",
          padding: 10,
          cornerRadius: 6,
        },
      },
      scales: {
        x: { ticks: { color: tick }, grid: { color: grid } },
        y: { ticks: { color: tick }, grid: { color: grid } },
      },
    };
  },

  // Wait for Chart.js (loaded from CDN) before init
  whenChartReady(fn) {
    if (window.Chart) return fn();
    const tick = () => (window.Chart ? fn() : setTimeout(tick, 50));
    tick();
  },

  // ===== Mock data generators =====

  // Solar irradiance curve (W/m^2) for a clear day, 24 hours
  solarIrradianceCurve(hours = 24, peak = 950, noise = 0.05) {
    const out = [];
    for (let h = 0; h < hours; h++) {
      // bell-shaped between 6am and 6pm
      const x = (h - 12) / 4;
      let g = Math.max(0, peak * Math.exp(-x * x));
      if (h < 6 || h > 19) g = 0;
      g *= 1 + (Math.random() - 0.5) * noise;
      out.push(Math.max(0, +g.toFixed(1)));
    }
    return out;
  },

  // Solar power output proportional to irradiance, given capacity (kW) and PR
  solarPowerFromIrradiance(irrArr, capacityKw, pr = 0.82) {
    return irrArr.map((g) => +(((g / 1000) * capacityKw) * pr).toFixed(1));
  },

  // Wind speed time series (Weibull-ish), m/s
  windSpeedSeries(n = 24, mean = 8, std = 3) {
    return Array.from({ length: n }, () => {
      const v = mean + (Math.random() - 0.5) * 2 * std;
      return +Math.max(0, v).toFixed(2);
    });
  },

  // Wind turbine power curve - returns power kW for given wind speed m/s
  windPowerCurve(v, ratedPower = 2500, cutIn = 3, rated = 12, cutOut = 25) {
    if (v < cutIn || v >= cutOut) return 0;
    if (v >= rated) return ratedPower;
    // cubic ramp between cut-in and rated
    const frac = (v - cutIn) / (rated - cutIn);
    return +(ratedPower * Math.pow(frac, 3)).toFixed(1);
  },

  // BESS SOC pattern - daily charge/discharge cycle
  bessSOCCycle(hours = 24, startSOC = 50) {
    const arr = [];
    let soc = startSOC;
    for (let h = 0; h < hours; h++) {
      // charge during daytime (solar), discharge at peak hours (18-22)
      if (h >= 9 && h < 15) soc += 8;        // charge from solar
      else if (h >= 18 && h < 22) soc -= 10; // discharge peak
      else soc += (Math.random() - 0.5) * 1;
      soc = Math.max(10, Math.min(95, soc));
      arr.push(+soc.toFixed(1));
    }
    return arr;
  },

  // Frequency around 50 Hz with small noise
  freqSeries(n = 60, target = 50, noise = 0.04) {
    return Array.from({ length: n }, () => +(target + (Math.random() - 0.5) * 2 * noise).toFixed(3));
  },

  // ===== Quiz framework =====
  initQuiz(quizEl) {
    quizEl.querySelectorAll(".q").forEach((q) => {
      const correctIdx = parseInt(q.dataset.answer, 10);
      const opts = q.querySelectorAll(".opt");
      const explain = q.querySelector(".explain");
      opts.forEach((opt, i) => {
        opt.addEventListener("click", () => {
          if (q.dataset.answered) return;
          q.dataset.answered = "1";
          opts.forEach((o, j) => {
            o.classList.toggle("correct", j === correctIdx);
            o.classList.toggle("wrong", j === i && i !== correctIdx);
          });
          if (explain) explain.classList.add("show");
        });
      });
    });
  },

  // Format number with thousands separator
  fmt(n, decimals = 1) {
    return n.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  },

  // Random walk for "live" simulation
  walk(prev, step = 0.5, min = -Infinity, max = Infinity) {
    const v = prev + (Math.random() - 0.5) * 2 * step;
    return Math.max(min, Math.min(max, v));
  },

  // Hours labels for x axis
  hoursLabels(start = 0, end = 24) {
    return Array.from({ length: end - start }, (_, i) => `${String(start + i).padStart(2, "0")}:00`);
  },

  // Hotspot click helper
  bindHotspots(diagramEl, infoEl, data) {
    diagramEl.querySelectorAll(".hotspot").forEach((el) => {
      el.addEventListener("click", () => {
        const k = el.dataset.key;
        const d = data[k];
        if (!d) return;
        infoEl.innerHTML = `<strong style="color:var(--accent)">${d.title}</strong><br>${d.body}`;
      });
    });
  },
};

// Mini "live" simulator - calls fn() every interval ms while page visible
REM.liveTick = function (fn, interval = 2000) {
  const id = setInterval(() => {
    if (document.hidden) return;
    fn();
  }, interval);
  return () => clearInterval(id);
};

// =========================================================
// SimWidget — Interactive Parameter Simulator framework
// =========================================================

/*
  Usage:
    REM.createSim(containerEl, {
      id: 'sim-pr',
      title: 'Performance Ratio Calculator',
      params: [
        { key:'irr', label:'Irradiance (W/m²)', min:0, max:1200, step:10, default:1000, format: v => v + ' W/m²' },
        ...
      ],
      presets: [
        { name: 'Saraburi summer', values: { irr: 1050, temp: 50, ... } }
      ],
      learningSteps: [
        { highlight: 'irr', text: 'ลองเลื่อน Irradiance ดูว่าค่า PR เปลี่ยนไหม?' }
      ],
      compute: (p) => {
        // p = { irr: 1000, temp: 25, ... }
        return {
          kpis: [{ label:'PR', value:'82.4', unit:'%', sub:'Target ≥80%' }],
          chartType: 'bar' | 'line' | 'scatter' | 'waterfall',
          chartData: { labels:[...], datasets:[...] },
          insight: 'When you raise Irradiance, PR stays constant if other factors unchanged...'
        };
      }
    });
*/

REM.createSim = function(container, config) {
  const id = config.id;
  const compareEnabled = !!config.compareEnabled;

  // Build DOM
  container.classList.add('sim');
  container.dataset.simId = id;
  container.innerHTML = `
    <div class="sim-head">
      <h3><span class="sim-id">${id}</span> ${config.title}</h3>
      <div class="sim-toolbar">
        <button class="btn secondary sim-btn-learn">🎓 Learn Mode</button>
        ${config.compareEnabled !== false ? '<button class="btn secondary sim-btn-compare">⚖️ Compare A/B</button>' : ''}
        <button class="btn secondary sim-btn-csv">⬇ CSV</button>
        <button class="btn secondary sim-btn-png">📷 PNG</button>
        <button class="btn secondary sim-btn-reset">↺ Reset</button>
      </div>
    </div>
    <div class="sim-learn-banner" style="display:none;">
      <div class="step-text"></div>
      <div class="step-nav">
        <button class="step-prev">← Prev</button>
        <button class="step-next">Next →</button>
        <button class="step-close">✕ Exit</button>
      </div>
    </div>
    <div class="sim-body">
      <div class="sim-controls"></div>
      <div class="sim-display">
        <div class="sim-kpis"></div>
        <div class="chart-wrap tall"><canvas></canvas></div>
        <div class="sim-insight"></div>
      </div>
    </div>
  `;

  const controlsEl = container.querySelector('.sim-controls');
  const kpisEl = container.querySelector('.sim-kpis');
  const canvas = container.querySelector('canvas');
  const insightEl = container.querySelector('.sim-insight');
  const learnBanner = container.querySelector('.sim-learn-banner');

  // State
  let stateA = {};
  let stateB = {};
  let compareMode = false;
  let learnMode = false;
  let learnStep = 0;
  let chart = null;
  let lastResultA = null;
  let lastResultB = null;

  // Initialize default values
  config.params.forEach(p => {
    stateA[p.key] = p.default;
    stateB[p.key] = p.default;
  });

  function buildControls() {
    controlsEl.innerHTML = '';

    // Presets
    if (config.presets && config.presets.length) {
      const presetWrap = document.createElement('div');
      presetWrap.className = 'sim-presets';
      presetWrap.innerHTML = '<div style="width:100%; font-size:11px; color:var(--text-3); text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">📚 Presets</div>';
      config.presets.forEach(preset => {
        const btn = document.createElement('button');
        btn.className = 'sim-preset';
        btn.textContent = preset.name;
        btn.title = preset.desc || '';
        btn.addEventListener('click', () => {
          Object.assign(stateA, preset.values);
          buildControls();
          recompute();
        });
        presetWrap.appendChild(btn);
      });
      controlsEl.appendChild(presetWrap);
    }

    if (compareMode) {
      // Scenario A group
      const groupA = document.createElement('div');
      groupA.className = 'sim-compare-group a';
      groupA.innerHTML = '<div class="grp-title" style="color: var(--info);">⚪ Scenario A</div>';
      config.params.forEach(p => groupA.appendChild(buildParamControl(p, stateA, 'a')));
      controlsEl.appendChild(groupA);

      const groupB = document.createElement('div');
      groupB.className = 'sim-compare-group b';
      groupB.innerHTML = '<div class="grp-title" style="color: var(--warn);">🟠 Scenario B</div>';
      config.params.forEach(p => groupB.appendChild(buildParamControl(p, stateB, 'b')));
      controlsEl.appendChild(groupB);
    } else {
      config.params.forEach(p => controlsEl.appendChild(buildParamControl(p, stateA, 'a')));
    }
  }

  function buildParamControl(p, state, which) {
    const wrap = document.createElement('div');
    wrap.className = 'sim-param';
    wrap.dataset.paramKey = p.key + (which === 'b' ? '_b' : '');
    const formatted = p.format ? p.format(state[p.key]) : state[p.key];

    if (p.type === 'select') {
      wrap.innerHTML = `
        <div class="sim-param-header">
          <span class="sim-param-label">${p.label}</span>
        </div>
        <select>
          ${p.options.map(opt => `<option value="${opt.value}" ${opt.value === state[p.key] ? 'selected' : ''}>${opt.label}</option>`).join('')}
        </select>
      `;
      const sel = wrap.querySelector('select');
      sel.addEventListener('change', () => {
        const v = isNaN(+sel.value) ? sel.value : +sel.value;
        state[p.key] = v;
        recompute();
      });
    } else {
      wrap.innerHTML = `
        <div class="sim-param-header">
          <span class="sim-param-label">${p.label}</span>
          <span class="sim-param-value">${formatted}</span>
        </div>
        <input type="range" min="${p.min}" max="${p.max}" step="${p.step || 1}" value="${state[p.key]}">
        <div class="sim-param-range-labels">
          <span>${p.min}</span>
          <span>${p.max}</span>
        </div>
      `;
      const slider = wrap.querySelector('input[type="range"]');
      const valEl = wrap.querySelector('.sim-param-value');
      slider.addEventListener('input', () => {
        const v = +slider.value;
        state[p.key] = v;
        valEl.textContent = p.format ? p.format(v) : v;
        recompute();
      });
    }
    return wrap;
  }

  function recompute() {
    lastResultA = config.compute(stateA);
    if (compareMode) lastResultB = config.compute(stateB);
    renderKPIs();
    renderChart();
    renderInsight();
  }

  function renderKPIs() {
    if (!lastResultA?.kpis) return;
    kpisEl.innerHTML = '';
    lastResultA.kpis.forEach((k, idx) => {
      const div = document.createElement('div');
      div.className = 'sim-kpi';
      const subText = k.sub || '';
      div.innerHTML = `
        <div class="lbl">${k.label}${compareMode ? ' (A)' : ''}</div>
        <div class="val">${k.value}<span style="font-size:0.6em; color:var(--text-3); margin-left:3px;">${k.unit || ''}</span></div>
        ${subText ? `<div class="sub">${subText}</div>` : ''}
      `;
      kpisEl.appendChild(div);
      if (compareMode && lastResultB?.kpis && lastResultB.kpis[idx]) {
        const kB = lastResultB.kpis[idx];
        const divB = document.createElement('div');
        divB.className = 'sim-kpi compare-b';
        divB.innerHTML = `
          <div class="lbl">${kB.label} (B)</div>
          <div class="val">${kB.value}<span style="font-size:0.6em; color:var(--text-3); margin-left:3px;">${kB.unit || ''}</span></div>
          ${kB.sub ? `<div class="sub">${kB.sub}</div>` : ''}
        `;
        kpisEl.appendChild(divB);
      }
    });
  }

  function renderChart() {
    if (!window.Chart || !lastResultA?.chartData) return;
    const dft = REM.chartDefaults();
    const data = JSON.parse(JSON.stringify(lastResultA.chartData));

    // Add B datasets if compare mode
    if (compareMode && lastResultB?.chartData) {
      lastResultB.chartData.datasets.forEach(ds => {
        const dsB = { ...ds };
        dsB.label = (ds.label || '') + ' (B)';
        if (dsB.borderColor) dsB.borderColor = '#f59e0b';
        if (dsB.backgroundColor) dsB.backgroundColor = 'rgba(245,158,11,0.18)';
        dsB.borderDash = [5, 4];
        data.datasets.push(dsB);
      });
    }

    if (chart) chart.destroy();
    const chartType = lastResultA.chartType || 'line';
    chart = new Chart(canvas, {
      type: chartType === 'waterfall' ? 'bar' : chartType,
      data,
      options: { ...dft, ...(lastResultA.chartOptions || {}) }
    });
  }

  function renderInsight() {
    if (!lastResultA?.insight) {
      insightEl.style.display = 'none';
      return;
    }
    insightEl.style.display = 'block';
    insightEl.innerHTML = `<strong>🎓 Insight:</strong> ${lastResultA.insight}`;
  }

  // ===== Toolbar handlers =====
  container.querySelector('.sim-btn-reset').addEventListener('click', () => {
    config.params.forEach(p => { stateA[p.key] = p.default; stateB[p.key] = p.default; });
    buildControls();
    recompute();
  });

  container.querySelector('.sim-btn-csv').addEventListener('click', () => {
    if (!lastResultA?.chartData) return;
    const rows = [['index']];
    const labels = lastResultA.chartData.labels || [];
    lastResultA.chartData.datasets.forEach(ds => rows[0].push(ds.label || 'data'));
    if (labels.length) {
      labels.forEach((lab, i) => {
        const row = [lab];
        lastResultA.chartData.datasets.forEach(ds => {
          const v = ds.data[i];
          row.push(typeof v === 'object' ? `${v.x},${v.y}` : v);
        });
        rows.push(row);
      });
    } else {
      // scatter
      lastResultA.chartData.datasets[0].data.forEach((d, i) => {
        rows.push([i, typeof d === 'object' ? `${d.x},${d.y}` : d]);
      });
    }
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], {type:'text/csv'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${id}_data.csv`;
    a.click();
  });

  container.querySelector('.sim-btn-png').addEventListener('click', () => {
    if (!chart) return;
    const a = document.createElement('a');
    a.href = chart.toBase64Image();
    a.download = `${id}_chart.png`;
    a.click();
  });

  const compareBtn = container.querySelector('.sim-btn-compare');
  if (compareBtn) {
    compareBtn.addEventListener('click', () => {
      compareMode = !compareMode;
      container.classList.toggle('compare-mode', compareMode);
      compareBtn.textContent = compareMode ? '✕ Exit Compare' : '⚖️ Compare A/B';
      if (!compareMode) lastResultB = null;
      buildControls();
      recompute();
    });
  }

  // Learn mode
  const learnBtn = container.querySelector('.sim-btn-learn');
  const stepText = container.querySelector('.step-text');
  const stepPrev = container.querySelector('.step-prev');
  const stepNext = container.querySelector('.step-next');
  const stepClose = container.querySelector('.step-close');

  function renderLearnStep() {
    if (!config.learningSteps || !config.learningSteps.length) return;
    const s = config.learningSteps[learnStep];
    stepText.innerHTML = `<span class="step-num">Step ${learnStep + 1}/${config.learningSteps.length}</span> ${s.text}`;
    stepPrev.disabled = learnStep === 0;
    stepNext.disabled = learnStep === config.learningSteps.length - 1;

    // Highlight target param
    controlsEl.querySelectorAll('.sim-param').forEach(el => el.classList.remove('highlight'));
    if (s.highlight) {
      const target = controlsEl.querySelector(`[data-param-key="${s.highlight}"]`);
      if (target) target.classList.add('highlight');
    }

    // Apply preset for this step if defined
    if (s.preset) {
      const preset = config.presets?.find(p => p.name === s.preset);
      if (preset) {
        Object.assign(stateA, preset.values);
        buildControls();
        recompute();
        // Re-highlight after rebuild
        if (s.highlight) {
          const target = controlsEl.querySelector(`[data-param-key="${s.highlight}"]`);
          if (target) target.classList.add('highlight');
        }
      }
    }
  }

  learnBtn.addEventListener('click', () => {
    if (!config.learningSteps || !config.learningSteps.length) {
      alert('ยังไม่มี learning steps สำหรับ simulator นี้');
      return;
    }
    learnMode = !learnMode;
    learnBanner.style.display = learnMode ? 'flex' : 'none';
    learnBtn.textContent = learnMode ? '✕ Exit Learn' : '🎓 Learn Mode';
    if (learnMode) {
      learnStep = 0;
      renderLearnStep();
    } else {
      controlsEl.querySelectorAll('.sim-param').forEach(el => el.classList.remove('highlight'));
    }
  });
  stepPrev.addEventListener('click', () => { if (learnStep > 0) { learnStep--; renderLearnStep(); } });
  stepNext.addEventListener('click', () => { if (learnStep < config.learningSteps.length - 1) { learnStep++; renderLearnStep(); } });
  stepClose.addEventListener('click', () => learnBtn.click());

  // Init
  buildControls();
  REM.whenChartReady(() => recompute());

  return {
    recompute,
    getState: () => ({ ...stateA }),
    setState: (newState) => { Object.assign(stateA, newState); buildControls(); recompute(); }
  };
};

window.REM = REM;
