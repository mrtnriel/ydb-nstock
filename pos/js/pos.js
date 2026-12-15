(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const peso2 = n => '₱' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('on'), 3000);
  }

  let csrfToken = null;

  async function api(path, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      headers['X-CSRF-Token'] = csrfToken;
    }
    const init = {
      credentials: 'same-origin',
      ...opts,
      headers
    };
    let res;
    let data;
    if (typeof window.NSTOCK_DISPATCH === 'function') {
      res = await window.NSTOCK_DISPATCH(path, init);
      data = res.data || {};
    } else {
      if (init.body && typeof init.body !== 'string') init.body = JSON.stringify(init.body);
      const httpRes = await fetch(path, init);
      data = await httpRes.json().catch(() => ({}));
      res = { ok: httpRes.ok, status: httpRes.status };
    }
    if (data && data.csrf_token) csrfToken = data.csrf_token;
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  }

  let currentUser = null;
  let products = [];
  let cart = [];
  let activeCat = '';
  let payMethod = 'Cash';
  let currentIdemKey = null;

  const genKey = () => 'pos-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);

  async function boot() {
    try {
      const me = await api('/api/auth/me');
      currentUser = me.user;
      showApp();
    } catch {
      $('#pos-login-wrap').hidden = false;
      $('#pos-app').hidden = true;
    }
  }

  function setFieldError(el, msg) {
    if (!el) return;
    if (msg) {
      el.setAttribute('aria-invalid', 'true');
      el.classList.add('is-invalid');
    } else {
      el.removeAttribute('aria-invalid');
      el.classList.remove('is-invalid');
    }
    const parent = el.closest('.form-field') || el.parentElement;
    if (!parent) return;
    let errEl = parent.querySelector(':scope > .field-err');
    if (!errEl) {
      errEl = document.createElement('p');
      errEl.className = 'field-err';
      errEl.setAttribute('role', 'alert');
      errEl.hidden = true;
      el.insertAdjacentElement('afterend', errEl);
    }
    errEl.textContent = msg || '';
    errEl.hidden = !msg;
  }

  function validateForm(root) {
    if (!root) return true;
    const fields = [...root.querySelectorAll('[required]')];
    let firstBad = null;
    for (const el of fields) {
      const msg = !String(el.value ?? '').trim() ? 'This field is required.' : '';
      setFieldError(el, msg);
      if (msg && !firstBad) firstBad = el;
      if (!el.dataset.nsValBound) {
        el.dataset.nsValBound = '1';
        el.addEventListener('input', () => setFieldError(el, !String(el.value ?? '').trim() ? 'This field is required.' : ''));
      }
    }
    if (firstBad) { firstBad.focus(); return false; }
    return true;
  }

  $('#pos-login-form').onsubmit = async e => {
    e.preventDefault();
    if (!validateForm(e.target)) return;
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: { username: $('#pl-user').value.trim(), password: $('#pl-pass').value }
      });
      currentUser = res.user;
      showApp();
    } catch (err) {
      toast(err.message);
    }
  };

  $('#pos-logout').onclick = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    location.reload();
  };

  async function showApp() {
    $('#pos-login-wrap').hidden = true;
    $('#pos-app').hidden = false;
    $('#pos-cashier-info').textContent = `${currentUser.full_name} (${currentUser.role})`;
    products = await api('/api/pos/products');
    renderCategories();
    renderProducts();
    renderCart();
    loadTransactions();
  }

  // Navigation tabs
  $$('.pos-tab').forEach(btn => {
    btn.onclick = () => {
      $$('.pos-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const v = btn.dataset.view;
      $('#view-checkout').hidden = v !== 'checkout';
      $('#view-history').hidden = v !== 'history';
      if (v === 'history') loadTransactions();
    };
  });

  function renderCategories() {
    const cats = [...new Set(products.map(p => p.category))];
    $('#pos-cats').innerHTML = `<button type="button" class="cat-pill ${!activeCat ? 'active' : ''}" data-cat="">All</button>` +
      cats.map(c => `<button type="button" class="cat-pill ${activeCat === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    $('#pos-cats').onclick = e => {
      const b = e.target.closest('.cat-pill');
      if (!b) return;
      activeCat = b.dataset.cat;
      renderCategories();
      renderProducts();
    };
  }

  function renderProducts() {
    const q = $('#pos-search').value.trim().toLowerCase();
    const list = products.filter(p => (!activeCat || p.category === activeCat) && (!q || p.name.toLowerCase().includes(q)));
    $('#pos-grid').innerHTML = list.map(p => `
      <button type="button" class="prod-btn" data-pid="${p.id}">
        <div>
          <span class="p-cat">${esc(p.category)}</span>
          <div class="p-name">${esc(p.name)}</div>
        </div>
        <div class="p-price">${peso2(p.price)} <small style="font-weight:500;color:var(--muted);font-size:12px">/ ${esc(p.unit)}</small></div>
      </button>
    `).join('') || '<div class="empty-state"><strong>No products match</strong></div>';
  }

  $('#pos-search').oninput = renderProducts;

  $('#pos-grid').onclick = e => {
    const btn = e.target.closest('.prod-btn');
    if (!btn) return;
    const prod = products.find(p => p.id === Number(btn.dataset.pid));
    if (!prod) return;
    const existing = cart.find(c => c.product_id === prod.id);
    if (existing) existing.quantity += 1;
    else {
      if (!cart.length) currentIdemKey = genKey();
      cart.push({ product_id: prod.id, name: prod.name, price: prod.price, unit: prod.unit, quantity: 1 });
    }
    renderCart();
  };

  function renderCart() {
    const el = $('#cart-items');
    if (!cart.length) {
      el.innerHTML = '<div class="empty-state" style="padding:20px"><strong>Cart is empty</strong><p>Tap a product to add it.</p></div>';
    } else {
      el.innerHTML = cart.map((item, idx) => `
        <div class="cart-item">
          <div class="cart-item-info">
            <strong>${esc(item.name)}</strong>
            <small>${peso2(item.price)} x ${item.quantity} = ${peso2(item.price * item.quantity)}</small>
          </div>
          <div class="qty-ctrl">
            <button type="button" class="qty-btn" data-cact="dec" data-idx="${idx}" aria-label="Decrease quantity">-</button>
            <strong style="min-width:22px;text-align:center">${item.quantity}</strong>
            <button type="button" class="qty-btn" data-cact="inc" data-idx="${idx}" aria-label="Increase quantity">+</button>
            <button type="button" class="qty-btn" data-cact="rm" data-idx="${idx}" aria-label="Remove item" style="color:var(--dec)">&times;</button>
          </div>
        </div>
      `).join('');
    }
    const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
    $('#cart-sub').textContent = peso2(total);
    $('#cart-total').textContent = peso2(total);
    $('#btn-checkout').disabled = cart.length === 0;
    updateChange();
  }

  $('#cart-items').onclick = e => {
    const btn = e.target.closest('button[data-cact]');
    if (!btn) return;
    const idx = Number(btn.dataset.idx);
    const act = btn.dataset.cact;
    if (act === 'inc') cart[idx].quantity += 1;
    else if (act === 'dec') {
      cart[idx].quantity -= 1;
      if (cart[idx].quantity <= 0) cart.splice(idx, 1);
    } else if (act === 'rm') cart.splice(idx, 1);
    renderCart();
  };

  $('#btn-clear-cart').onclick = () => {
    cart = [];
    $('#cash-received').value = '';
    renderCart();
  };

  $$('.pay-btn').forEach(btn => {
    btn.onclick = () => {
      $$('.pay-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      payMethod = btn.dataset.pay;
      $('#cash-box').hidden = payMethod !== 'Cash';
      updateChange();
    };
  });

  function updateChange() {
    const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
    const rec = Number($('#cash-received').value || 0);
    const chg = Math.max(0, rec - total);
    $('#cart-change').textContent = peso2(chg);
    if (rec >= total && String($('#cash-received').value || '').trim()) {
      setFieldError($('#cash-received'), '');
    }
  }
  $('#cash-received').oninput = updateChange;

  $$('[data-qc]').forEach(btn => {
    btn.onclick = () => {
      const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
      $('#cash-received').value = btn.dataset.qc === 'exact' ? total.toFixed(2) : btn.dataset.qc;
      updateChange();
    };
  });

  $('#btn-checkout').onclick = async () => {
    if (!cart.length) return;
    const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
    const cashEl = $('#cash-received');
    const received = payMethod === 'Cash' ? Number(cashEl.value || 0) : total;
    if (payMethod === 'Cash' && (!String(cashEl.value || '').trim() || received < total)) {
      const msg = !String(cashEl.value || '').trim() ? 'This field is required.' : 'Cash received is less than total amount.';
      setFieldError(cashEl, msg);
      toast(msg);
      cashEl.focus();
      return;
    }
    setFieldError(cashEl, '');

    const btn = $('#btn-checkout');
    btn.disabled = true;
    btn.textContent = 'Processing…';
    try {
      const res = await api('/api/pos/checkout', {
        method: 'POST',
        body: {
          items: cart.map(c => ({ product_id: c.product_id, quantity: c.quantity })),
          payment_method: payMethod,
          amount_received: received,
          idempotency_key: currentIdemKey || genKey()
        }
      });
      cart = [];
      $('#cash-received').value = '';
      renderCart();
      showReceipt(res.transaction);
      toast(`Sale ${res.transaction.code} completed!`);
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = cart.length === 0;
      btn.textContent = 'Complete Sale';
    }
  };

  function showReceipt(tx) {
    $('#receipt-body').innerHTML = `
      <div class="receipt-paper">
        <h4>Your Daily Bread</h4>
        <div style="text-align:center">The Grove Branch</div>
        <hr>
        <div class="receipt-line"><span>TX ID:</span><span>${esc(tx.code)}</span></div>
        <div class="receipt-line"><span>Date:</span><span>${esc(tx.date)}</span></div>
        <div class="receipt-line"><span>Cashier:</span><span>${esc(tx.cashier)}</span></div>
        <div class="receipt-line"><span>Status:</span><span>${esc(tx.status)}</span></div>
        <hr>
        ${(tx.items || []).map(i => `
          <div class="receipt-line">
            <span>${esc(i.product)} x${i.quantity}</span>
            <span>${peso2(i.line_total)}</span>
          </div>
        `).join('')}
        <hr>
        <div class="receipt-line"><span>Subtotal</span><span>${peso2(tx.subtotal)}</span></div>
        <div class="receipt-line" style="font-weight:700;font-size:15px"><span>TOTAL</span><span>${peso2(tx.total_amount)}</span></div>
        <div class="receipt-line"><span>Method</span><span>${esc(tx.payment_method)}</span></div>
        <div class="receipt-line"><span>Received</span><span>${peso2(tx.amount_received)}</span></div>
        <div class="receipt-line"><span>Change</span><span>${peso2(tx.change_amount)}</span></div>
        <hr>
        <div style="text-align:center">Thank you for your purchase!</div>
      </div>
    `;
    $('#receipt-modal').hidden = false;
  }

  $('#rec-close').onclick = () => { $('#receipt-modal').hidden = true; };
  $('#rec-done').onclick = () => { $('#receipt-modal').hidden = true; };
  $('#rec-print').onclick = () => window.print();

  async function loadTransactions() {
    try {
      const txs = await api('/api/pos/transactions');
      const canVoid = currentUser && ['Owner / Administrator', 'Branch Manager'].includes(currentUser.role);
      $('#pos-tx-table').innerHTML = `
        <div class="tw">
          <table>
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Date</th>
                <th>Total</th>
                <th>Method</th>
                <th>Cashier</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${txs.map(t => `
                <tr>
                  <td><strong>${esc(t.code)}</strong></td>
                  <td>${esc(t.date)}</td>
                  <td>${peso2(t.total_amount)}</td>
                  <td>${esc(t.payment_method)}</td>
                  <td>${esc(t.cashier)}</td>
                  <td><span class="badge ${t.status === 'Completed' ? 'inc' : 'dec'}">${esc(t.status)}</span></td>
                  <td>
                    <div class="actions-cell">
                      <button type="button" class="btn btn-outline btn-sm" data-tx-view="${t.id}">Receipt</button>
                      ${canVoid && t.status === 'Completed' ? `<button type="button" class="btn btn-danger btn-sm" data-tx-void="${t.id}">Void</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      toast(err.message);
    }
  }

  $('#btn-refresh-tx').onclick = loadTransactions;

  let pendingVoidId = null;
  const closeVoidModal = () => {
    pendingVoidId = null;
    if ($('#void-modal')) $('#void-modal').hidden = true;
  };
  if ($('#void-close')) $('#void-close').onclick = closeVoidModal;
  if ($('#void-cancel')) $('#void-cancel').onclick = closeVoidModal;
  if ($('#void-confirm')) {
    $('#void-confirm').onclick = async () => {
      if (!pendingVoidId) return;
      if (!validateForm($('#void-modal'))) return;
      const reason = ($('#void-reason')?.value || '').trim();
      try {
        await api(`/api/pos/transactions/${pendingVoidId}/void`, {
          method: 'POST',
          body: { reason }
        });
        closeVoidModal();
        toast('Transaction voided and inventory reversed');
        loadTransactions();
      } catch (err) {
        toast(err.message);
      }
    };
  }

  $('#pos-tx-table').onclick = async e => {
    const viewBtn = e.target.closest('[data-tx-view]');
    if (viewBtn) {
      const detail = await api(`/api/pos/transactions/${viewBtn.dataset.txView}`);
      showReceipt(detail);
      return;
    }
    const voidBtn = e.target.closest('[data-tx-void]');
    if (voidBtn) {
      pendingVoidId = voidBtn.dataset.txVoid;
      if ($('#void-modal')) {
        $('#void-reason').value = 'Customer cancelled order';
        $('#void-modal').hidden = false;
        $('#void-reason').focus();
      }
    }
  };

  window.addEventListener('nstock:sync', async () => {
    if (!currentUser) return;
    try {
      products = await api('/api/pos/products');
      renderCategories();
      renderProducts();
      if (!$('#view-history').hidden) loadTransactions();
    } catch {}
  });

  boot();
})();
