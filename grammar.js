// ============================================================
// grammar.js — "Bantu English-ku" di jurnal (OPSIONAL; hanya jalan saat tombol ditekan)
// Memakai /api/english. Tulisan asli tidak pernah ditimpa kecuali user memilih "Pakai versi ini"
// (dan bisa dikembalikan lewat "Kembalikan tulisan asli").
// ============================================================
(function () {
  'use strict';
  const LEVELS = ['A2', 'B1', 'B2', 'C1'];
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => { if (typeof showToast === 'function') showToast(m); };

  let S = { text: '', mode: 'fix', loading: false, err: '', care: '', res: null, lvChanged: false };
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
      } else {
        const changes = r.changes || [];
        h += nara(esc(r.note || (changes.length ? 'Ini hasilnya. Kamu yang memutuskan mau dipakai atau tidak ya.' : 'Tulisanmu sudah rapi!')));
        h += `<div class="gr-sec">${S.mode === 'translate' ? 'Versi English' : 'Versi perbaikan'}</div><div class="gr-box gr-new">${mark(r.corrected, changes.map(c => c.fixed))}</div>`;
        if (changes.length) {
          h += `<div class="gr-sec">Yang kuubah (${changes.length})</div>` + changes.map(c => `<div class="gr-ch"><div><s>${esc(c.original)}</s> <span>→</span> <b>${esc(c.fixed)}</b></div>${c.why ? `<div class="gr-why">${esc(c.why)}</div>` : ''}</div>`).join('');
        }
        if ((r.alternatives || []).length) {
          h += `<div class="gr-sec">Ungkapan yang lebih natural <small>ketuk untuk menyalin</small></div>` + r.alternatives.map(a => `<div class="gr-alt"><div class="gr-alt-p">“${esc(a.phrase)}”</div><div class="tg-chips">${a.options.map(o => `<button class="tg-chip" onclick="GR.copyText(${JSON.stringify(o).replace(/"/g, '&quot;')})">${esc(o)}</button>`).join('')}</div></div>`).join('');
        }
        h += `<div class="tg-actions"><button class="tg-btn primary" onclick="GR.apply()">Pakai versi ini</button><button class="tg-btn" onclick="GR.copyNew()">Salin</button></div>`;
      }
    }
    if (!S.care) h += `<div class="tg-fine">${esc(window.AIC ? AIC.tierNote() : 'Diproses AI.')}</div>` + (window.AIC && AIC.isOn('grammar') ? `<button class="gr-stop-sm" onclick="GR.stop()">Sudahi pakai grammar</button>` : '');
    body.innerHTML = h;
    if (window.InarteNara) InarteNara.upgrade(body);
  }

  async function run(text, mode) {
    S = { text, mode, loading: true, err: '', care: '', res: null, lvChanged: false };
    render(); openSheet('gr');
    try {
      const r = await fetch('/api/english', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'check', text, mode, level: level() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { const e = new Error(j.error || 'gagal'); e.status = r.status; throw e; }
      if (j.safety || j.blocked) S.care = j.message || 'Aku di sini untukmu.';
      else S.res = j;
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

  window.GR = {
    open,
    translate: function () { run(S.text, 'translate'); },
    retry: function () { run(S.text, S.mode); },
    setLevel: function (l) { AIC.patch('grammar', { level: l }); S.lvChanged = true; render(); },
    apply: function () {
      const ta = $('jfs-ta'); if (!ta || !S.res) return;
      origText = ta.value; ta.value = S.res.corrected;
      if (typeof updateJfsChar === 'function') updateJfsChar();
      closeSheet(); refreshButtons(); toast('Versi perbaikan dipakai. Belum tersimpan, tekan Simpan ya.');
    },
    undo: function () { const ta = $('jfs-ta'); if (ta && origText != null) { ta.value = origText; origText = null; if (typeof updateJfsChar === 'function') updateJfsChar(); refreshButtons(); toast('Tulisan asli dikembalikan'); } },
    copyNew: function () { if (S.res) copyText(S.res.corrected); },
    copyText,
    stop: function () { AIC.stop('grammar'); },
    onOpenJournal: function () { origText = null; refreshButtons(); },
    refreshButtons,
  };
  window.addEventListener('inarte-ai-change', function (e) { refreshButtons(); if (e.detail && e.detail.feature === 'grammar' && !e.detail.on) { try { closeSheet(); } catch (x) {} } });
})();
