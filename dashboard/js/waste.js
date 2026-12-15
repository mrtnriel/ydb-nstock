(() => {
  const { $, esc, num, sum, chart, dataTable, tabs, modal, api, ensureAuth, toast, validateForm } = window.NS;
  tabs($('.tabs'));

  const syncRemaining = () => {
    const p = Number($('#lo-prod-qty').value || 0);
    const s = Number($('#lo-sold-qty').value || 0);
    $('#lo-rem-qty').value = Math.max(0, p - s);
  };
  $('#lo-prod-qty').oninput = syncRemaining;
  $('#lo-sold-qty').oninput = syncRemaining;

  async function loadAll() {
    const user = await ensureAuth();
    if (!user) return;
    const [prods, data] = await Promise.all([api('/api/products'), api('/api/waste')]);

    const prodOpts = prods.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    if (!$('#lo-prod').innerHTML) $('#lo-prod').innerHTML = prodOpts;
    if (!$('#w-prod').innerHTML) $('#w-prod').innerHTML = prodOpts;
    if (!$('#lo-date').value) $('#lo-date').value = '2026-12-13';
    if (!$('#w-date').value) $('#w-date').value = '2026-12-13';
    $('#lo-by').value = user.full_name;

    const waste = data.waste || [];
    const leftovers = data.leftovers || [];
    const totalWaste = sum(waste.map(w => w.qty));
    const totalLeft = sum(leftovers.map(l => l.qty));

    $('#waste-kpis').innerHTML = [
      ['Total Discarded Waste', `${num(totalWaste)} pcs`, 'Confirmed waste records'],
      ['Total Leftovers', `${num(totalLeft)} pcs`, 'Unsold, not yet discarded'],
      ['Waste Records', num(waste.length), 'Logged incidents'],
      ['Leftover Entries', num(leftovers.length), 'End-of-day counts']
    ].map(([l, v, s]) => `<div class="card kpi"><div class="kpi-top"><span>${esc(l)}</span></div><strong>${esc(v)}</strong><div class="kpi-sub">${esc(s)}</div></div>`).join('');

    $('#waste-recent').innerHTML = waste.slice(0, 5).map(w => `
      <li>
        <div><strong>${esc(w.product)}</strong> <small style="color:var(--muted)">(${esc(w.reason)})</small></div>
        <span class="badge dec">${num(w.qty)} pcs</span>
      </li>
    `).join('');

    $('#leftover-recent').innerHTML = leftovers.slice(0, 5).map(l => `
      <li>
        <div><strong>${esc(l.product)}</strong> <small style="color:var(--muted)">(${esc(l.date)})</small></div>
        <span class="badge stable">${num(l.qty)} remaining</span>
      </li>
    `).join('');

    dataTable($('#lo-table'), [
      { k: 'date', l: 'Date' },
      { k: 'product', l: 'Product' },
      { k: 'produced', l: 'Produced', num: true },
      { k: 'sold', l: 'Sold', num: true },
      { k: 'qty', l: 'Remaining', f: v => `<strong>${num(v)}</strong>`, num: true },
      { k: 'by', l: 'Recorded By' }
    ], leftovers);

    dataTable($('#waste-table'), [
      { k: 'date', l: 'Date' },
      { k: 'product', l: 'Product' },
      { k: 'qty', l: 'Wasted', f: v => `<span class="badge dec">${num(v)}</span>`, num: true },
      { k: 'reason', l: 'Reason' },
      { k: 'remarks', l: 'Remarks', f: v => esc(v || '—') }
    ], waste);

    const byDate = {};
    waste.slice(0, 30).forEach(w => { byDate[w.date] = (byDate[w.date] || 0) + w.qty; });
    const dates = Object.keys(byDate).sort().slice(-7);
    chart(
      $('#waste-chart'),
      dates.map(d => byDate[d]),
      dates.map(d => d.slice(5)),
      'bar',
      { color: '#c62828', prefix: '', fmtY: v => `${v} pcs`, fmtTip: v => `${v} pcs`, step: 5, ariaLabel: 'Daily waste chart' }
    );

    const byProd = {};
    waste.forEach(w => { byProd[w.product] = (byProd[w.product] || 0) + w.qty; });
    const topProd = Object.entries(byProd).sort((a, b) => b[1] - a[1]).slice(0, 8);
    $('#waste-top-products').innerHTML = topProd.map(([p, q]) => `
      <li><span>${esc(p)}</span><span class="badge dec">${num(q)} pcs wasted</span></li>
    `).join('') || '<li><span>No waste recorded</span></li>';
  }

  $('#leftover-form').onsubmit = e => {
    e.preventDefault();
    if (!validateForm(e.target)) return;
    const prodName = $('#lo-prod').selectedOptions[0]?.textContent || 'Product';
    const produced = Number($('#lo-prod-qty').value);
    const sold = Number($('#lo-sold-qty').value);
    const rem = Math.max(0, produced - sold);
    modal.confirm({
      title: 'Confirm Leftover Record',
      message: `Save end-of-day leftover count for "${prodName}" on ${$('#lo-date').value}: Produced ${produced}, Sold ${sold}, Remaining ${rem}?`,
      confirmText: 'Save Leftover',
      onConfirm: async () => {
        try {
          await api('/api/leftovers', {
            method: 'POST',
            body: {
              product_id: Number($('#lo-prod').value),
              date: $('#lo-date').value,
              produced,
              sold
            }
          });
          e.target.reset();
          toast('Leftover record saved');
          await loadAll();
        } catch (err) { toast(err.message); }
      }
    });
  };

  $('#waste-form').onsubmit = e => {
    e.preventDefault();
    if (!validateForm(e.target)) return;
    const prodName = $('#w-prod').selectedOptions[0]?.textContent || 'Product';
    const qty = Number($('#w-qty').value);
    const date = $('#w-date').value;
    const reason = $('#w-reason').value;
    const remarks = $('#w-remarks').value.trim();
    modal.confirm({
      title: 'Confirm Waste Record',
      message: `Record ${qty} wasted units of "${prodName}" on ${date} (${reason})?`,
      confirmText: 'Save Waste Record',
      danger: true,
      onConfirm: async () => {
        try {
          await api('/api/waste', {
            method: 'POST',
            body: {
              product_id: Number($('#w-prod').value),
              qty,
              date,
              reason,
              remarks
            }
          });
          e.target.reset();
          toast('Waste record saved');
          await loadAll();
        } catch (err) { toast(err.message); }
      }
    });
  };

  loadAll().catch(e => toast(e.message));
})();
