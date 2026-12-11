(function () {
  'use strict';
  var G = (window.GNG = window.GNG || {});
  var TZ = 'Asia/Kuala_Lumpur';
  G.TZ = TZ;

  // ---------- DOM helper (tiada innerHTML; semua teks melalui textContent) ----------
  function add(el, kids) {
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (Array.isArray(c)) add(el, c);
      else if (c === null || c === undefined || c === false) continue;
      else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
  }
  G.h = function h(tag, attrs) {
    var el = document.createElement(tag);
    var deferredValue;
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'value') deferredValue = v;
        else if (k === 'checked') el.checked = !!v;
        else if (k === 'disabled') el.disabled = !!v;
        else if (k === 'selected') el.selected = !!v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'href' && !/^(https?:|tel:|mailto:|#)/i.test(String(v))) return;
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, String(v));
      });
    }
    add(el, Array.prototype.slice.call(arguments, 2));
    if (deferredValue !== undefined) el.value = deferredValue;
    return el;
  };
  var h = G.h;
  G.clear = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  // ---------- Tarikh (Asia/Kuala_Lumpur, tiada DST) ----------
  G.todayISO = function () { return new Date().toLocaleDateString('en-CA', { timeZone: TZ }); };
  G.dateOf = function (iso) { return iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ }) : ''; };
  G.fmtDate = function (v) {
    if (!v) return '';
    var s = String(v).length === 10 ? v : G.dateOf(v);
    var p = s.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  };
  G.fmtTime = function (iso) {
    return new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  };
  G.fmtDT = function (iso) {
    if (!iso) return '';
    return G.fmtDate(G.dateOf(iso)) + ' ' + G.fmtTime(iso);
  };
  G.addDays = function (iso, n) {
    var d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  G.addMonths = function (iso, n) {
    var p = iso.split('-').map(Number);
    var y = p[0], m = p[1] - 1 + n, day = p[2];
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(day, last))).toISOString().slice(0, 10);
  };
  G.diffDays = function (a, b) { // b - a
    return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
  };
  G.toLocalInput = function (iso) { // untuk input datetime-local
    if (!iso) return '';
    return G.dateOf(iso) + 'T' + G.fmtTime(iso);
  };
  G.fromLocalInput = function (s) { return s ? new Date(s + ':00+08:00').toISOString() : null; };
  G.allDayToISO = function (d) { return new Date(d + 'T00:00:00+08:00').toISOString(); };
  var HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
  var BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  G.HARI = HARI; G.BULAN = BULAN;
  G.dayName = function (iso) { return HARI[new Date(iso + 'T00:00:00Z').getUTCDay()]; };

  // ---------- Pangkalan data ----------
  G.q = async function (promise) {
    var r = await promise;
    if (r.error) throw r.error;
    return r.data;
  };
  G.errText = function (e) {
    var m = (e && (e.message || e.error_description)) || 'Ralat tidak diketahui';
    if (/row-level security|permission denied/i.test(m)) return 'Anda tiada kebenaran untuk tindakan ini.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Tiada sambungan ke pelayan. Cuba lagi.';
    return m;
  };

  // ---------- Toast ----------
  G.toast = function (msg, kind) {
    var box = document.getElementById('toasts');
    if (!box) { box = h('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
    var t = h('div', { class: 'toast ' + (kind || '') , text: msg });
    box.append(t);
    setTimeout(function () { t.remove(); }, kind === 'err' ? 6000 : 3000);
  };
  G.fail = function (e) { console.error(e); G.toast(G.errText(e), 'err'); };

  // ---------- Drawer ----------
  G.drawer = function (title, opts) {
    opts = opts || {};
    var prevFocus = document.activeElement;
    var scrim = h('div', { class: 'scrim' });
    var body = h('div', { class: 'drawer-body' });
    var titleEl = h('h2', { text: title });
    var panel = h('aside', { class: 'drawer' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('header', { class: 'drawer-head' }, titleEl,
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Tutup', text: '×', onclick: function () { close(); } })),
      body);
    function esc(e) { if (e.key === 'Escape') close(); }
    function close() {
      scrim.remove(); panel.remove();
      document.removeEventListener('keydown', esc);
      document.body.classList.remove('noscroll');
      if (opts.onClose) opts.onClose();
      if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) {}
    }
    scrim.addEventListener('click', close);
    document.addEventListener('keydown', esc);
    document.body.classList.add('noscroll');
    document.body.append(scrim, panel);
    return { body: body, close: close, setTitle: function (t) { titleEl.textContent = t; } };
  };

  // ---------- Borang ----------
  G.field = function (label, control, hint) {
    var id = 'f' + Math.random().toString(36).slice(2, 9);
    if (control && control.setAttribute) control.setAttribute('id', id);
    return h('div', { class: 'field' }, h('label', { for: id, text: label }), control, hint ? h('small', { text: hint }) : null);
  };
  G.select = function (options, value, attrs) {
    var s = h('select', attrs || {});
    options.forEach(function (o) {
      var opt = h('option', { value: o.v, text: o.t });
      s.append(opt);
    });
    if (value !== undefined && value !== null) s.value = value;
    return s;
  };
  G.confirm = function (msg) { return window.confirm(msg); };
  G.debounce = function (fn, ms) {
    var t;
    return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); };
  };
  G.busy = async function (btn, fn) {
    if (btn.disabled) return;
    var old = btn.textContent;
    btn.disabled = true; btn.textContent = 'Sila tunggu...';
    try { return await fn(); } catch (e) { G.fail(e); } finally { btn.disabled = false; btn.textContent = old; }
  };
  G.initials = function (name) {
    if (!name) return '?';
    var p = String(name).trim().split(/\s+/);
    return ((p[0] || '')[0] + ((p[1] || '')[0] || '')).toUpperCase();
  };
  G.randId = function () {
    var a = new Uint8Array(5); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  };
  G.digits = function (s) { return String(s || '').replace(/\D/g, ''); };
  G.waNumber = function (s) {
    var d = G.digits(s);
    if (!d) return '';
    if (d.charAt(0) === '0') d = '60' + d.slice(1);
    return d.length >= 9 && d.length <= 14 ? d : '';
  };

  // ---------- Label ----------
  G.PRI = { rendah: 'Rendah', biasa: 'Biasa', tinggi: 'Tinggi', segera: 'Segera' };
  G.STATUS_T = { todo: 'Belum mula', progress: 'Sedang buat', review: 'Semakan', done: 'Siap' };
  G.JENIS_ACARA = { program: 'Program', mesyuarat: 'Mesyuarat', 'tarikh akhir': 'Tarikh akhir', lain: 'Lain-lain' };
  G.deptName = function (code) {
    var d = (G.depts || []).filter(function (x) { return x.code === code; })[0];
    return d ? d.nama : (code || 'Syarikat');
  };
  G.nameOf = function (uid) {
    var p = (G.profiles || []).filter(function (x) { return x.id === uid; })[0];
    return p ? (p.full_name || p.email) : '';
  };
  G.isManager = function () { return !!(G.me && G.me.role === 'manager'); };
  G.inDept = function (c) { return (G.myDepts || []).indexOf(c) >= 0; };
  G.membersOf = function (dept) {
    var ids = {};
    (G.userDepts || []).forEach(function (u) { if (u.dept === dept) ids[u.user_id] = 1; });
    return (G.profiles || []).filter(function (p) { return p.active && (ids[p.id] || p.role === 'manager'); });
  };
  G.deptChip = function (code) { return h('span', { class: 'chip dept d-' + String(code || 'x').toLowerCase(), text: G.deptName(code) }); };
})();
