(function () {
  'use strict';
  var G = window.GNG, h = G.h;
  var S = { ym: null, sel: null, acara: [], tugasan: [] };
  var viewEl = null;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function monthStart(ym) { return ym + '-01'; }
  function gridRange(ym) {
    var first = monthStart(ym);
    var dow = new Date(first + 'T00:00:00Z').getUTCDay(); // 0=Ahad
    var lead = (dow + 6) % 7; // minggu bermula Isnin
    var start = G.addDays(first, -lead);
    return { start: start, end: G.addDays(start, 42) }; // eksklusif
  }

  async function load() {
    var r = gridRange(S.ym);
    var a = G.allDayToISO(r.start), b = G.allDayToISO(r.end);
    var res = await Promise.all([
      G.q(G.sb.from('acara').select('*').lt('mula', b).or('mula.gte.' + a + ',tamat.gte.' + a).order('mula')),
      G.q(G.sb.from('tugasan').select('id,tajuk,dept,tarikh_akhir,status,pemilik').neq('status', 'done').gte('tarikh_akhir', r.start).lt('tarikh_akhir', r.end))
    ]);
    S.acara = res[0].filter(function (e) { return G.dateOf(e.tamat || e.mula) >= r.start; });
    S.tugasan = res[1];
  }

  function itemsOn(day) {
    var out = [];
    S.acara.forEach(function (e) {
      var s = G.dateOf(e.mula), en = e.tamat ? G.dateOf(e.tamat) : s;
      if (e.sepanjang_hari && e.tamat) en = G.addDays(en, 0);
      if (day >= s && day <= en) out.push({ kind: 'acara', e: e, label: e.tajuk, time: e.sepanjang_hari || s !== day ? '' : G.fmtTime(e.mula) });
    });
    S.tugasan.forEach(function (t) { if (t.tarikh_akhir === day) out.push({ kind: 'tugas', t: t, label: t.tajuk, time: '' }); });
    return out;
  }

  function clickItem(it) {
    if (it.kind === 'acara') openAcara(it.e, null); else if (G.openTaskById) G.openTaskById(it.t.id);
  }

  function chip(it) {
    var cls = it.kind === 'tugas' ? 'ev tugas' : 'ev j-' + String(it.e.jenis).replace(/\s+/g, '-');
    var b = h('button', { type: 'button', class: cls, title: it.label, text: (it.time ? it.time + ' ' : '') + it.label });
    b.addEventListener('click', function (e) { e.stopPropagation(); clickItem(it); });
    return b;
  }

  function draw() {
    var today = G.todayISO();
    var p = S.ym.split('-').map(Number);
    var r = gridRange(S.ym);
    var cells = [];
    for (var i = 0; i < 42; i++) {
      (function (day) {
        var inMonth = day.slice(0, 7) === S.ym;
        var items = itemsOn(day);
        var cell = h('div', { class: 'cell' + (inMonth ? '' : ' out') + (day === today ? ' today' : '') + (day === S.sel ? ' sel' : ''), role: 'button', tabindex: '0', 'aria-label': G.fmtDate(day) + ', ' + items.length + ' item' },
          h('span', { class: 'dnum', text: String(Number(day.slice(8))) }),
          items.slice(0, 3).map(chip),
          items.length > 3 ? h('span', { class: 'more', text: '+' + (items.length - 3) + ' lagi' }) : null);
        cell.addEventListener('click', function () { S.sel = day; draw(); });
        cell.addEventListener('keydown', function (e) { if (e.key === 'Enter') { S.sel = day; draw(); } });
        cells.push(cell);
      })(G.addDays(r.start, i));
    }
    var prev = function () { var d = G.addMonths(monthStart(S.ym), -1).slice(0, 7); go(d); };
    var next = function () { var d = G.addMonths(monthStart(S.ym), 1).slice(0, 7); go(d); };

    var dayPanel = null;
    if (S.sel) {
      var its = itemsOn(S.sel);
      dayPanel = h('section', { class: 'card pad' },
        h('div', { class: 'card-head' }, h('h2', { text: G.dayName(S.sel) + ', ' + G.fmtDate(S.sel) }),
          h('button', { class: 'btn sm', type: 'button', text: 'Acara baharu pada hari ini', onclick: function () { openAcara(null, S.sel); } })),
        its.length ? h('ul', { class: 'list' }, its.map(function (it) {
          return h('li', null,
            h('a', { href: '#', onclick: function (e) { e.preventDefault(); clickItem(it); }, text: it.label }),
            h('span', { class: 'meta' },
              it.kind === 'acara' ? [h('span', { class: 'chip', text: G.JENIS_ACARA[it.e.jenis] || it.e.jenis }), G.deptChip(it.e.dept),
                it.e.sepanjang_hari ? h('span', { class: 'muted', text: 'Sepanjang hari' }) : h('span', { class: 'muted', text: G.fmtTime(it.e.mula) + (it.e.tamat ? ' - ' + G.fmtTime(it.e.tamat) : '') }),
                it.e.lokasi ? h('span', { class: 'muted', text: it.e.lokasi }) : null]
                : [h('span', { class: 'chip', text: 'Tarikh akhir tugasan' }), G.deptChip(it.t.dept)]));
        })) : h('p', { class: 'muted', text: 'Tiada acara atau tarikh akhir pada hari ini.' }));
    }

    G.clear(viewEl);
    viewEl.append(h('div', { class: 'page' },
      h('header', { class: 'page-head' }, h('div', null, h('h1', { text: 'Kalendar' }), h('p', { class: 'muted', text: 'Program, mesyuarat dan tarikh akhir tugasan semua jabatan anda.' })),
        h('div', { class: 'row' }, h('button', { class: 'btn gold', type: 'button', text: 'Acara baharu', onclick: function () { openAcara(null, S.sel || today); } }))),
      h('div', { class: 'cal-bar' },
        h('button', { class: 'btn sm', type: 'button', 'aria-label': 'Bulan lepas', text: '‹', onclick: prev }),
        h('h2', { class: 'cal-title', text: G.BULAN[p[1] - 1] + ' ' + p[0] }),
        h('button', { class: 'btn sm', type: 'button', 'aria-label': 'Bulan depan', text: '›', onclick: next }),
        h('button', { class: 'btn sm ghost', type: 'button', text: 'Hari ini', onclick: function () { S.sel = today; go(today.slice(0, 7)); } })),
      h('div', { class: 'legend' }, h('span', { class: 'ev j-program', text: 'Program' }), h('span', { class: 'ev j-mesyuarat', text: 'Mesyuarat' }), h('span', { class: 'ev j-tarikh-akhir', text: 'Tarikh akhir' }), h('span', { class: 'ev tugas', text: 'Tugasan' })),
      h('div', { class: 'cal' },
        ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'].map(function (d) { return h('div', { class: 'dow', text: d }); }),
        cells),
      dayPanel));
  }

  async function go(ym) {
    S.ym = ym;
    try { await load(); draw(); } catch (e) { G.fail(e); }
  }

  function openAcara(e, defDay) {
    var isNew = !e;
    var d = G.drawer(isNew ? 'Acara baharu' : 'Acara');
    var tajuk = h('input', { type: 'text', required: true, maxlength: '200', value: e ? e.tajuk : '' });
    var jenis = G.select(Object.keys(G.JENIS_ACARA).map(function (k) { return { v: k, t: G.JENIS_ACARA[k] }; }), e ? e.jenis : 'program');
    var opts = [];
    if (G.isManager()) opts.push({ v: '', t: 'Syarikat (semua jabatan nampak)' });
    G.depts.filter(function (x) { return G.inDept(x.code); }).forEach(function (x) { opts.push({ v: x.code, t: x.nama }); });
    var dept = G.select(opts, e ? (e.dept || '') : (opts[0] ? opts[0].v : ''));
    var allDay = h('input', { type: 'checkbox', checked: e ? e.sepanjang_hari : false });
    var mula = h('input', { type: 'datetime-local' });
    var tamat = h('input', { type: 'datetime-local' });
    var lokasi = h('input', { type: 'text', maxlength: '200', value: e ? (e.lokasi || '') : '' });
    var catatan = h('textarea', { rows: '3', maxlength: '2000', text: e ? (e.catatan || '') : '' });
    var msg = h('p', { class: 'form-msg', role: 'status' });
    function setType() {
      var t = allDay.checked ? 'date' : 'datetime-local';
      var m = mula.value, n = tamat.value;
      mula.type = t; tamat.type = t;
      mula.value = m ? (t === 'date' ? m.slice(0, 10) : m.slice(0, 10) + 'T09:00') : '';
      tamat.value = n ? (t === 'date' ? n.slice(0, 10) : n.slice(0, 10) + 'T17:00') : '';
    }
    if (e) {
      mula.value = e.sepanjang_hari ? G.dateOf(e.mula) : G.toLocalInput(e.mula);
      tamat.value = e.tamat ? (e.sepanjang_hari ? G.dateOf(e.tamat) : G.toLocalInput(e.tamat)) : '';
      if (e.sepanjang_hari) { mula.type = 'date'; tamat.type = 'date'; mula.value = G.dateOf(e.mula); tamat.value = e.tamat ? G.dateOf(e.tamat) : ''; }
    } else {
      mula.value = (defDay || G.todayISO()) + 'T09:00';
    }
    allDay.addEventListener('change', setType);
    var save = h('button', { class: 'btn gold', type: 'submit', text: isNew ? 'Cipta acara' : 'Simpan' });
    var canEdit = isNew || (e.dept ? G.inDept(e.dept) : G.isManager());
    var form = h('form', { class: 'stack' },
      G.field('Tajuk', tajuk),
      h('div', { class: 'grid2' }, G.field('Jenis', jenis), G.field('Jabatan', dept)),
      h('label', { class: 'check' }, allDay, ' Sepanjang hari'),
      h('div', { class: 'grid2' }, G.field('Mula', mula), G.field('Tamat (pilihan)', tamat)),
      G.field('Lokasi', lokasi), G.field('Catatan', catatan), msg,
      canEdit ? h('div', { class: 'row' }, save,
        !isNew ? h('button', { class: 'btn danger', type: 'button', text: 'Padam', onclick: function (ev) {
          if (!G.confirm('Padam acara ini?')) return;
          G.busy(ev.target, async function () { await G.q(G.sb.from('acara').delete().eq('id', e.id)); d.close(); G.toast('Acara dipadam'); await go(S.ym); });
        } }) : null) : h('p', { class: 'muted', text: 'Anda hanya boleh melihat acara ini.' }));
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      G.busy(save, async function () {
        if (!tajuk.value.trim() || !mula.value) { msg.className = 'form-msg err'; msg.textContent = 'Tajuk dan tarikh mula diperlukan.'; return; }
        var ad = allDay.checked;
        var m = ad ? G.allDayToISO(mula.value) : G.fromLocalInput(mula.value);
        var t = tamat.value ? (ad ? G.allDayToISO(tamat.value) : G.fromLocalInput(tamat.value)) : null;
        if (t && t < m) { msg.className = 'form-msg err'; msg.textContent = 'Tarikh tamat mesti selepas mula.'; return; }
        var payload = { tajuk: tajuk.value.trim(), jenis: jenis.value, dept: dept.value || null, sepanjang_hari: ad, mula: m, tamat: t,
          lokasi: lokasi.value.trim() || null, catatan: catatan.value.trim() || null };
        if (isNew) await G.q(G.sb.from('acara').insert(payload)); else await G.q(G.sb.from('acara').update(payload).eq('id', e.id));
        d.close(); G.toast('Disimpan'); await go(S.ym);
      });
    });
    if (!canEdit) form.querySelectorAll('input,select,textarea').forEach(function (x) { x.disabled = true; });
    d.body.append(form);
    tajuk.focus();
  }

  G.pages.kalendar = {
    render: async function (view, alive) {
      viewEl = view;
      if (!S.ym) { S.ym = G.todayISO().slice(0, 7); S.sel = G.todayISO(); }
      await load();
      if (!alive()) return;
      draw();
    }
  };
})();
