'use strict';

// =========================================================================
// Boot
// =========================================================================
(async () => {
  if (!window.sb) return; // config.js failed — error already shown by supabase.js

  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    const nav = document.getElementById('nav');
    if (nav) nav.style.display = 'none';
    const signoutBtn = document.getElementById('btn-signout');
    if (signoutBtn) signoutBtn.style.display = 'none';
    const app = document.getElementById('app');
    app.innerHTML = '';
    const card = el('section', { style: 'max-width:360px;margin:60px auto;' },
      el('h2', {}, 'Sign in to PostProd Lite'),
      el('div', { class: 'row' },
        el('label', {}, 'Email',
          el('input', { id: 'login-email', type: 'email', placeholder: 'you@example.com' })),
        el('label', {}, 'Password',
          el('input', { id: 'login-pw', type: 'password' }))
      ),
      el('div', { class: 'row' },
        el('button', { id: 'login-btn' }, 'Sign in')),
      el('div', { id: 'login-err', class: 'err' })
    );
    app.append(card);
    document.getElementById('login-btn').onclick = async () => {
      const btn = document.getElementById('login-btn');
      const errBox = document.getElementById('login-err');
      btn.disabled = true; errBox.textContent = '';
      const { error } = await sb.auth.signInWithPassword({
        email: document.getElementById('login-email').value,
        password: document.getElementById('login-pw').value
      });
      if (error) {
        errBox.textContent = error.message;
        btn.disabled = false;
        return;
      }
      location.reload();
    };
    return;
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
  
  await seed();
  rerender();
})();