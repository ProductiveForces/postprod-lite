'use strict';

// =========================================================================
// Boot
// =========================================================================
(async () => {
  if (!window.sb) return; // config.js failed — error already shown by supabase.js
  const versionEl = document.getElementById('app-version');
  if (versionEl) versionEl.textContent = 'Post Prod Lite ' + APP_VERSION;

  // ---- Password recovery listener ----
  sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      showResetPasswordScreen();
    }
  });

  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    showAuthScreen();
    return;
  }

// =========================================================================
// Reset-password screen — PASSWORD_RECOVERY from Supabase
// =========================================================================
function showResetPasswordScreen() {
  const nav = document.getElementById('nav');
  if (nav) nav.style.display = 'none';
  const signoutBtn = document.getElementById('btn-signout');
  if (signoutBtn) signoutBtn.style.display = 'none';
  const identity = document.getElementById('header-identity');
  if (identity) identity.style.display = 'none';

  const app = document.getElementById('app');
  app.innerHTML = '';

  const pwNew = el('input', { id: 'reset-pw-new', type: 'password', autocomplete: 'new-password' });
  const pwConfirm = el('input', { id: 'reset-pw-confirm', type: 'password', autocomplete: 'new-password' });
  const errBox = el('div', { id: 'reset-err', class: 'err' });
  const submitBtn = el('button', { onclick: async () => {
    errBox.textContent = '';
    const pw = pwNew.value;
    const confirm = pwConfirm.value;
    if (!pw) { errBox.textContent = 'Password is required.'; return; }
    if (pw !== confirm) { errBox.textContent = 'Passwords do not match.'; return; }
    if (pw.length < 6) { errBox.textContent = 'Password must be at least 6 characters.'; return; }
    submitBtn.disabled = true;
    try {
      const { error } = await sb.auth.updateUser({ password: pw });
      if (error) { errBox.textContent = error.message; return; }
      alert('Password updated. Sign in with your new password.');
      await sb.auth.signOut();
      location.reload();
    } finally {
      submitBtn.disabled = false;
    }
  }}, 'Set new password');

  const cancelBtn = el('button', { class: 'ghost', onclick: async () => {
    await sb.auth.signOut();
    location.reload();
  }}, 'Cancel');

  const card = el('section', { style: 'max-width:360px;margin:60px auto;' },
    el('h2', {}, 'Set a new password'),
    el('p', { class: 'muted' }, 'Choose a new password for your account.'),
    el('div', { class: 'row' }, el('label', {}, 'New password', pwNew)),
    el('div', { class: 'row' }, el('label', {}, 'Confirm password', pwConfirm)),
    el('div', { class: 'row', style: 'gap:8px;' }, submitBtn, cancelBtn),
    errBox
  );
  app.append(card);
  setTimeout(() => pwNew.focus(), 50);
}

  const signoutBtn = document.getElementById('btn-signout');
  if (signoutBtn) {
    signoutBtn.onclick = async () => {
      if (!confirm('Sign out? Any unsaved changes will be lost.')) return;
      const { error } = await sb.auth.signOut();
      if (error) { alert('Sign out failed: ' + error.message); return; }
      location.reload();
    };
  }
   
  // ---- Header identity — studio · email ----
  try {
    const { data: studioRow } = await sb.from('studios').select('name').limit(1).maybeSingle();
    const identity = document.getElementById('header-identity');
    if (identity) {
      const parts = [];
      if (studioRow?.name) parts.push(studioRow.name);
      if (session.user?.email) parts.push(session.user.email);
      identity.textContent = parts.join(' · ');
    }
  } catch (e) {
    console.error('header identity fetch failed', e);
  }

  await seed();
  rerender();
})();

// =========================================================================
// Auth screen — sign-in with forgot-password link
// =========================================================================
function showAuthScreen() {
  const nav = document.getElementById('nav');
  if (nav) nav.style.display = 'none';
  const signoutBtn = document.getElementById('btn-signout');
  if (signoutBtn) signoutBtn.style.display = 'none';
  const identity = document.getElementById('header-identity');
  if (identity) identity.style.display = 'none';

  const app = document.getElementById('app');
  app.innerHTML = '';

  const emailInput = el('input', { id: 'login-email', type: 'email', placeholder: 'you@example.com' });
  const passwordInput = el('input', { id: 'login-pw', type: 'password' });
  const errBox = el('div', { id: 'login-err', class: 'err' });
  const signInBtn = el('button', { id: 'login-btn' }, 'Sign in');
  const forgotBtn = el('button', { class: 'ghost', style: 'font-size:12px;', onclick: async () => {
    errBox.textContent = '';
    const email = emailInput.value.trim();
    if (!email) { errBox.textContent = 'Enter your email above, then click Forgot password.'; return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) { errBox.textContent = error.message; return; }
    errBox.textContent = 'If an account exists for that email, a reset link has been sent.';
  }}, 'Forgot password?');

  signInBtn.onclick = async () => {
    errBox.textContent = '';
    const email = emailInput.value.trim();
    const pw = passwordInput.value;
    if (!email || !pw) { errBox.textContent = 'Email and password are required.'; return; }
    signInBtn.disabled = true;
    try {
      const { error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) { errBox.textContent = error.message; return; }
      location.reload();
    } finally {
      signInBtn.disabled = false;
    }
  };

  // Enter-to-submit
  const onKey = e => { if (e.key === 'Enter') signInBtn.click(); };
  emailInput.onkeydown = onKey;
  passwordInput.onkeydown = onKey;

  const card = el('section', { style: 'max-width:360px;margin:60px auto;' },
    el('h2', {}, 'Sign in to Post Prod Lite'),
    el('div', { class: 'row' },
      el('label', {}, 'Email', emailInput)),
    el('div', { class: 'row' },
      el('label', {}, 'Password', passwordInput)),
    el('div', { class: 'row', style: 'gap:8px;align-items:center;' },
      signInBtn, forgotBtn),
    errBox
  );
  app.append(card);
  setTimeout(() => emailInput.focus(), 50);
}