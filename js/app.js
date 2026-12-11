(function () {
  'use strict';
  var G = window.GNG, h = G.h;
  G.pages = {};
  var root = null;
  var recovering = false;
  var routeToken = 0;

  var NAV = [
    { id: 'ringkasan', label: 'Ringkasan' },
    { id: 'tugasan', label: 'Tugasan' },
    { id: 'kalendar', label: 'Kalendar' },
    { id: 'suloh', label: 'CRM SuLoh', need: function () { return G.inDept('SULOH'); } },
    { id: 'pengguna', label: 'Pengguna', need: function () { return G.isManager(); } }
  ];

  function logo() { return h('div', { class: 'logo' }, h('span', { class: 'logo-mark', text: 'G' }), h('span', { class: 'logo-text', text: 'GNG Hub' })); }

  // ---------- Skrin log masuk ----------
  function authCard(title, sub, children) {
    G.clear(root);
    root.append(h('div', { class: 'auth-wrap' },
      h('div', { class: 'auth-card' }, logo(), h('h1', { text: title }), sub ? h('p', { class: 'muted', text: sub }) : null, children),
      h('p', { class: 'privacy', text: 'Sistem dalaman Geng Ngaji Global. Data hubungan masjid/surau dan peserta dikumpul untuk urusan program GNG sahaja, akses dihadkan ikut jabatan, dan tidak dikongsi dengan pihak luar. Hubungi manager untuk pembetulan atau pemadaman data.' })));
  }

  function showLogin(mode, note) {
    mode = mode || 'masuk';
    var email = h('input', { type: 'email', autocomplete: 'email', required: true, placeholder: 'nama@gengngajiglobal.com' });
    var pass = h('input', { type: 'password', autocomplete: mode === 'masuk' ? 'current-password' : 'new-password', required: true, minlength: '8' });
    var name = h('input', { type: 'text', autocomplete: 'name', placeholder: 'Nama penuh' });
    var msg = h('p', { class: 'form-msg' + (note ? ' ok' : ''), role: 'status', text: note || '' });
    var btn = h('button', { class: 'btn gold block', type: 'submit', text: mode === 'masuk' ? 'Log masuk' : 'Daftar akaun' });
    var form = h('form', { class: 'stack' },
      G.field('Emel', email),
      mode === 'daftar' ? G.field('Nama (pilihan)', name) : null,
      G.field('Kata laluan', pass, mode === 'daftar' ? 'Sekurang-kurangnya 8 aksara.' : null),
      msg, btn,
      h('div', { class: 'auth-links' },
        mode === 'masuk'
          ? [h('a', { href: '#', onclick: function (e) { e.preventDefault(); showLogin('daftar'); }, text: 'Daftar akaun' }),
             h('a', { href: '#', onclick: function (e) { e.preventDefault(); doReset(); }, text: 'Lupa kata laluan' })]
          : h('a', { href: '#', onclick: function (e) { e.preventDefault(); showLogin('masuk'); }, text: 'Sudah ada akaun? Log masuk' })));

    async function doReset() {
      if (!email.value.trim()) { msg.className = 'form-msg err'; msg.textContent = 'Taip emel anda dahulu.'; return; }
      var r = await G.sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + location.pathname });
      msg.className = 'form-msg ' + (r.error ? 'err' : 'ok');
      msg.textContent = r.error ? G.errText(r.error) : 'Jika emel itu berdaftar, pautan tetapan semula telah dihantar.';
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      G.busy(btn, async function () {
        msg.className = 'form-msg'; msg.textContent = '';
        var em = email.value.trim().toLowerCase();
        if (mode === 'masuk') {
          var r = await G.sb.auth.signInWithPassword({ email: em, password: pass.value });
          if (r.error) { msg.className = 'form-msg err'; msg.textContent = /Invalid login/i.test(r.error.message) ? 'Emel atau kata laluan salah.' : G.errText(r.error); return; }
          await enter();
        } else {
          var s = await G.sb.auth.signUp({ email: em, password: pass.value, options: { data: { full_name: name.value.trim() }, emailRedirectTo: location.origin + location.pathname } });
          if (s.error) { msg.className = 'form-msg err'; msg.textContent = G.errText(s.error); return; }
          if (s.data.session) { await enter(); return; }
          showLogin('masuk', 'Akaun dicipta. Semak emel anda untuk pautan pengesahan, kemudian log masuk. Hanya emel yang telah didaftarkan oleh manager akan mendapat akses.');
        }
      });
    });
    authCard(mode === 'masuk' ? 'Log masuk' : 'Daftar akaun', mode === 'masuk' ? 'Pusat kerja semua jabatan GNG.' : 'Gunakan emel yang manager telah daftarkan untuk anda.', form);
    email.focus();
  }

  function showRecovery() {
    var pass = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: '8' });
    var msg = h('p', { class: 'form-msg', role: 'status' });
    var btn = h('button', { class: 'btn gold block', type: 'submit', text: 'Simpan kata laluan baharu' });
    var form = h('form', { class: 'stack' }, G.field('Kata laluan baharu', pass, 'Sekurang-kurangnya 8 aksara.'), msg, btn);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      G.busy(btn, async function () {
        var r = await G.sb.auth.updateUser({ password: pass.value });
        if (r.error) { msg.className = 'form-msg err'; msg.textContent = G.errText(r.error); return; }
        recovering = false;
        await enter();
      });
    });
    authCard('Tetapkan kata laluan', null, form);
  }

  function showNoAccess(profile) {
    var out = h('button', { class: 'btn block', type: 'button', text: 'Log keluar', onclick: logout });
    authCard(profile && !profile.active ? 'Akaun dinyahaktifkan' : 'Akaun belum didaftarkan',
      'Emel ' + (G.email || '') + ' belum diberi akses. Minta manager tambah emel ini dalam senarai Pengguna, kemudian log masuk semula.', out);
  }

  async function logout() {
    await G.sb.auth.signOut();
    G.me = null;
    showLogin();
  }

  // ---------- Masuk ke app ----------
  async function enter() {
    var s = await G.sb.auth.getSession();
    var session = s.data && s.data.session;
    if (!session) return showLogin();
    G.uid = session.user.id; G.email = session.user.email;
    var me = await G.q(G.sb.from('profiles').select('*').eq('id', G.uid).maybeSingle());
    if (!me || !me.active) return showNoAccess(me);
    G.me = me;
    var res = await Promise.all([
      G.q(G.sb.from('departments').select('*').order('susunan')),
      G.q(G.sb.from('user_departments').select('*')),
      G.q(G.sb.from('profiles').select('*').order('full_name'))
    ]);
    G.depts = res[0]; G.userDepts = res[1]; G.profiles = res[2];
    G.myDepts = G.isManager() ? G.depts.map(function (d) { return d.code; })
      : G.userDepts.filter(function (u) { return u.user_id === G.uid; }).map(function (u) { return u.dept; });
    renderShell();
    route();
  }

  function visibleNav() { return NAV.filter(function (n) { return !n.need || n.need(); }); }

  function renderShell() {
    G.clear(root);
    var nav = h('nav', { class: 'nav', 'aria-label': 'Menu utama' },
      visibleNav().map(function (n) { return h('a', { href: '#/' + n.id, 'data-id': n.id, text: n.label }); }));
    var side = h('aside', { class: 'side' }, logo(), nav,
      h('div', { class: 'side-foot' },
        h('div', { class: 'me' },
          h('span', { class: 'avatar', text: G.initials(G.me.full_name || G.me.email) }),
          h('div', null, h('strong', { text: G.me.full_name || G.me.email }), h('small', { text: G.isManager() ? 'Manager' : (G.me.role === 'head' ? 'Ketua jabatan' : 'Staf') }))),
        h('div', { class: 'chips' }, G.myDepts.map(function (c) { return G.deptChip(c); })),
        h('button', { class: 'btn ghost sm', type: 'button', text: 'Log keluar', onclick: logout })));
    var main = h('main', { class: 'main', id: 'view', tabindex: '-1' });
    root.append(h('div', { class: 'shell' }, side, main));
  }

  function route() {
    var view = document.getElementById('view');
    if (!view || !G.me) return;
    var id = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'ringkasan';
    var item = visibleNav().filter(function (n) { return n.id === id; })[0];
    if (!item) { location.hash = '#/ringkasan'; return; }
    document.querySelectorAll('.nav a').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-id') === id);
      if (a.getAttribute('data-id') === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var page = G.pages[id];
    var token = ++routeToken;
    G.clear(view);
    view.append(h('p', { class: 'muted pad', text: 'Memuatkan...' }));
    Promise.resolve().then(function () { return page.render(view, function () { return token === routeToken; }); })
      .catch(function (e) {
        if (token !== routeToken) return;
        console.error(e);
        G.clear(view);
        view.append(h('div', { class: 'card pad' }, h('h2', { text: 'Ada masalah memuatkan halaman' }), h('p', { class: 'muted', text: G.errText(e) }),
          h('button', { class: 'btn', type: 'button', text: 'Cuba lagi', onclick: route })));
      });
  }
  G.route = route;

  // ---------- Mula ----------
  G.start = async function () {
    root = document.getElementById('app');
    if (!window.supabase || !window.GNG_CONFIG) {
      G.clear(root);
      root.append(h('p', { class: 'boot', text: 'Tidak dapat memuatkan perpustakaan Supabase. Semak sambungan internet.' }));
      return;
    }
    G.sb = window.supabase.createClient(window.GNG_CONFIG.SUPABASE_URL, window.GNG_CONFIG.SUPABASE_KEY,
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
    G.sb.auth.onAuthStateChange(function (ev) {
      if (ev === 'PASSWORD_RECOVERY') { recovering = true; setTimeout(showRecovery, 0); }
      if (ev === 'SIGNED_OUT' && !G.me) setTimeout(function () { showLogin(); }, 0);
    });
    window.addEventListener('hashchange', route);
    try {
      var s = await G.sb.auth.getSession();
      if (recovering) return;
      if (s.data && s.data.session) await enter(); else showLogin();
    } catch (e) {
      console.error(e);
      showLogin('masuk', '');
    }
  };
})();
