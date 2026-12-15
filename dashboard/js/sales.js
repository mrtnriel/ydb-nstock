(() => {
  const { $, $$, esc, icon, num, peso, peso2, sum, chart, dataTable, tabs, api, ensureAuth, toast } = window.NS;
  tabs($('.tabs'));

  const TREND_LABELS = { inc: 'Increasing', dec: 'Decreasing', stable: 'Stable' };
  const badge = v => `<span class="badge ${esc(v)}">${TREND_LABELS[v] || esc(v)}</span>`;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTHS_S = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  let selectedFrom = '';
  let selectedTo = '';
  let calYear = 2026;
  let calMonth = 11; // 0-indexed (11 = Dec)
  let pickStart = '';
  let pickEnd = '';
  let hoverIso = '';

  const fmtRangeLabel = (a, b) => {
    if (!a || !b) return 'Select Date Range';
    const [ay, am, ad] = a.split('-').map(Number);
    const [by, bm, bd] = b.split('-').map(Number);
    if (a === b) return `${MONTHS_S[am - 1]} ${ad}, ${ay}`;
    if (ay === by) return `${MONTHS_S[am - 1]} ${ad} – ${MONTHS_S[bm - 1]} ${bd}, ${by}`;
    return `${MONTHS_S[am - 1]} ${ad}, ${ay} – ${MONTHS_S[bm - 1]} ${bd}, ${by}`;
  };

  function updateTriggerLabel() {
    const lbl = $('#sr-drp-label');
    if (lbl) lbl.textContent = fmtRangeLabel(selectedFrom, selectedTo);
  }

  function updateCalendarClasses() {
    const pop = $('#sr-drp-pop');
    if (!pop) return;
    const a = pickStart;
    const b = pickEnd || (pickStart && hoverIso ? hoverIso : '');
    const rStart = a && b ? (a <= b ? a : b) : a;
    const rEnd = a && b ? (a <= b ? b : a) : '';

    $$('.drp-day[data-iso]', pop).forEach(btn => {
      const iso = btn.dataset.iso;
      const isEdge = iso === rStart || iso === rEnd;
      const isInRange = !!(rStart && rEnd && iso > rStart && iso < rEnd);
      btn.classList.toggle('is-edge', isEdge);
      btn.classList.toggle('is-in-range', isInRange && !isEdge);
    });

    const hintEl = $('#drp-hint', pop);
    const previewEl = $('#drp-preview', pop);
    if (hintEl) hintEl.textContent = pickStart && !pickEnd ? 'Click end date' : 'Click start date';
    if (previewEl) previewEl.textContent = rStart ? fmtRangeLabel(rStart, rEnd || rStart) : '';
  }

  function renderCalendar() {
    const pop = $('#sr-drp-pop');
    if (!pop) return;
    const firstDow = new Date(Date.UTC(calYear, calMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();
    const prevDays = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate();
    const pad = n => String(n).padStart(2, '0');

    let cells = '';
    for (let i = firstDow - 1; i >= 0; i--) {
      cells += `<button type="button" class="drp-day is-muted" disabled>${prevDays - i}</button>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calYear}-${pad(calMonth + 1)}-${pad(d)}`;
      cells += `<button type="button" class="drp-day" data-iso="${iso}">${d}</button>`;
    }

    pop.innerHTML = `
      <div class="drp-head">
        <button type="button" class="drp-nav" data-cal-nav="-1" aria-label="Previous month">&lsaquo;</button>
        <strong>${MONTHS[calMonth]} ${calYear}</strong>
        <button type="button" class="drp-nav" data-cal-nav="1" aria-label="Next month">&rsaquo;</button>
      </div>
      <div class="drp-weekdays"><span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span></div>
      <div class="drp-days">${cells}</div>
      <div class="drp-foot">
        <span id="drp-hint"></span>
        <span id="drp-preview"></span>
      </div>
    `;
    updateCalendarClasses();
  }

  if ($('#sr-drp-pop')) {
    const pop = $('#sr-drp-pop');
    pop.addEventListener('mouseover', e => {
      const dayBtn = e.target.closest('.drp-day[data-iso]');
      if (!dayBtn || !pickStart || pickEnd) return;
      if (hoverIso !== dayBtn.dataset.iso) {
        hoverIso = dayBtn.dataset.iso;
        updateCalendarClasses();
      }
    });
    pop.addEventListener('click', e => {
      e.stopPropagation();
      const navBtn = e.target.closest('[data-cal-nav]');
      if (navBtn) {
        calMonth += Number(navBtn.dataset.calNav);
        if (calMonth < 0) { calMonth = 11; calYear -= 1; }
        else if (calMonth > 11) { calMonth = 0; calYear += 1; }
        renderCalendar();
        return;
      }
      const dayBtn = e.target.closest('.drp-day[data-iso]');
      if (!dayBtn) return;
      const iso = dayBtn.dataset.iso;
      if (!pickStart || pickEnd) {
        pickStart = iso;
        pickEnd = '';
        hoverIso = '';
        updateCalendarClasses();
      } else {
        const s = pickStart <= iso ? pickStart : iso;
        const t = pickStart <= iso ? iso : pickStart;
        pickStart = s;
        pickEnd = t;
        selectedFrom = s;
        selectedTo = t;
        hoverIso = '';
        updateTriggerLabel();
        closeCal();
        loadSales().catch(err => toast(err.message));
      }
    });
  }

  function closeCal() {
    const pop = $('#sr-drp-pop');
    const btn = $('#sr-drp-btn');
    if (pop) pop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  if ($('#sr-drp-icon')) $('#sr-drp-icon').innerHTML = icon('cal', 15);
  if ($('#sr-drp-btn')) {
    $('#sr-drp-btn').onclick = e => {
      e.stopPropagation();
      const pop = $('#sr-drp-pop');
      const willOpen = pop.hidden;
      if (willOpen) {
        pickStart = selectedFrom;
        pickEnd = selectedTo;
        hoverIso = '';
        if (selectedTo) {
          const [y, m] = selectedTo.split('-').map(Number);
          calYear = y;
          calMonth = m - 1;
        }
        renderCalendar();
      }
      pop.hidden = !willOpen;
      $('#sr-drp-btn').setAttribute('aria-expanded', String(willOpen));
    };
    document.addEventListener('click', e => {
      if (!e.target.closest('#sr-drp')) closeCal();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeCal();
    });
  }

  async function loadSales() {
    const user = await ensureAuth();
    if (!user) return;

    const summaryUrl = (selectedFrom && selectedTo)
      ? `/api/sales/summary?from=${encodeURIComponent(selectedFrom)}&to=${encodeURIComponent(selectedTo)}`
      : '/api/sales/summary?days=7';

    const [summary, fcData, explanations] = await Promise.all([
      api(summaryUrl),
      api('/api/forecasts'),
      api('/api/forecasts/explanations')
    ]);

    if ((!selectedFrom || !selectedTo) && summary.from && summary.to) {
      selectedFrom = summary.from;
      selectedTo = summary.to;
      updateTriggerLabel();
    }

    const qOverview = ($('#q-overview')?.value || '').trim().toLowerCase();
    const rawSlice = summary.days || [];
    const slice = qOverview
      ? rawSlice.filter(d => d.label.toLowerCase().includes(qOverview) || d.date.includes(qOverview))
      : rawSlice;
    const totalSales = sum(slice.map(d => d.sales));
    const totalUnits = sum(slice.map(d => d.units));
    const totalTx = sum(slice.map(d => d.tx));
    const avgSales = slice.length ? Math.round(totalSales / slice.length) : 0;
    const prevSales = summary.prev_period_sales || 0;
    const diffPct = prevSales ? Math.round(((totalSales - prevSales) / prevSales) * 100) : 0;

    $('#sales-kpis').innerHTML = [
      ['Total Sales', peso2(totalSales)],
      ['Total Units Sold', num(totalUnits)],
      ['Number of Transactions', num(totalTx)],
      ['Average Daily Sales', peso(avgSales)]
    ].map(([l, v]) => `<div class="card kpi"><div class="kpi-top"><span>${esc(l)}</span></div><strong>${esc(v)}</strong></div>`).join('');

    chart($('#bar'), slice.map(d => d.sales), slice.map(d => d.label), 'bar', { ariaLabel: 'Sales overview bar chart' });
    $('#stats').innerHTML = `
      <div><span>Period Total</span><strong>${peso2(totalSales)}</strong></div>
      <div><span>Avg Transaction Value</span><strong>${peso2(totalTx ? totalSales / totalTx : 0)}</strong></div>
      <div><span>Period Comparison</span><strong style="color:${diffPct >= 0 ? 'var(--inc)' : 'var(--dec)'}">${diffPct >= 0 ? '+' : ''}${diffPct}%</strong></div>
    `;

    // B. Product Performance
    const products = (summary.products || []).map(p => ({
      ...p,
      perfStatus: p.units >= 150 ? 'Top Performer' : p.units >= 60 ? 'Steady' : 'Needs Review'
    }));
    const cats = [...new Set(products.map(p => p.category).filter(Boolean))];
    const catSel = $('#cat-filter');
    if (catSel.options.length <= 1) {
      catSel.innerHTML = '<option value="">All Categories</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    }

    const perfTable = dataTable(
      $('#perf'),
      [
        { k: 'name', l: 'Product Name' },
        { k: 'category', l: 'Category' },
        { k: 'price', l: 'Unit Price', f: peso2, num: true },
        { k: 'units', l: 'Quantity Sold', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
        { k: 'sales', l: 'Total Sales', f: peso, num: true },
        { k: 'trend', l: 'Sales Trend', f: badge },
        { k: 'perfStatus', l: 'Status', f: v => `<span class="badge ${v === 'Top Performer' ? 'inc' : v === 'Steady' ? 'stable' : 'dec'}">${esc(v)}</span>` }
      ],
      products,
      {
        search: '#q1',
        sort: 'sales',
        filterFn: o => (!catSel.value || o.category === catSel.value) && (!$('#trend-filter').value || o.trend === $('#trend-filter').value)
      }
    );
    catSel.onchange = () => perfTable.refresh();
    $('#trend-filter').onchange = () => perfTable.refresh();

    // C. Sales Trends
    const weekly = summary.weekly || [];
    const monthly = summary.monthly || [];
    const drawTrend = () => {
      const mode = $('#trend-period').value;
      if (mode === 'monthly') {
        $('#trend-title').textContent = 'Monthly Sales Trend (Last 6 Months)';
        chart($('#trend-chart'), monthly.map(m => m.sales), monthly.map(m => m.label), 'line', { ariaLabel: 'Monthly sales trend' });
      } else if (mode === 'weekly') {
        $('#trend-title').textContent = 'Weekly Sales Trend (Last 4 Weeks)';
        chart($('#trend-chart'), weekly.map(w => w.sales), weekly.map(w => w.label), 'bar', { ariaLabel: 'Weekly sales trend' });
      } else {
        $('#trend-title').textContent = 'Daily Sales Trend';
        chart($('#trend-chart'), slice.map(d => d.sales), slice.map(d => d.label), 'line', { ariaLabel: 'Daily sales trend' });
      }
    };
    $('#trend-period').onchange = drawTrend;
    drawTrend();

    const sorted = [...products].sort((a, b) => b.units - a.units);
    $('#best-products').innerHTML = sorted.slice(0, 5).map(p => `<li><span>${esc(p.name)}</span><span class="badge inc">${num(p.units)} ${esc(p.unit)}</span></li>`).join('');
    $('#slow-products').innerHTML = [...sorted].reverse().slice(0, 5).map(p => `<li><span>${esc(p.name)}</span><span class="badge dec">${num(p.units)} ${esc(p.unit)}</span></li>`).join('');

    // D. Product Forecast
    const details = fcData.details || [];
    const fcMeta = fcData.forecast;
    dataTable(
      $('#pf'),
      [
        { k: 'name', l: 'Product Name' },
        { k: 'recent_avg', l: '7-Day Avg', f: (v, o) => `${v} ${esc(o.unit)}`, num: true },
        { k: 'predicted_qty', l: 'Expected Quantity', f: (v, o) => `<strong>${num(v)} ${esc(o.unit)}</strong>`, num: true },
        { k: 'diff', l: 'vs Recent Avg', f: v => `<span class="badge ${v > 0 ? 'inc' : v < 0 ? 'dec' : 'stable'}">${v > 0 ? '+' : ''}${v}</span>`, num: true },
        { k: 'confidence', l: 'Reliability Indicator' }
      ],
      details,
      { search: '#q3', sort: 'predicted_qty' }
    );

    // E. Forecast Explanation
    $('#why-cards').innerHTML = (explanations || []).map(ex => `
      <div style="border:1px solid var(--soft);border-radius:var(--r-sm);padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
          <strong style="font-size:15px">${esc(ex.product)} (${num(ex.predicted_qty)} ${esc(ex.unit)})</strong>
          <span class="badge info">${esc(ex.confidence)}</span>
        </div>
        <p style="margin:0 0 8px;font-size:13.5px;color:var(--ink2)">${esc(ex.explanation)}</p>
        <div style="font-size:12px;color:var(--muted)">Method: ${esc(fcMeta?.method || 'Local Weighted Moving Average')}</div>
      </div>
    `).join('');
  }

  if ($('#q-overview')) $('#q-overview').oninput = () => loadSales().catch(e => toast(e.message));
  const genBtn = $('#btn-gen-fc');
  if (genBtn) {
    genBtn.onclick = async () => {
      genBtn.disabled = true;
      genBtn.textContent = 'Generating…';
      try {
        const res = await api('/api/forecasts/generate', { method: 'POST', body: { horizon_days: 1 } });
        toast(`Forecast generated for ${res.forecast_date}`);
        await loadSales();
      } catch (err) {
        toast(err.message);
      } finally {
        genBtn.disabled = false;
        genBtn.textContent = 'Generate Local Forecast';
      }
    };
  }
  loadSales().catch(e => toast(e.message));
  window.addEventListener('nstock:sync', loadSales);
})();
