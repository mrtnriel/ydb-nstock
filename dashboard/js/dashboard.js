(() => {
  const { $, esc, num, peso, sum, chart, api, ensureAuth } = window.NS;

  async function loadDashboard() {
    const user = await ensureAuth();
    if (!user) return;
    try {
      const [summary, trends, invSum] = await Promise.all([
        api('/api/dashboard/summary'),
        api('/api/dashboard/sales-trends'),
        api('/api/dashboard/inventory-summary')
      ]);

      const k = summary.kpis;
      const kpiData = [
        ['Total Sales (Latest Day)', peso(k.today_sales), `vs ${peso(k.prev_sales)} prev day (${summary.active_date || ''})`, 'sales-report.html'],
        ['Total Units Sold', num(k.today_units), `${num(k.today_transactions)} completed transactions`, 'sales-report.html'],
        ['Total Transactions', num(k.today_transactions), 'POS + Historical DB', 'sales-report.html'],
        ['Total Inventory Items', num(k.total_ingredients), `${k.normal_stock_count} normal · ${k.high_stock_count} high`, 'inventory.html'],
        ['Low-Stock Ingredients', num(k.low_stock_count), k.low_stock_count ? 'Needs attention' : 'All stocked', 'inventory.html#p1'],
        ['Pending Restock Recs', num(k.pending_recommendations), 'Awaiting manager review', 'replenishment.html']
      ];

      $('#kpis').innerHTML = kpiData.map(([label, val, sub, href]) => `
        <a class="card kpi" href="${href}">
          <div class="kpi-top"><span>${esc(label)}</span></div>
          <strong>${esc(val)}</strong>
          <div class="kpi-sub">${esc(sub)}</div>
        </a>
      `).join('');

      const days = trends.days || [];
      chart($('#trend'), days.map(d => d.sales), days.map(d => d.label), 'line', { ariaLabel: 'Daily sales trend for the last 7 days' });

      const avgDaily = days.length ? Math.round(sum(days.map(d => d.sales)) / days.length) : 0;
      $('#sales-highlights').innerHTML = `
        <div style="border:1px solid var(--soft);border-radius:var(--r-sm);padding:12px">
          <div style="font-size:13px;font-weight:700;color:var(--muted);margin-bottom:8px">Best-Selling Products (7d)</div>
          <ul class="list">${(trends.best_selling || []).map(p => `<li><span>${esc(p.name)}</span><span class="badge inc">${num(p.qty)} ${esc(p.unit)}</span></li>`).join('') || '<li><span>No sales data</span></li>'}</ul>
        </div>
        <div style="border:1px solid var(--soft);border-radius:var(--r-sm);padding:12px">
          <div style="font-size:13px;font-weight:700;color:var(--muted);margin-bottom:8px">Slow-Moving &amp; Weekly Avg</div>
          <ul class="list">
            ${(trends.slow_moving || []).map(p => `<li><span>${esc(p.name)}</span><span class="badge dec">${num(p.qty)} ${esc(p.unit)}</span></li>`).join('')}
            <li><span>Weekly Avg / Day</span><strong>${peso(avgDaily)}</strong></li>
          </ul>
        </div>
      `;

      $('#inv-summary').innerHTML = `
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
          <span class="badge low">Low Stock: ${k.low_stock_count}</span>
          <span class="badge normal">Normal Stock: ${k.normal_stock_count}</span>
          <span class="badge high">High Stock: ${k.high_stock_count}</span>
        </div>
        <div class="grid-2" style="margin-top:0">
          <div>
            <div style="font-size:13px;font-weight:700;color:var(--muted);margin-bottom:6px">Upcoming Shortages</div>
            <ul class="list">
              ${(invSum.shortages || []).map(i => `<li><span>${esc(i.name)}</span><span class="badge low">${i.qty} / ${i.min} ${esc(i.unit)}</span></li>`).join('') || '<li><span>No shortages detected</span></li>'}
            </ul>
          </div>
          <div>
            <div style="font-size:13px;font-weight:700;color:var(--muted);margin-bottom:6px">Recently Updated Ingredients</div>
            <ul class="list">
              ${(invSum.recent_updates || []).map(i => `<li><span>${esc(i.name)}</span><span style="font-size:12.5px;color:var(--muted)">${esc(i.updated)}</span></li>`).join('')}
            </ul>
          </div>
        </div>
      `;

      $('#fc').innerHTML = (summary.forecasts || []).map(f => `
        <li>
          <span>${esc(f.product)}</span>
          <span><strong>${num(f.qty)} ${esc(f.unit)}</strong> <small style="color:var(--muted)">(${esc(f.confidence)})</small></span>
        </li>
      `).join('') || '<li><span>No forecast generated yet</span></li>';

      $('#recs').innerHTML = (summary.recommendations || []).map(r => `
        <li><span>Restock <strong>${esc(r.ingredient)}</strong> <small>(+${r.recommended_qty} ${esc(r.unit)} · ${esc(r.priority)})</small></span></li>
      `).join('') || '<li><span>All ingredient levels covered</span></li>';

      $('#dash-alerts').innerHTML = (summary.alerts || []).map(n => `
        <div class="notif-item ${n.read ? '' : 'unread'}">
          <div class="notif-body">
            <div class="notif-title">
              <span class="badge ${esc(n.severity)}">${esc(n.category)}</span>
              <span>${esc(n.title)}</span>
            </div>
            <div style="font-size:13px;color:var(--ink2)">${esc(n.message)}</div>
            <div class="notif-meta">${esc(n.date)} · <a href="${esc(n.link)}">View</a></div>
          </div>
        </div>
      `).join('') || '<div class="empty-state"><strong>No alerts</strong></div>';

      $('#dash-logs').innerHTML = (summary.logs || []).map(l => `
        <li>
          <div>
            <div style="font-size:13.5px;font-weight:600">${esc(l.action)}</div>
            <div style="font-size:12px;color:var(--muted)">${esc(l.user)} · ${esc(l.category)}</div>
          </div>
          <span style="font-size:12px;color:var(--muted);white-space:nowrap">${esc(l.timestamp)}</span>
        </li>
      `).join('');
    } catch (err) {
      console.error(err);
    }
  }

  loadDashboard();
  window.addEventListener('nstock:sync', loadDashboard);
})();
