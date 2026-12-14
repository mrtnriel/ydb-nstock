(() => {
  const { $, esc, num, dataTable, tabs, modal, api, ensureAuth, toast } = window.NS;
  tabs($('.tabs'));

  let cache = { items: [], movements: [], deliveries: [], adjustments: [] };

  async function loadAll() {
    const user = await ensureAuth();
    if (!user) return;
    cache = await api('/api/inventory');
    renderOverview();
    renderIngredients();
    renderMovements();
    renderDeliveries();
    renderAdjustments();
    populateSelects();
  }

  function renderOverview() {
    const inv = cache.items;
    const low = inv.filter(i => i.status_cls === 'low');
    const norm = inv.filter(i => i.status_cls === 'normal');
    const high = inv.filter(i => i.status_cls === 'high');

    $('#inv-kpis').innerHTML = [
      ['Total Ingredients', num(inv.length), 'Tracked raw materials'],
      ['Low-Stock Items', num(low.length), 'Below minimum threshold'],
      ['Normal-Stock Items', num(norm.length), 'Within healthy range'],
      ['High-Stock Items', num(high.length), 'Above maximum level']
    ].map(([l, v, s]) => `<div class="card kpi"><div class="kpi-top"><span>${esc(l)}</span></div><strong>${esc(v)}</strong><div class="kpi-sub">${esc(s)}</div></div>`).join('');

    $('#inv-dist').innerHTML = inv.map(i => {
      const maxRef = i.max || Math.max(i.min * 2, i.qty, 1);
      const pct = Math.min(100, Math.round((i.qty / maxRef) * 100));
      return `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:600;margin-bottom:4px">
            <span>${esc(i.name)}</span>
            <span>${num(i.qty)} / ${num(maxRef)} ${esc(i.unit)} <span class="badge ${esc(i.status_cls)}" style="margin-left:6px">${esc(i.status)}</span></span>
          </div>
          <div class="progress-track"><div class="progress-fill ${esc(i.status_cls)}" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');

    $('#inv-status-summary').innerHTML = `
      <ul class="list">
        <li><span>Critical / Low Stock Alerts</span><span class="badge low">${low.length} items</span></li>
        <li><span>Normal Operating Stock</span><span class="badge normal">${norm.length} items</span></li>
        <li><span>Overstocked / High Stock</span><span class="badge high">${high.length} items</span></li>
        <li><span>Scheduled Deliveries</span><span class="badge pending">${cache.deliveries.filter(d => d.status === 'Scheduled').length} pending</span></li>
      </ul>
      <p class="note">POS transactions automatically deduct ingredient stock via registered recipes and record movement entries.</p>
    `;
  }

  function openIngredientModal(item = null) {
    const isEdit = !!item;
    modal.open({
      title: isEdit ? `Edit Ingredient · ${item.name}` : 'Add New Ingredient',
      body: `
        <form class="form-grid" novalidate>
          <div class="form-field"><label for="mi-name">Ingredient Name</label><input id="mi-name" class="input" value="${esc(item?.name || '')}" required></div>
          <div class="form-field"><label for="mi-unit">Unit</label><input id="mi-unit" class="input" value="${esc(item?.unit || 'kg')}" required></div>
          <div class="form-field"><label for="mi-qty">Current Quantity</label><input id="mi-qty" class="input" type="number" min="0" step="0.1" value="${item ? item.qty : 0}" required></div>
          <div class="form-field"><label for="mi-min">Minimum Level</label><input id="mi-min" class="input" type="number" min="0" step="0.1" value="${item ? item.min : 10}" required></div>
          <div class="form-field"><label for="mi-max">Maximum Level</label><input id="mi-max" class="input" type="number" min="0" step="0.1" value="${item ? (item.max || '') : 50}"></div>
          <div class="form-field"><label for="mi-sup">Supplier</label><input id="mi-sup" class="input" value="${esc(item?.supplier || '')}"></div>
        </form>
      `,
      footer: `<button type="button" class="btn btn-outline" id="mi-cancel">Cancel</button><button type="button" class="btn" id="mi-save">${isEdit ? 'Save Changes' : 'Add Ingredient'}</button>`
    });
    $('#mi-cancel').onclick = modal.close;
    $('#mi-save').onclick = async () => {
      try {
        const payload = {
          name: $('#mi-name').value.trim(),
          unit: $('#mi-unit').value.trim(),
          qty: Number($('#mi-qty').value),
          min: Number($('#mi-min').value),
          max: $('#mi-max').value.trim() ? Number($('#mi-max').value) : null,
          supplier: $('#mi-sup').value.trim()
        };
        if (isEdit) await api(`/api/ingredients/${item.id}`, { method: 'PUT', body: payload });
        else await api('/api/ingredients', { method: 'POST', body: payload });
        modal.close();
        toast(isEdit ? 'Ingredient updated' : 'Ingredient added');
        await loadAll();
      } catch (err) {
        toast(err.message);
      }
    };
  }

  function openQuickQtyModal(item) {
    modal.open({
      title: `Update Quantity · ${item.name}`,
      body: `
        <div class="form-grid">
          <div class="form-field"><label>Current Quantity</label><input class="input" value="${item.qty} ${esc(item.unit)}" readonly></div>
          <div class="form-field"><label for="mq-type">Movement Type</label><select id="mq-type" class="input"><option value="Stock In">Stock In (+)</option><option value="Stock Out">Stock Out (-)</option></select></div>
          <div class="form-field"><label for="mq-qty">Quantity (${esc(item.unit)})</label><input id="mq-qty" class="input" type="number" min="0.1" step="0.1" value="5" required></div>
          <div class="form-field"><label for="mq-reason">Reason</label><input id="mq-reason" class="input" placeholder="e.g., Afternoon baking batch" required></div>
        </div>
      `,
      footer: `<button type="button" class="btn btn-outline" id="mq-cancel">Cancel</button><button type="button" class="btn" id="mq-save">Update Stock</button>`
    });
    $('#mq-cancel').onclick = modal.close;
    $('#mq-save').onclick = async () => {
      try {
        await api('/api/inventory/movements', {
          method: 'POST',
          body: {
            ingredient_id: item.id,
            type: $('#mq-type').value,
            qty: Number($('#mq-qty').value),
            reason: $('#mq-reason').value.trim() || 'Manual stock update'
          }
        });
        modal.close();
        toast('Stock updated');
        await loadAll();
      } catch (err) {
        toast(err.message);
      }
    };
  }

  function renderIngredients() {
    const tbl = dataTable(
      $('#ing-table'),
      [
        { k: 'name', l: 'Ingredient Name' },
        { k: 'qty', l: 'Current Qty', f: (v, o) => `<strong>${num(v)}</strong> ${esc(o.unit)}`, num: true },
        { k: 'min', l: 'Min Level', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
        { k: 'max', l: 'Max Level', f: (v, o) => (v ? `${num(v)} ${esc(o.unit)}` : '—'), num: true },
        { k: 'status_cls', l: 'Stock Status', f: (_, o) => `<span class="badge ${esc(o.status_cls)}">${esc(o.status)}</span>` },
        { k: 'updated', l: 'Last Updated' },
        {
          k: 'id', l: 'Actions', sortable: false, f: id => `
            <div class="actions-cell">
              <button type="button" class="btn btn-outline btn-sm" data-act="view" data-id="${id}">View</button>
              <button type="button" class="btn btn-outline btn-sm" data-act="qty" data-id="${id}">Qty</button>
              <button type="button" class="btn btn-outline btn-sm" data-act="edit" data-id="${id}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-act="del" data-id="${id}">Delete</button>
            </div>
          `
        }
      ],
      cache.items,
      {
        search: '#q-ing',
        filterFn: o => !$('#f-ing-status').value || o.status_cls === $('#f-ing-status').value
      }
    );
    $('#f-ing-status').onchange = () => tbl.refresh();

    $('#ing-table').onclick = e => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const item = cache.items.find(i => i.id === Number(btn.dataset.id));
      if (!item) return;
      const act = btn.dataset.act;
      if (act === 'view') {
        modal.open({
          title: item.name,
          body: `<ul class="list">
            <li><span>Current Quantity</span><strong>${num(item.qty)} ${esc(item.unit)}</strong></li>
            <li><span>Minimum Stock Level</span><span>${num(item.min)} ${esc(item.unit)}</span></li>
            <li><span>Maximum Stock Level</span><span>${item.max ? num(item.max) + ' ' + esc(item.unit) : 'Not configured'}</span></li>
            <li><span>Status</span><span class="badge ${esc(item.status_cls)}">${esc(item.status)}</span></li>
            <li><span>Supplier</span><span>${esc(item.supplier || 'Not specified')}</span></li>
            <li><span>Last Updated</span><span>${esc(item.updated)}</span></li>
          </ul>`,
          footer: `<button type="button" class="btn" id="mv-close">Close</button>`
        });
        $('#mv-close').onclick = modal.close;
      } else if (act === 'qty') openQuickQtyModal(item);
      else if (act === 'edit') openIngredientModal(item);
      else if (act === 'del') {
        modal.confirm({
          title: 'Delete Ingredient',
          message: `Delete "${item.name}" from inventory?`,
          confirmText: 'Delete',
          danger: true,
          onConfirm: async () => {
            try {
              await api(`/api/ingredients/${item.id}`, { method: 'DELETE' });
              toast(`${item.name} deleted`);
              await loadAll();
            } catch (err) { toast(err.message); }
          }
        });
      }
    };
  }

  $('#btn-add-ing').onclick = () => openIngredientModal(null);

  function renderMovements() {
    const tbl = dataTable(
      $('#mov-table'),
      [
        { k: 'date', l: 'Transaction Date' },
        { k: 'ingredient', l: 'Ingredient' },
        { k: 'type', l: 'Type', f: v => `<span class="badge ${v.includes('In') || v.includes('Reversal') ? 'inc' : v.includes('Out') || v.includes('POS') ? 'dec' : 'stable'}">${esc(v)}</span>` },
        { k: 'qty', l: 'Quantity', f: (v, o) => `${v > 0 ? '+' : ''}${num(v)} ${esc(o.unit)}`, num: true },
        { k: 'reason', l: 'Reason' },
        { k: 'by', l: 'Recorded By' }
      ],
      cache.movements,
      {
        search: '#q-mov',
        filterFn: o => !$('#f-mov-type').value || o.type.includes($('#f-mov-type').value)
      }
    );
    $('#f-mov-type').onchange = () => tbl.refresh();
  }

  $('#btn-add-mov').onclick = () => {
    if (!cache.items.length) return toast('Add an ingredient first.');
    modal.open({
      title: 'Record Stock Movement',
      body: `
        <div class="form-grid">
          <div class="form-field"><label for="mm-ing">Ingredient</label><select id="mm-ing" class="input">${cache.items.map(i => `<option value="${i.id}">${esc(i.name)} (${i.qty} ${esc(i.unit)})</option>`).join('')}</select></div>
          <div class="form-field"><label for="mm-type">Type</label><select id="mm-type" class="input"><option value="Stock In">Stock In</option><option value="Stock Out">Stock Out</option></select></div>
          <div class="form-field"><label for="mm-qty">Quantity</label><input id="mm-qty" class="input" type="number" min="0.1" step="0.1" value="5" required></div>
          <div class="form-field"><label for="mm-reason">Reason</label><input id="mm-reason" class="input" placeholder="e.g., Afternoon baking batch" required></div>
        </div>
      `,
      footer: `<button type="button" class="btn btn-outline" id="mm-cancel">Cancel</button><button type="button" class="btn" id="mm-save">Save Movement</button>`
    });
    $('#mm-cancel').onclick = modal.close;
    $('#mm-save').onclick = async () => {
      try {
        await api('/api/inventory/movements', {
          method: 'POST',
          body: {
            ingredient_id: Number($('#mm-ing').value),
            type: $('#mm-type').value,
            qty: Number($('#mm-qty').value),
            reason: $('#mm-reason').value.trim()
          }
        });
        modal.close();
        toast('Stock movement recorded');
        await loadAll();
      } catch (err) { toast(err.message); }
    };
  };

  function renderDeliveries() {
    dataTable(
      $('#del-table'),
      [
        { k: 'date', l: 'Delivery Date' },
        { k: 'ingredient', l: 'Ingredient' },
        { k: 'qty', l: 'Qty', f: (v, o) => `${num(v)} ${esc(o.unit)}`, num: true },
        { k: 'supplier', l: 'Supplier' },
        { k: 'status', l: 'Status', f: v => `<span class="badge ${v === 'Received' ? 'inc' : 'pending'}">${esc(v)}</span>` },
        {
          k: 'id', l: 'Action', sortable: false, f: (id, o) => o.status === 'Scheduled'
            ? `<button type="button" class="btn btn-sm" data-rec="${id}">Mark Received</button>`
            : '<span style="color:var(--muted);font-size:12px">Completed</span>'
        }
      ],
      cache.deliveries
    );

    $('#del-table').onclick = async e => {
      const btn = e.target.closest('button[data-rec]');
      if (!btn) return;
      try {
        await api(`/api/inventory/deliveries/${btn.dataset.rec}/receive`, { method: 'POST' });
        toast('Delivery marked received and stock updated');
        await loadAll();
      } catch (err) { toast(err.message); }
    };
  }

  $('#delivery-form').onsubmit = async e => {
    e.preventDefault();
    try {
      await api('/api/inventory/deliveries', {
        method: 'POST',
        body: {
          ingredient_id: Number($('#del-ing').value),
          qty: Number($('#del-qty').value),
          supplier: $('#del-sup').value.trim(),
          date: $('#del-date').value,
          status: $('#del-status').value,
          notes: $('#del-notes').value.trim()
        }
      });
      e.target.reset();
      toast('Delivery record saved');
      await loadAll();
    } catch (err) { toast(err.message); }
  };

  function renderAdjustments() {
    dataTable(
      $('#adj-table'),
      [
        { k: 'date', l: 'Date' },
        { k: 'ingredient', l: 'Ingredient' },
        { k: 'prev_qty', l: 'Previous', f: (v, o) => `${num(v ?? 0)} ${esc(o.unit)}`, num: true },
        { k: 'new_qty', l: 'New Qty', f: (v, o) => `<strong>${num(v ?? 0)} ${esc(o.unit)}</strong>`, num: true },
        { k: 'reason', l: 'Reason' },
        { k: 'by', l: 'By' }
      ],
      cache.adjustments
    );
  }

  function populateSelects() {
    const opts = cache.items.map(i => `<option value="${i.id}">${esc(i.name)} (${esc(i.unit)})</option>`).join('');
    $('#del-ing').innerHTML = opts;
    $('#adj-ing').innerHTML = opts;
    if (!$('#del-date').value) $('#del-date').value = '2026-12-13';
    const syncPrev = () => {
      const item = cache.items.find(i => i.id === Number($('#adj-ing').value));
      $('#adj-prev').value = item ? `${item.qty} ${item.unit}` : '';
      if (item) $('#adj-new').value = item.qty;
    };
    $('#adj-ing').onchange = syncPrev;
    syncPrev();
  }

  $('#adj-form').onsubmit = async e => {
    e.preventDefault();
    try {
      await api('/api/inventory/adjustments', {
        method: 'POST',
        body: {
          ingredient_id: Number($('#adj-ing').value),
          new_qty: Number($('#adj-new').value),
          reason: $('#adj-reason').value
        }
      });
      toast('Stock adjustment applied');
      await loadAll();
    } catch (err) { toast(err.message); }
  };

  loadAll().catch(e => toast(e.message));
  window.addEventListener('nstock:sync', loadAll);
})();
