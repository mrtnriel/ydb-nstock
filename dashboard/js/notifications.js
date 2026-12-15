(() => {
  const { $, esc, dataTable, tabs, modal, api, ensureAuth, toast, refreshNavBadges } = window.NS;
  tabs($('.tabs'));

  let cache = [];

  function renderList(el, items) {
    if (!items.length) {
      el.innerHTML = '<div class="empty-state"><strong>No notifications</strong><p>You are all caught up.</p></div>';
      return;
    }
    el.innerHTML = items.map(n => `
      <div class="notif-item ${n.read ? '' : 'unread'}">
        <div class="notif-body">
          <div class="notif-title">
            <span class="notif-title-text">${!n.read ? '<span class="unread-dot" role="img" aria-label="Unread" title="Unread"></span>' : ''}${esc(n.title)}</span>
            <span class="badge ${esc(n.severity)}">${esc(n.category)}</span>
          </div>
          <p style="margin:0;font-size:14px;color:var(--ink2)">${esc(n.message)}</p>
          <div class="notif-meta">${esc(n.date)}</div>
        </div>
        <div class="actions-cell">
          <button type="button" class="btn btn-outline btn-sm" data-nact="view" data-id="${n.id}">View Details</button>
          ${!n.read ? `<button type="button" class="btn btn-sm" data-nact="read" data-id="${n.id}">Mark Read</button>` : ''}
        </div>
      </div>
    `).join('');
  }

  function render() {
    const cat = $('#f-notif-cat').value;
    const filtered = cache.filter(n => !cat || n.category === cat);
    const unread = filtered.filter(n => !n.read);

    renderList($('#notif-all'), filtered);
    renderList($('#notif-unread'), unread);

    dataTable($('#notif-history'), [
      { k: 'date', l: 'Date & Time' },
      { k: 'category', l: 'Category' },
      { k: 'title', l: 'Notification' },
      { k: 'read', l: 'Status', f: v => `<span class="read-state ${v ? '' : 'is-unread'}">${v ? 'Read' : 'Unread'}</span>` }
    ], filtered);
    if (refreshNavBadges) refreshNavBadges();
  }

  async function loadAll() {
    const user = await ensureAuth();
    if (!user) return;
    cache = await api('/api/notifications');
    render();
  }

  document.addEventListener('click', async e => {
    const btn = e.target.closest('button[data-nact]');
    if (!btn) return;
    const n = cache.find(x => x.id === Number(btn.dataset.id));
    if (!n) return;
    if (btn.dataset.nact === 'read') {
      await api(`/api/notifications/${n.id}/read`, { method: 'PUT' });
      n.read = true;
      toast('Marked as read');
      render();
    } else if (btn.dataset.nact === 'view') {
      if (!n.read) {
        await api(`/api/notifications/${n.id}/read`, { method: 'PUT' });
        n.read = true;
        render();
      }
      modal.open({
        title: n.title,
        body: `
          <div style="margin-bottom:10px"><span class="badge ${esc(n.severity)}">${esc(n.category)}</span> <small style="color:var(--muted);margin-left:8px">${esc(n.date)}</small></div>
          <p style="margin:0 0 12px;font-size:14.5px">${esc(n.message)}</p>
        `,
        footer: `<button type="button" class="btn btn-outline" id="nv-close">Close</button>${n.link ? `<a href="${esc(n.link)}" class="btn">Open Module</a>` : ''}`
      });
      $('#nv-close').onclick = modal.close;
    }
  });

  $('#f-notif-cat').onchange = render;
  $('#btn-mark-all').onclick = async () => {
    await api('/api/notifications/read-all', { method: 'PUT' });
    cache.forEach(n => { n.read = true; });
    toast('All notifications marked as read');
    render();
  };

  loadAll().catch(e => toast(e.message));
  window.addEventListener('nstock:sync', loadAll);
})();
