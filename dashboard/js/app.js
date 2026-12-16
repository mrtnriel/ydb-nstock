(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Number(n || 0).toLocaleString('en-US');
  const peso = n => '₱' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const peso2 = n => '₱' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sum = a => a.reduce((s, v) => s + Number(v || 0), 0);

  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    bars: '<path d="M5 21v-6M12 21V10M19 21V4"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    box: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
    cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 7H6"/>',
    trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    pos: '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M6 12h4M14 12h4M8 21h8"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
    more: '<circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/><circle cx="5" cy="12" r="1.5"/>'
  };

  const icon = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
  const LOGO = '<svg viewBox="0 0 82 82" role="img" aria-label="Your Daily Bread logo"><path d="M14 30c-6-10 2-22 14-20 8-5 18-5 26 0 12-2 20 10 14 20-3 4-4 6-4 12v20c0 4-3 6-7 6H25c-4 0-7-2-7-6V42c0-6-1-8-4-12z" fill="#fbb83d" stroke="#e29a16" stroke-width="2"/><text x="41" y="55" text-anchor="middle" font-family="Anton,sans-serif" font-size="24" fill="#fff" stroke="#c97d0b" stroke-width=".8">ydb</text></svg>';

  const PREFS_KEY = 'nstock_ui_prefs';
  let prefs = { dateFormat: 'MM / DD / YYYY', selectedDate: '', lowStockAlerts: 'true', forecastAlerts: 'true' };
  try {
    const saved = localStorage.getItem(PREFS_KEY);
    if (saved) prefs = { ...prefs, ...JSON.parse(saved) };
  } catch {}
  const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {} };

  function toast(msg) {
    let t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.append(t);
    }
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('on'), 3200);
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
    if (!res.ok) {
      if (res.status === 401 && document.body.dataset.page !== 'login') {
        location.href = '../index.html';
      }
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  let currentUser = null;
  let authPromise = null;
  function ensureAuth() {
    if (!authPromise) {
      authPromise = api('/api/auth/me')
        .then(d => {
          currentUser = d.user;
          if (d.csrf_token) csrfToken = d.csrf_token;
          return currentUser;
        })
        .catch(() => {
          if (document.body.dataset.page !== 'login') location.href = '../index.html';
          return null;
        });
    }
    return authPromise;
  }

  function csv(name, head, rows) {
    const t = [head, ...rows].map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8;' }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    toast(`${name} downloaded`);
  }

  function chart(el, data, labels, type = 'line', opts = {}) {
    if (!el || !data.length) {
      if (el) el.innerHTML = '<div class="empty-state"><strong>No chart data</strong></div>';
      return;
    }
    const W = 560, H = 220, L = 52, B = 32, T = 14, R = 12;
    const pw = W - L - R, ph = H - B - T;
    const rawMax = Math.max(...data, 1);
    const step = opts.step || (rawMax > 10000 ? 5000 : rawMax > 1000 ? 500 : rawMax > 100 ? 50 : 10);
    const max = Math.ceil(rawMax / step) * step || step;
    const st = pw / data.length;
    const y = v => T + ph - (v / max) * ph;
    const fmtY = opts.fmtY || (v => (v >= 1000 ? (opts.prefix ?? '₱') + (v % 1000 === 0 ? (v / 1000) : (v / 1000).toFixed(1)) + 'k' : (opts.prefix ?? '₱') + v));
    const fmtTip = opts.fmtTip || (v => (opts.prefix ?? '₱') + num(v));

    const gradId = 'nsg-' + Math.random().toString(36).slice(2, 8);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.ariaLabel || 'Chart')}">`;
    for (let v = 0; v <= max; v += step) {
      s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e9e4d5" stroke-dasharray="${v === 0 ? '' : '3,3'}"/>`;
      s += `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#78716c" font-weight="500">${esc(fmtY(v))}</text>`;
    }
    const cx = i => L + st * i + st / 2;
    if (type === 'bar') {
      const fill = opts.color || '#d49a1a';
      data.forEach((v, i) => {
        const bw = Math.min(st * 0.58, 38);
        const h = Math.max(2, y(0) - y(v));
        s += `<rect x="${cx(i) - bw / 2}" y="${y(v)}" width="${bw}" height="${h}" rx="5" fill="${fill}" opacity="${i === data.length - 1 ? 1 : 0.82}"><title>${esc(labels[i])}: ${esc(fmtTip(v))}</title></rect>`;
      });
    } else {
      const stroke = opts.color || '#c88a12';
      const pts = data.map((v, i) => `${cx(i)},${y(v)}`).join(' ');
      const areaPts = `${cx(0)},${y(0)} ${pts} ${cx(data.length - 1)},${y(0)}`;
      s += `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f2c649" stop-opacity="0.34"/><stop offset="100%" stop-color="#f2c649" stop-opacity="0.02"/></linearGradient></defs>`;
      s += `<polygon points="${areaPts}" fill="url(#${gradId})"/>`;
      s += `<polyline fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/>`;
      data.forEach((v, i) => {
        s += `<circle cx="${cx(i)}" cy="${y(v)}" r="4.5" fill="#fff" stroke="${stroke}" stroke-width="2.5"><title>${esc(labels[i])}: ${esc(fmtTip(v))}</title></circle>`;
      });
    }
    if (labels.length > 7) {
      s += `<text x="${L}" y="${H - 10}" text-anchor="start" font-size="11" fill="#57534e" font-weight="500">${esc(labels[0])}</text>`;
      s += `<text x="${W - R}" y="${H - 10}" text-anchor="end" font-size="11" fill="#1c1917" font-weight="700">${esc(labels[labels.length - 1])}</text>`;
    } else {
      labels.forEach((l, i) => {
        const last = i === labels.length - 1;
        s += `<text x="${cx(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="${last ? '#1c1917' : '#57534e'}" font-weight="${last ? 700 : 500}">${esc(l)}</text>`;
      });
    }
    s += '</svg>';
    el.innerHTML = s;
  }

  function dataTable(el, cols, rows, opt = {}) {
    if (!el) return;
    let key = opt.sort || null;
    let dir = opt.dir ?? -1;
    let q = '';

    const draw = focusSort => {
      let r = rows.filter(o => !q || cols.some(c => String(o[c.k] ?? '').toLowerCase().includes(q)));
      if (opt.filterFn) r = r.filter(opt.filterFn);
      if (key) {
        r = [...r].sort((a, b) => {
          const av = a[key], bv = b[key];
          if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
          return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
        });
      }
      const head = cols.map(c => {
        const cls = c.num ? ' class="num"' : '';
        if (c.sortable === false) return `<th scope="col"${cls}><span class="th-label">${esc(c.l)}</span></th>`;
        const arrow = key === c.k ? (dir > 0 ? ' ▲' : ' ▼') : '';
        const ariaSort = key === c.k ? (dir > 0 ? 'ascending' : 'descending') : 'none';
        return `<th scope="col"${cls} aria-sort="${ariaSort}"><button type="button" data-k="${esc(c.k)}">${esc(c.l)}${arrow}</button></th>`;
      }).join('');

      const body = r.map(o => `<tr>${cols.map(c => {
        const val = c.f ? c.f(o[c.k], o) : esc(o[c.k]);
        const cls = c.num ? ' class="num"' : '';
        return `<td data-label="${esc(c.l)}"${cls}><span class="cell-val">${val}</span></td>`;
      }).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}"><div class="empty-state"><strong>No records found</strong><p>${esc(opt.emptyText || 'Try adjusting your search or filters.')}</p></div></td></tr>`;

      el.innerHTML = `<div class="${opt.mobileCards !== false ? 'mobile-cards' : ''}"><div class="tw"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div></div>`;
      if (focusSort && key) {
        const btn = $(`th button[data-k="${key}"]`, el);
        if (btn) btn.focus();
      }
    };

    el.onclick = e => {
      const b = e.target.closest('th button[data-k]');
      if (!b) return;
      const k = b.dataset.k;
      dir = key === k ? -dir : (typeof (rows[0]?.[k]) === 'number' ? -1 : 1);
      key = k;
      draw(true);
    };

    if (opt.search) {
      const se = typeof opt.search === 'string' ? $(opt.search) : opt.search;
      if (se) se.oninput = e => { q = e.target.value.trim().toLowerCase(); draw(false); };
    }
    draw(false);
    return { refresh: () => draw(false) };
  }

  function tabs(root, onChange) {
    if (!root) return;
    const ts = $$('[role="tab"]', root);
    const sel = (i, f) => {
      ts.forEach((t, j) => {
        t.setAttribute('aria-selected', String(i === j));
        t.tabIndex = i === j ? 0 : -1;
        const panel = $('#' + t.getAttribute('aria-controls'));
        if (panel) panel.hidden = i !== j;
      });
      if (f) ts[i].focus();
      if (onChange) onChange(i, ts[i]);
    };
    ts.forEach((t, i) => {
      t.onclick = () => sel(i, false);
      t.onkeydown = e => {
        if (e.key === 'ArrowRight') sel((i + 1) % ts.length, true);
        if (e.key === 'ArrowLeft') sel((i + ts.length - 1) % ts.length, true);
      };
    });
    const hashIdx = ts.findIndex(t => '#' + t.getAttribute('aria-controls') === location.hash);
    sel(hashIdx >= 0 ? hashIdx : 0, false);
  }

  const modal = (() => {
    let bd = null;
    function ensure() {
      if (bd) return bd;
      bd = document.createElement('div');
      bd.className = 'modal-backdrop';
      bd.hidden = true;
      bd.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="ns-modal-title"><div class="modal-head"><h3 id="ns-modal-title"></h3><button type="button" class="modal-close" aria-label="Close dialog">&times;</button></div><div class="modal-body" id="ns-modal-body"></div><div class="modal-foot" id="ns-modal-foot"></div></div>`;
      document.body.append(bd);
      bd.addEventListener('click', e => {
        if (e.target === bd || e.target.closest('.modal-close')) close();
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !bd.hidden) close();
      });
      return bd;
    }
    function open({ title, body, footer }) {
      const el = ensure();
      $('#ns-modal-title', el).textContent = title;
      const b = $('#ns-modal-body', el);
      if (typeof body === 'string') b.innerHTML = body;
      else { b.innerHTML = ''; b.append(body); }
      $('#ns-modal-foot', el).innerHTML = footer || '';
      el.hidden = false;
      const firstInput = $('input, select, textarea, button', b);
      if (firstInput) firstInput.focus();
    }
    function close() { if (bd) bd.hidden = true; }
    function confirm({ title, message, confirmText = 'Confirm', danger = false, onConfirm }) {
      open({
        title,
        body: `<p style="margin:0">${esc(message)}</p>`,
        footer: `<button type="button" class="btn btn-outline" id="ns-c-cancel">Cancel</button><button type="button" class="btn ${danger ? 'btn-danger' : ''}" id="ns-c-ok">${esc(confirmText)}</button>`
      });
      $('#ns-c-cancel').onclick = close;
      $('#ns-c-ok').onclick = () => { close(); if (onConfirm) onConfirm(); };
    }
    return { open, close, confirm };
  })();

  const invStatus = item => {
    if (item.qty < item.min) return { label: 'Low Stock', cls: 'low' };
    if (item.max && item.qty > item.max) return { label: 'High Stock', cls: 'high' };
    return { label: 'Normal', cls: 'normal' };
  };

  function getErrorEl(el) {
    const parent = el.closest('.form-field') || el.parentElement;
    if (!parent) return null;
    let errEl = parent.querySelector(':scope > .field-err, :scope > .err');
    if (!errEl && el.id) errEl = $('#' + el.id + '-e');
    if (!errEl) {
      errEl = document.createElement('p');
      errEl.className = 'field-err';
      errEl.setAttribute('role', 'alert');
      errEl.hidden = true;
      el.insertAdjacentElement('afterend', errEl);
    }
    return errEl;
  }

  function setFieldError(el, msg) {
    if (!el) return;
    const fld = el.closest('.fld');
    if (fld) fld.dataset.bad = String(!!msg);
    if (msg) {
      el.setAttribute('aria-invalid', 'true');
      el.classList.add('is-invalid');
    } else {
      el.removeAttribute('aria-invalid');
      el.classList.remove('is-invalid');
    }
    const errEl = getErrorEl(el);
    if (errEl) {
      errEl.textContent = msg || '';
      errEl.hidden = !msg;
    }
  }

  function clearFieldError(el) {
    setFieldError(el, '');
  }

  function checkField(el, customRule) {
    if (!el || el.disabled || el.readOnly || el.closest('[hidden]')) return '';
    const isFile = el.type === 'file';
    const raw = isFile ? (el.files && el.files.length ? el.files[0].name : '') : String(el.value ?? '').trim();
    if (el.hasAttribute('required') && !raw) {
      return 'This field is required.';
    }
    if (raw && el.type === 'number') {
      const n = Number(raw);
      if (Number.isNaN(n)) return 'Enter a valid number.';
      if (el.min !== '' && n < Number(el.min)) return `Must be at least ${el.min}.`;
      if (el.max !== '' && n > Number(el.max)) return `Must be at most ${el.max}.`;
    }
    if (raw && el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
      return 'Enter a valid email address.';
    }
    const minLen = Number(el.getAttribute('minlength') || 0);
    if (raw && minLen > 0 && raw.length < minLen) {
      return `Must be at least ${minLen} characters.`;
    }
    if (typeof customRule === 'function') {
      return customRule(el) || '';
    }
    return '';
  }

  function validateForm(root, customRules = {}) {
    if (!root) return true;
    const fields = [...new Set([
      ...$$('[required]', root),
      ...Object.keys(customRules).map(k => $('#' + k, root)).filter(Boolean)
    ])];
    let firstBad = null;
    for (const el of fields) {
      const rule = (el.id && customRules[el.id]) || (el.name && customRules[el.name]);
      const msg = checkField(el, rule);
      setFieldError(el, msg);
      if (msg && !firstBad) firstBad = el;
      if (!el.dataset.nsValBound) {
        el.dataset.nsValBound = '1';
        const onLive = () => {
          const liveMsg = checkField(el, rule);
          setFieldError(el, liveMsg);
        };
        el.addEventListener('input', onLive);
        el.addEventListener('change', onLive);
      }
    }
    if (firstBad) {
      firstBad.focus();
      return false;
    }
    return true;
  }

  window.NS = {
    $, $$, esc, num, peso, peso2, sum, icon, LOGO, toast, api, ensureAuth,
    csv, chart, dataTable, tabs, modal, invStatus, prefs, savePrefs,
    setFieldError, clearFieldError, validateForm,
    get user() { return currentUser; }
  };
})();
