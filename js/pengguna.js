(function () {
  'use strict';
  var G = window.GNG, h = G.h;
  var ROLES = { manager: 'Manager', head: 'Ketua jabatan', staff: 'Staf' };
  var viewEl = null;

  async function load() {
    var r = await Promise.all([
      G.q(G.sb.from('profiles').select('*').order('full_name')),
      G.q(G.sb.from('user_departments').select('*')),
      G.q(G.sb.from('allowed_users').select('*').order('email'))
    ]);
    G.profiles = r[0]; G.userDepts = r[1];
    return { profiles: r[0], ud: r[1], allowed: r[2] };
  }

  function deptBoxes(selected) {
    var boxes = G.depts.map(function (d) {
      var cb = h('input', { type: 'checkbox', value: d.code, checked: selected.indexOf(d.code) >= 0 });
      return { code: d.code, cb: cb, el: h('label', { class: 'check' }, cb, ' ' + d.nama) };
    });
    return { boxes: boxes, wrap: h('div', { class: 'checks-grid' }, boxes.map(function (b) { return b.el; })), values: function () { return boxes.filter(function (b) { return b.cb.checked; }).map(function (b) { return b.code; }); } };
  }

  function editProfile(p, data) {
    var d = G.drawer('Ubah pengguna');
    var mine = data.ud.filter(function (u) { return u.user_id === p.id; }).map(function (u) { return u.dept; });
    var name = h('input', { type: 'text', maxlength: '100', value: p.full_name || '' });
    var role = G.select(Object.keys(ROLES).map(function (k) { return { v: k, t: ROLES[k] }; }), p.role);
    var active = h('input', { type: 'checkbox', checked: p.active });
    var db = deptBoxes(mine);
    var self = p.id === G.uid;
    if (self) { role.disabled = true; active.disabled = true; }
    var msg = h('p', { class: 'form-msg', role: 'status' });
    var save = h('button', { class: 'btn gold', type: 'submit', text: 'Simpan' });
    var form = h('form', { class: 'stack' },
      h('p', { class: 'muted', text: p.email }),
      G.field('Nama', name), G.field('Peranan', role, self ? 'Anda tidak boleh mengubah peranan sendiri.' : 'Manager nampak semua jabatan. Ketua dan staf nampak jabatan yang ditandakan sahaja.'),
      h('label', { class: 'check' }, active, ' Akaun aktif'),
      h('fieldset', { class: 'fs' }, h('legend', { text: 'Jabatan' }), db.wrap), msg, save);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      G.busy(save, async function () {
        await G.q(G.sb.from('profiles').update({ full_name: name.value.trim() || null, role: role.value, active: active.checked }).eq('id', p.id));
        var want = db.values();
        var del = mine.filter(function (c) { return want.indexOf(c) < 0; });
        var ins = want.filter(function (c) { return mine.indexOf(c) < 0; });
        if (del.length) await G.q(G.sb.from('user_departments').delete().eq('user_id', p.id).in('dept', del));
        if (ins.length) await G.q(G.sb.from('user_departments').insert(ins.map(function (c) { return { user_id: p.id, dept: c }; })));
        d.close(); G.toast('Disimpan'); await draw();
      });
    });
    d.body.append(form);
  }

  function addAllowed() {
    var d = G.drawer('Daftarkan emel baharu');
    var email = h('input', { type: 'email', required: true, maxlength: '200', placeholder: 'nama@gengngajiglobal.com' });
    var name = h('input', { type: 'text', maxlength: '100' });
    var role = G.select(Object.keys(ROLES).map(function (k) { return { v: k, t: ROLES[k] }; }), 'staff');
    var db = deptBoxes([]);
    var msg = h('p', { class: 'form-msg', role: 'status' });
    var save = h('button', { class: 'btn gold', type: 'submit', text: 'Daftar' });
    var form = h('form', { class: 'stack' },
      h('p', { class: 'muted', text: 'Selepas didaftar, orang itu boleh memilih "Daftar akaun" di skrin log masuk dengan emel ini dan terus mendapat akses mengikut jabatan di bawah.' }),
      G.field('Emel', email), G.field('Nama', name), G.field('Peranan', role),
      h('fieldset', { class: 'fs' }, h('legend', { text: 'Jabatan' }), db.wrap), msg, save);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      G.busy(save, async function () {
        var em = email.value.trim().toLowerCase();
        if (!em) return;
        await G.q(G.sb.from('allowed_users').upsert({ email: em, full_name: name.value.trim() || null, role: role.value, depts: db.values() }));
        d.close(); G.toast('Didaftarkan'); await draw();
      });
    });
    d.body.append(form); email.focus();
  }

  async function draw() {
    var data = await load();
    var signed = {};
    data.profiles.forEach(function (p) { signed[p.email.toLowerCase()] = 1; });
    var waiting = data.allowed.filter(function (a) { return !signed[a.email]; });
    G.clear(viewEl);
    viewEl.append(h('div', { class: 'page' },
      h('header', { class: 'page-head' }, h('div', null, h('h1', { text: 'Pengguna' }), h('p', { class: 'muted', text: 'Siapa boleh masuk dan jabatan mana yang mereka nampak.' })),
        h('div', { class: 'row' }, h('button', { class: 'btn gold', type: 'button', text: 'Daftarkan emel', onclick: addAllowed }))),
      h('section', { class: 'card pad' }, h('h2', { text: 'Pengguna aktif' }),
        h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
          h('thead', null, h('tr', null, ['Nama', 'Emel', 'Peranan', 'Jabatan', 'Status'].map(function (c) { return h('th', { text: c }); }))),
          h('tbody', null, data.profiles.map(function (p) {
            var ds = p.role === 'manager' ? ['Semua'] : data.ud.filter(function (u) { return u.user_id === p.id; }).map(function (u) { return G.deptName(u.dept); });
            var tr = h('tr', { class: 'click', tabindex: '0' }, h('td', { text: p.full_name || '' }), h('td', { text: p.email }), h('td', { text: ROLES[p.role] }),
              h('td', { text: ds.join(', ') }), h('td', { text: p.active ? 'Aktif' : 'Dinyahaktifkan' }));
            tr.addEventListener('click', function () { editProfile(p, data); });
            tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') editProfile(p, data); });
            return tr;
          }))))),
      h('section', { class: 'card pad' }, h('h2', { text: 'Menunggu pendaftaran' }),
        waiting.length ? h('ul', { class: 'list' }, waiting.map(function (a) {
          return h('li', null, h('span', null, h('strong', { text: a.full_name || a.email }), h('small', { class: 'muted', text: ' ' + a.email + ' · ' + ROLES[a.role] + ' · ' + (a.depts.map(G.deptName).join(', ') || 'tiada jabatan') })),
            h('button', { class: 'btn sm danger', type: 'button', text: 'Buang', onclick: function (e) {
              if (!G.confirm('Buang ' + a.email + ' dari senarai pendaftaran?')) return;
              G.busy(e.target, async function () { await G.q(G.sb.from('allowed_users').delete().eq('email', a.email)); G.toast('Dibuang'); await draw(); });
            } }));
        })) : h('p', { class: 'muted', text: 'Semua emel yang didaftarkan sudah membuat akaun.' }))));
  }

  G.pages.pengguna = {
    render: async function (view, alive) {
      viewEl = view;
      if (!G.isManager()) { G.clear(view); view.append(h('p', { class: 'pad', text: 'Halaman ini untuk manager sahaja.' })); return; }
      await draw();
    }
  };
})();
