(() => {
  const { $, esc, icon, LOGO, api, ensureAuth, prefs, savePrefs, toast } = window.NS;
  const page = document.body.dataset.page;
  if (!page || page === 'login') return;

  const NAV_GROUPS = [
    {
      label: 'Operations',
      items: [
        ['dashboard', 'Dashboard', 'grid'],
        ['sales-report', 'Sales Report', 'bars'],
        ['inventory', 'Inventory', 'box'],
        ['replenishment', 'Replenishment', 'cart']
      ]
    },
    {
      label: 'Catalog & Waste',
      items: [
        ['products', 'Products & Recipes', 'tag'],
        ['waste-monitoring', 'Waste Monitoring', 'trash'],
        ['reports', 'Reports', 'file']
      ]
    },
    {
      label: 'System',
      items: [
        ['notifications', 'Notifications', 'bell'],
        ['settings', 'Settings', 'gear']
      ]
    }
  ];

  const BOTTOM_TABS = [
    ['dashboard', 'Home', 'grid'],
    ['sales-report', 'Sales', 'bars'],
    ['inventory', 'Stock', 'box'],
    ['replenishment', 'Restock', 'cart']
  ];

  const ROLE_HIDDEN = { 'Authorized Staff': ['settings'] };

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDateDisplay(iso) {
    if (!iso) return 'Live DB';
    const [y, m, d] = iso.split('-');
    return prefs.dateFormat === 'YYYY-MM-DD' ? `${y}-${m}-${d}` : `${m}/${d}/${y}`;
  }

  async function initShell() {
    const user = await ensureAuth();
    if (!user) return;

    const b = document.body;
    const main = $('main');
    const role = user.role || 'Authorized Staff';
    const hiddenPages = ROLE_HIDDEN[role] || [];

    const lay = document.createElement('div');
    lay.className = 'layout';

    const navHtml = NAV_GROUPS.map(g => {
      const links = g.items
        .filter(([id]) => !hiddenPages.includes(id))
        .map(([id, label, ic]) => {
          let badgeHtml = '';
          if (id === 'notifications') badgeHtml = `<span class="nav-badge" id="nav-notif-badge" hidden>0</span>`;
          if (id === 'replenishment') badgeHtml = `<span class="nav-badge warn" id="nav-rep-badge" hidden>0</span>`;
          return `<a href="${id}.html"${id === page ? ' aria-current="page"' : ''}>${icon(ic)}<span>${esc(label)}</span>${badgeHtml}</a>`;
        }).join('');
      return links ? `<div class="nav-section">${esc(g.label)}</div>${links}` : '';
    }).join('');

    const posLink = user.can_use_pos
      ? `<div class="nav-section">Point of Sale</div><a href="../../pos/index.html" target="_blank" rel="noopener">${icon('pos')}<span>Open POS Terminal ↗</span></a>`
      : '';

    const crumb = page === 'dashboard'
      ? ''
      : `<div class="breadcrumb"><a href="dashboard.html">Dashboard</a><span aria-hidden="true">/</span><span>${esc(b.dataset.title)}</span></div>`;

    const isSecondaryPage = !BOTTOM_TABS.some(([id]) => id === page);
    const bottomNavHtml = `
      <nav class="bottom-nav" aria-label="Primary mobile navigation">
        ${BOTTOM_TABS.map(([id, label, ic]) => {
          const badge = id === 'replenishment'
            ? `<span class="bnav-badge" id="bnav-rep-badge" hidden>0</span>`
            : '';
          return `<a class="bnav-item" href="${id}.html"${id === page ? ' aria-current="page"' : ''}>${icon(ic, 20)}<span>${esc(label)}</span>${badge}</a>`;
        }).join('')}
        <button type="button" class="bnav-item" id="bnav-more" aria-label="More navigation" aria-controls="sb" aria-expanded="false"${isSecondaryPage ? ' aria-current="page"' : ''}>
          ${icon('more', 20)}
          <span>More</span>
        </button>
      </nav>`;

    lay.innerHTML = `
      <aside class="sidebar" id="sb" aria-label="Sidebar navigation">
        <div class="sidebar-head">
          <a class="brand" href="dashboard.html">
            ${LOGO}
            <div class="brand-text">
              <span class="brand-name">NStock</span>
              <span class="brand-branch">Your Daily Bread · The Grove</span>
            </div>
          </a>
          <button type="button" class="drawer-close" id="sb-close" aria-label="Close navigation menu">${icon('close', 18)}</button>
        </div>
        <nav class="nav" aria-label="Main">${navHtml}${posLink}</nav>
        <div class="sidebar-foot">
          <span class="role-pill">${esc(role)}</span>
          <span class="sync-meta"><span class="sync-dot" aria-hidden="true"></span>Local Storage · Live Sync</span>
        </div>
      </aside>
      <div class="scrim" id="scrim"></div>
      <div class="main">
        <header class="top">
          <div class="top-inner">
            <button type="button" class="icon-btn menu-btn" id="mb" aria-label="Open navigation menu" aria-controls="sb" aria-expanded="false">${icon('menu')}</button>
            <div class="t">
              ${crumb}
              <h1>${esc(b.dataset.title || 'NStock')}</h1>
              <p>${esc(b.dataset.sub || '')}</p>
            </div>
            <div class="top-actions">
              <span class="pill" title="System date">
                <span id="dl">${formatDateDisplay(todayISO())}</span>
              </span>
              <a href="notifications.html" class="icon-btn" aria-label="Notifications">
                ${icon('bell', 18)}
                <span class="dot-badge" id="hdr-notif-badge" hidden>0</span>
              </a>
              <div class="um">
                <button type="button" class="icon-btn" id="ub" aria-haspopup="true" aria-expanded="false" aria-label="Account menu">${icon('user', 18)}</button>
                <div class="menu" id="um" hidden>
                  <div class="menu-head">
                    <strong>${esc(user.full_name)}</strong>
                    <small>${esc(role)}</small>
                  </div>
                  ${hiddenPages.includes('settings') ? '' : `<a href="settings.html">${icon('gear', 16)} Settings &amp; Profile</a>`}
                  <button type="button" id="btn-logout">${icon('lock', 16)} Log out</button>
                </div>
              </div>
            </div>
          </div>
        </header>
      </div>
      ${bottomNavHtml}`;

    b.prepend(lay);
    if (main) $('.main', lay).append(main);

    const sb = $('#sb'), sc = $('#scrim'), mb = $('#mb'), sbClose = $('#sb-close'), bnavMore = $('#bnav-more'), ub = $('#ub'), um = $('#um');

    const setDrawer = opening => {
      sb.classList.toggle('open', opening);
      sc.classList.toggle('open', opening);
      mb.setAttribute('aria-expanded', String(opening));
      if (bnavMore) bnavMore.setAttribute('aria-expanded', String(opening));
      document.body.style.overflow = opening ? 'hidden' : '';
    };

    const closeAll = () => {
      setDrawer(false);
      um.hidden = true;
      ub.setAttribute('aria-expanded', 'false');
    };

    mb.onclick = () => setDrawer(!sb.classList.contains('open'));
    if (sbClose) sbClose.onclick = () => setDrawer(false);
    if (bnavMore) bnavMore.onclick = () => setDrawer(!sb.classList.contains('open'));
    sc.onclick = closeAll;

    ub.onclick = e => {
      e.stopPropagation();
      const willOpen = um.hidden;
      um.hidden = !willOpen;
      ub.setAttribute('aria-expanded', String(willOpen));
    };
    document.addEventListener('click', e => {
      if (!e.target.closest('.um')) {
        um.hidden = true;
        ub.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });

    $('#btn-logout').onclick = async () => {
      await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
      location.href = '../index.html';
    };

    const di = $('#di');
    if (di) {
      di.onclick = () => di.showPicker && di.showPicker();
      di.onchange = () => {
        if (!di.value) return;
        prefs.selectedDate = di.value;
        savePrefs();
        const formatted = formatDateDisplay(di.value);
        $('#dl').textContent = formatted;
        toast('Reference date updated');
      };
    }

    if (hiddenPages.includes(page) && main) {
      main.innerHTML = `<section class="card"><h2>Access Restricted</h2><p>Your role (<strong>${esc(role)}</strong>) does not have permission to access this module.</p><p class="note"><a href="dashboard.html">Return to Dashboard</a></p></section>`;
    }

    refreshNavBadges();
    // Periodic background sync (every 15s) to reflect POS transactions automatically
    setInterval(() => {
      refreshNavBadges();
      window.dispatchEvent(new CustomEvent('nstock:sync'));
    }, 15000);
  }

  async function refreshNavBadges() {
    try {
      const [notifs, recs] = await Promise.all([
        api('/api/notifications'),
        api('/api/replenishment')
      ]);
      const unread = notifs.filter(n => !n.read).length;
      const pending = recs.filter(r => r.status === 'Pending').length;
      const hb = $('#hdr-notif-badge');
      const nb = $('#nav-notif-badge');
      const rb = $('#nav-rep-badge');
      const brb = $('#bnav-rep-badge');
      if (hb) { hb.textContent = unread; hb.hidden = unread === 0; }
      if (nb) { nb.textContent = unread; nb.hidden = unread === 0; }
      if (rb) { rb.textContent = pending; rb.hidden = pending === 0; }
      if (brb) { brb.textContent = pending; brb.hidden = pending === 0; }
    } catch {}
  }

  window.NS.refreshNavBadges = refreshNavBadges;
  initShell();
})();
