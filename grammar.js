// ============================================================
// grammar.js — "Bantu English-ku" di jurnal (OPSIONAL; hanya jalan saat tombol ditekan)
// Memakai /api/english. Hasilnya dinilai PER KALIMAT: mana yang sudah bagus (boleh dipakai apa adanya)
// dan mana yang disarankan diperbaiki. Pengguna memilih sendiri kalimat mana yang dipakai.
// Tulisan asli tidak pernah ditimpa kecuali user memilih "Pakai", dan bisa dikembalikan.
// ============================================================
(function () {
  'use strict';
  const LEVELS = ['A2', 'B1', 'B2', 'C1'];
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => { if (typeof showToast === 'function') showToast(m); };

  let S = { text: '', mode: 'fix', loading: false, err: '', care: '', res: null, lvChanged: false, items: [], sel: new Set() };
  let origText = null;

  const level = () => (window.AIC && AIC.state('grammar').level) || 'B1';

  // sorot potongan (snippet) pada teks, aman dari HTML injection
  function mark(text, snippets) {
    const ranges = [];
    snippets.forEach(sn => {
      if (!sn) return;
      const i = text.indexOf(sn);
      if (i < 0) return;
      if (ranges.some(r => i < r[1] && i + sn.length > r[0])) return;
      ranges.push([i, i + sn.length]);
    });
    ranges.sort((a, b) => a[0] - b[0]);
    let out = '', pos = 0;
    ranges.forEach(r => { out += esc(text.slice(pos, r[0])) + '<mark>' + esc(text.slice(r[0], r[1])) + '</mark>'; pos = r[1]; });
    return out + esc(text.slice(pos));
  }

  // Daftar kalimat + penilaiannya. Jika server tidak mengirim "sentences", susun sendiri dari "changes"
  // supaya kamu SELALU melihat kalimat mana yang sudah oke.
  function buildItems(res, text) {
    if (res.sentences && res.sentences.length) return res.sentences.map(x => ({ text: x.text, verdict: x.verdict, fixed: x.fixed || '', why: x.why || '' }));
    const parts = (text.match(/[^.!?\n]+[.!?]*/g) || []).map(p => p.trim()).filter(Boolean);
    return parts.map(p => {
      const ch = (res.changes || []).filter(c => p.indexOf(c.original) >= 0);
      if (!ch.length) return { text: p, verdict: 'ok', fixed: '', why: '' };
      let fixed = p; ch.forEach(c => { fixed = fixed.replace(c.original, c.fixed); });
      return { text: p, verdict: 'fix', fixed, why: ch.map(c => c.why).filter(Boolean).join(' ') };
    });
  }

  function nara(txt) { return `<div class="tg-nara"><span class="tg-nara-face" data-nara="happy"></span><div class="tg-nara-bub">${txt}</div></div>`; }

  function render() {
    const body = $('gr-body'); if (!body) return;
    let h = '';
    if (S.care) {
      h = nara(esc(S.care)) + `<div class="tg-actions"><button class="tg-btn" onclick="closeSheet()">Tutup</button></div>`;
    } else if (S.loading) {
      h = nara(S.mode === 'translate' ? 'Aku lagi menulis ulang dalam English...' : 'Aku lagi membaca tulisanmu...') + '<div class="gr-skel"></div><div class="gr-skel short"></div>';
    } else if (S.err) {
      h = `<div class="tg-err">${esc(S.err)}</div><div class="tg-actions"><button class="tg-btn primary" onclick="GR.retry()">Coba lagi</button><button class="tg-btn" onclick="closeSheet()">Tutup</button></div>`;
    } else if (S.res) {
      const r = S.res;
      h += `<div class="gr-lv"><span>Tingkatmu</span>${LEVELS.map(l => `<button class="tg-chip ${level() === l ? 'on' : ''}" onclick="GR.setLevel('${l}')">${l}</button>`).join('')}${S.lvChanged ? '<button class="tg-link" onclick="GR.retry()">Cek ulang</button>' : ''}</div>`;
      if (r.language === 'id' && S.mode === 'fix') {
        h += nara('Tulisanmu masih bahasa Indonesia. Mau kutulis ulang dalam English? Kamu bisa belajar dari hasilnya.') +
          `<div class="tg-actions"><button class="tg-btn primary" onclick="GR.translate()">Tulis ulang dalam English</button><button class="tg-btn" onclick="closeSheet()">Tidak, terima kasih</button></div>`;
      } else if (S.mode === 'translate') {
        h += nara(esc(r.note || 'Ini versi English-nya. Kamu yang memutuskan mau dipakai atau tidak ya.'));
        h += `<div class="gr-sec">Versi English</div><div class="gr-box gr-new">${esc(r.corrected)}</div>`;
        h += altHtml(r);
        h += `<div class="tg-actions"><button class="tg-btn primary" onclick="GR.apply(true)">Pakai versi ini</button><button class="tg-btn" onclick="GR.copyNew()">Salin</button></div>`;
      } else {
        const items = S.items, fixes = items.filter(x => x.verdict !== 'ok'), oks = items.length - fixes.length;
        const intro = r.note || (fixes.length ? 'Ini hasilnya. Kamu yang memilih kalimat mana yang mau dipakai ya.' : 'Semua kalimatmu sudah bagus!');
        h += nara(esc(intro));
        h += `<div class="gr-sec">Kalimat demi kalimat <small>${oks} sudah oke · ${fixes.length} bisa diperbaiki</small></div>`;
        h += items.map((it, i) => {
          if (it.verdict === 'ok') {
            return `<div class="gr-s ok"><span class="gr-badge ok">✓ Oke, boleh dipakai</span><div class="gr-st">${esc(it.text)}</div>${it.why ? `<div class="gr-why">${esc(it.why)}</div>` : ''}</div>`;
          }
          const on = S.sel.has(i);
          const lbl = it.verdict === 'natural' ? 'Bisa lebih natural' : 'Perlu diperbaiki';
          return `<div class="gr-s fix ${on ? 'sel' : ''}"><span class="gr-badge fix">${lbl}</span>
            <div class="gr-st"><s>${esc(it.text)}</s></div><div class="gr-sf">${esc(it.fixed)}</div>${it.why ? `<div class="gr-why">${esc(it.why)}</div>` : ''}
            <label class="gr-use"><input type="checkbox" ${on ? 'checked' : ''} onchange="GR.toggleSel(${i})"><span>Pakai perbaikan ini</span></label></div>`;
        }).join('');
        h += altHtml(r);
        h += `<div class="tg-actions"><button class="tg-btn primary" ${S.sel.size ? '' : 'disabled'} onclick="GR.apply()">${S.sel.size ? `Pakai ${S.sel.size} perbaikan` : 'Tidak ada yang dipilih'}</button><button class="tg-btn" onclick="GR.copyNew()">Salin versi lengkap</button></div>`;
      }
    }
    if (!S.care) h += `<div class="tg-fine">${esc(window.AIC ? AIC.tierNote() : 'Diproses AI.')}</div>` + (window.AIC && AIC.isOn('grammar') ? `<button class="gr-stop-sm" onclick="GR.stop()">Sudahi pakai grammar</button>` : '');
    body.innerHTML = h;
    if (window.InarteNara) InarteNara.upgrade(body);
  }

  function altHtml(r) {
    if (!(r.alternatives || []).length) return '';
    return `<div class="gr-sec">Ungkapan yang lebih natural <small>ketuk untuk menyalin</small></div>` + r.alternatives.map(a => `<div class="gr-alt"><div class="gr-alt-p">“${esc(a.phrase)}”</div><div class="tg-chips">${a.options.map(o => `<button class="tg-chip" onclick="GR.copyText(${JSON.stringify(o).replace(/"/g, '&quot;')})">${esc(o)}</button>`).join('')}</div></div>`).join('');
  }

  async function run(text, mode) {
    S = { text, mode, loading: true, err: '', care: '', res: null, lvChanged: false, items: [], sel: new Set() };
    render(); openSheet('gr');
    try {
      const r = await fetch('/api/english', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'check', text, mode, level: level() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { const e = new Error(j.error || 'gagal'); e.status = r.status; throw e; }
      if (j.safety || j.blocked) S.care = j.message || 'Aku di sini untukmu.';
      else {
        S.res = j;
        if (mode === 'fix') { S.items = buildItems(j, text); S.items.forEach((it, i) => { if (it.verdict !== 'ok') S.sel.add(i); }); }
      }
    } catch (e) {
      S.err = e.status === 429 ? 'Terlalu banyak permintaan. Coba lagi sebentar ya.' : 'Nara lagi sibuk. Tulisanmu aman dan tidak berubah. Coba lagi sebentar ya.';
    }
    S.loading = false; render();
  }

  function open(mode) {
    const ta = $('jfs-ta'); const text = (ta && ta.value || '').trim();
    if (text.length < 3) { toast('Tulis dulu sesuatu ya (◕‿◕✿)'); return; }
    const go = () => run(text, mode || 'fix');
    if (window.AIC) AIC.gate('grammar', go); else go();
  }

  function refreshButtons() {
    const stop = $('gr-stop'), undo = $('gr-undo');
    if (stop) stop.style.display = window.AIC && AIC.isOn('grammar') ? '' : 'none';
    if (undo) undo.style.display = origText != null ? '' : 'none';
  }

  function copyText(t) {
    const done = () => toast('Disalin');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fb); else fb();
    function fb() { const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Tidak bisa menyalin'); } x.remove(); }
  }

  // Gabungkan hanya kalimat yang dicentang ke tulisan asli (kalimat lain tidak disentuh)
  function mergedText() {
    let t = S.text, ok = true;
    S.items.forEach((it, i) => {
      if (it.verdict === 'ok' || !S.sel.has(i) || !it.fixed) return;
      const src = it.text.trim(), idx = t.indexOf(src);
      if (idx < 0) { ok = false; return; }
      t = t.slice(0, idx) + it.fixed.trim() + t.slice(idx + src.length);
    });
    return ok ? t : null;
  }

  window.GR = {
    open,
    translate: function () { run(S.text, 'translate'); },
    retry: function () { run(S.text, S.mode); },
    setLevel: function (l) { AIC.patch('grammar', { level: l }); S.lvChanged = true; render(); },
    toggleSel: function (i) { if (S.sel.has(i)) S.sel.delete(i); else S.sel.add(i); render(); },
    apply: function (whole) {
      const ta = $('jfs-ta'); if (!ta || !S.res) return;
      let next = whole ? S.res.corrected : mergedText();
      if (next == null) { next = S.res.corrected; toast('Susunan kalimat berubah, jadi kupakai versi lengkap ya.'); }
      origText = ta.value; ta.value = next;
      if (typeof updateJfsChar === 'function') updateJfsChar();
      closeSheet(); refreshButtons(); toast('Perbaikan dipakai. Belum tersimpan, tekan Simpan ya.');
    },
    undo: function () { const ta = $('jfs-ta'); if (ta && origText != null) { ta.value = origText; origText = null; if (typeof updateJfsChar === 'function') updateJfsChar(); refreshButtons(); toast('Tulisan asli dikembalikan'); } },
    copyNew: function () { if (!S.res) return; copyText(S.mode === 'fix' && S.items.length ? (mergedText() || S.res.corrected) : S.res.corrected); },
    copyText,
    stop: function () { AIC.stop('grammar'); },
    onOpenJournal: function () { origText = null; refreshButtons(); },
    refreshButtons,
    _items: () => S.items,
  };
  window.addEventListener('inarte-ai-change', function (e) { refreshButtons(); if (e.detail && e.detail.feature === 'grammar' && !e.detail.on) { try { closeSheet(); } catch (x) {} } });
})();
