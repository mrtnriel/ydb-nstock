(() => {
  const { $, esc, num, peso, peso2, sum, chart, dataTable, tabs, csv, api, ensureAuth, toast } = window.NS;
  tabs($('.tabs'));

  $('#btn-print').onclick = () => window.print();

  async function loadReports() {
    const user = await ensureAuth();
    if (!user) return;
    const from = $('#rep-from').value || '2026-12-07';
    const to = $('#rep-to').value || '2026-12-13';
    const qs = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

    const [daily, sales, inv, fc, waste] = await Promise.all([
      api(`/api/reports/daily${qs}`),
      api(`/api/reports/sales${qs}`),
      api('/api/reports/inventory'),
      api('/api/reports/forecast'),
      api(`/api/reports/waste${qs}`)
    ]);

    // A. Daily Operational
    $('#rep-daily-kpis').innerHTML = [
      ['Daily Sales', peso(daily.total_sales)],
      ['Products Sold', num(daily.total_units)],
      ['Low-Stock Items', num(daily.low_stock.length)],
      ['Waste / Leftovers', `${daily.waste_qty} wasted · ${daily.leftover_qty} leftover`]
    ].map(([l, v]) => `<div class="card kpi"><div class="kpi-top"><span>${esc(l)}</span></div><strong>${esc(v)}</strong></div>`).join('');

    dataTable($('#daily'), [
      { k: 'rank', l: 'Rank', num: true },
      { k: 'name', l: 'Product' },
      { k: 'units', l: 'Units Sold', f: num, num: true },
      { k: 'sales', l: 'Total Sales', f: peso, num: true }
    ], daily.products);

    $('#rep-daily-inv').innerHTML = [
      ...daily.low_stock.map(i => `<li><span>${esc(i.name)} (Low Stock)</span><span class="badge low">${i.qty} / ${i.min} ${esc(i.unit)}</span></li>`),
      ...inv.replenishments.filter(r => r.status === 'Pending').slice(0, 5).map(r => `<li><span>Restock Rec: ${esc(r.ingredient)}</span><span class="badge pending">+${r.recommended_qty} ${esc(r.unit)}</span></li>`)
    ].join('') || '<li><span>All stock levels healthy</span></li>';

    // B. Sales Report
    dataTable($('#weekly'), [
      { k: 'rank', l: 'Rank', num: true },
      { k: 'name', l: 'Product' },
      { k: 'units', l: 'Units Sold', f: num, num: true },
      { k: 'sales', l: 'Total Revenue', f: peso, num: true }
    ], sales.products);

    chart($('#bar'), sales.days.map(d => d.sales), sales.days.map(d => d.label), 'bar', { ariaLabel: 'Sales report chart' });
    $('#wstats').innerHTML = `
      <div><span>Total Revenue</span><strong>${peso2(sum(sales.days.map(d => d.sales)))}</strong></div>
      <div><span>Total Units Sold</span><strong>${num(sum(sales.products.map(p => p.units)))}</strong></div>
      <div><span>Best Selling</span><strong>${esc(sales.products[0]?.name || '—')}</strong></div>
      <div><span>Slowest Moving</span><strong>${esc(sales.products[sales.products.length - 1]?.name || '—')}</strong></div>
    `;

    // C. Inventory Report
    dataTable($('#inv'), [
      { k: 'name', l: 'Ingredient' },
      { k: 'qty', l: 'In Stock', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
      { k: 'min', l: 'Min Level', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
      { k: 'max', l: 'Max Level', f: (v, o) => (v ? `${num(v)} ${esc(o.unit)}` : '—'), num: true },
      { k: 'status_cls', l: 'Status', f: (_, o) => `<span class="badge ${esc(o.status_cls)}">${esc(o.status)}</span>` }
    ], inv.stocks);

    dataTable($('#rep-movs'), [
      { k: 'date', l: 'Date' },
      { k: 'ingredient', l: 'Ingredient' },
      { k: 'type', l: 'Type' },
      { k: 'qty', l: 'Qty', f: (v, o) => `${v > 0 ? '+' : ''}${num(v)} ${esc(o.unit)}`, num: true }
    ], inv.movements);

    dataTable($('#rep-recs'), [
      { k: 'ingredient', l: 'Ingredient' },
      { k: 'recommended_qty', l: 'Rec Qty', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
      { k: 'status', l: 'Status', f: v => `<span class="badge ${v === 'Approved' ? 'approved' : v === 'Rejected' ? 'rejected' : 'pending'}">${esc(v)}</span>` }
    ], inv.replenishments);

    // D. Forecast Report
    dataTable($('#rep-fc-table'), [
      { k: 'name', l: 'Product' },
      { k: 'predicted', l: 'Predicted Qty', f: (v, o) => `<strong>${num(v)} ${esc(o.unit)}</strong>`, num: true },
      { k: 'recent_avg', l: '7-Day Avg', f: (v, o) => `${v} ${esc(o.unit)}`, num: true },
      { k: 'confidence', l: 'Confidence' }
    ], fc.products || []);

    dataTable($('#rep-fc-ing'), [
      { k: 'ingredient', l: 'Ingredient' },
      { k: 'current', l: 'Current Stock', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
      { k: 'forecast_need', l: 'Projected 3-Day Need', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
      { k: 'recommended', l: 'Recommended Order', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true }
    ], fc.ingredients || []);

    // E. Waste Report
    const totalWaste = sum(waste.waste.map(w => w.qty));
    const totalLeft = sum(waste.leftovers.map(l => l.remaining));
    $('#rep-waste-kpis').innerHTML = [
      ['Total Recorded Waste', `${num(totalWaste)} pcs`],
      ['Total Unsold Leftovers', `${num(totalLeft)} pcs`],
      ['Waste Incidents', num(waste.waste.length)],
      ['Leftover Entries', num(waste.leftovers.length)]
    ].map(([l, v]) => `<div class="card kpi"><div class="kpi-top"><span>${esc(l)}</span></div><strong>${esc(v)}</strong></div>`).join('');

    dataTable($('#rep-waste-table'), [
      { k: 'date', l: 'Date' },
      { k: 'product', l: 'Product' },
      { k: 'qty', l: 'Wasted Qty', num: true },
      { k: 'reason', l: 'Reason' }
    ], waste.waste);

    dataTable($('#rep-leftover-table'), [
      { k: 'date', l: 'Date' },
      { k: 'product', l: 'Product' },
      { k: 'produced', l: 'Produced', num: true },
      { k: 'sold', l: 'Sold', num: true },
      { k: 'remaining', l: 'Leftover', num: true }
    ], waste.leftovers);

    // CSV Downloads
    $('[data-dl="daily"]').onclick = () => csv(`daily-report-${daily.date}.csv`, ['Rank', 'Product', 'Units Sold', 'Total Sales'], daily.products.map(o => [o.rank, o.name, o.units, o.sales]));
    $('[data-dl="sales"]').onclick = () => csv(`sales-report-${from}-to-${to}.csv`, ['Date', 'Total Sales'], sales.days.map(d => [d.date, d.sales]));
    $('[data-dl="inv"]').onclick = () => csv('inventory-report.csv', ['Ingredient', 'Qty', 'Unit', 'Min', 'Max', 'Status'], inv.stocks.map(i => [i.name, i.qty, i.unit, i.min, i.max || '', i.status]));
    $('[data-dl="forecast"]').onclick = () => csv('forecast-report.csv', ['Product', 'Predicted', 'Recent Avg', 'Confidence'], (fc.products || []).map(p => [p.name, p.predicted, p.recent_avg, p.confidence]));
    $('[data-dl="waste"]').onclick = () => csv(`waste-report-${from}-to-${to}.csv`, ['Date', 'Product', 'Wasted Qty', 'Reason'], waste.waste.map(w => [w.date, w.product, w.qty, w.reason]));
  }

  $('#rep-from').onchange = loadReports;
  $('#rep-to').onchange = loadReports;
  loadReports().catch(e => toast(e.message));
  window.addEventListener('nstock:sync', loadReports);
})();
