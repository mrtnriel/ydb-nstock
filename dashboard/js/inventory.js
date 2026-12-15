(() => {
  const { $, $$, esc, num, dataTable, tabs, modal, api, ensureAuth, toast, validateForm } = window.NS;
  tabs($('.tabs'));

  let cache = { items: [], movements: [], deliveries: [], adjustments: [] };
  let adjDirty = false;

  async function loadAll(opts = {}) {
    const isSync = !!opts.isSync;
    const user = await ensureAuth();
    if (!user) return;
    cache = await api('/api/inventory');
    renderOverview();
    renderIngredients();
    renderMovements();
    renderDeliveries();
    renderAdjustments();
    populateSelects(isSync);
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
      if (!validateForm($('.modal-body'))) return;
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
      if (!validateForm($('.modal-body'))) return;
      try {
        await api('/api/inventory/movements', {
          method: 'POST',
          body: {
            ingredient_id: item.id,
            type: $('#mq-type').value,
            qty: Number($('#mq-qty').value),
            reason: $('#mq-reason').value.trim()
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
      if (!validateForm($('.modal-body'))) return;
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

    $('#del-table').onclick = e => {
      const btn = e.target.closest('button[data-rec]');
      if (!btn) return;
      const del = cache.deliveries.find(d => d.id === Number(btn.dataset.rec));
      modal.confirm({
        title: 'Confirm Delivery Received',
        message: del
          ? `Mark delivery of ${num(del.qty)} ${esc(del.unit)} ${esc(del.ingredient)} from ${esc(del.supplier)} as Received and add it to stock?`
          : 'Mark this delivery as Received and update stock?',
        confirmText: 'Mark Received',
        onConfirm: async () => {
          try {
            await api(`/api/inventory/deliveries/${btn.dataset.rec}/receive`, { method: 'POST' });
            toast('Delivery marked received and stock updated');
            await loadAll();
          } catch (err) { toast(err.message); }
        }
      });
    };
  }

  $('#delivery-form').onsubmit = e => {
    e.preventDefault();
    if (!validateForm(e.target)) return;
    const ingId = Number($('#del-ing').value);
    const ing = cache.items.find(i => i.id === ingId);
    const qty = Number($('#del-qty').value);
    const supplier = $('#del-sup').value.trim();
    const date = $('#del-date').value;
    const status = $('#del-status').value;
    const notes = $('#del-notes').value.trim();

    modal.confirm({
      title: 'Confirm Delivery Record',
      message: `Save ${status} delivery of ${num(qty)} ${esc(ing?.unit || '')} ${esc(ing?.name || 'ingredient')} from "${supplier}" on ${date}?`,
      confirmText: 'Save Delivery',
      onConfirm: async () => {
        try {
          await api('/api/inventory/deliveries', {
            method: 'POST',
            body: { ingredient_id: ingId, qty, supplier, date, status, notes }
          });
          e.target.reset();
          toast('Delivery record saved');
          await loadAll();
        } catch (err) { toast(err.message); }
      }
    });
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

  function populateSelects(isSync = false) {
    const delSel = $('#del-ing');
    const adjSel = $('#adj-ing');
    const prevDel = delSel.value;
    const prevAdj = adjSel.value;

    const opts = cache.items.map(i => `<option value="${i.id}">${esc(i.name)} (${esc(i.unit)})</option>`).join('');
    delSel.innerHTML = opts;
    adjSel.innerHTML = opts;

    if (prevDel && cache.items.some(i => String(i.id) === prevDel)) delSel.value = prevDel;
    if (prevAdj && cache.items.some(i => String(i.id) === prevAdj)) adjSel.value = prevAdj;
    if (!$('#del-date').value) $('#del-date').value = '2026-12-13';

    const syncPrev = (forceNew = false) => {
      const item = cache.items.find(i => i.id === Number(adjSel.value));
      $('#adj-prev').value = item ? `${item.qty} ${item.unit}` : '';
      if (item && (forceNew || (!isSync && !adjDirty))) {
        $('#adj-new').value = item.qty;
      }
    };

    adjSel.onchange = () => {
      adjDirty = false;
      syncPrev(true);
    };
    $('#adj-new').oninput = () => { adjDirty = true; };
    syncPrev(false);
  }

  $('#adj-form').onsubmit = e => {
    e.preventDefault();
    if (!validateForm(e.target)) return;
    const ingId = Number($('#adj-ing').value);
    const item = cache.items.find(i => i.id === ingId);
    const newQty = Number($('#adj-new').value);
    const reason = $('#adj-reason').value;
    const prevQty = item ? item.qty : 0;
    const diff = Math.round((newQty - prevQty) * 100) / 100;
    const diffLabel = `${diff >= 0 ? '+' : ''}${diff} ${item?.unit || ''}`;

    modal.confirm({
      title: 'Confirm Stock Adjustment',
      message: `Update "${item?.name || 'Ingredient'}" physical count from ${prevQty} ${item?.unit || ''} to ${newQty} ${item?.unit || ''} (${diffLabel}) for "${reason}"?`,
      confirmText: 'Apply Adjustment',
      onConfirm: async () => {
        try {
          await api('/api/inventory/adjustments', {
            method: 'POST',
            body: { ingredient_id: ingId, new_qty: newQty, reason }
          });
          adjDirty = false;
          toast('Stock adjustment applied');
          await loadAll();
        } catch (err) { toast(err.message); }
      }
    });
  };

  // --- OCR Stock Capture & Review ---
  function parseOcrReceiptText(text) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const parsed = [];
    const unitRe = '(kg|g|l|ml|pcs|pc|tray|trays|pack|packs|box|boxes|sack|sacks|bottle|bottles|can|cans)';

    for (const line of lines) {
      if (/^(total|subtotal|tax|vat|cash|change|date|receipt|invoice|thank|your daily)/i.test(line)) continue;
      let name = '';
      let qty = '';
      let unit = 'kg';

      // Pattern 1: "All-Purpose Flour 25 kg" or "All-Purpose Flour - 25kg" or "Butter x 5 pcs"
      let m = line.match(new RegExp(`^([A-Za-z][A-Za-z0-9\\s\\-&/'.]+?)[\\s:\\-xX*]+(\\d+(?:\\.\\d+)?)\\s*${unitRe}?$`, 'i'));
      if (m) {
        name = m[1].replace(/[-:xX*]+$/, '').trim();
        qty = Number(m[2]);
        unit = (m[3] || '').toLowerCase() || 'pcs';
      } else {
        // Pattern 2: "25 kg All-Purpose Flour"
        m = line.match(new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*${unitRe}?\\s+([A-Za-z][A-Za-z0-9\\s\\-&/'.]+)$`, 'i'));
        if (m) {
          qty = Number(m[1]);
          unit = (m[2] || '').toLowerCase() || 'pcs';
          name = m[3].trim();
        }
      }

      if (!name || !qty || Number.isNaN(qty) || qty <= 0) continue;

      const lower = name.toLowerCase();
      const matched = cache.items.find(i =>
        i.name.toLowerCase() === lower ||
        i.name.toLowerCase().includes(lower) ||
        lower.includes(i.name.toLowerCase())
      );

      parsed.push({
        mode: matched ? 'existing' : 'new',
        ingredient_id: matched ? matched.id : '',
        name: matched ? matched.name : name,
        qty,
        unit: matched ? matched.unit : unit
      });
    }
    return parsed;
  }

  let tesseractLoader = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!tesseractLoader) {
      tesseractLoader = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('OCR unavailable')));
        s.onerror = () => reject(new Error('OCR library could not be loaded'));
        document.head.appendChild(s);
      });
    }
    return tesseractLoader;
  }

  function openOcrStockModal() {
    let rows = [];

    modal.open({
      title: 'Scan / OCR Stock Document',
      body: `
        <div style="display:grid;gap:12px">
          <div class="alert info" style="margin-bottom:0">
            <span>Upload or capture a receipt/delivery note. Review and edit all extracted items before saving — nothing is saved automatically.</span>
          </div>
          <div class="form-field">
            <label for="ocr-file">Upload or Capture Receipt / Document Image</label>
            <input id="ocr-file" class="input" type="file" accept="image/*" capture="environment">
          </div>
          <div id="ocr-preview-wrap" hidden class="ocr-preview-box">
            <img id="ocr-img" alt="Uploaded receipt preview">
            <div style="flex:1;min-width:0">
              <div id="ocr-status" style="font-size:13px;font-weight:600;margin-bottom:6px">Ready to scan</div>
              <div class="form-field">
                <label for="ocr-raw">Extracted / Receipt Text (editable)</label>
                <textarea id="ocr-raw" class="input" style="min-height:76px" placeholder="e.g.&#10;All-Purpose Flour 25 kg&#10;White Sugar 10 kg&#10;Butter 5 kg"></textarea>
              </div>
              <div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-outline btn-sm" id="ocr-parse">Extract Items from Text</button>
              </div>
            </div>
          </div>
          <div id="ocr-manual-wrap">
            <button type="button" class="btn btn-outline btn-sm" id="ocr-add-row">+ Add Item Row Manually</button>
          </div>
          <div id="ocr-rows" class="ocr-rows"></div>
        </div>
      `,
      footer: `<button type="button" class="btn btn-outline" id="ocr-cancel">Cancel</button><button type="button" class="btn" id="ocr-save">Review &amp; Save Stocks</button>`
    });

    const renderRows = () => {
      const container = $('#ocr-rows');
      if (!rows.length) {
        container.innerHTML = '<div class="empty-state" style="padding:18px"><strong>No items extracted yet</strong><p>Upload a receipt image or add a row manually to review.</p></div>';
        return;
      }
      container.innerHTML = rows.map((r, idx) => `
        <div class="ocr-row" data-ocr-idx="${idx}">
          <div class="form-field">
            <label>Stock Item Name</label>
            <input class="input ocr-name" value="${esc(r.name)}" placeholder="e.g., All-Purpose Flour" required>
          </div>
          <div class="form-field">
            <label>Qty</label>
            <input class="input ocr-qty" type="number" min="0.1" step="0.1" value="${esc(r.qty)}" required>
          </div>
          <div class="form-field">
            <label>Unit</label>
            <input class="input ocr-unit" value="${esc(r.unit)}" placeholder="kg" required>
          </div>
          <div class="form-field">
            <label>Action</label>
            <select class="input ocr-mode">
              <option value="existing" ${r.mode === 'existing' ? 'selected' : ''}>Add to Existing</option>
              <option value="new" ${r.mode === 'new' ? 'selected' : ''}>New Stock Item</option>
            </select>
          </div>
          <button type="button" class="btn btn-danger btn-sm ocr-rm" style="margin-top:22px" aria-label="Remove row">&times;</button>
        </div>
      `).join('');

      $$('.ocr-row', container).forEach((rowEl, idx) => {
        rowEl.querySelector('.ocr-name').oninput = e => { rows[idx].name = e.target.value; };
        rowEl.querySelector('.ocr-qty').oninput = e => { rows[idx].qty = e.target.value; };
        rowEl.querySelector('.ocr-unit').oninput = e => { rows[idx].unit = e.target.value; };
        rowEl.querySelector('.ocr-mode').onchange = e => { rows[idx].mode = e.target.value; };
        rowEl.querySelector('.ocr-rm').onclick = () => {
          rows.splice(idx, 1);
          renderRows();
        };
      });
    };

    renderRows();

    $('#ocr-add-row').onclick = () => {
      rows.push({ mode: 'new', ingredient_id: '', name: '', qty: '', unit: 'kg' });
      renderRows();
    };

    $('#ocr-parse').onclick = () => {
      const parsed = parseOcrReceiptText($('#ocr-raw').value);
      if (!parsed.length) {
        toast('No items detected. Edit text (e.g. "Flour 25 kg") or add rows manually.');
        return;
      }
      rows = parsed;
      renderRows();
      toast(`Extracted ${rows.length} item(s) — please review before saving.`);
    };

    $('#ocr-file').onchange = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      const previewWrap = $('#ocr-preview-wrap');
      const statusEl = $('#ocr-status');
      previewWrap.hidden = false;

      const reader = new FileReader();
      reader.onload = () => { $('#ocr-img').src = reader.result; };
      reader.readAsDataURL(file);

      statusEl.textContent = 'Scanning image with OCR…';
      try {
        const Tesseract = await loadTesseract();
        const res = await Tesseract.recognize(file, 'eng');
        const text = (res?.data?.text || '').trim();
        $('#ocr-raw').value = text;
        const parsed = parseOcrReceiptText(text);
        if (parsed.length) {
          rows = parsed;
          renderRows();
          statusEl.textContent = `OCR complete · ${rows.length} item(s) extracted. Please verify below.`;
        } else {
          statusEl.textContent = 'OCR finished, but no structured lines were matched. Edit text or add rows below.';
        }
      } catch {
        statusEl.textContent = 'Offline / OCR engine unavailable. Enter or paste receipt text below and click "Extract Items from Text", or add rows manually.';
      }
    };

    $('#ocr-cancel').onclick = modal.close;
    $('#ocr-save').onclick = () => {
      if (!rows.length) {
        toast('Add or extract at least one stock item to save.');
        return;
      }
      if (!validateForm($('#ocr-rows'))) return;

      const verified = rows.map(r => ({
        name: String(r.name).trim(),
        qty: Number(r.qty),
        unit: String(r.unit).trim(),
        mode: r.mode
      }));

      modal.confirm({
        title: 'Confirm Verified OCR Stocks',
        message: `Save ${verified.length} verified stock item(s): ${verified.map(v => `${v.name} (+${v.qty} ${v.unit})`).join(', ')}?`,
        confirmText: 'Save Stocks',
        onConfirm: async () => {
          try {
            for (const v of verified) {
              const existing = cache.items.find(i => i.name.toLowerCase() === v.name.toLowerCase());
              if (v.mode === 'existing' && existing) {
                await api('/api/inventory/movements', {
                  method: 'POST',
                  body: {
                    ingredient_id: existing.id,
                    type: 'Stock In',
                    qty: v.qty,
                    reason: 'OCR receipt stock-in'
                  }
                });
              } else {
                await api('/api/ingredients', {
                  method: 'POST',
                  body: { name: v.name, unit: v.unit, qty: v.qty, min: 10, max: null, supplier: '' }
                });
              }
            }
            toast(`Saved ${verified.length} verified stock item(s)`);
            await loadAll();
          } catch (err) {
            toast(err.message);
          }
        }
      });
    };
  }

  if ($('#btn-ocr-stock')) $('#btn-ocr-stock').onclick = openOcrStockModal;

  loadAll().catch(e => toast(e.message));
  window.addEventListener('nstock:sync', () => loadAll({ isSync: true }));
})();
