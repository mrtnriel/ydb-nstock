(() => {
  const { $, $$, icon, LOGO, toast, api, setFieldError, clearFieldError, validateForm } = window.NS;
  $('#login-logo').innerHTML = LOGO;
  $$('[data-i]').forEach(s => { s.innerHTML = icon(s.dataset.i); });

  const f = $('#login');

  $$('.demo-chip').forEach(chip => {
    chip.onclick = () => {
      f.user.value = chip.dataset.demoUser || '';
      f.pass.value = chip.dataset.demoPass || '';
      clearFieldError(f.user);
      clearFieldError(f.pass);
      toast(`Filled ${chip.querySelector('strong')?.textContent || 'demo'} credentials`);
      $('button[type="submit"]', f).focus();
    };
  });

  f.onsubmit = async e => {
    e.preventDefault();
    if (!validateForm(f)) return;
    const u = f.user;
    const p = f.pass;
    const btn = $('button[type="submit"]', f);
    btn.disabled = true;
    btn.textContent = 'Signing in…';
    try {
      await api('/api/auth/login', {
        method: 'POST',
        body: { username: u.value.trim(), password: p.value, portal: 'dashboard' }
      });
      location.href = 'pages/dashboard.html';
    } catch (err) {
      toast(err.message || 'Login failed');
      setFieldError(p, err.message || 'Invalid credentials');
      btn.disabled = false;
      btn.textContent = 'Sign in to Dashboard';
    }
  };
})();
