(() => {
  const { $, esc, dataTable, tabs, modal, csv, api, ensureAuth, prefs, savePrefs, toast, validateForm } = window.NS;
  tabs($('.tabs'));

  let users = [], roles = [], logs = [], imports = [];

  async function loadAll() {
    const user = await ensureAuth();
    if (!user) return;
    $('#prof-name').value = user.full_name;
    $('#prof-email').value = user.email;
    $('#prof-role').value = user.role;

    const rs = $('#role-switcher');
    if (rs) rs.value = user.role;

    $('#pref-datefmt').value = prefs.dateFormat;
    if ($('#pref-lowstock')) $('#pref-lowstock').value = String(prefs.lowStockAlerts ?? 'true');
    if ($('#pref-forecast')) $('#pref-forecast').value = String(prefs.forecastAlerts ?? 'true');

    const [rList, impList] = await Promise.all([
      api('/api/roles'),
      api('/api/prototype/imports').catch(() => [])
    ]);
    roles = rList;
    imports = impList;
    renderImports();

    try {
      [users, logs] = await Promise.all([api('/api/users'), api('/api/logs')]);
      renderUsersAndLogs();
    } catch {
      $('#user-table').innerHTML = '<div class="empty-state"><strong>Restricted</strong><p>Only Owners/Managers can view user management and system logs.</p></div>';
      $('#logs-table').innerHTML = '';
    }

    const MATRIX = [
      { mod: 'Dashboard & Sales Report', owner: 'Full Access', mgr: 'Full Access', staff: 'View Only' },
      { mod: 'Inventory & Stock Movements', owner: 'Full Access', mgr: 'Full Access', staff: 'Record Movements/Counts' },
      { mod: 'Replenishment Approvals', owner: 'Approve / Reject', mgr: 'Approve / Modify', staff: 'View Only' },
      { mod: 'Products & Recipes', owner: 'Full Access', mgr: 'Edit & View', staff: 'View Only' },
      { mod: 'Waste Monitoring', owner: 'Full Access', mgr: 'Full Access', staff: 'Log Leftovers/Waste' },
      { mod: 'POS Terminal', owner: 'Full Access', mgr: 'Full Access + Void', staff: 'Cashier Checkout' },
      { mod: 'Settings & User Management', owner: 'Full Access', mgr: 'View Logs', staff: 'Restricted' }
    ];
    dataTable($('#roles-matrix'), [
      { k: 'mod', l: 'Module / Capability' },
      { k: 'owner', l: 'Owner / Administrator' },
      { k: 'mgr', l: 'Branch Manager' },
      { k: 'staff', l: 'Authorized Staff' }
    ], MATRIX);
  }

  function openUserModal(u = null) {
    const isEdit = !!u;
    modal.open({
      title: isEdit ? `Edit User · ${u.full_name}` : 'Add User',
      body: `
        <div class="form-grid">
          ${isEdit ? '' : `<div class="form-field"><label for="mu-uname">Username</label><input id="mu-uname" class="input" required></div>`}
          <div class="form-field"><label for="mu-name">Full Name</label><input id="mu-name" class="input" value="${esc(u?.full_name || '')}" required></div>
          <div class="form-field"><label for="mu-email">Email</label><input id="mu-email" class="input" type="email" value="${esc(u?.email || '')}" required></div>
          ${isEdit ? '' : `<div class="form-field"><label for="mu-pw">Initial Password</label><input id="mu-pw" class="input" type="password" value="demo123" minlength="6" required></div>`}
          <div class="form-field"><label for="mu-role">Role</label><select id="mu-role" class="input">${roles.map(r => `<option value="${r.id}" ${u?.role_id === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>
          <div class="form-field"><label for="mu-status">Status</label><select id="mu-status" class="input"><option value="Active" ${u?.status !== 'Inactive' ? 'selected' : ''}>Active</option><option value="Inactive" ${u?.status === 'Inactive' ? 'selected' : ''}>Inactive</option></select></div>
        </div>
      `,
      footer: `<button type="button" class="btn btn-outline" id="mu-cancel">Cancel</button><button type="button" class="btn" id="mu-save">${isEdit ? 'Save Changes' : 'Create User'}</button>`
    });
    $('#mu-cancel').onclick = modal.close;
    $('#mu-save').onclick = async () => {
      if (!validateForm($('.modal-body'))) return;
      try {
        if (isEdit) {
          await api(`/api/users/${u.id}`, {
            method: 'PUT',
            body: {
              full_name: $('#mu-name').value.trim(),
              email: $('#mu-email').value.trim(),
              role_id: Number($('#mu-role').value),
              status: $('#mu-status').value
            }
          });
        } else {
          await api('/api/users', {
            method: 'POST',
            body: {
              username: $('#mu-uname').value.trim(),
              full_name: $('#mu-name').value.trim(),
              email: $('#mu-email').value.trim(),
              password: $('#mu-pw').value,
              role_id: Number($('#mu-role').value),
              status: $('#mu-status').value
            }
          });
        }
        modal.close();
        toast(isEdit ? 'User updated' : 'User created');
        await loadAll();
      } catch (err) { toast(err.message); }
    };
  }

  function renderUsersAndLogs() {
    dataTable(
      $('#user-table'),
      [
        { k: 'username', l: 'Username' },
        { k: 'full_name', l: 'Full Name' },
        { k: 'email', l: 'Email' },
        { k: 'role', l: 'Role' },
        { k: 'status', l: 'Status', f: v => `<span class="badge ${v === 'Active' ? 'active' : 'inactive'}">${esc(v)}</span>` },
        {
          k: 'id', l: 'Actions', sortable: false, f: (id, u) => `
            <div class="actions-cell">
              <button type="button" class="btn btn-outline btn-sm" data-uact="edit" data-id="${id}">Edit</button>
              <button type="button" class="btn btn-outline btn-sm" data-uact="toggle" data-id="${id}">${u.status === 'Active' ? 'Deactivate' : 'Activate'}</button>
            </div>
          `
        }
      ],
      users
    );

    $('#user-table').onclick = e => {
      const btn = e.target.closest('button[data-uact]');
      if (!btn) return;
      const u = users.find(x => x.id === Number(btn.dataset.id));
      if (!u) return;
      if (btn.dataset.uact === 'edit') openUserModal(u);
      else {
        const next = u.status === 'Active' ? 'Inactive' : 'Active';
        modal.confirm({
          title: `${next === 'Inactive' ? 'Deactivate' : 'Activate'} User`,
          message: `Set "${u.full_name}" (${u.username}) to ${next}?`,
          confirmText: next === 'Inactive' ? 'Deactivate' : 'Activate',
          danger: next === 'Inactive',
          onConfirm: async () => {
            try {
              await api(`/api/users/${u.id}`, { method: 'PUT', body: { status: next } });
              toast(`${u.full_name} is now ${next}`);
              await loadAll();
            } catch (err) { toast(err.message); }
          }
        });
      }
    };

    dataTable($('#logs-table'), [
      { k: 'timestamp', l: 'Date & Time' },
      { k: 'user', l: 'User Responsible' },
      { k: 'category', l: 'Category' },
      { k: 'action', l: 'Activity' }
    ], logs, { search: '#q-logs' });
  }

  $('#btn-add-user').onclick = () => openUserModal(null);

  $('#profile-form').onsubmit = async e => {
    e.preventDefault();
    if (!validateForm(e.target)) return;
    try {
      await api('/api/auth/profile', {
        method: 'PUT',
        body: { full_name: $('#prof-name').value.trim(), email: $('#prof-email').value.trim() }
      });
      toast('Profile saved');
    } catch (err) { toast(err.message); }
  };

  $('#pass-form').onsubmit = async e => {
    e.preventDefault();
    if (!validateForm(e.target, {
      'pw-conf': el => (el.value !== $('#pw-new').value ? 'Passwords do not match.' : '')
    })) return;
    try {
      await api('/api/auth/password', {
        method: 'PUT',
        body: { current_password: $('#pw-cur').value, new_password: $('#pw-new').value }
      });
      e.target.reset();
      toast('Password updated successfully');
    } catch (err) { toast(err.message); }
  };

  function renderImports() {
    if (!$('#import-table')) return;
    dataTable($('#import-table'), [
      { k: 'date', l: 'Imported At' },
      { k: 'type', l: 'Type' },
      { k: 'filename', l: 'File' },
      { k: 'rows_imported', l: 'Rows', num: true },
      { k: 'status', l: 'Status', f: v => `<span class="badge inc">${esc(v)}</span>` },
      { k: 'by', l: 'By' }
    ], imports, { emptyText: 'No CSV imports recorded yet.' });
  }

  if ($('#role-switcher')) {
    $('#role-switcher').onchange = async e => {
      const targetRole = e.target.value;
      try {
        await api('/api/auth/switch-role', { method: 'POST', body: { role: targetRole } });
        toast(`Switched active role to ${targetRole}`);
        setTimeout(() => {
          location.href = targetRole === 'Authorized Staff' ? 'dashboard.html' : 'settings.html#p2';
          if (targetRole !== 'Authorized Staff') location.reload();
        }, 350);
      } catch (err) {
        toast(err.message);
      }
    };
  }

  $('#pref-form').onsubmit = e => {
    e.preventDefault();
    prefs.dateFormat = $('#pref-datefmt').value;
    if ($('#pref-lowstock')) prefs.lowStockAlerts = $('#pref-lowstock').value;
    if ($('#pref-forecast')) prefs.forecastAlerts = $('#pref-forecast').value;
    savePrefs();
    const dl = $('#dl');
    if (dl) {
      const now = new Date();
      const y = String(now.getFullYear());
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      dl.textContent = prefs.dateFormat === 'YYYY-MM-DD' ? `${y}-${m}-${d}` : `${m}/${d}/${y}`;
    }
    toast('Display preferences saved');
  };

  if ($('#btn-reset-demo')) {
    $('#btn-reset-demo').onclick = () => {
      modal.confirm({
        title: 'Reset Prototype Data',
        message: 'Restore all inventory, products, recipes, forecasts, and POS transactions back to the initial bakery demo dataset?',
        confirmText: 'Reset Demo Data',
        danger: true,
        onConfirm: async () => {
          try {
            await api('/api/prototype/reset', { method: 'POST' });
            toast('Prototype data reset to initial demo defaults');
            await loadAll();
          } catch (err) {
            toast(err.message);
          }
        }
      });
    };
  }

  if ($('#import-form')) {
    $('#import-form').onsubmit = async e => {
      e.preventDefault();
      if (!validateForm(e.target)) return;
      const fileInp = $('#imp-file');
      const file = fileInp?.files?.[0];
      if (!file) return;
      const type = $('#imp-type').value;
      modal.confirm({
        title: 'Confirm CSV Import',
        message: `Import "${file.name}" as ${type}?`,
        confirmText: 'Import CSV',
        onConfirm: async () => {
          try {
            const text = await file.text();
            const res = await api('/api/prototype/imports', {
              method: 'POST',
              body: { type, filename: file.name, csv_text: text }
            });
            e.target.reset();
            toast(`Imported ${res.rows_imported} rows from ${file.name}`);
            await loadAll();
          } catch (err) {
            toast(err.message);
          }
        }
      });
    };
  }

  $('#btn-export-backup').onclick = async () => {
    try {
      const inv = await api('/api/ingredients');
      csv('nstock-ingredients-backup.csv', ['ID', 'Ingredient', 'Qty', 'Unit', 'Min', 'Max', 'Supplier'], inv.map(i => [i.id, i.name, i.qty, i.unit, i.min, i.max || '', i.supplier || '']));
    } catch (err) { toast(err.message); }
  };

  loadAll().catch(e => toast(e.message));
})();
