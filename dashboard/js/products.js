(() => {
  const { $, esc, num, peso2, dataTable, tabs, modal, api, ensureAuth, toast, validateForm } = window.NS;
  tabs($('.tabs'));

  let products = [], recipes = [], ingredients = [];

  async function loadAll() {
    const user = await ensureAuth();
    if (!user) return;
    [products, recipes, ingredients] = await Promise.all([
      api('/api/products'),
      api('/api/recipes'),
      api('/api/ingredients')
    ]);
    renderAll();
  }

  function openProductModal(prod = null) {
    const isEdit = !!prod;
    modal.open({
      title: isEdit ? `Edit Product · ${prod.name}` : 'Add New Product',
      body: `
        <div class="form-grid">
          <div class="form-field"><label for="mp-name">Product Name</label><input id="mp-name" class="input" value="${esc(prod?.name || '')}" required></div>
          <div class="form-field"><label for="mp-cat">Category</label><input id="mp-cat" class="input" value="${esc(prod?.category || 'Everyday Bread')}" required></div>
          <div class="form-field"><label for="mp-price">Selling Price (₱)</label><input id="mp-price" class="input" type="number" min="1" step="0.5" value="${prod ? prod.selling_price : 15}" required></div>
          <div class="form-field"><label for="mp-unit">Unit</label><input id="mp-unit" class="input" value="${esc(prod?.unit || 'pcs')}" required></div>
          <div class="form-field"><label for="mp-status">Status</label><select id="mp-status" class="input"><option value="Active" ${prod?.status !== 'Inactive' ? 'selected' : ''}>Active</option><option value="Inactive" ${prod?.status === 'Inactive' ? 'selected' : ''}>Inactive</option></select></div>
        </div>
      `,
      footer: `<button type="button" class="btn btn-outline" id="mp-cancel">Cancel</button><button type="button" class="btn" id="mp-save">${isEdit ? 'Save Changes' : 'Add Product'}</button>`
    });
    $('#mp-cancel').onclick = modal.close;
    $('#mp-save').onclick = async () => {
      if (!validateForm($('.modal-body'))) return;
      try {
        const payload = {
          name: $('#mp-name').value.trim(),
          category: $('#mp-cat').value.trim(),
          selling_price: Number($('#mp-price').value),
          unit: $('#mp-unit').value.trim(),
          status: $('#mp-status').value
        };
        if (isEdit) await api(`/api/products/${prod.id}`, { method: 'PUT', body: payload });
        else await api('/api/products', { method: 'POST', body: payload });
        modal.close();
        toast(isEdit ? 'Product updated' : 'Product added');
        await loadAll();
      } catch (err) { toast(err.message); }
    };
  }

  function openRecipeModal(rec = null) {
    const isEdit = !!rec;
    modal.open({
      title: isEdit ? `Edit Recipe · ${rec.name}` : 'Add Recipe',
      body: `
        <div class="form-grid">
          <div class="form-field"><label for="mr-name">Recipe Name</label><input id="mr-name" class="input" value="${esc(rec?.name || '')}" required></div>
          <div class="form-field"><label for="mr-prod">Associated Product</label><select id="mr-prod" class="input">${products.map(p => `<option value="${p.id}" ${rec?.product_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
          <div class="form-field"><label for="mr-yield">Production Yield</label><input id="mr-yield" class="input" type="number" min="1" value="${rec ? rec.yield_qty : 50}" required></div>
          <div class="form-field"><label for="mr-unit">Yield Unit</label><input id="mr-unit" class="input" value="${esc(rec?.yield_unit || 'pcs')}" required></div>
        </div>
      `,
      footer: `<button type="button" class="btn btn-outline" id="mr-cancel">Cancel</button><button type="button" class="btn" id="mr-save">${isEdit ? 'Save Recipe' : 'Add Recipe'}</button>`
    });
    $('#mr-cancel').onclick = modal.close;
    $('#mr-save').onclick = async () => {
      if (!validateForm($('.modal-body'))) return;
      try {
        const payload = {
          name: $('#mr-name').value.trim(),
          product_id: Number($('#mr-prod').value),
          yield_qty: Number($('#mr-yield').value),
          yield_unit: $('#mr-unit').value.trim()
        };
        if (isEdit) await api(`/api/recipes/${rec.id}`, { method: 'PUT', body: payload });
        else await api('/api/recipes', { method: 'POST', body: payload });
        modal.close();
        toast(isEdit ? 'Recipe updated' : 'Recipe added');
        await loadAll();
      } catch (err) { toast(err.message); }
    };
  }

  function renderProductDetails(prodId) {
    const p = products.find(x => x.id === Number(prodId)) || products[0];
    if (!p) return;
    const rec = recipes.find(r => r.product_id === p.id);
    $('#pd-content').innerHTML = `
      <section class="card">
        <div class="card-head"><h2>${esc(p.name)}</h2><span class="badge ${p.status === 'Active' ? 'active' : 'inactive'}">${esc(p.status)}</span></div>
        <ul class="list">
          <li><span>SKU</span><span>${esc(p.sku)}</span></li>
          <li><span>Category</span><strong>${esc(p.category)}</strong></li>
          <li><span>Selling Price</span><strong>${peso2(p.selling_price)} / ${esc(p.unit)}</strong></li>
          <li><span>Latest Daily Sales</span><span>${num(p.daily_units)} ${esc(p.unit)}</span></li>
          <li><span>Weekly Units Sold</span><span>${num(p.weekly_units)} ${esc(p.unit)}</span></li>
        </ul>
      </section>
      <section class="card">
        <div class="card-head"><h2>Associated Recipe &amp; Ingredients</h2></div>
        ${rec ? `
          <p style="margin:0 0 10px;font-size:14px"><strong>${esc(rec.name)}</strong> · Yield: ${num(rec.yield_qty)} ${esc(rec.yield_unit)}</p>
          <ul class="list">${rec.ingredients.map(i => `<li><span>${esc(i.name)}</span><strong>${i.qty} ${esc(i.unit)}</strong></li>`).join('') || '<li><span>No ingredients mapped yet.</span></li>'}</ul>
        ` : '<div class="empty-state"><strong>No recipe linked</strong></div>'}
      </section>
    `;
  }

  function renderMapList() {
    const rec = recipes.find(r => r.id === Number($('#map-recipe').value));
    if (!rec) { $('#map-list').innerHTML = '<div class="empty-state"><strong>No recipe selected</strong></div>'; return; }
    $('#map-list').innerHTML = `
      <p style="margin:0 0 10px;font-size:13.5px;color:var(--muted)">Yield per batch: <strong>${num(rec.yield_qty)} ${esc(rec.yield_unit)}</strong></p>
      <ul class="list">
        ${rec.ingredients.map((ing, idx) => `
          <li>
            <span>${esc(ing.name)}</span>
            <div style="display:flex;align-items:center;gap:8px">
              <strong>${ing.qty} ${esc(ing.unit)}</strong>
              <button type="button" class="btn btn-danger btn-sm" data-rm-ing="${idx}">Remove</button>
            </div>
          </li>
        `).join('') || '<li><span>No ingredients mapped yet.</span></li>'}
      </ul>
    `;
    $('#map-list').onclick = e => {
      const btn = e.target.closest('button[data-rm-ing]');
      if (!btn) return;
      const idx = Number(btn.dataset.rmIng);
      const removed = rec.ingredients[idx];
      const updated = rec.ingredients.filter((_, i) => i !== idx).map(i => ({ ingredient_id: i.ingredient_id, qty: i.qty }));
      modal.confirm({
        title: 'Remove Ingredient from Recipe',
        message: `Remove "${removed?.name || 'ingredient'}" from "${rec.name}"?`,
        confirmText: 'Remove',
        danger: true,
        onConfirm: async () => {
          try {
            await api(`/api/recipes/${rec.id}`, { method: 'PUT', body: { ingredients: updated } });
            toast('Ingredient removed from recipe');
            await loadAll();
          } catch (err) { toast(err.message); }
        }
      });
    };
  }

  function renderAll() {
    const tbl = dataTable(
      $('#prod-table'),
      [
        { k: 'name', l: 'Product Name' },
        { k: 'category', l: 'Category' },
        { k: 'selling_price', l: 'Selling Price', f: peso2, num: true },
        { k: 'unit', l: 'Unit' },
        { k: 'status', l: 'Status', f: v => `<span class="badge ${v === 'Active' ? 'active' : 'inactive'}">${esc(v)}</span>` },
        {
          k: 'id', l: 'Actions', sortable: false, f: id => `
            <div class="actions-cell">
              <button type="button" class="btn btn-outline btn-sm" data-pact="view" data-id="${id}">Details</button>
              <button type="button" class="btn btn-outline btn-sm" data-pact="edit" data-id="${id}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-pact="del" data-id="${id}">Delete</button>
            </div>
          `
        }
      ],
      products,
      { search: '#q-prod', filterFn: o => !$('#f-prod-status').value || o.status === $('#f-prod-status').value }
    );
    $('#f-prod-status').onchange = () => tbl.refresh();

    $('#prod-table').onclick = e => {
      const btn = e.target.closest('button[data-pact]');
      if (!btn) return;
      const prod = products.find(p => p.id === Number(btn.dataset.id));
      if (!prod) return;
      if (btn.dataset.pact === 'view') {
        $('#pd-select').value = prod.id;
        renderProductDetails(prod.id);
        $('#t1').click();
      } else if (btn.dataset.pact === 'edit') openProductModal(prod);
      else {
        modal.confirm({
          title: 'Delete / Deactivate Product',
          message: `Remove "${prod.name}"? Products with sales history will be set to Inactive.`,
          confirmText: 'Confirm',
          danger: true,
          onConfirm: async () => {
            try {
              const res = await api(`/api/products/${prod.id}`, { method: 'DELETE' });
              toast(res.deactivated ? `${prod.name} deactivated` : `${prod.name} deleted`);
              await loadAll();
            } catch (err) { toast(err.message); }
          }
        });
      }
    };

    $('#pd-select').innerHTML = products.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    $('#pd-select').onchange = e => renderProductDetails(e.target.value);
    renderProductDetails($('#pd-select').value);

    dataTable(
      $('#recipe-table'),
      [
        { k: 'name', l: 'Recipe Name' },
        { k: 'product_name', l: 'Associated Product' },
        { k: 'yield_qty', l: 'Production Yield', f: (v, o) => `${num(v)} ${esc(o.yield_unit)}`, num: true },
        { k: 'ingredients', l: 'Ingredients', sortable: false, f: v => v.map(i => `${esc(i.name)} (${i.qty}${esc(i.unit)})`).join(', ') || 'None' },
        {
          k: 'id', l: 'Actions', sortable: false, f: id => `
            <div class="actions-cell">
              <button type="button" class="btn btn-outline btn-sm" data-ract="edit" data-id="${id}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-ract="del" data-id="${id}">Delete</button>
            </div>
          `
        }
      ],
      recipes
    );

    $('#recipe-table').onclick = e => {
      const btn = e.target.closest('button[data-ract]');
      if (!btn) return;
      const rec = recipes.find(r => r.id === Number(btn.dataset.id));
      if (!rec) return;
      if (btn.dataset.ract === 'edit') openRecipeModal(rec);
      else {
        modal.confirm({
          title: 'Delete Recipe',
          message: `Delete recipe "${rec.name}"?`,
          confirmText: 'Delete',
          danger: true,
          onConfirm: async () => {
            try {
              await api(`/api/recipes/${rec.id}`, { method: 'DELETE' });
              toast(`Recipe ${rec.name} deleted`);
              await loadAll();
            } catch (err) { toast(err.message); }
          }
        });
      }
    };

    const prevMapVal = $('#map-recipe').value;
    $('#map-recipe').innerHTML = recipes.map(r => `<option value="${r.id}">${esc(r.name)} (${esc(r.product_name)})</option>`).join('');
    if (prevMapVal) $('#map-recipe').value = prevMapVal;
    $('#map-ing').innerHTML = ingredients.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join('');
    const syncUnit = () => {
      const ing = ingredients.find(i => i.id === Number($('#map-ing').value));
      $('#map-unit').value = ing ? ing.unit : '';
    };
    $('#map-ing').onchange = syncUnit;
    $('#map-recipe').onchange = renderMapList;
    syncUnit();
    renderMapList();
  }

  $('#btn-add-prod').onclick = () => openProductModal(null);
  $('#btn-add-recipe').onclick = () => openRecipeModal(null);

  $('#map-form').onsubmit = async e => {
    e.preventDefault();
    if (!validateForm(e.target)) return;
    const rec = recipes.find(r => r.id === Number($('#map-recipe').value));
    const ingId = Number($('#map-ing').value);
    const qty = Number($('#map-qty').value);
    if (!rec || !ingId || Number.isNaN(qty) || qty <= 0) {
      toast('Enter a valid positive ingredient quantity.');
      return;
    }
    const list = rec.ingredients.map(i => ({ ingredient_id: i.ingredient_id, qty: i.qty }));
    const existing = list.find(i => i.ingredient_id === ingId);
    if (existing) existing.qty = qty;
    else list.push({ ingredient_id: ingId, qty });

    try {
      await api(`/api/recipes/${rec.id}`, { method: 'PUT', body: { ingredients: list } });
      $('#map-qty').value = '';
      toast('Recipe ingredient mapping updated');
      await loadAll();
    } catch (err) { toast(err.message); }
  };

  loadAll().catch(e => toast(e.message));
})();
