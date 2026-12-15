(() => {
  const { $, esc, num, peso, sum, icon, chart, api, ensureAuth } = window.NS;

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
      const salesDiff = k.prev_sales ? Math.round(((k.today_sales - k.prev_sales) / k.prev_sales) * 100) : 0;
      const salesSub = k.prev_sales
        ? `${salesDiff >= 0 ? '+' : ''}${salesDiff}% vs ${peso(k.prev_sales)} prev`
        : (summary.active_date || 'Latest day');

      const kpiData = [
        {
          label: 'Latest Sales',
          val: peso(k.today_sales),
          sub: salesSub,
          href: 'sales-report.html',
          ic: 'trend',
          tone: 'green',
          cardCls: ''
        },
        {
          label: 'Units Sold',
          val: num(k.today_units),
          sub: `${num(k.today_transactions)} transactions`,
          href: 'sales-report.html',
          ic: 'receipt',
          tone: 'blue',
          cardCls: ''
        },
        {
          label: 'Inventory Items',
          val: num(k.total_ingredients),
          sub: `${k.normal_stock_count} normal · ${k.high_stock_count} high`,
          href: 'inventory.html',
          ic: 'box',
          tone: 'green',
          cardCls: ''
        },
        {
          label: 'Low Stock',
          val: num(k.low_stock_count),
          sub: k.low_stock_count ? 'Needs restock' : 'All stocked',
          href: 'inventory.html#p1',
          ic: 'alert',
          tone: k.low_stock_count ? 'danger' : 'green',
          cardCls: k.low_stock_count ? 'kpi-danger' : ''
        },
        {
          label: 'Pending Restocks',
          val: num(k.pending_recommendations),
          sub: k.pending_recommendations ? 'Awaiting review' : 'All reviewed',
          href: 'replenishment.html#p4',
          ic: 'cart',
          tone: k.pending_recommendations ? 'warn' : 'green',
          cardCls: k.pending_recommendations ? 'kpi-warn' : ''
        }
      ];

      $('#kpis').innerHTML = kpiData.map(item => `
        <a class="card kpi ${item.cardCls}" href="${item.href}">
          <div class="kpi-top">
            <span>${esc(item.label)}</span>
            <span class="kpi-icon ${item.tone}">${icon(item.ic, 16)}</span>
          </div>
          <strong>${esc(item.val)}</strong>
          <div class="kpi-sub">${esc(item.sub)}</div>
        </a>
      `).join('');

      const qaEl = $('#quick-actions');
      if (qaEl) {
        qaEl.innerHTML = `
          <a class="qa-btn" href="inventory.html#p3">
            <span class="qa-icon">${icon('box', 17)}</span>
            <span class="qa-text"><span>Log Delivery</span><small>Incoming stock</small></span>
          </a>
          <a class="qa-btn" href="replenishment.html#p4">
            <span class="qa-icon warn">${icon('cart', 17)}</span>
            <span class="qa-text"><span>Restocks</span><small>${k.pending_recommendations} pending review</small></span>
          </a>
          <a class="qa-btn" href="waste-monitoring.html#p1">
            <span class="qa-icon danger">${icon('trash', 17)}</span>
            <span class="qa-text"><span>Leftovers</span><small>Waste &amp; unsold</small></span>
          </a>
          <a class="qa-btn" href="reports.html">
            <span class="qa-icon info">${icon('file', 17)}</span>
            <span class="qa-text"><span>Reports</span><small>CSV &amp; print</small></span>
          </a>
        `;
      }

      const days = trends.days || [];
      chart($('#trend'), days.map(d => d.sales), days.map(d => d.label), 'line', {
        ariaLabel: 'Daily sales trend for the last 7 days',
        color: '#c88a12'
      });

      const avgDaily = days.length ? Math.round(sum(days.map(d => d.sales)) / days.length) : 0;
      $('#sales-highlights').innerHTML = `
        <div class="sub-panel">
          <div class="sub-panel-title">Best-Selling Products (7d)</div>
          <ul class="list">${(trends.best_selling || []).map(p => `<li><span>${esc(p.name)}</span><span class="badge inc">${num(p.qty)} ${esc(p.unit)}</span></li>`).join('') || '<li><span>No sales data</span></li>'}</ul>
        </div>
        <div class="sub-panel">
          <div class="sub-panel-title">Slow-Moving &amp; Weekly Avg</div>
          <ul class="list">
            ${(trends.slow_moving || []).map(p => `<li><span>${esc(p.name)}</span><span class="badge dec">${num(p.qty)} ${esc(p.unit)}</span></li>`).join('')}
            <li><span>Weekly Avg / Day</span><strong class="tabular">${peso(avgDaily)}</strong></li>
          </ul>
        </div>
      `;

      $('#inv-summary').innerHTML = `
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
          <span class="badge low">Low Stock: ${k.low_stock_count}</span>
          <span class="badge normal">Normal: ${k.normal_stock_count}</span>
          <span class="badge high">High Stock: ${k.high_stock_count}</span>
        </div>
        <div class="grid-2" style="margin-top:0">
          <div class="sub-panel">
            <div class="sub-panel-title">Upcoming Shortages</div>
            <ul class="list">
              ${(invSum.shortages || []).map(i => `<li><span>${esc(i.name)}</span><span class="badge low">${i.qty} / ${i.min} ${esc(i.unit)}</span></li>`).join('') || '<li><span>No shortages detected</span></li>'}
            </ul>
          </div>
          <div class="sub-panel">
            <div class="sub-panel-title">Recently Updated</div>
            <ul class="list">
              ${(invSum.recent_updates || []).map(i => `<li><span>${esc(i.name)}</span><span class="list-sub">${esc(i.updated)}</span></li>`).join('')}
            </ul>
          </div>
        </div>
      `;

      $('#fc').innerHTML = (summary.forecasts || []).map(f => `
        <li>
          <span>${esc(f.product)}</span>
          <span class="tabular"><strong>${num(f.qty)} ${esc(f.unit)}</strong> <small class="list-sub">(${esc(f.confidence)})</small></span>
        </li>
      `).join('') || '<li><span>No forecast generated yet</span></li>';

      $('#recs').innerHTML = (summary.recommendations || []).map(r => `
        <li><span>Restock <strong>${esc(r.ingredient)}</strong> <small>(+${r.recommended_qty} ${esc(r.unit)} · ${esc(r.priority)})</small></span></li>
      `).join('') || '<li><span>All ingredient levels covered</span></li>';

      $('#dash-alerts').innerHTML = (summary.alerts || []).map(n => `
        <div class="notif-item ${n.read ? '' : 'unread'}">
          <div class="notif-body">
            <div class="notif-title">
              <span class="notif-title-text">${!n.read ? '<span class="unread-dot" role="img" aria-label="Unread" title="Unread"></span>' : ''}${esc(n.title)}</span>
              <span class="badge ${esc(n.severity)}">${esc(n.category)}</span>
            </div>
            <div style="font-size:13px;color:var(--ink2)">${esc(n.message)}</div>
            <div class="notif-meta">${esc(n.date)} · <a href="${esc(n.link)}">Open →</a></div>
          </div>
        </div>
      `).join('') || '<div class="empty-state"><strong>No active alerts</strong><p>All operations look good.</p></div>';

      $('#dash-logs').innerHTML = (summary.logs || []).map(l => `
        <li>
          <div style="min-width:0">
            <div style="font-size:13.5px;font-weight:600">${esc(l.action)}</div>
            <div class="list-sub">${esc(l.user)} · ${esc(l.category)}</div>
          </div>
          <span class="list-sub" style="white-space:nowrap">${esc(l.timestamp)}</span>
        </li>
      `).join('');
    } catch (err) {
      console.error(err);
    }
  }

  loadDashboard();
  window.addEventListener('nstock:sync', loadDashboard);
})();
