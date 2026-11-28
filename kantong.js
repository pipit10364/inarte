// ============================================================
// kantong.js — sistem KANTONG + REKAP BULANAN untuk halaman Keuangan
// Dimuat di akhir finance.html (setelah script bawaan halaman), sehingga
// fungsi-fungsi di bawah menggantikan versi lama dengan nama yang sama.
//
// Model data (semua di dalam blob bulanan yang sudah tersinkron):
//   inarte_fin_Y_M = { tx:[...], fixed:[...], moves:[...] }
//     tx    : {id,name,amount,type:'income'|'daily',cat,src?,pocket?,date,addedAt}
//     fixed : {id,name,amount,type:'monthly'|'yearly',cat,pocket?,addedAt}
//     moves : {id,date,from,to,amount,note,addedAt}      ← pindah antar kantong
//   inarte_fin_pockets = { v:1, mainOpening, mainTone, list:[{id,name,tone,target,opening,archived}] }
// Kantong Utama (id 'main') selalu ada. Entri tanpa 'pocket' = Kantong Utama.
// Saldo kantong = saldo awal + semua catatan lintas bulan (terbawa antar bulan).
// 'moves' sengaja terpisah dari 'tx' supaya halaman lain (yang menjumlah tx) tidak terpengaruh.
// ============================================================
(function () {
  'use strict';

  const PK_KEY = 'inarte_fin_pockets';
  const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const MON3 = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const TONES = {
    moss:  { name:'Hijau',   body:'#6FA383', frill:'#8DBB9D', tie:'#3D6147' },
    sky:   { name:'Biru',    body:'#7FB5D3', frill:'#A3CBE2', tie:'#2E5F7A' },
    rose:  { name:'Pink',    body:'#E59AB0', frill:'#F0B8C8', tie:'#A04661' },
    amber: { name:'Kuning',  body:'#EDBE6A', frill:'#F5D391', tie:'#9B6E2A' },
    dusk:  { name:'Ungu',    body:'#A99FDB', frill:'#C3BBEA', tie:'#6A5CA0' },
    clay:  { name:'Oranye',  body:'#E8A07E', frill:'#F2BBA0', tie:'#B5603E' },
    sage:  { name:'Sage',    body:'#9DB8A6', frill:'#BBD0C1', tie:'#5E7F68' },
  };
  const INCOME_SRC = [
    { id:'gaji',    label:'Gaji',    color:'#3D6147' },
    { id:'bonus',   label:'Bonus',   color:'#9B6E2A' },
    { id:'usaha',   label:'Usaha',   color:'#2E5F7A' },
    { id:'hadiah',  label:'Hadiah',  color:'#A04661' },
    { id:'lainnya', label:'Lainnya', color:'#8A7F72' },
  ];

  let selSrc = 'gaji', selFrom = 'main', selTo = '';
  let _editKind = null;          // 'tx' | 'move' | 'fixed'
  let _pkEditId = null;          // id kantong yang sedang diedit di sheet
  let _pkTone = 'sky';
  let _detailId = 'main';

  // ── util ──
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const fmtS = n => (n < 0 ? '−' : '') + fmt(n);
  const parseDay = s => { const p = String(s).split('-'); return { y: +p[0], m: +p[1] - 1, d: +p[2] }; };
  const prevOf = (y, m) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 });
  function parseNum(el) { return parseFloat((el && el.value || '').replace(/[^0-9]/g, '')) || 0; }
  function catInfo(id) { return CATS.find(c => c.id === id) || { id, label: id || 'Lainnya', color: '#8A7F72' }; }
  function srcInfo(id) { return INCOME_SRC.find(c => c.id === id) || { id: 'lainnya', label: 'Pemasukan', color: '#8A7F72' }; }

  // ═════════ DATA KANTONG ═════════
  function readPk() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(PK_KEY) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') d = { v: 1, mainOpening: 0, mainTone: 'moss', list: [] };
    if (!Array.isArray(d.list)) d.list = [];
    return d;
  }
  function writePk(d) {
    sv(PK_KEY, d);
    if (window.InarteSync && InarteSync.pushFinanceKey) InarteSync.pushFinanceKey('pockets');
  }
  function pockets(withArchived) {
    const d = readPk();
    const main = { id: 'main', name: 'Kantong Utama', tone: d.mainTone || 'moss', opening: d.mainOpening || 0, main: true };
    return [main].concat(d.list.filter(p => withArchived || !p.archived));
  }
  function pocketById(id) { const all = pockets(true); return all.find(p => p.id === id) || all[0]; }
  function pocketOk(id) { return !!pockets(true).find(p => p.id === id); }

  function eachMonth(cb) {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const m = /^inarte_fin_(\d{4})_(\d{1,2})$/.exec(k);
      if (!m) continue;
      let d = null;
      try { d = JSON.parse(localStorage.getItem(k)); } catch (e) {}
      if (d && typeof d === 'object') cb(+m[1], +m[2] - 1, d);
    }
  }

  // Saldo semua kantong. upTo = {y,m} → hitung sampai akhir bulan itu (inklusif).
  function balances(upTo) {
    const b = {};
    pockets(true).forEach(p => { b[p.id] = p.opening || 0; });
    const add = (id, v) => { id = (id && b[id] !== undefined) ? id : 'main'; b[id] += v; };
    eachMonth((y, m, d) => {
      if (upTo && (y > upTo.y || (y === upTo.y && m > upTo.m))) return;
      (d.tx || []).forEach(t => { if (t.type === 'income') add(t.pocket, t.amount); else if (t.type === 'daily') add(t.pocket, -t.amount); });
      (d.fixed || []).forEach(f => add(f.pocket, -f.amount));
      (d.moves || []).forEach(v => { add(v.from, -v.amount); add(v.to, v.amount); });
    });
    return b;
  }

  // Cek saldo cukup. Kantong utama boleh minus (dengan peringatan); kantong lain tidak.
  function enough(id, amt, addBack) {
    const bal = (balances()[id] || 0) + (addBack || 0);
    if (bal >= amt) return true;
    const p = pocketById(id);
    if (id === 'main') { showToast('Saldo Kantong Utama akan minus ' + fmt(amt - bal)); return true; }
    showToast('Saldo ' + p.name + ' tidak cukup (sisa ' + fmt(Math.max(bal, 0)) + ')');
    return false;
  }

  window.pkLabel = function (id) {
    if (!id || id === 'main' || !pocketOk(id)) return '';
    return ' · ' + esc(pocketById(id).name);
  };

  // ═════════ STATISTIK BULANAN ═════════
  function monthStats(y, m) {
    const d = loadData(y, m);
    const tx = d.tx || [], fx = d.fixed || [], mv = d.moves || [];
    const S = { y, m, income: 0, daily: 0, fixed: 0, expense: 0, net: 0, byCat: {}, bySrc: {}, byPocket: {}, byDay: {},
                biggest: null, toOthers: 0, count: tx.length + mv.length, incomeCount: 0, dailyCount: 0, fixedCount: fx.length };
    const pp = id => { id = pocketOk(id) ? id : 'main'; return S.byPocket[id] || (S.byPocket[id] = { inc: 0, exp: 0, mvIn: 0, mvOut: 0 }); };
    const big = (name, amount, cat, date) => { if (!S.biggest || amount > S.biggest.amount) S.biggest = { name, amount, cat, date }; };
    tx.forEach(t => {
      if (t.type === 'income') {
        S.income += t.amount; S.incomeCount++;
        const s = t.src || 'lainnya'; S.bySrc[s] = (S.bySrc[s] || 0) + t.amount; pp(t.pocket).inc += t.amount;
      } else if (t.type === 'daily') {
        S.daily += t.amount; S.dailyCount++;
        S.byCat[t.cat] = (S.byCat[t.cat] || 0) + t.amount; S.byDay[t.date] = (S.byDay[t.date] || 0) + t.amount;
        pp(t.pocket).exp += t.amount; big(t.name, t.amount, t.cat, t.date);
      }
    });
    fx.forEach(f => { S.fixed += f.amount; S.byCat[f.cat] = (S.byCat[f.cat] || 0) + f.amount; pp(f.pocket).exp += f.amount; big(f.name, f.amount, f.cat, null); });
    mv.forEach(v => {
      pp(v.from).mvOut += v.amount; pp(v.to).mvIn += v.amount;
      if (v.from === 'main' && v.to !== 'main') S.toOthers += v.amount;
      else if (v.to === 'main' && v.from !== 'main') S.toOthers -= v.amount;
    });
    S.expense = S.daily + S.fixed; S.net = S.income - S.expense;
    return S;
  }

  function daysInfo(y, m) {
    const now = new Date();
    const dim = new Date(y, m + 1, 0).getDate();
    const isCurrent = y === now.getFullYear() && m === now.getMonth();
    const isFuture = y > now.getFullYear() || (y === now.getFullYear() && m > now.getMonth());
    return { dim, isCurrent, isFinal: !isCurrent && !isFuture, elapsed: isCurrent ? now.getDate() : dim, left: isCurrent ? dim - now.getDate() : 0 };
  }

  function buildRecap(y, m) {
    const cur = monthStats(y, m);
    const pv = prevOf(y, m);
    const prev = monthStats(pv.y, pv.m);
    const di = daysInfo(y, m);
    const hasPrev = prev.income > 0 || prev.expense > 0;

    const catIds = Array.from(new Set(Object.keys(cur.byCat).concat(Object.keys(prev.byCat))));
    const cats = catIds.map(id => ({ id, info: catInfo(id), cur: cur.byCat[id] || 0, prev: prev.byCat[id] || 0 }))
      .sort((a, b) => (b.cur - a.cur) || (b.prev - a.prev));
    const srcIds = Array.from(new Set(Object.keys(cur.bySrc).concat(Object.keys(prev.bySrc))));
    const srcs = srcIds.map(id => ({ id, info: srcInfo(id), cur: cur.bySrc[id] || 0, prev: prev.bySrc[id] || 0 }))
      .sort((a, b) => (b.cur - a.cur) || (b.prev - a.prev));

    // ── catatan Nara ──
    const notes = [];
    if (cur.income > 0) {
      if (cur.net >= 0) notes.push(`Kamu menyisihkan ${Math.round(cur.net / cur.income * 100)}% dari pemasukan (${fmt(cur.net)}).`);
      else notes.push(`Pengeluaran melebihi pemasukan sebesar ${fmt(-cur.net)}.`);
    } else if (cur.expense > 0) notes.push('Belum ada pemasukan yang tercatat bulan ini.');
    if (hasPrev) {
      let up = null, down = null;
      cats.forEach(c => {
        const diff = c.cur - c.prev;
        if (c.prev > 0 && c.cur > 0 && Math.abs(diff) >= cur.expense * 0.04 && Math.abs(diff) / c.prev >= 0.15) {
          if (diff > 0 && (!up || diff > up.diff)) up = { c, diff };
          if (diff < 0 && (!down || diff < down.diff)) down = { c, diff };
        }
        if (c.prev === 0 && c.cur >= cur.expense * 0.1 && (!up || c.cur > up.diff)) up = { c, diff: c.cur, isNew: true };
      });
      if (up) notes.push(up.isNew ? `${up.c.info.label} baru muncul bulan ini: ${fmt(up.diff)}.`
        : `${up.c.info.label} naik ${Math.round(up.diff / up.c.prev * 100)}% (+${fmt(up.diff)}) dibanding ${MONTHS[pv.m]}.`);
      if (down) notes.push(`${down.c.info.label} turun ${Math.round(-down.diff / down.c.prev * 100)}% (−${fmt(-down.diff)}). Hemat! (◕‿◕✿)`);
    }
    if (cats[0] && cats[0].cur > 0 && cur.expense > 0) notes.push(`${cats[0].info.label} paling besar: ${Math.round(cats[0].cur / cur.expense * 100)}% dari pengeluaran (${fmt(cats[0].cur)}).`);
    if (cur.biggest && cur.dailyCount + cur.fixedCount >= 3) notes.push(`Satu pengeluaran terbesar: ${cur.biggest.name} (${fmt(cur.biggest.amount)}).`);
    if (cur.fixed > 0 && cur.expense > 0) notes.push(`Pengeluaran tetap ${Math.round(cur.fixed / cur.expense * 100)}% dari total pengeluaran.`);

    // ── tren 6 bulan ──
    const trend = [];
    let t = { y, m };
    for (let i = 0; i < 6; i++) { const s = i === 0 ? cur : monthStats(t.y, t.m); trend.unshift({ y: t.y, m: t.m, income: s.income, expense: s.expense }); t = prevOf(t.y, t.m); }

    // ── perkiraan bulan depan: rata-rata ≤3 bulan terakhir yang punya data ──
    const baseMonths = [];
    let q = di.isFinal ? { y, m } : prevOf(y, m);
    for (let i = 0; i < 3; i++) { const s = monthStats(q.y, q.m); if (s.expense > 0) baseMonths.push(s); q = prevOf(q.y, q.m); }
    const fcCats = {};
    baseMonths.forEach(s => Object.keys(s.byCat).forEach(id => { fcCats[id] = (fcCats[id] || 0) + s.byCat[id]; }));
    const forecast = baseMonths.length ? {
      months: baseMonths.length,
      total: Math.round(baseMonths.reduce((a, s) => a + s.expense, 0) / baseMonths.length),
      cats: Object.keys(fcCats).map(id => ({ info: catInfo(id), amt: Math.round(fcCats[id] / baseMonths.length) })).sort((a, b) => b.amt - a.amt).slice(0, 5),
    } : null;

    return { cur, prev, pv, di, hasPrev, cats, srcs, notes, trend, forecast, avgDaily: di.elapsed ? Math.round(cur.expense / di.elapsed) : 0 };
  }

  // ═════════ KOMPONEN VISUAL ═════════
  const NARA_HEAD =
    '<path d="M50 -9Q50 -14 52 -17" stroke="#3D6147" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M51 -13Q44 -20 38 -15Q44 -11 51 -13Z" fill="#5A8A68"/><path d="M52 -15Q58 -22 64 -17Q58 -12 52 -15Z" fill="#3D6147"/>' +
    '<circle cx="50" cy="10" r="19" fill="#E8A882"/><ellipse cx="43" cy="9" rx="2.4" ry="3" fill="#3A2A22"/><ellipse cx="57" cy="9" rx="2.4" ry="3" fill="#3A2A22"/><circle cx="43.8" cy="8" r=".8" fill="#fff"/><circle cx="57.8" cy="8" r=".8" fill="#fff"/>' +
    '<path d="M46 15Q50 19 54 15" stroke="#3A2A22" stroke-width="1.8" fill="none" stroke-linecap="round"/><ellipse cx="38" cy="14" rx="3.6" ry="2.4" fill="#F08A8A" opacity=".45"/><ellipse cx="62" cy="14" rx="3.6" ry="2.4" fill="#F08A8A" opacity=".45"/>';
  function pouchSvg(tone, size, nara) {
    const t = TONES[tone] || TONES.moss;
    const h = nara ? Math.round(size * 1.24) : size;
    return `<svg viewBox="${nara ? '0 -24 100 124' : '0 0 100 100'}" width="${size}" height="${h}" aria-hidden="true">${nara ? NARA_HEAD : ''}` +
      `<path d="M30 24Q50 32 70 24L75 36Q93 50 91 73Q89 94 50 96Q11 94 9 73Q7 50 25 36Z" fill="${t.body}"/>` +
      `<path d="M28 24Q50 12 72 24Q50 33 28 24Z" fill="${t.frill}"/>` +
      (nara ? '<ellipse cx="31" cy="22" rx="5" ry="3.4" fill="#E09A72"/><ellipse cx="69" cy="22" rx="5" ry="3.4" fill="#E09A72"/>' : '') +
      `<path d="M25 36Q50 46 75 36" stroke="${t.tie}" stroke-width="5" fill="none" stroke-linecap="round"/>` +
      `<path d="M50 40Q40 29 33 35Q40 44 50 40ZM50 40Q60 29 67 35Q60 44 50 40Z" fill="${t.tie}"/></svg>`;
  }

  // ═════════ KANTONG (render) ═════════
  function renderPockets() {
    const host = $('pk-sec');
    if (!host) return;
    const ps = pockets();
    const bal = balances();
    const total = ps.reduce((s, p) => s + (bal[p.id] || 0), 0);
    const main = ps[0];
    const others = ps.slice(1);
    const mBal = bal.main || 0;

    let html = `<div class="pk-head"><div><div class="pk-title">Kantong</div>
      <div class="pk-total-lbl">Total semua kantong</div><div class="pk-total ${total < 0 ? 'neg' : ''}">${fmtS(total)}</div></div>
      <button class="pk-add-btn" onclick="openPocketAdd()">+ Kantong</button></div>`;

    html += `<div class="pk-main tone-${main.tone}" onclick="openPocketDetail('main')">
      <div class="pk-main-art">${pouchSvg(main.tone, 124, true)}</div>
      <div class="pk-main-info">
        <div class="pk-main-name">Kantong Utama</div>
        <div class="pk-main-bal ${mBal < 0 ? 'neg' : ''}">${fmtS(mBal)}</div>
        <div class="pk-main-btns">
          <button class="pk-btn pk-btn-fill" onclick="event.stopPropagation();pkMove('main','')">Pindah uang</button>
          <button class="pk-btn pk-btn-line" onclick="event.stopPropagation();goHistory()">Riwayat</button>
        </div>
      </div></div>`;

    html += `<div class="pk-grid">`;
    others.forEach(p => {
      const b = bal[p.id] || 0;
      const pct = p.target > 0 ? Math.max(0, Math.min(100, Math.round(b / p.target * 100))) : null;
      html += `<div class="pk-card tone-${p.tone}" onclick="openPocketDetail('${p.id}')">
        <div class="pk-card-art">${pouchSvg(p.tone, 74, false)}</div>
        <div class="pk-card-name">${esc(p.name)}</div>
        <div class="pk-card-bal">${fmtS(b)}</div>
        ${pct !== null ? `<div class="pk-bar"><i style="width:${pct}%"></i></div><div class="pk-card-sub">${pct}% · target ${fmt(p.target)}</div>` : `<div class="pk-card-sub">tanpa target</div>`}
      </div>`;
    });
    html += `<button class="pk-card pk-card-new" onclick="openPocketAdd()"><span class="pk-plus">+</span><span class="pk-card-name">Kantong baru</span><span class="pk-card-sub">untuk tujuan lain</span></button></div>`;
    host.innerHTML = html;
  }

  // ── sheet tambah / edit kantong ──
  function buildToneRow() {
    const row = $('pk-tones'); if (!row) return;
    row.innerHTML = Object.keys(TONES).map(k =>
      `<button type="button" class="pk-swatch ${k === _pkTone ? 'on' : ''}" title="${TONES[k].name}" style="background:${TONES[k].body}" onclick="pkPickTone('${k}')"></button>`).join('');
  }
  window.pkPickTone = function (k) { _pkTone = k; buildToneRow(); };
  window.openPocketAdd = function (editId) {
    _pkEditId = editId || null;
    const isMain = editId === 'main';
    const p = editId ? pocketById(editId) : null;
    $('pk-add-title').textContent = editId ? 'Edit kantong' : 'Kantong baru';
    $('pk-name').value = p ? p.name : '';
    $('pk-name').disabled = isMain;
    $('pk-name-field').style.display = isMain ? 'none' : 'block';
    _pkTone = p ? p.tone : 'sky';
    buildToneRow();
    const sep = getThousandSep() === '.' ? 'id-ID' : 'en-US';
    $('pk-opening').value = p && p.opening ? p.opening.toLocaleString(sep) : '';
    $('pk-opening-lbl').textContent = isMain ? 'Saldo awal Kantong Utama (uang yang sudah ada sebelum mencatat)' : 'Saldo awal (uang yang sudah ada di kantong ini)';
    $('pk-target').value = p && p.target ? p.target.toLocaleString(sep) : '';
    $('pk-target-field').style.display = isMain ? 'none' : 'block';
    $('pk-save-btn').textContent = editId ? 'Simpan perubahan' : 'Buat kantong';
    closeSheet('pk-detail');
    openSheet('pk-add');
  };
  window.savePocketSheet = function () {
    const isMain = _pkEditId === 'main';
    const name = $('pk-name').value.trim();
    if (!isMain && !name) { showToast('Beri nama kantongnya dulu ya'); return; }
    const opening = parseNum($('pk-opening'));
    const target = parseNum($('pk-target'));
    const d = readPk();
    if (isMain) { d.mainOpening = opening; d.mainTone = _pkTone; }
    else if (_pkEditId) {
      const p = d.list.find(x => x.id === _pkEditId);
      if (p) { p.name = name; p.tone = _pkTone; p.opening = opening; p.target = target; }
    } else {
      if (pockets().some(p => p.name.toLowerCase() === name.toLowerCase())) { showToast('Nama kantong itu sudah ada'); return; }
      d.list.push({ id: uid('k_'), name, tone: _pkTone, opening, target, createdAt: Date.now() });
    }
    writePk(d);
    closeSheet('pk-add');
    showToast(_pkEditId ? 'Kantong diperbarui' : 'Kantong dibuat! (◕‿◕✿)');
    renderAll(); buildPocketChips();
  };

  // ── sheet detail kantong ──
  function recentFor(id, limit) {
    const rows = [];
    eachMonth((y, m, d) => {
      const isMine = pid => (pid && pocketOk(pid) ? pid : 'main') === id;
      (d.tx || []).forEach(t => { if (isMine(t.pocket)) rows.push({ date: t.date, at: t.addedAt || 0, title: t.name, meta: t.type === 'income' ? srcInfo(t.src).label : catInfo(t.cat).label, amt: t.type === 'income' ? t.amount : -t.amount }); });
      (d.fixed || []).forEach(f => { if (isMine(f.pocket)) rows.push({ date: inarteDateKey(new Date(f.addedAt || Date.now())), at: f.addedAt || 0, title: f.name, meta: 'Tetap · ' + catInfo(f.cat).label, amt: -f.amount }); });
      (d.moves || []).forEach(v => {
        if (v.from === id || (v.from && !pocketOk(v.from) && id === 'main')) rows.push({ date: v.date, at: v.addedAt || 0, title: v.note || 'Pindah uang', meta: '→ ' + pocketById(v.to).name, amt: -v.amount });
        if (v.to === id || (v.to && !pocketOk(v.to) && id === 'main')) rows.push({ date: v.date, at: v.addedAt || 0, title: v.note || 'Pindah uang', meta: '← ' + pocketById(v.from).name, amt: v.amount });
      });
    });
    return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at)).slice(0, limit);
  }
  window.openPocketDetail = function (id) {
    _detailId = id;
    const p = pocketById(id);
    const b = balances()[p.id] || 0;
    const pct = p.target > 0 ? Math.max(0, Math.min(100, Math.round(b / p.target * 100))) : null;
    $('pk-detail-title').textContent = p.name;
    const recent = recentFor(p.id, 8);
    $('pk-detail-body').innerHTML =
      `<div class="pk-det-top tone-${p.tone}"><div>${pouchSvg(p.tone, 84, !!p.main)}</div><div class="pk-det-info">
        <div class="pk-card-sub">Saldo</div><div class="pk-det-bal ${b < 0 ? 'neg' : ''}">${fmtS(b)}</div>
        ${pct !== null ? `<div class="pk-bar"><i style="width:${pct}%"></i></div><div class="pk-card-sub">${pct}% dari target ${fmt(p.target)}</div>` : ''}</div></div>
      <div class="pk-det-actions">
        <button class="pk-btn pk-btn-fill" onclick="pkMove('${p.id}','from')">Pindah dari sini</button>
        <button class="pk-btn pk-btn-line" onclick="pkMove('${p.id}','to')">Pindah ke sini</button>
      </div>
      <div class="pk-det-actions">
        <button class="pk-btn pk-btn-line" onclick="openPocketAdd('${p.id}')">${p.main ? 'Atur saldo awal & warna' : 'Edit kantong'}</button>
        ${p.main ? '' : `<button class="pk-btn pk-btn-danger" onclick="archivePocket('${p.id}')">Tutup kantong</button>`}
      </div>
      <div class="pk-det-lbl">Aktivitas terakhir</div>
      ${recent.length ? recent.map(r => `<div class="pk-act"><div><div class="pk-act-t">${esc(r.title)}</div><div class="pk-act-m">${esc(r.meta)} · ${esc(r.date.slice(8))} ${MON3[+r.date.slice(5, 7) - 1] || ''}</div></div><div class="pk-act-a ${r.amt < 0 ? 'out' : 'in'}">${r.amt < 0 ? '−' : '+'}${fmt(r.amt)}</div></div>`).join('') : '<div class="list-empty">Belum ada aktivitas.</div>'}`;
    openSheet('pk-detail');
  };
  // Buka form "Pindah" dengan kantong terisi. mode: 'to' = kantong ini sebagai tujuan; lainnya = sebagai asal
  window.pkMove = function (id, mode) {
    closeSheet('pk-detail');
    selectType('transfer');
    if (mode === 'to') { selTo = id; selFrom = id === 'main' ? (pockets()[1] || {}).id || 'main' : 'main'; }
    else { selFrom = id; selTo = id === 'main' ? ((pockets()[1] || {}).id || '') : 'main'; }
    buildPocketChips();
    const ex = $('ex-input'); if (ex) { ex.classList.add('open'); ex.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    setTimeout(() => { const a = $('amount-inp'); if (a) a.focus(); }, 350);
    if (pockets().length < 2) showToast('Buat kantong dulu untuk memindahkan uang');
  };
  window.archivePocket = function (id) {
    const p = pocketById(id);
    if (p.main) return;
    const b = balances()[id] || 0;
    if (!confirm(`Tutup kantong "${p.name}"?${b > 0 ? ` Saldo ${fmt(b)} akan dipindahkan ke Kantong Utama.` : ''} Riwayatnya tetap tersimpan.`)) return;
    if (b > 0) {
      const date = inarteDateKey(new Date());
      const pd = parseDay(date);
      const data = loadData(pd.y, pd.m);
      data.moves = data.moves || [];
      data.moves.push({ id: uid('m_'), date, from: id, to: 'main', amount: b, note: 'Tutup kantong ' + p.name, addedAt: Date.now() });
      saveData(pd.y, pd.m, data);
    }
    const d = readPk();
    const q = d.list.find(x => x.id === id);
    if (q) q.archived = true;
    writePk(d);
    closeSheet('pk-detail');
    showToast('Kantong ditutup');
    renderAll(); buildPocketChips();
  };
  window.goHistory = function () {
    const ex = $('ex-tx'); if (ex) { ex.classList.add('open'); ex.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  };

  // ═════════ FORM CATAT ═════════
  window.buildCatChips = function () {
    const wrap = $('cat-chips'); if (!wrap) return;
    wrap.innerHTML = '';
    const isIncome = selType === 'income';
    const list = isIncome ? INCOME_SRC : CATS;
    const cur = isIncome ? selSrc : selCat;
    list.forEach(c => {
      const btn = document.createElement('button');
      btn.className = 'cat-btn' + (c.id === cur ? ' sel' : '');
      btn.textContent = c.label;
      if (c.id === cur) { btn.style.borderColor = c.color; btn.style.color = c.color; btn.style.background = c.color + '18'; }
      btn.onclick = () => { if (isIncome) selSrc = c.id; else selCat = c.id; buildCatChips(); };
      wrap.appendChild(btn);
    });
  };

  function buildPocketChips() {
    const fromWrap = $('pk-from-chips'); if (!fromWrap) return;
    const ps = pockets(); const bal = balances();
    if (!ps.find(p => p.id === selFrom)) selFrom = 'main';
    if (selType === 'transfer') {
      if (!ps.find(p => p.id === selTo) || selTo === selFrom) selTo = (ps.find(p => p.id !== selFrom) || {}).id || '';
    }
    $('pk-from-lbl').textContent = selType === 'income' ? 'Masuk ke kantong' : selType === 'transfer' ? 'Dari kantong' : 'Bayar dari kantong';
    $('pk-to-row').style.display = selType === 'transfer' ? 'block' : 'none';
    const mk = (p, sel, cb) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pk-chip tone-' + p.tone + (sel ? ' sel' : '');
      b.innerHTML = `<span>${esc(p.name)}</span><small>${fmtS(bal[p.id] || 0)}</small>`;
      b.onclick = cb;
      return b;
    };
    fromWrap.innerHTML = '';
    ps.forEach(p => fromWrap.appendChild(mk(p, p.id === selFrom, () => { selFrom = p.id; buildPocketChips(); })));
    const toWrap = $('pk-to-chips');
    if (toWrap) {
      toWrap.innerHTML = '';
      const targets = ps.filter(p => p.id !== selFrom);
      if (!targets.length) toWrap.innerHTML = '<div class="pk-hint">Belum ada kantong lain. Buat dulu lewat tombol “+ Kantong”.</div>';
      targets.forEach(p => toWrap.appendChild(mk(p, p.id === selTo, () => { selTo = p.id; buildPocketChips(); })));
    }
  }
  window.buildPocketChips = buildPocketChips;

  window.selectType = function (type) {
    selType = type;
    ['income', 'daily', 'monthly', 'yearly', 'transfer'].forEach(t => {
      const btn = $('tbtn-' + t);
      if (btn) btn.className = 'type-btn' + (t === type ? ' sel-' + t : '');
    });
    $('cat-section').style.display = type === 'transfer' ? 'none' : 'block';
    const lbl = $('cat-lbl'); if (lbl) lbl.textContent = type === 'income' ? 'Sumber pemasukan' : 'Kategori pengeluaran';
    const nm = $('name-inp'); if (nm) nm.placeholder = type === 'transfer' ? 'Catatan (opsional)...' : 'Keterangan...';
    buildCatChips(); buildPocketChips();
  };

  function resetForm() {
    $('amount-inp').value = ''; $('name-inp').value = '';
    _editTxId = null; _editTxDate = null; _editKind = null;
    const ex = $('ex-input'); if (ex) { ex.classList.remove('editing'); }
    const btn = document.querySelector('.submit-btn');
    if (btn) { btn.textContent = 'Simpan'; btn.onclick = window.submitTx; }
  }
  function afterSave(ty, tm) {
    const ex = $('ex-input'); if (ex) ex.classList.remove('open');
    if (ty === viewY && tm === viewM) renderAll(); else { renderPockets(); buildPocketChips(); }
    buildPocketChips();
  }

  window.submitTx = function () {
    const amt = parseAmountInput();
    const nameRaw = $('name-inp').value.trim();
    const date = $('date-inp').value;
    const isMove = selType === 'transfer';
    if (!amt || amt <= 0) { showToast('Isi nominal dulu ya'); return; }
    if (!date) { showToast('Pilih tanggal dulu ya'); return; }
    const name = nameRaw || (isMove ? 'Pindah uang' : '');
    if (!name) { showToast('Isi keterangan dulu ya'); return; }
    const pd = parseDay(date);
    const data = loadData(pd.y, pd.m);

    if (isMove) {
      if (!selTo || selTo === selFrom) { showToast('Pilih kantong tujuan yang berbeda ya'); return; }
      if (!enough(selFrom, amt)) return;
      (data.moves = data.moves || []).push({ id: uid('m_'), date, from: selFrom, to: selTo, amount: amt, note: name, addedAt: Date.now() });
      showToast(`Dipindah ke ${pocketById(selTo).name} (◕‿◕✿)`);
    } else if (selType === 'monthly' || selType === 'yearly') {
      if (!enough(selFrom, amt)) return;
      (data.fixed = data.fixed || []).push({ id: uid('f_'), name, amount: amt, type: selType, cat: selCat, pocket: selFrom, addedAt: Date.now() });
      showToast('Pengeluaran tetap ditambahkan!');
    } else {
      if (selType === 'daily' && !enough(selFrom, amt)) return;
      const rec = { id: uid('t_'), name, amount: amt, type: selType, cat: selType === 'income' ? 'income' : selCat, pocket: selFrom, date, addedAt: Date.now() };
      if (selType === 'income') rec.src = selSrc;
      (data.tx = data.tx || []).push(rec);
      showToast(selType === 'income' ? 'Pemasukan tercatat! (◕‿◕✿)' : 'Pengeluaran tercatat!');
    }
    saveData(pd.y, pd.m, data);
    markDayActive(date, 'finance', { hasTx: true });
    resetForm();
    afterSave(pd.y, pd.m);
  };

  // ── edit ──
  function fillCommon(amount, name, date) {
    const sep = getThousandSep() === '.' ? 'id-ID' : 'en-US';
    $('amount-inp').value = amount.toLocaleString(sep);
    $('name-inp').value = name || '';
    if (date) $('date-inp').value = date;
  }
  function enterEdit(btnHandler) {
    const ex = $('ex-input'); if (ex) { ex.classList.add('editing', 'open'); }
    const btn = document.querySelector('.submit-btn');
    if (btn) { btn.textContent = 'Update'; btn.onclick = btnHandler; }
    if (ex) ex.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast('Edit mode — ubah data lalu klik Update');
  }
  function findTx(id, date) {
    const pd = parseDay(date); const data = loadData(pd.y, pd.m);
    const tx = (data.tx || []).find(t => t.id === id);
    if (tx) return { kind: 'tx', rec: tx, data, pd };
    const mv = (data.moves || []).find(v => v.id === id);
    if (mv) return { kind: 'move', rec: mv, data, pd };
    return null;
  }
  window.openEditTx = function (id, date) {
    const f = findTx(id, date); if (!f) return;
    _editTxId = id; _editTxDate = date; _editKind = f.kind;
    if (f.kind === 'move') {
      selectType('transfer'); selFrom = f.rec.from; selTo = f.rec.to;
      fillCommon(f.rec.amount, f.rec.note, f.rec.date);
    } else {
      selectType(f.rec.type);
      selFrom = pocketOk(f.rec.pocket) ? f.rec.pocket : 'main';
      if (f.rec.type === 'income') selSrc = f.rec.src || 'lainnya'; else if (f.rec.cat) selCat = f.rec.cat;
      fillCommon(f.rec.amount, f.rec.name, f.rec.date);
    }
    buildCatChips(); buildPocketChips();
    enterEdit(window.updateTx);
  };
  window.updateTx = function () {
    if (!_editTxId || !_editTxDate) return;
    const amt = parseAmountInput();
    const nameRaw = $('name-inp').value.trim();
    const date = $('date-inp').value;
    if (!amt || amt <= 0) { showToast('Isi nominal dulu ya'); return; }
    if (!date) { showToast('Pilih tanggal dulu ya'); return; }
    const f = findTx(_editTxId, _editTxDate);
    if (!f) { showToast('Transaksi tidak ditemukan'); return; }
    const name = nameRaw || (f.kind === 'move' ? 'Pindah uang' : '');
    if (!name) { showToast('Isi keterangan dulu ya'); return; }

    if (f.kind === 'move') {
      if (!selTo || selTo === selFrom) { showToast('Pilih kantong tujuan yang berbeda ya'); return; }
      if (!enough(selFrom, amt, f.rec.from === selFrom ? f.rec.amount : 0)) return;
      Object.assign(f.rec, { from: selFrom, to: selTo, amount: amt, note: name, date });
    } else {
      if (f.rec.type === 'daily' && !enough(selFrom, amt, (f.rec.pocket || 'main') === selFrom ? f.rec.amount : 0)) return;
      Object.assign(f.rec, { amount: amt, name, date, pocket: selFrom });
      if (f.rec.type === 'income') f.rec.src = selSrc; else f.rec.cat = selCat;
    }
    // jika tanggal pindah bulan → pindahkan catatannya ke blob bulan yang baru
    const nd = parseDay(date);
    if (nd.y !== f.pd.y || nd.m !== f.pd.m) {
      const arr = f.kind === 'move' ? f.data.moves : f.data.tx;
      f.data[f.kind === 'move' ? 'moves' : 'tx'] = arr.filter(x => x.id !== f.rec.id);
      saveData(f.pd.y, f.pd.m, f.data);
      const nData = loadData(nd.y, nd.m);
      const key = f.kind === 'move' ? 'moves' : 'tx';
      (nData[key] = nData[key] || []).push(f.rec);
      saveData(nd.y, nd.m, nData);
    } else saveData(f.pd.y, f.pd.m, f.data);
    markDayActive(date, 'finance', { hasTx: true });
    resetForm();
    renderAll(); buildPocketChips();
    showToast('Transaksi diupdate! (◕‿◕✿)');
  };

  window.openEditFixed = function (id) {
    const data = loadData(viewY, viewM);
    const f = (data.fixed || []).find(x => x.id === id);
    if (!f) return;
    _editTxId = id; _editTxDate = null; _editKind = 'fixed';
    selectType(f.type);
    selFrom = pocketOk(f.pocket) ? f.pocket : 'main';
    if (f.cat) selCat = f.cat;
    fillCommon(f.amount, f.name);
    buildCatChips(); buildPocketChips();
    enterEdit(window.updateFixed);
  };
  window.updateFixed = function () {
    if (!_editTxId) return;
    const amt = parseAmountInput();
    const name = $('name-inp').value.trim();
    if (!amt || amt <= 0) { showToast('Isi nominal dulu ya'); return; }
    if (!name) { showToast('Isi keterangan dulu ya'); return; }
    const data = loadData(viewY, viewM);
    const idx = (data.fixed || []).findIndex(x => x.id === _editTxId);
    if (idx === -1) { showToast('Tidak ditemukan'); return; }
    const old = data.fixed[idx];
    if (!enough(selFrom, amt, (old.pocket || 'main') === selFrom ? old.amount : 0)) return;
    data.fixed[idx] = Object.assign({}, old, { amount: amt, name, cat: selCat, pocket: selFrom });
    saveData(viewY, viewM, data);
    resetForm(); renderAll(); buildPocketChips();
    showToast('Pengeluaran tetap diupdate!');
  };

  // Hapus (satu-satunya definisi, dengan konfirmasi)
  window.deleteTx = function (id, date) {
    const f = date ? findTx(id, date) : (function () {
      const data = loadData(viewY, viewM);
      const tx = (data.tx || []).find(t => t.id === id);
      if (tx) return { kind: 'tx', rec: tx, data, pd: { y: viewY, m: viewM } };
      const mv = (data.moves || []).find(v => v.id === id);
      return mv ? { kind: 'move', rec: mv, data, pd: { y: viewY, m: viewM } } : null;
    })();
    if (!f) return;
    const label = f.kind === 'move' ? 'perpindahan uang ini' : `"${f.rec.name}"`;
    if (!confirm(`Hapus ${label}?`)) return;
    if (f.kind === 'move') f.data.moves = (f.data.moves || []).filter(x => x.id !== id);
    else f.data.tx = (f.data.tx || []).filter(x => x.id !== id);
    saveData(f.pd.y, f.pd.m, f.data);
    renderAll(); buildPocketChips();
    showToast('Dihapus');
  };

  // ═════════ DAFTAR TRANSAKSI ═════════
  window.renderTxList = function (data) {
    const tx = (data.tx || []).map(t => Object.assign({ _k: 'tx' }, t));
    const mv = (data.moves || []).map(v => Object.assign({ _k: 'move' }, v));
    const all = tx.concat(mv);
    const wrap = $('tx-wrap');
    $('tx-preview').textContent = `${all.length} transaksi`;
    if (!all.length) { wrap.innerHTML = '<div class="list-empty">Belum ada transaksi bulan ini.</div>'; return; }
    const groups = {};
    all.forEach(t => { (groups[t.date] = groups[t.date] || []).push(t); });
    const dates = Object.keys(groups).sort().reverse();
    wrap.innerHTML = '';
    dates.forEach(ds => {
      const dd = parseDay(ds);
      const grp = document.createElement('div'); grp.className = 'tx-date-group';
      grp.innerHTML = `<div class="tx-date-lbl">${dd.d} ${MON3[dd.m]}</div>`;
      const ul = document.createElement('ul'); ul.className = 'tx-list';
      groups[ds].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)).forEach(t => {
        const li = document.createElement('li'); li.className = 'tx-item';
        let dot, title, meta, amt;
        if (t._k === 'move') {
          dot = 'var(--dusk)'; title = esc(t.note || 'Pindah uang');
          meta = `<span class="mv-route">${esc(pocketById(t.from).name)} <b>→</b> ${esc(pocketById(t.to).name)}</span>`;
          amt = `<span class="tx-amt mv">⇄ ${fmt(t.amount)}</span>`;
        } else {
          const isIn = t.type === 'income';
          const pk = t.pocket && t.pocket !== 'main' && pocketOk(t.pocket) ? ` · <span class="pk-tag tone-${pocketById(t.pocket).tone}">${esc(pocketById(t.pocket).name)}</span>` : '';
          dot = isIn ? 'var(--moss)' : catInfo(t.cat).color;
          title = esc(t.name);
          meta = (isIn ? esc(srcInfo(t.src).label) : esc(catInfo(t.cat).label)) + pk;
          amt = `<span class="tx-amt ${isIn ? 'in' : 'out'}">${isIn ? '+' : '−'}${fmt(t.amount)}</span>`;
        }
        li.innerHTML = `<div class="tx-dot" style="background:${dot}"></div>
          <div class="tx-info"><div class="tx-name">${title}</div><div class="tx-cat-lbl">${meta}</div></div>${amt}
          <div class="tx-actions">
            <button class="tx-edit" onclick="openEditTx('${t.id}','${t.date}')" title="Edit"><svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
            <button class="tx-del" onclick="deleteTx('${t.id}','${t.date}')" title="Hapus"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg></button>
          </div>`;
        ul.appendChild(li);
      });
      grp.appendChild(ul); wrap.appendChild(grp);
    });
  };

  // ═════════ RINGKASAN & INSIGHT ═════════
  window.renderSummary = function (data) {
    const S = monthStats(viewY, viewM);
    const inEl = $('sum-in'), outEl = $('sum-out'), saveEl = $('sum-save');
    inEl.textContent = S.income > 0 ? fmt(S.income) : '—';
    inEl.className = 'summary-num income' + (S.income === 0 ? ' zero' : '');
    $('sum-in-sub').textContent = `${S.incomeCount} pemasukan`;
    outEl.textContent = S.expense > 0 ? fmt(S.expense) : '—';
    outEl.className = 'summary-num expense' + (S.expense === 0 ? ' zero' : '');
    $('sum-out-sub').textContent = `${S.dailyCount} harian + ${S.fixedCount} tetap`;
    saveEl.textContent = S.toOthers !== 0 ? fmtS(S.toOthers) : '—';
    saveEl.className = 'summary-num saving' + (S.toOthers === 0 ? ' zero' : '');
    const others = pockets().length - 1;
    $('sum-save-sub').textContent = others > 0 ? `${others} kantong lain` : 'belum ada kantong lain';

    const sisaEl = $('sum-sisa'), badge = $('sisa-badge');
    const net = S.net;
    if (S.income === 0 && S.expense === 0) { sisaEl.textContent = '—'; sisaEl.className = 'summary-sisa-num zero'; badge.style.display = 'none'; }
    else if (net > 0) { sisaEl.textContent = fmt(net); sisaEl.className = 'summary-sisa-num surplus'; badge.style.display = 'inline-block'; badge.className = 'sisa-badge surplus'; badge.textContent = 'Surplus'; }
    else if (net < 0) { sisaEl.textContent = '−' + fmt(-net); sisaEl.className = 'summary-sisa-num deficit'; badge.style.display = 'inline-block'; badge.className = 'sisa-badge deficit'; badge.textContent = 'Defisit'; }
    else { sisaEl.textContent = fmt(0); sisaEl.className = 'summary-sisa-num zero'; badge.style.display = 'none'; }
  };

  window.renderNaraInsight = function () {
    const el = $('nara-insight'); if (!el) return;
    const S = monthStats(viewY, viewM);
    if (!S.income && !S.expense && !S.toOthers) { el.textContent = 'Mulai catat pemasukan dan pengeluaranmu, atau bikin kantong untuk tujuan uangmu.'; return; }
    const top = Object.entries(S.byCat).sort((a, b) => b[1] - a[1])[0];
    const topTxt = top ? ` Terbesar di ${catInfo(top[0]).label}.` : '';
    let msg;
    if (!S.income && S.expense) msg = 'Pengeluaran sudah tercatat. Jangan lupa catat pemasukanmu juga ya!';
    else if (S.net < 0) msg = `Pengeluaran melebihi pemasukan ${fmt(-S.net)}.${topTxt}`;
    else if (S.toOthers > 0) msg = `${fmt(S.toOthers)} sudah kamu pindahkan ke kantong lain bulan ini. Keren! (◕‿◕✿)`;
    else if (S.income && S.net / S.income >= 0.3) msg = `Masih sisa ${Math.round(S.net / S.income * 100)}% dari pemasukan. Mau dipindah ke kantong tujuan?`;
    else msg = `Data bulan ini sudah tercatat.${topTxt}`;
    el.textContent = msg;
  };

  // ═════════ REKAP ═════════
  function deltaChip(cur, prev, goodWhenUp) {
    if (!cur && !prev) return '';
    if (!prev) return '<span class="rc-dl new">baru</span>';
    if (!cur) return '<span class="rc-dl gone">tidak ada</span>';
    const p = Math.round((cur - prev) / prev * 100);
    if (p === 0) return '<span class="rc-dl same">sama</span>';
    const up = p > 0;
    return `<span class="rc-dl ${up === goodWhenUp ? 'good' : 'bad'}">${up ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
  }
  function compareRows(rows, goodWhenUp, limit) {
    const max = Math.max(1, ...rows.map(r => Math.max(r.cur, r.prev)));
    return rows.slice(0, limit || rows.length).map(r => `<div class="rc-row">
      <div class="rc-row-top"><span class="rc-cat"><i style="background:${r.info.color}"></i>${esc(r.info.label)}</span>
        <span class="rc-amt">${fmt(r.cur)}</span>${deltaChip(r.cur, r.prev, goodWhenUp)}</div>
      <div class="rc-bars"><div class="rc-bar cur" style="width:${Math.max(r.cur ? 3 : 0, Math.round(r.cur / max * 100))}%;background:${r.info.color}"></div>
      ${r.prev ? `<div class="rc-bar prev" style="width:${Math.max(3, Math.round(r.prev / max * 100))}%"></div>` : ''}</div>
      ${r.prev ? `<div class="rc-prev">bulan lalu ${fmt(r.prev)}</div>` : ''}</div>`).join('');
  }
  // Angka ringkas (Rp6,75jt / Rp250rb) untuk kotak sempit
  function fmtShort(n) {
    const a = Math.abs(n), sign = n < 0 ? '−' : '', sym = getCur().sym;
    const dec = getThousandSep() === '.' ? ',' : '.';
    const f = (v, u) => sign + sym + (Math.round(v * 100) / 100).toString().replace('.', dec) + u;
    if (curCode === 'IDR') { if (a >= 1e9) return f(a / 1e9, 'M'); if (a >= 1e6) return f(a / 1e6, 'jt'); if (a >= 1e3) return f(a / 1e3, 'rb'); return sign + sym + a; }
    if (a >= 1e9) return f(a / 1e9, 'B'); if (a >= 1e6) return f(a / 1e6, 'M'); if (a >= 1e3) return f(a / 1e3, 'K'); return sign + sym + a;
  }
  function statBox(label, val, chip, cls) {
    return `<div class="rc-stat"><div class="rc-stat-l">${label}</div><div class="rc-stat-v ${cls || ''}">${val}</div>${chip || ''}</div>`;
  }

  function renderRecap() {
    const host = $('recap-card'); if (!host) return;
    const R = buildRecap(viewY, viewM);
    const c = R.cur;
    if (!c.income && !c.expense && !c.toOthers) {
      host.innerHTML = `<div class="rc-head"><div><div class="rc-title">Rekap ${MONTHS[viewM]} ${viewY}</div></div></div>
        <div class="rc-empty">Rekap akan muncul di sini setelah ada pemasukan atau pengeluaran bulan ini. Di akhir bulan, kamu bisa membandingkannya per kategori dengan bulan lalu.</div>`;
      return;
    }
    const prevName = MONTHS[R.pv.m];
    const status = R.di.isFinal ? 'Final' : R.di.isCurrent ? `Sementara · ${R.di.elapsed}/${R.di.dim} hari` : 'Rencana';
    const netCls = c.net > 0 ? 'surplus' : c.net < 0 ? 'deficit' : '';
    host.innerHTML = `
      <div class="rc-head"><div><div class="rc-title">Rekap ${MONTHS[viewM]} ${viewY}</div><span class="rc-chip ${R.di.isFinal ? 'final' : ''}">${status}</span></div>
        <button class="rc-more" onclick="openRecapSheet()">Lihat lengkap</button></div>
      <div class="rc-stats">
        ${statBox('Pemasukan', fmtShort(c.income), R.hasPrev ? deltaChip(c.income, R.prev.income, true) : '')}
        ${statBox('Pengeluaran', fmtShort(c.expense), R.hasPrev ? deltaChip(c.expense, R.prev.expense, false) : '')}
        ${statBox('Selisih', fmtShort(c.net), '', netCls)}
      </div>
      ${R.cats.length ? `<div class="rc-sec">Pengeluaran per kategori${R.hasPrev ? ` <span>vs ${prevName}</span>` : ''}</div>${compareRows(R.cats, false, 5)}${R.cats.length > 5 ? `<button class="rc-link" onclick="openRecapSheet()">Lihat ${R.cats.length - 5} kategori lainnya</button>` : ''}` : ''}
      ${R.srcs.length ? `<div class="rc-sec">Sumber pemasukan${R.hasPrev ? ` <span>vs ${prevName}</span>` : ''}</div>${compareRows(R.srcs, true, 4)}` : ''}
      ${R.notes.length ? `<div class="rc-notes"><div class="rc-notes-h">Catatan Nara</div>${R.notes.slice(0, 4).map(n => `<div class="rc-note">${esc(n)}</div>`).join('')}</div>` : ''}`;
  }

  function trendChart(trend) {
    const max = Math.max(1, ...trend.map(t => Math.max(t.income, t.expense)));
    return `<div class="rc-trend">${trend.map(t => `<div class="rc-tcol"><div class="rc-tbars">
      <i class="in" style="height:${Math.max(t.income ? 4 : 0, Math.round(t.income / max * 100))}%" title="Pemasukan ${fmt(t.income)}"></i>
      <i class="out" style="height:${Math.max(t.expense ? 4 : 0, Math.round(t.expense / max * 100))}%" title="Pengeluaran ${fmt(t.expense)}"></i></div>
      <span>${MON3[t.m]}</span></div>`).join('')}</div>
      <div class="rc-legend"><span><i class="in"></i>Pemasukan</span><span><i class="out"></i>Pengeluaran</span></div>`;
  }

  window.openRecapSheet = function () {
    const R = buildRecap(viewY, viewM);
    const c = R.cur;
    const prevName = MONTHS[R.pv.m];
    const endBal = balances({ y: viewY, m: viewM });
    const startBal = balances(R.pv);
    const pockRows = pockets(true).filter(p => !p.archived || (c.byPocket[p.id])).map(p => {
      const s = c.byPocket[p.id] || { inc: 0, exp: 0, mvIn: 0, mvOut: 0 };
      const mvNet = s.mvIn - s.mvOut;
      return `<div class="rc-pk tone-${p.tone}"><div class="rc-pk-top"><b>${esc(p.name)}</b><span>${fmtS(endBal[p.id] || 0)}</span></div>
        <div class="rc-pk-sub">awal ${fmtS(startBal[p.id] || 0)} · +${fmt(s.inc)} masuk · −${fmt(s.exp)} keluar · ⇄ ${mvNet < 0 ? '−' : '+'}${fmt(mvNet)}</div></div>`;
    }).join('');
    $('recap-title').textContent = `Rekap ${MONTHS[viewM]} ${viewY}`;
    $('recap-full').innerHTML = `
      <div class="rc-stats">
        ${statBox('Pemasukan', fmt(c.income), R.hasPrev ? deltaChip(c.income, R.prev.income, true) : '')}
        ${statBox('Pengeluaran', fmt(c.expense), R.hasPrev ? deltaChip(c.expense, R.prev.expense, false) : '')}
        ${statBox('Selisih', fmtS(c.net), '', c.net > 0 ? 'surplus' : c.net < 0 ? 'deficit' : '')}
      </div>
      <div class="rc-mini">Rata-rata pengeluaran ${fmt(R.avgDaily)}/hari · ${c.dailyCount} harian + ${c.fixedCount} tetap${R.hasPrev ? ` · bulan lalu ${fmt(R.prev.expense)}` : ''}</div>
      ${R.cats.length ? `<div class="rc-sec">Pengeluaran per kategori <span>${R.hasPrev ? 'vs ' + prevName : ''}</span></div>${compareRows(R.cats, false)}` : ''}
      ${R.srcs.length ? `<div class="rc-sec">Sumber pemasukan <span>${R.hasPrev ? 'vs ' + prevName : ''}</span></div>${compareRows(R.srcs, true)}` : ''}
      <div class="rc-sec">Per kantong <span>saldo akhir bulan</span></div>${pockRows}
      <div class="rc-sec">Tren 6 bulan</div>${trendChart(R.trend)}
      ${R.forecast ? `<div class="rc-sec">Untuk perencanaan bulan depan</div>
        <div class="rc-plan"><div>Rata-rata pengeluaran ${R.forecast.months} bulan terakhir: <b>${fmt(R.forecast.total)}</b></div>
        ${R.forecast.cats.map(x => `<div class="rc-plan-row"><span><i style="background:${x.info.color}"></i>${esc(x.info.label)}</span><b>≈ ${fmt(x.amt)}</b></div>`).join('')}</div>` : ''}
      ${R.notes.length ? `<div class="rc-notes"><div class="rc-notes-h">Catatan Nara</div>${R.notes.map(n => `<div class="rc-note">${esc(n)}</div>`).join('')}</div>` : ''}
      <button class="sv-submit-btn rc-copy" onclick="copyRecap()">Salin ringkasan</button>`;
    openSheet('recap');
  };

  window.copyRecap = function () {
    const R = buildRecap(viewY, viewM); const c = R.cur;
    const L = [`Rekap ${MONTHS[viewM]} ${viewY} — INARTE`, '',
      `Pemasukan : ${fmt(c.income)}`, `Pengeluaran: ${fmt(c.expense)}`, `Selisih : ${fmtS(c.net)}`, ''];
    if (R.cats.length) { L.push(`Per kategori${R.hasPrev ? ' (vs ' + MONTHS[R.pv.m] + ')' : ''}:`); R.cats.forEach(x => L.push(`- ${x.info.label}: ${fmt(x.cur)}${x.prev ? ` (bulan lalu ${fmt(x.prev)})` : ''}`)); L.push(''); }
    if (R.notes.length) { L.push('Catatan:'); R.notes.forEach(n => L.push('- ' + n)); }
    const text = L.join('\n');
    const done = () => showToast('Ringkasan disalin');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => fallback());
    else fallback();
    function fallback() { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { showToast('Tidak bisa menyalin'); } t.remove(); }
  };

  // Pengingat: awal bulan → rekap bulan lalu siap; akhir bulan → rekap sementara
  function renderNudge() {
    const el = $('recap-nudge'); if (!el) return;
    const now = new Date(); const cy = now.getFullYear(), cm = now.getMonth();
    const viewingCurrent = viewY === cy && viewM === cm;
    let html = '';
    if (viewingCurrent) {
      const pv = prevOf(cy, cm); const ps = monthStats(pv.y, pv.m);
      const dim = new Date(cy, cm + 1, 0).getDate();
      if (now.getDate() <= 5 && (ps.income > 0 || ps.expense > 0)) html = `<button class="rc-nudge-btn" onclick="recapNudgeGo(${pv.y},${pv.m})"><b>Rekap ${MONTHS[pv.m]} sudah siap</b><span>Lihat perbandingan per kategori →</span></button>`;
      else if (dim - now.getDate() <= 3) { const cs = monthStats(cy, cm); if (cs.income > 0 || cs.expense > 0) html = `<button class="rc-nudge-btn" onclick="openRecapSheet()"><b>Akhir bulan sudah dekat</b><span>Lihat rekap sementara ${MONTHS[cm]} →</span></button>`; }
    }
    el.style.display = html ? 'block' : 'none';
    el.innerHTML = html;
  }
  window.recapNudgeGo = function (y, m) { viewY = y; viewM = m; buildMonthNav(); renderAll(); openRecapSheet(); };

  window.closeWalletSheet = function () { window.closeAllSheets(); };
  window.closeAllSheets = function () {
    document.querySelectorAll('.bottom-sheet.open').forEach(s => s.classList.remove('open'));
    const ov = $('sheet-overlay'); if (ov) ov.classList.remove('on');
  };

  // ═════════ RENDER ALL ═════════
  window.renderAll = function () {
    const data = loadData(viewY, viewM);
    renderSummary(data);
    renderPockets();
    renderRecap();
    renderTxList(data);
    renderFixedList(data);
    renderNaraInsight(data);
    renderNudge();
  };

  // Setelah halaman siap & sinkron: render ulang supaya kantong dari server ikut tampil
  window.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () { try { buildPocketChips(); renderAll(); } catch (e) { console.warn(e); } }, 600);
    window.addEventListener('inarte-sync-ready', function () { try { renderAll(); buildPocketChips(); } catch (e) {} });
  });
})();
