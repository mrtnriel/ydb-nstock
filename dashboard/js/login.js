(() => {
  const { $, $$, icon, LOGO, toast, api } = window.NS;
  $('#login-logo').innerHTML = LOGO;
  $$('[data-i]').forEach(s => { s.innerHTML = icon(s.dataset.i); });

  const f = $('#login');
  const setErr = (inp, msg) => {
    inp.closest('.fld').dataset.bad = String(!!msg);
    inp.setAttribute('aria-invalid', String(!!msg));
    $('#' + inp.id + '-e').textContent = msg;
  };

  $$('.demo-chip').forEach(chip => {
    chip.onclick = () => {
      f.user.value = chip.dataset.demoUser || '';
      f.pass.value = chip.dataset.demoPass || '';
      setErr(f.user, '');
      setErr(f.pass, '');
      toast(`Filled ${chip.querySelector('strong')?.textContent || 'demo'} credentials`);
      $('button[type="submit"]', f).focus();
    };
  });

  f.onsubmit = async e => {
    e.preventDefault();
    const u = f.user;
    const p = f.pass;
    const um = u.value.trim().length < 2 ? 'Enter your username or email.' : '';
    const pm = p.value.length < 4 ? 'Enter your password.' : '';
    setErr(u, um);
    setErr(p, pm);
    if (um || pm) {
      (um ? u : p).focus();
      return;
    }
    const btn = $('button[type="submit"]', f);
    btn.disabled = true;
    btn.textContent = 'Signing in…';
    try {
      await api('/api/auth/login', {
        method: 'POST',
        body: { username: u.value.trim(), password: p.value }
      });
      location.href = 'pages/dashboard.html';
    } catch (err) {
      toast(err.message || 'Login failed');
      setErr(p, err.message || 'Invalid credentials');
      btn.disabled = false;
      btn.textContent = 'Sign in to Dashboard';
    }
  };
})();
