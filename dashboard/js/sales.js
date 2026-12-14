(() => {
  const { $, esc, num, peso, peso2, sum, chart, dataTable, tabs, api, ensureAuth, toast } = window.NS;
  tabs($('.tabs'));

  const TREND_LABELS = { inc: 'Increasing', dec: 'Decreasing', stable: 'Stable' };
  const badge = v => `<span class="badge ${esc(v)}">${TREND_LABELS[v] || esc(v)}</span>`;

  async function loadSales() {
    const user = await ensureAuth();
    if (!user) return;
    const n = Number($('#range').value || 7);
    const [summary, fcData, explanations] = await Promise.all([
      api(`/api/sales/summary?days=${n}`),
      api('/api/forecasts'),
      api('/api/forecasts/explanations')
    ]);

    const slice = summary.days || [];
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

  $('#range').onchange = loadSales;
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
