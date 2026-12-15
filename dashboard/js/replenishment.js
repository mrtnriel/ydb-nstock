(() => {
  const { $, esc, num, dataTable, tabs, modal, api, ensureAuth, toast, refreshNavBadges, validateForm } = window.NS;
  tabs($('.tabs'));

  const prioBadge = p => `<span class="badge ${p === 'High' ? 'high-prio' : 'medium-prio'}">${esc(p)}</span>`;
  const statusBadge = s => `<span class="badge ${s === 'Approved' ? 'approved' : s === 'Rejected' ? 'rejected' : s === 'Modified' ? 'modified' : 'pending'}">${esc(s)}</span>`;

  async function loadAll() {
    const user = await ensureAuth();
    if (!user) return;
    const recs = await api('/api/replenishment');
    const pending = recs.filter(r => r.status === 'Pending');
    const reviewed = recs.filter(r => r.status !== 'Pending');
    const critical = recs.filter(r => r.priority === 'High');

    $('#rep-kpis').innerHTML = [
      ['Requires Restocking', num(recs.length), 'Total recommendations'],
      ['Critical Stock Items', num(critical.length), 'High-priority ingredients'],
      ['Pending Review', num(pending.length), 'Awaiting manager decision'],
      ['Reviewed Decisions', num(reviewed.length), 'Approved / modified / rejected']
    ].map(([l, v, s]) => `<div class="card kpi"><div class="kpi-top"><span>${esc(l)}</span></div><strong>${esc(v)}</strong><div class="kpi-sub">${esc(s)}</div></div>`).join('');

    $('#rep-pending-list').innerHTML = pending.map(r => `
      <li>
        <div><strong>${esc(r.ingredient)}</strong> <small style="color:var(--muted)">(${r.current_stock} ${esc(r.unit)} left)</small></div>
        <div>+${r.recommended_qty} ${esc(r.unit)} ${prioBadge(r.priority)}</div>
      </li>
    `).join('') || '<li><span>All recommendations have been reviewed.</span></li>';

    $('#rep-reviewed-list').innerHTML = reviewed.map(r => `
      <li>
        <div><strong>${esc(r.ingredient)}</strong> <small style="color:var(--muted)">by ${esc(r.reviewed_by || 'Manager')}</small></div>
        <div>${r.recommended_qty} ${esc(r.unit)} ${statusBadge(r.status)}</div>
      </li>
    `).join('') || '<li><span>No reviewed recommendations yet.</span></li>';

    const tbl = dataTable(
      $('#rep-table'),
      [
        { k: 'ingredient', l: 'Ingredient' },
        { k: 'current_stock', l: 'Current Stock', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
        { k: 'forecasted_consumption', l: '3-Day Need', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
        { k: 'recommended_qty', l: 'Recommended Qty', f: (v, o) => `<strong>+${num(v)} ${esc(o.unit)}</strong>`, num: true },
        { k: 'restock_date', l: 'Restock By' },
        { k: 'priority', l: 'Priority', f: prioBadge },
        { k: 'explanation', l: 'Summary', sortable: false, f: v => `<span style="font-size:13px">${esc(v)}</span>` }
      ],
      pending,
      {
        search: '#q-rep',
        filterFn: o => !$('#f-rep-prio').value || o.priority === $('#f-rep-prio').value,
        emptyText: 'No pending AI recommendations. All recommendations have been reviewed.'
      }
    );
    $('#f-rep-prio').onchange = () => tbl.refresh();

    $('#rep-explain-cards').innerHTML = recs.map(r => `
      <section class="card">
        <div class="card-head">
          <h2>${esc(r.ingredient)} <small>(+${r.recommended_qty} ${esc(r.unit)})</small></h2>
          ${prioBadge(r.priority)}
        </div>
        <p style="margin:0 0 12px;font-size:14px">${esc(r.explanation)}</p>
        <div style="font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:6px">Influencing Factors</div>
        <ul class="why">${(r.factors || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      </section>
    `).join('');

    dataTable(
      $('#rep-schedule'),
      [
        { k: 'restock_date', l: 'Restocking Date' },
        { k: 'ingredient', l: 'Ingredient' },
        { k: 'forecasted_consumption', l: 'Projected Need', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
        { k: 'recommended_qty', l: 'Recommended Order', f: (v, o) => `<strong>${num(v)} ${esc(o.unit)}</strong>`, num: true },
        { k: 'current_stock', l: 'Shortage Risk', f: (v, o) => v < o.forecasted_consumption ? `<span class="badge low">-${num((o.forecasted_consumption - v).toFixed(1))} ${esc(o.unit)}</span>` : '<span class="badge normal">Covered</span>' },
        { k: 'status', l: 'Status', f: statusBadge }
      ],
      recs,
      { sort: 'restock_date', dir: 1 }
    );

    dataTable(
      $('#rep-approval-table'),
      [
        { k: 'ingredient', l: 'Ingredient' },
        { k: 'recommended_qty', l: 'Recommended Qty', f: (v, o) => `<strong>${num(v)} ${esc(o.unit)}</strong>`, num: true },
        { k: 'restock_date', l: 'Target Date' },
        { k: 'priority', l: 'Priority', f: prioBadge },
        { k: 'status', l: 'Status', f: statusBadge },
        {
          k: 'id', l: 'Decision', sortable: false, f: id => `
            <div class="actions-cell">
              <button type="button" class="btn btn-sm" data-app="Approved" data-id="${id}">Approve</button>
              <button type="button" class="btn btn-outline btn-sm" data-app="Modified" data-id="${id}">Modify</button>
              <button type="button" class="btn btn-danger btn-sm" data-app="Rejected" data-id="${id}">Reject</button>
            </div>
          `
        }
      ],
      pending,
      { emptyText: 'No pending recommendations awaiting review.' }
    );

    dataTable(
      $('#rep-history-table'),
      [
        { k: 'reviewed_at', l: 'Reviewed At' },
        { k: 'ingredient', l: 'Ingredient' },
        { k: 'recommended_qty', l: 'Final Qty', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
        { k: 'status', l: 'Decision', f: statusBadge },
        { k: 'reviewed_by', l: 'Reviewed By' },
        { k: 'remarks', l: 'Remarks', f: v => esc(v || '—') }
      ],
      reviewed,
      { emptyText: 'No recommendations have been reviewed yet.' }
    );

    $('#rep-approval-table').onclick = e => {
      const btn = e.target.closest('button[data-app]');
      if (!btn) return;
      const rec = recs.find(r => r.id === Number(btn.dataset.id));
      if (!rec) return;
      const decision = btn.dataset.app;

      modal.open({
        title: `${decision} · ${rec.ingredient}`,
        body: `
          <div class="form-grid">
            <div class="form-field">
              <label for="ra-qty">Quantity (${esc(rec.unit)})</label>
              <input id="ra-qty" class="input" type="number" min="0.1" step="0.5" value="${rec.recommended_qty}" ${decision === 'Modified' ? 'required' : 'readonly'}>
            </div>
            <div class="form-field">
              <label>Current Status</label>
              <input class="input" value="${esc(rec.status)}" readonly>
            </div>
            <div class="form-field full">
              <label for="ra-rem">Remarks</label>
              <textarea id="ra-rem" class="input" placeholder="Add review remarks..." ${decision === 'Rejected' ? 'required' : ''}>${esc(rec.remarks || '')}</textarea>
            </div>
          </div>
        `,
        footer: `<button type="button" class="btn btn-outline" id="ra-cancel">Cancel</button><button type="button" class="btn ${decision === 'Rejected' ? 'btn-danger' : ''}" id="ra-ok">Confirm ${decision}</button>`
      });
      $('#ra-cancel').onclick = modal.close;
      $('#ra-ok').onclick = async () => {
        if (!validateForm($('.modal-body'))) return;
        try {
          await api(`/api/replenishment/${rec.id}/review`, {
            method: 'POST',
            body: {
              status: decision,
              recommended_qty: Number($('#ra-qty').value),
              remarks: $('#ra-rem').value.trim()
            }
          });
          modal.close();
          toast(`${rec.ingredient} marked as ${decision}`);
          if (refreshNavBadges) refreshNavBadges();
          await loadAll();
        } catch (err) { toast(err.message); }
      };
    };
  }

  loadAll().catch(e => toast(e.message));
})();
