// ============================================================
// nara.js — wajah & animasi Nara (SVG murni, tanpa gambar)
// Dimuat setelah sync.js / streak.js di setiap halaman.
//
// Pakai:
//   InarteNara.svg('happy')                → string SVG (ekspresi: happy, excited, proud, sleepy, soft)
//   <span data-nara="excited"></span>      → otomatis diisi wajah Nara
// Avatar "N" lama (.nara-av, .nc-av, .nw-av, .nara-dot, .nara-fab) otomatis diganti wajah.
// ============================================================
(function () {
  const C = { body:'#E8A882', arm:'#E09A72', feet:'#C4724E', belly:'#F0C4A8', leafA:'#5A8A68', leafB:'#3D6147',
              ink:'#3A2A22', mouth:'#8A3A3A', cheek:'#F08A8A', spark:'#F2C14E', zz:'#8E7CB8' };

  const eyeOpen = `<g class="nr-eyes"><ellipse cx="46" cy="62" rx="4.2" ry="5.4" fill="${C.ink}"/><ellipse cx="74" cy="62" rx="4.2" ry="5.4" fill="${C.ink}"/><circle cx="47.5" cy="60" r="1.6" fill="#fff"/><circle cx="75.5" cy="60" r="1.6" fill="#fff"/></g>`;
  const eyeJoy  = `<path d="M40 64Q46 55 52 64M68 64Q74 55 80 64" stroke="${C.ink}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`;
  const eyeSleep= `<path d="M40 62Q46 68 52 62M68 62Q74 68 80 62" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  const armsDown= `<ellipse cx="16" cy="80" rx="6" ry="10.5" transform="rotate(14 16 80)" fill="${C.arm}"/><ellipse cx="104" cy="80" rx="6" ry="10.5" transform="rotate(-14 104 80)" fill="${C.arm}"/>`;
  const armsUp  = `<g class="nr-arm-l"><ellipse cx="13" cy="70" rx="5.6" ry="11" transform="rotate(-38 13 70)" fill="${C.arm}"/></g><g class="nr-arm-r"><ellipse cx="107" cy="70" rx="5.6" ry="11" transform="rotate(38 107 70)" fill="${C.arm}"/></g>`;

  const FACES = {
    happy:   { arms: armsDown, face: eyeOpen + `<path d="M52 73Q60 81 68 73" stroke="${C.ink}" stroke-width="2.9" stroke-linecap="round" fill="none"/>` },
    excited: { arms: armsUp,   face: eyeJoy  + `<path d="M48 71Q60 93 72 71Z" fill="${C.mouth}"/><ellipse cx="60" cy="82" rx="6.5" ry="3.6" fill="${C.cheek}"/>` },
    proud:   { arms: armsDown, face: eyeJoy  + `<path d="M50 72Q60 82 70 72" stroke="${C.ink}" stroke-width="2.9" stroke-linecap="round" fill="none"/>`,
               extra: `<path class="nr-spark" d="M99 26l2.4 6.6 6.6 2.4-6.6 2.4-2.4 6.6-2.4-6.6-6.6-2.4 6.6-2.4z" fill="${C.spark}"/><path class="nr-spark nr-spark2" d="M20 34l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z" fill="${C.spark}"/>` },
    sleepy:  { arms: armsDown, face: eyeSleep + `<ellipse cx="60" cy="76" rx="3" ry="3.7" fill="${C.mouth}"/>`,
               extra: `<g class="nr-z"><text x="88" y="40" font-size="16" font-weight="700" fill="${C.zz}" font-family="'DM Sans',sans-serif">z</text><text x="99" y="26" font-size="11" font-weight="700" fill="${C.zz}" font-family="'DM Sans',sans-serif">z</text></g>` },
    soft:    { arms: armsDown, face: `<g class="nr-eyes"><ellipse cx="46" cy="63" rx="4.6" ry="5.8" fill="${C.ink}"/><ellipse cx="74" cy="63" rx="4.6" ry="5.8" fill="${C.ink}"/><circle cx="47.7" cy="60.8" r="1.8" fill="#fff"/><circle cx="75.7" cy="60.8" r="1.8" fill="#fff"/></g>` +
               `<path d="M39 54Q45 50 52 49M68 49Q75 50 81 54" stroke="${C.ink}" stroke-width="2.4" stroke-linecap="round" fill="none"/>` +
               `<path d="M54 76Q60 79.5 66 76" stroke="${C.ink}" stroke-width="2.7" stroke-linecap="round" fill="none"/>` },
  };

  function svg(expr) {
    const f = FACES[expr] || FACES.happy;
    return `<svg class="nr nr-${expr in FACES ? expr : 'happy'}" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Nara"><g class="nr-all">` +
      `<ellipse cx="60" cy="112" rx="30" ry="4.6" fill="#000" opacity=".10"/>` +
      `<ellipse cx="45" cy="106" rx="10" ry="6.4" fill="${C.feet}"/><ellipse cx="75" cy="106" rx="10" ry="6.4" fill="${C.feet}"/>` +
      `<g class="nr-body">${f.arms}` +
      `<path d="M60 24C86 24 103 43 103 69C103 94 86 108 60 108C34 108 17 94 17 69C17 43 34 24 60 24Z" fill="${C.body}"/>` +
      `<ellipse cx="60" cy="90" rx="22" ry="14" fill="${C.belly}" opacity=".55"/>` +
      `<ellipse cx="33" cy="76" rx="7" ry="5" fill="${C.cheek}" opacity=".42"/><ellipse cx="87" cy="76" rx="7" ry="5" fill="${C.cheek}" opacity=".42"/>` +
      f.face +
      `<g class="nr-sprout"><path d="M60 26C60 19 61 14 63 10" stroke="${C.leafB}" stroke-width="3.2" stroke-linecap="round" fill="none"/>` +
      `<path d="M62 16C52 6 40 11 41 21C52 24 59 21 62 16Z" fill="${C.leafA}"/><path d="M63 13C70 3 83 5 83 15C75 20 67 19 63 13Z" fill="${C.leafB}"/></g>` +
      `</g>${f.extra || ''}</g></svg>`;
  }

  const CSS = `
.nr{display:block;width:100%;height:100%;overflow:visible}
.nr-body{transform-origin:60px 108px;animation:nrBreathe 3.4s ease-in-out infinite}
.nr-sprout{transform-origin:60px 26px;animation:nrSway 3.8s ease-in-out infinite}
.nr-eyes{transform-origin:60px 62px;animation:nrBlink 4.6s infinite}
.nr-arm-l{transform-origin:20px 78px;animation:nrWaveL .55s ease-in-out infinite alternate}
.nr-arm-r{transform-origin:100px 78px;animation:nrWaveR .55s ease-in-out infinite alternate}
.nr-spark{transform-box:fill-box;transform-origin:center;animation:nrTwinkle 1.8s ease-in-out infinite}
.nr-spark2{animation-delay:.9s}
.nr-z{animation:nrFloatZ 2.6s ease-in-out infinite}
.nr-sleepy .nr-body{animation-duration:5s}
.nr-jump .nr-all{transform-origin:60px 112px;animation:nrJump 1.05s cubic-bezier(.3,0,.3,1) infinite}
@keyframes nrBreathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.025,.975)}}
@keyframes nrSway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
@keyframes nrBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes nrWaveL{from{transform:rotate(-14deg)}to{transform:rotate(10deg)}}
@keyframes nrWaveR{from{transform:rotate(14deg)}to{transform:rotate(-10deg)}}
@keyframes nrTwinkle{0%,100%{transform:scale(.6);opacity:.55}50%{transform:scale(1.1);opacity:1}}
@keyframes nrFloatZ{0%,100%{transform:translate(0,0);opacity:.7}50%{transform:translate(3px,-5px);opacity:1}}
@keyframes nrJump{0%,100%{transform:translateY(0) scale(1.04,.94)}30%{transform:translateY(-12px) scale(.96,1.05)}55%{transform:translateY(-12px) scale(.97,1.04)}80%{transform:translateY(0) scale(1.04,.94)}}
.has-face{background:var(--nara-p,#FBF0E9)!important;color:transparent!important;font-size:0!important;padding:0!important;box-shadow:inset 0 0 0 1.5px var(--nara-l,#F0C4A8)!important;overflow:visible!important}
.nara-fab.has-face{box-shadow:0 4px 14px rgba(196,114,78,.32),inset 0 0 0 2px var(--nara-l,#F0C4A8)!important;border:none!important}
.nr-face{display:block;width:96%;height:96%}

.nr-mark{display:block;flex:none}
.nr-word{display:inline-block}
.topbar-logo.has-mark,.ds-logo.has-mark{display:flex;align-items:center;gap:7px}
.nr-mark-top{width:32px;height:32px;margin-top:-2px}
.nr-mark-side{width:28px;height:28px}
.splash-logo.has-mark{display:flex;flex-direction:column;align-items:center;gap:1rem}
.nr-mark-splash{width:132px;height:132px;animation:nrPopIn .8s cubic-bezier(.34,1.56,.64,1) both}
.auth-logo.has-mark,.ob-logo.has-mark{display:flex;flex-direction:column;align-items:flex-start;gap:.4rem}
.splash-logo .nr-sprout path:nth-of-type(1){stroke:#86CC98}.splash-logo .nr-sprout path:nth-of-type(2){fill:#B4E6BE}.splash-logo .nr-sprout path:nth-of-type(3){fill:#86CC98}
.nr-mark-auth{width:84px;height:84px}
@keyframes nrPopIn{from{transform:scale(0) rotate(-14deg);opacity:0}to{transform:scale(1) rotate(0);opacity:1}}
.nr-empty{display:flex!important;flex-direction:column;align-items:center;text-align:center;gap:6px;list-style:none}
.nr-empty-face{display:block;width:62px;height:62px}
@media (prefers-reduced-motion:reduce){.nr *,.nr,.nr-mark-splash{animation:none!important}}`;

  const TARGETS = [['.nara-av','happy'],['.nc-av','happy'],['.nw-av','excited'],['.nara-dot','happy'],['.nara-fab','happy']];
  function upgrade(root) {
    root = root || document;
    TARGETS.forEach(function (t) {
      root.querySelectorAll(t[0]).forEach(function (el) {
        if (el.dataset.naraDone) return;
        for (const n of Array.from(el.childNodes)) {
          if (n.nodeType === 3 && n.textContent.trim() === 'N') {
            const span = document.createElement('span');
            span.className = 'nr-face';
            var expr = el.dataset.naraFace || (t[0] === '.nara-fab' && (new Date().getHours() >= 22 || new Date().getHours() < 5) ? 'sleepy' : t[1]);
            span.innerHTML = svg(expr);
            el.replaceChild(span, n);
            el.classList.add('has-face');
            el.dataset.naraDone = '1';
            break;
          }
        }
      });
    });
    root.querySelectorAll('[data-nara]:not([data-nara-done])').forEach(function (el) {
      el.innerHTML = svg(el.dataset.nara); el.dataset.naraDone = '1';
    });
    logos(root); tones(root); empties(root); sky();
  }

  // ── Logo: Nara di samping/di atas tulisan INARTE
  const LOGOS = [['.splash-logo','nr-mark-splash','excited',true],['.auth-logo','nr-mark-auth','happy',false],['.ob-logo','nr-mark-auth','happy',false],
                 ['.topbar-logo','nr-mark-top','happy',false],['.ds-logo','nr-mark-side','happy',false]];
  function logos(root) {
    LOGOS.forEach(function (l) {
      root.querySelectorAll(l[0]).forEach(function (el) {
        if (el.dataset.markDone) return;
        const word = document.createElement('span'); word.className = 'nr-word';
        while (el.firstChild) word.appendChild(el.firstChild);
        const mark = document.createElement('span');
        mark.className = 'nr-mark ' + l[1] + (l[3] ? ' nr-jump' : '');
        mark.innerHTML = svg(l[2]);
        el.appendChild(mark); el.appendChild(word);
        el.classList.add('has-mark'); el.dataset.markDone = '1';
      });
    });
  }

  // ── Warna kartu per tema (kelas tone-* diatur di fun.css)
  const TONE_CARDS = '.section-card,.water-card,.mc-card,.menu-card,.action-card,.pg-section,.journal-card,.summary-card,.saving-card,.diagram-card,.cal-card,.stat-pill,.tracker-card,.tips-card';
  const TONES = [[/air minum/i,'sky'],[/emosi/i,'amber'],[/mood|siklus/i,'rose'],[/tidur|energi/i,'dusk'],[/makan|menu|rekomendasi/i,'amber'],
                 [/pemasukan/i,'moss'],[/gerak|olahraga/i,'moss'],[/tantangan/i,'clay'],[/nara/i,'nara'],[/pencapaian|streak/i,'amber'],[/jurnal/i,'clay'],
                 [/tabungan|saving/i,'amber'],[/pengeluaran|transaksi/i,'sky'],[/pemasukan|habit|kebiasaan|total hari/i,'moss']];
  function tones(root) {
    root.querySelectorAll(TONE_CARDS).forEach(function (el) {
      if (el.dataset.toned) return;
      if (el.closest('[class*="welcome"],[class*="sheet"],[class*="overlay"],[class*="modal"]')) return;
      const head = (el.innerText || '').trim().slice(0, 60);
      if (!head) return; // belum terisi, coba lagi nanti
      let t = 'sage';
      for (let i = 0; i < TONES.length; i++) { if (TONES[i][0].test(head)) { t = TONES[i][1]; break; } }
      el.classList.add('tone-' + t); el.dataset.toned = '1';
    });
  }

  // ── Langit di kartu sapaan: awan peach (siang) / bulan + bintang sage (malam)
  function sky() {
    const g = document.querySelector('.greeting');
    if (g) { const h = new Date().getHours(); g.dataset.sky = (h >= 18 || h < 5) ? 'night' : 'day'; }
  }

  // ── Nara di tampilan kosong
  const EMPTY_SEL = '.ach-empty,.saving-empty,.habit-cons-empty,.list-empty';
  function addEmptyFace(el) {
    const f = document.createElement('span'); f.className = 'nr-empty-face'; f.innerHTML = svg('happy');
    el.insertBefore(f, el.firstChild); el.classList.add('nr-empty'); el.dataset.naraDone = '1';
  }
  function empties(root) {
    root.querySelectorAll(EMPTY_SEL).forEach(function (el) { if (!el.dataset.naraDone) addEmptyFace(el); });
    root.querySelectorAll('li').forEach(function (li) {
      if (!li.dataset.naraDone && /^Belum ada kebiasaan/.test(li.textContent.trim())) addEmptyFace(li);
    });
  }

  function setFace(el, expr) { if (el) { el.innerHTML = svg(expr); el.dataset.naraDone = '1'; } }

  const st = document.createElement('style'); st.id = 'nara-css'; st.textContent = CSS;
  document.head.appendChild(st);

  window.InarteNara = { svg: svg, upgrade: upgrade, setFace: setFace, expressions: Object.keys(FACES) };

  function start() {
    upgrade();
    let queued = false;
    new MutationObserver(function () {
      if (queued) return; queued = true;
      requestAnimationFrame(function () { queued = false; upgrade(); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
