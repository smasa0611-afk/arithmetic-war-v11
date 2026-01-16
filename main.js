import { SceneManager } from './engine/sceneManager.js';
import { GameState } from './game/gameState.js';
import { UI } from './engine/ui.js';
import { Prefectures } from './data/prefectures.js';
import { BattleEngine } from './game/battle/battleEngine.js';

/* =========================
   BGM（共通）
========================= */
const bgm = document.getElementById('bgm');

function tryPlayBgm() {
  if (!bgm) return;
  bgm.volume = 0.35;
  const p = bgm.play();
  if (p && typeof p.catch === 'function') {
    p.catch(() => armUserGestureForBgm());
  }
}

function armUserGestureForBgm() {
  const resume = () => {
    if (!bgm) return;
    bgm.volume = 0.35;
    bgm.play().catch(() => {});
    document.removeEventListener('pointerdown', resume);
    document.removeEventListener('keydown', resume);
  };
  document.addEventListener('pointerdown', resume, { once: true });
  document.addEventListener('keydown', resume, { once: true });
}

/* =========================================================
   IN-GAME CONFIRM MODAL v1（PCっぽいconfirm排除）
   - await gameConfirm("...") で true/false
   - confirm() は使わない（白いブラウザダイアログを出さない）
========================================================= */
function ensureGameConfirmCssOnce() {
  if (document.getElementById('game-confirm-style')) return;
  const st = document.createElement('style');
  st.id = 'game-confirm-style';
  st.textContent = `
#game-confirm-overlay{
  position:fixed;
  inset:0;
  z-index:1000005;
  display:flex;
  align-items:center;
  justify-content:center;
  background:rgba(0,0,0,0.72);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
#game-confirm-overlay .panel{
  width:min(560px, 94vw);
  border-radius:18px;
  border:1px solid rgba(255,255,255,0.16);
  background:rgba(12,12,16,0.82);
  box-shadow:0 22px 80px rgba(0,0,0,0.58);
  padding:18px 18px 16px;
}
#game-confirm-overlay .title{
  font-weight:900;
  letter-spacing:.12em;
  color:rgba(255,255,255,0.95);
  font-size:14px;
  margin:0 0 10px;
}
#game-confirm-overlay .msg{
  color:rgba(255,255,255,0.86);
  font-size:13px;
  line-height:1.65;
  white-space:pre-wrap;
  margin:0 0 14px;
}
#game-confirm-overlay .row{
  display:flex;
  gap:10px;
  justify-content:flex-end;
  align-items:center;
}
#game-confirm-overlay button{
  appearance:none;
  border:none;
  border-radius:12px;
  padding:10px 14px;
  cursor:pointer;
  color:#fff;
  font-weight:900;
  letter-spacing:.08em;
  background:rgba(255,255,255,0.10);
  border:1px solid rgba(255,255,255,0.18);
  box-shadow:0 10px 26px rgba(0,0,0,0.25);
  transition: transform 120ms ease, background 120ms ease, border-color 120ms ease, opacity 120ms ease;
}
#game-confirm-overlay button:hover{
  transform: translateY(-1px) scale(1.01);
  background:rgba(255,255,255,0.14);
  border-color:rgba(255,255,255,0.26);
}
#game-confirm-overlay button:disabled{
  opacity:.55;
  cursor:not-allowed;
  transform:none;
}
#game-confirm-overlay .btn-ok{
  background: linear-gradient(90deg, rgba(255,200,90,0.22), rgba(255,90,40,0.18));
  border-color: rgba(255,220,140,0.26);
}
#game-confirm-overlay .btn-cancel{
  background: rgba(255,255,255,0.08);
}
`;
  document.head.appendChild(st);
}

function gameConfirm(message, options = {}) {
  ensureGameConfirmCssOnce();

  const {
    title = 'SYSTEM',
    okText = 'OK',
    cancelText = 'キャンセル',
    defaultFocus = 'ok', // 'ok' | 'cancel'
  } = options;

  return new Promise((resolve) => {
    // 既に出てるなら消してから（多重防止）
    const old = document.getElementById('game-confirm-overlay');
    if (old) old.remove();

    const ov = document.createElement('div');
    ov.id = 'game-confirm-overlay';

    ov.innerHTML = `
      <div class="panel" role="dialog" aria-modal="true">
        <div class="title">${title}</div>
        <div class="msg"></div>
        <div class="row">
          <button type="button" class="btn-cancel">${cancelText}</button>
          <button type="button" class="btn-ok">${okText}</button>
        </div>
      </div>
    `;

    const msgEl = ov.querySelector('.msg');
    if (msgEl) msgEl.textContent = String(message || '');

    const btnOk = ov.querySelector('.btn-ok');
    const btnCancel = ov.querySelector('.btn-cancel');

    const cleanup = () => {
      document.removeEventListener('keydown', onKeyDown, true);
      ov.remove();
    };

    const done = (val) => {
      cleanup();
      resolve(!!val);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        done(false);
        return;
      }
      if (e.key === 'Enter') {
        // EnterでOK
        e.preventDefault();
        done(true);
      }
    };

    btnOk?.addEventListener('click', () => done(true));
    btnCancel?.addEventListener('click', () => done(false));

    // 外側クリックはキャンセル（誤タップ対策でOK）
    ov.addEventListener('click', (e) => {
      if (e.target === ov) done(false);
    });

    document.addEventListener('keydown', onKeyDown, true);
    document.body.appendChild(ov);

    // 初期フォーカス
    setTimeout(() => {
      (defaultFocus === 'cancel' ? btnCancel : btnOk)?.focus?.();
    }, 0);
  });
}

/* =========================
   保存 / 読み込み（ID別）
========================= */
function saveKey(id) {
  return `sansu_save_${id}`;
}

function saveProgress(id) {
  if (!id) return;
  try {
    const payload = { version: 1, savedAt: Date.now(), user: GameState.user };
    localStorage.setItem(saveKey(id), JSON.stringify(payload));
  } catch (e) {
    console.warn('Save failed', e);
    alert('保存に失敗しました（容量不足の可能性）');
  }
}

function loadProgress(id) {
  try {
    const raw = localStorage.getItem(saveKey(id));
    if (!raw) return null;
    const payload = JSON.parse(raw);
    if (!payload || !payload.user) return null;
    return payload.user;
  } catch (e) {
    console.warn('Load failed', e);
    return null;
  }
}

/* =========================
   始源体（アバター）15系統
========================= */
const Origins = Array.from({ length: 15 }).map((_, i) => {
  const n = String(i + 1).padStart(2, '0');
  return {
    id: `origin_${n}`,
    name: `ORIGIN ${n}`,
    desc: '（ダミー）後で差し替え',
    img: `./assets/avatars/a${n}.png`,
  };
});

let pendingId = '';
let selectedOrigin = null;

/* =========================
   フェーズA：愛知県だけ戦闘へ
========================= */
const AICHI_PREF_ID = 23; // Prefecturesのidが愛知=23前提
const SVG_URL = './game/map/japan.svg';
const BATTLE_BG_URL = './assets/battle_bg.png';
const TITLE_BGM_SRC = './assets/bgm/title.mp3';
const BATTLE_BGM_SRC = './assets/bgm/battle.bgm.mp3';

function playBgm(src) {
  if (!bgm) return;
  const abs = new URL(src, location.href).href;
  if (bgm.src === abs) return;
  bgm.pause();
  bgm.src = src;
  bgm.currentTime = 0;
  bgm.volume = 0.4;
  const p = bgm.play();
  if (p && typeof p.catch === 'function') {
    p.catch(() => armUserGestureForBgm());
  }
}

/* =========================
   Battleレイアウト固定（被り防止）
========================= */
function injectBattleLayoutCSS() {
  if (document.getElementById('battle-layout-fix-style')) return;
  const style = document.createElement('style');
  style.id = 'battle-layout-fix-style';
  style.textContent = `
#scene-battle { position: relative; overflow: hidden; }
/* 敵画像置き場（#enemy-view でも #enemy-image でも両対応） */
#enemy-view{
  position:absolute;
  left:50%;
  top:42%;
  transform:translate(-50%,-55%);
  z-index:2;
  pointer-events:none;
  width:min(78vw,980px);
  display:flex;
  align-items:center;
  justify-content:center;
}
#enemy-view img, #enemy-image{
  display:block;
  width:100%;
  height:auto;
  max-height:62vh;
  object-fit:contain;
  pointer-events:none;
  filter:drop-shadow(0 22px 44px rgba(0,0,0,0.55));
}
/* 問題パネルを常に最前面＆下固定 */
.battle-panel, .quiz-panel, #battle-panel, #quiz-panel{
  position:absolute !important;
  left:50% !important;
  bottom:28px !important;
  transform:translateX(-50%) !important;
  z-index:10 !important;
}
`;
  document.head.appendChild(style);
}

function pinQuizPanelToBottom() {
  const input = document.getElementById('quiz-answer-input');
  if (!input) return;
  let panel =
    input.closest('.battle-panel') ||
    input.closest('.quiz-panel') ||
    input.closest('#battle-panel') ||
    input.closest('#quiz-panel');
  if (!panel) {
    panel = input.parentElement?.parentElement || input.parentElement;
  }
  if (!panel) return;

  panel.style.position = 'absolute';
  panel.style.left = '50%';
  panel.style.bottom = '28px';
  panel.style.transform = 'translateX(-50%)';
  panel.style.zIndex = '10';
}

function ensureEnemyViewWrapper() {
  const battleScene = document.getElementById('scene-battle');
  if (!battleScene) return;
  let enemyView = document.getElementById('enemy-view');
  const enemyImg = document.getElementById('enemy-image');

  if (!enemyView && enemyImg) {
    enemyView = document.createElement('div');
    enemyView.id = 'enemy-view';
    enemyImg.parentElement?.insertBefore(enemyView, enemyImg);
    enemyView.appendChild(enemyImg);
  }
}

function applyBattleLayoutFix() {
  injectBattleLayoutCSS();
  ensureEnemyViewWrapper();
  pinQuizPanelToBottom();
}

/* =========================
   battle画面に最低限出す（県名・HP・背景）
========================= */
function enterBattleUI(pref) {
  const bgLayer = document.getElementById('bg-visual-layer');
  if (bgLayer) {
    bgLayer.style.backgroundImage = `url("${BATTLE_BG_URL}")`;
    bgLayer.style.backgroundSize = 'cover';
    bgLayer.style.backgroundPosition = 'center';
    bgLayer.style.backgroundRepeat = 'no-repeat';
    bgLayer.style.filter = 'brightness(0.75) contrast(1.05)';
  }

  const titleEl = document.getElementById('battle-enemy-name');
  if (titleEl) titleEl.textContent = `${pref.jp}（戦闘テスト）`;

  const playerMax = 100;
  const enemyMax = 300;

  if (!GameState.user) GameState.user = {};
  GameState.user.currentPrefId = pref.id;
  GameState.user.currentPrefName = pref.jp;
  GameState.user.playerHpMax = playerMax;
  GameState.user.playerHp = playerMax;
  GameState.user.enemyHpMax = enemyMax;
  GameState.user.enemyHp = enemyMax;

  const playerFill = document.getElementById('player-hp-fill');
  const enemyFill = document.getElementById('enemy-hp-fill');
  if (playerFill) playerFill.style.width = '100%';
  if (enemyFill) enemyFill.style.width = '100%';

  const input = document.getElementById('quiz-answer-input');
  if (input) input.value = '';

  applyBattleLayoutFix();
}

/* =========================
   ログイン成功後共通処理
========================= */
function afterLoginSuccess() {
  document.getElementById('global-header')?.classList.remove('hidden');
  renderJapanSvgMap();
  updateLiberationRate();
  UI.updateGlobalHeader?.();
  SceneManager.show('homeMap');
}

/* =========================
   アバター儀式：描画
========================= */
function renderAvatarGrid() {
  const grid = document.getElementById('avatar-grid');
  if (!grid) return;
  grid.innerHTML = '';

  Origins.forEach((o) => {
    const card = document.createElement('div');
    card.className = 'avatar-card';
    card.dataset.originId = o.id;

    card.innerHTML = `
      <img src="${o.img}" alt="${o.name}" onerror="this.src='./assets/avatars/placeholder.png'">
      <div class="meta">
        <div class="name">${o.name}</div>
        <div class="desc">${o.desc}</div>
      </div>
    `;

    card.onclick = () => {
      selectedOrigin = o;
      [...grid.querySelectorAll('.avatar-card')].forEach((el) => el.classList.remove('selected'));
      card.classList.add('selected');
      updateAvatarConfirm();
    };

    grid.appendChild(card);
  });
}

function updateAvatarConfirm() {
  const nameEl = document.getElementById('selected-avatar-name');
  const btn = document.getElementById('btn-avatar-confirm');
  if (nameEl) nameEl.textContent = selectedOrigin ? selectedOrigin.name : '未選択';
  if (btn) btn.disabled = !selectedOrigin;
}

/* =========================
   SVG日本地図を表示してクリック可能にする
========================= */
async function renderJapanSvgMap() {
  const mount = document.getElementById('tactical-map');
  if (!mount) return;

  mount.innerHTML = '地図読み込み中...';
  let svgText = '';

  try {
    const res = await fetch(SVG_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`SVG fetch failed: ${res.status}`);
    svgText = await res.text();
  } catch (e) {
    console.error(e);
    mount.innerHTML = '地図の読み込みに失敗しました（japan.svg の場所を確認）';
    return;
  }

  mount.innerHTML = svgText;

  const svgRoot = mount.querySelector('svg');
  if (!svgRoot) {
    mount.innerHTML = 'SVGが壊れている可能性があります（svgタグが見つからない）';
    return;
  }

  svgRoot.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svgRoot.removeAttribute('width');
  svgRoot.removeAttribute('height');

  const prefEls = Array.from(svgRoot.querySelectorAll('[data-code]')).filter((el) => {
    const n = Number(el.dataset.code);
    return Number.isFinite(n) && n >= 1 && n <= 47;
  });

  if (prefEls.length === 0) {
    mount.innerHTML = '都道府県要素が見つかりません（SVGに data-code が必要）';
    return;
  }

  prefEls.forEach((el) => {
    el.style.cursor = 'pointer';
    el.classList.add('prefecture');

    el.addEventListener('click', () => {
      const id = Number(el.dataset.code);
      const pref = Prefectures.find((p) => p.id === id) || { id, jp: `県コード:${id}` };

      if (id !== AICHI_PREF_ID) {
        alert('今は「愛知県」だけ実装中です（フェーズA）。');
        return;
      }

      prefEls.forEach((x) => x.classList.remove('is-selected'));
      el.classList.add('is-selected');

      enterBattleUI(pref);

      // 敵/問題進行はBattleEngineに一本化
      try {
        BattleEngine.init(pref);
      } catch (e) {
        console.warn(e);
      }

      SceneManager.show('battle');
    });
  });
}

function updateLiberationRate() {
  const total = Prefectures.length || 47;
  const clearedCount = (GameState.user?.clearedPrefs || []).length;
  const el = document.getElementById('liberation-rate');
  if (el) el.innerText = String(Math.floor((clearedCount / total) * 100));
}

/* =========================
   撤退ボタン（固定版：1個だけ）
   ※ confirm をゲーム内モーダルに変更
========================= */
(function attachRetreatButtonFixed() {
  const place = () => {
    const battleScene = document.getElementById('scene-battle');
    if (!battleScene) return false;
    if (document.getElementById('btn-retreat-fixed')) return true;

    const btn = document.createElement('button');
    btn.id = 'btn-retreat-fixed';
    btn.type = 'button';
    btn.textContent = '撤退';
    btn.style.position = 'fixed';
    btn.style.top = '74px';
    btn.style.left = '20px';
    btn.style.zIndex = '999999';
    btn.style.pointerEvents = 'auto';
    btn.style.padding = '8px 14px';
    btn.style.borderRadius = '12px';
    btn.style.border = '1px solid rgba(255,255,255,.35)';
    btn.style.background = 'rgba(0,0,0,.55)';
    btn.style.color = '#fff';
    btn.style.cursor = 'pointer';
    btn.style.fontSize = '12px';
    btn.style.letterSpacing = '0.08em';
    btn.style.backdropFilter = 'blur(6px)';
    btn.style.boxShadow = '0 10px 30px rgba(0,0,0,.35)';

    const syncVisibility = () => {
      const isBattle = battleScene.classList.contains('active');
      btn.style.display = isBattle ? 'inline-block' : 'none';
    };

    btn.addEventListener('click', async () => {
      const ok = await gameConfirm('撤退しますか？\n※この戦闘の進行はリセットされます', {
        title: 'BATTLE',
        okText: '撤退する',
        cancelText: 'やめる',
        defaultFocus: 'cancel',
      });
      if (!ok) return;

      const input = document.getElementById('quiz-answer-input');
      if (input) input.value = '';
      SceneManager.show('homeMap');
      syncVisibility();
    });

    document.body.appendChild(btn);
    setTimeout(syncVisibility, 0);
    return true;
  };

  let tries = 0;
  const timer = setInterval(() => {
    tries++;
    if (place() || tries > 60) clearInterval(timer);
  }, 100);
})();

/* =========================
   敵画像DOMブリッジ（安定版）
   - BattleEngineが参照する #enemy-image を必ず用意
========================= */
(function ensureEnemyImageDomBridge() {
  function fix() {
    const battleScene = document.getElementById('scene-battle');
    if (!battleScene) return;

    let img = document.getElementById('enemy-image');
    if (img) return;

    const existing = battleScene.querySelector('img.enemy-image');
    if (existing) {
      existing.id = 'enemy-image';
      return;
    }

    let mount = document.getElementById('enemy-view');
    if (!mount) {
      mount = document.createElement('div');
      mount.id = 'enemy-view';
      battleScene.appendChild(mount);
    }

    img = document.createElement('img');
    img.id = 'enemy-image';
    img.className = 'enemy-image';
    img.alt = 'enemy';
    img.style.opacity = '0';
    img.onload = () => { img.style.opacity = '1'; };
    img.onerror = () => { img.style.opacity = '1'; };

    mount.innerHTML = '';
    mount.appendChild(img);
  }

  setInterval(() => {
    const s = document.getElementById('scene-battle');
    if (s && s.classList.contains('active')) {
      fix();
      applyBattleLayoutFix();
    }
  }, 250);

  setTimeout(fix, 0);
})();

/* =========================
   Scene切替のたびにBGM＋レイアウト固定（showラップは1回だけ）
========================= */
(function wrapSceneShowOnce() {
  if (SceneManager.__wrappedMainShow) return;
  SceneManager.__wrappedMainShow = true;

  const _show = SceneManager.show.bind(SceneManager);
  SceneManager.show = (sceneName) => {
    if (sceneName === 'battle') playBgm(BATTLE_BGM_SRC);
    if (sceneName === 'homeMap') playBgm(TITLE_BGM_SRC);

    _show(sceneName);

    if (sceneName === 'battle') {
      setTimeout(applyBattleLayoutFix, 0);
      setTimeout(applyBattleLayoutFix, 80);
    }
  };
})();

/* =========================
   HIT SE（通常戦も） + 撃破(superhit) SE
========================= */
(function HitSeNormalAndFinishV1() {
  const SE_HIT = './assets/se/battle.hit.se.mp3';
  const SE_SUPERHIT = './assets/se/battle.superhit.se.mp3';

  function oneShot(src, vol = 0.7) {
    try {
      const a = new Audio(src);
      a.volume = vol;
      a.play().catch(() => {});
    } catch (e) {}
  }

  function isBattleActive() {
    const s = document.getElementById('scene-battle');
    if (!s) return false;
    if (s.classList.contains('active')) return true;
    return (s.style.display !== 'none' && s.offsetParent !== null);
  }

  function getEnemySrc() {
    const img = document.querySelector('#enemy-view img, #enemy-image');
    return img ? (img.getAttribute('src') || img.src || '') : '';
  }

  function getEnemyPct() {
    const fill = document.getElementById('enemy-hp-fill');
    if (!fill) return null;
    const w = parseFloat(fill.style.width);
    return Number.isFinite(w) ? w : null;
  }

  function bind() {
    const castBtn = document.getElementById('btn-quiz-submit');
    if (!castBtn || castBtn.__hitSeBound) return;
    castBtn.__hitSeBound = true;

    castBtn.addEventListener(
      'click',
      () => {
        if (!isBattleActive()) return;

        const beforeSrc = getEnemySrc();
        const beforePct = getEnemyPct();

        setTimeout(() => {
          const afterSrc = getEnemySrc();
          const afterPct = getEnemyPct();

          if (beforePct != null && afterPct != null) {
            const delta = Math.max(0, beforePct - afterPct);
            if (delta > 0.01) {
              oneShot(SE_HIT, 0.68);
              return;
            }
          }

          if (beforeSrc && afterSrc && beforeSrc !== afterSrc) {
            oneShot(SE_SUPERHIT, 0.78);
            return;
          }

          try {
            const hp = GameState?.user?.enemyHp;
            if (typeof hp === 'number' && hp <= 0) {
              oneShot(SE_SUPERHIT, 0.78);
            }
          } catch (e) {}
        }, 0);
      },
      true
    );
  }

  const t = setInterval(() => {
    bind();
    const btn = document.getElementById('btn-quiz-submit');
    if (btn && btn.__hitSeBound) clearInterval(t);
  }, 200);
})();

/* =========================
   DOMバインド（nullで落ちないように）
   ※ btn-new の confirm をゲーム内モーダルに変更
========================= */
window.addEventListener('DOMContentLoaded', () => {
  tryPlayBgm();

  const btnStart = document.getElementById('btn-start');
  if (btnStart) btnStart.onclick = () => SceneManager.show('loginChoice');

  const btnNew = document.getElementById('btn-new');
  if (btnNew)
    btnNew.onclick = async () => {
      const id = (document.getElementById('login-id')?.value || '').trim();
      if (id.length < 4) return alert('IDは4桁以上で入力してください（推奨8桁）');

      const existing = localStorage.getItem(saveKey(id));
      if (existing) {
        const ok = await gameConfirm('このIDには保存データがあります。\n上書きして最初から始めますか？', {
          title: 'DATA',
          okText: '最初から',
          cancelText: 'やめる',
          defaultFocus: 'cancel',
        });
        if (!ok) return;
      }

      pendingId = id;
      selectedOrigin = null;
      renderAvatarGrid();
      updateAvatarConfirm();
      SceneManager.show('avatarRitual');
    };

  const btnContinue = document.getElementById('btn-continue');
  if (btnContinue)
    btnContinue.onclick = () => {
      const id = (document.getElementById('login-id')?.value || '').trim();
      if (id.length < 4) return alert('IDは4桁以上で入力してください（推奨8桁）');

      const savedUser = loadProgress(id);
      if (!savedUser)
        return alert('このIDの保存データが見つかりません。「最初から」を選んでください。');

      GameState.init(id, 1);
      GameState.user = savedUser;
      afterLoginSuccess();
    };

  const btnAvatarConfirm = document.getElementById('btn-avatar-confirm');
  if (btnAvatarConfirm)
    btnAvatarConfirm.onclick = () => {
      if (!pendingId) return alert('IDが不明です。いったんタイトルに戻ってください。');
      if (!selectedOrigin) return alert('始源体を選択してください。');

      GameState.init(pendingId, 1);
      GameState.user.origin = selectedOrigin.id;
      GameState.user.originName = selectedOrigin.name;
      GameState.user.avatarImg = selectedOrigin.img;

      if (!Array.isArray(GameState.user.clearedPrefs)) GameState.user.clearedPrefs = [];
      if (typeof GameState.user.gold !== 'number') GameState.user.gold = 0;

      saveProgress(pendingId);
      afterLoginSuccess();
    };

  const btnSave = document.getElementById('btn-save');
  if (btnSave)
    btnSave.onclick = () => {
      const id =
        GameState?.user?.id ||
        pendingId ||
        (document.getElementById('login-id')?.value || '').trim();
      if (!id) return alert('IDが不明のため保存できません');
      saveProgress(id);
      alert('保存しました');
    };

  const btnCast = document.getElementById('btn-quiz-submit');
  if (btnCast)
    btnCast.onclick = () => {
      BattleEngine.check(document.getElementById('quiz-answer-input')?.value);
      try {
        updateLiberationRate();
        const id = GameState?.user?.id || pendingId;
        if (id) saveProgress(id);
      } catch (e) {}
    };
});

/* =========================================================
   （以下：あなたが末尾に追加していたボス系パック）
   ※ ここから下は「元のまま」貼り付け（確認用に一切いじってません）
========================================================= */

/* ===== BOSS FX + SWITCH v3 ===== */
(function BossFxAndSwitchV3() {
  if (window.__BossFxAndSwitchV3) return;
  window.__BossFxAndSwitchV3 = true;

  const PATH = {
    normalBg: './assets/battle_bg.png',
    bossBg: './assets/battle/bossbattle.bg.png',
    normalBgm: './assets/bgm/battle.bgm.mp3',
    bossBgm: './assets/bgm/bossbattle.bgm.mp3',
    seAlert: './assets/se/boss_alert.mp3',
  };

  const $ = (sel) => document.querySelector(sel);

  function isBattleActive() {
    const s = document.getElementById('scene-battle');
    if (!s) return false;
    if (s.classList.contains('active')) return true;
    return (s.style.display !== 'none' && s.offsetParent !== null);
  }

  function getEnemySrc() {
    const img = $('#enemy-view img') || document.getElementById('enemy-image');
    return img ? (img.getAttribute('src') || img.src || '') : '';
  }

  function isBossBySrc(src) {
    if (!src) return false;
    const s = String(src).toLowerCase();
    if (s.includes('midboss')) return false;
    return (
      s.includes('/boss.png') ||
      s.includes('\\boss.png') ||
      s.includes('/boss/') ||
      s.includes('\\boss\\') ||
      s.includes('boss_') ||
      s.includes('bossbattle') ||
      s.endsWith('boss.png')
    );
  }

  function setBg(url) {
    const layer = document.getElementById('bg-visual-layer');
    if (!layer) return;
    layer.style.backgroundImage = `url("${url}")`;
    layer.style.backgroundSize = 'cover';
    layer.style.backgroundPosition = 'center';
    layer.style.backgroundRepeat = 'no-repeat';
    if (url === PATH.bossBg) {
      layer.style.filter = 'brightness(0.62) contrast(1.18) saturate(1.08)';
    } else {
      layer.style.filter = 'brightness(0.75) contrast(1.05)';
    }
  }

  function oneShot(src, vol = 0.9) {
    try {
      const a = new Audio(src);
      a.volume = vol;
      a.play().catch(() => {});
    } catch (e) {}
  }

  function ensureFxDom() {
    if (!document.getElementById('bossfx-flash')) {
      const f = document.createElement('div');
      f.id = 'bossfx-flash';
      f.style.position = 'fixed';
      f.style.inset = '0';
      f.style.background = 'rgba(255,255,255,0.92)';
      f.style.opacity = '0';
      f.style.pointerEvents = 'none';
      f.style.zIndex = '999999';
      f.style.transition = 'opacity 140ms ease';
      document.body.appendChild(f);
    }

    if (!document.getElementById('bossfx-banner')) {
      const b = document.createElement('div');
      b.id = 'bossfx-banner';
      b.textContent = '⚠ エリアボス出現 ⚠';
      b.style.position = 'fixed';
      b.style.left = '50%';
      b.style.top = '110px';
      b.style.transform = 'translateX(-50%) translateY(-6px) scale(0.98)';
      b.style.zIndex = '999999';
      b.style.padding = '14px 22px';
      b.style.borderRadius = '16px';
      b.style.background = 'rgba(0,0,0,.68)';
      b.style.border = '1px solid rgba(255,255,255,.22)';
      b.style.color = '#fff';
      b.style.fontWeight = '900';
      b.style.letterSpacing = '.18em';
      b.style.textShadow = '0 0 18px rgba(255,220,120,.55), 0 12px 34px rgba(0,0,0,.55)';
      b.style.backdropFilter = 'blur(12px)';
      b.style.opacity = '0';
      b.style.transition = 'opacity 220ms ease, transform 220ms ease';
      b.style.whiteSpace = 'nowrap';
      document.body.appendChild(b);
    }

    if (!document.getElementById('bossfx-storm')) {
      const s = document.createElement('div');
      s.id = 'bossfx-storm';
      s.style.position = 'fixed';
      s.style.inset = '0';
      s.style.pointerEvents = 'none';
      s.style.zIndex = '999998';
      s.style.opacity = '0';
      s.style.transition = 'opacity 260ms ease';
      s.style.background =
        'radial-gradient(circle at 18% 18%, rgba(170,220,255,.34), rgba(0,0,0,0) 48%),' +
        'radial-gradient(circle at 82% 30%, rgba(185,170,255,.26), rgba(0,0,0,0) 46%),' +
        'radial-gradient(circle at 50% 88%, rgba(255,120,40,.30), rgba(0,0,0,0) 58%),' +
        'radial-gradient(circle at 30% 92%, rgba(255,80,10,.18), rgba(0,0,0,0) 55%),' +
        'radial-gradient(circle at 70% 96%, rgba(255,190,40,.14), rgba(0,0,0,0) 60%)';
      document.body.appendChild(s);
    }

    if (!document.getElementById('bossfx-vignette')) {
      const v = document.createElement('div');
      v.id = 'bossfx-vignette';
      v.style.position = 'fixed';
      v.style.inset = '0';
      v.style.pointerEvents = 'none';
      v.style.zIndex = '999997';
      v.style.opacity = '0';
      v.style.transition = 'opacity 260ms ease';
      v.style.background =
        'radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 35%, rgba(0,0,0,.55) 78%, rgba(0,0,0,.75) 100%)';
      document.body.appendChild(v);
    }
  }

  function flashStrong() {
    ensureFxDom();
    const f = document.getElementById('bossfx-flash');
    f.style.transition = 'opacity 120ms ease';
    f.style.opacity = '1';
    setTimeout(() => { f.style.opacity = '0'; }, 160);
    setTimeout(() => { f.style.opacity = '0.75'; }, 260);
    setTimeout(() => { f.style.opacity = '0'; }, 420);
  }

  function bannerShow() {
    ensureFxDom();
    const b = document.getElementById('bossfx-banner');
    b.style.opacity = '1';
    b.style.transform = 'translateX(-50%) translateY(0) scale(1.02)';
    setTimeout(() => {
      b.style.opacity = '0';
      b.style.transform = 'translateX(-50%) translateY(-10px) scale(0.98)';
    }, 1600);
  }

  function stormOn() {
    ensureFxDom();
    document.getElementById('bossfx-storm').style.opacity = '1';
    document.getElementById('bossfx-vignette').style.opacity = '1';
  }

  function stormOff() {
    const s = document.getElementById('bossfx-storm');
    const v = document.getElementById('bossfx-vignette');
    if (s) s.style.opacity = '0';
    if (v) v.style.opacity = '0';
  }

  const state = { isBoss: false };

  function enterBoss() {
    if (!isBattleActive()) return;
    if (state.isBoss) return;
    state.isBoss = true;

    flashStrong();
    setTimeout(() => {
      bannerShow();
      oneShot(PATH.seAlert, 0.95);
      stormOn();
    }, 120);

    setTimeout(() => setBg(PATH.bossBg), 140);
    setTimeout(() => { try { playBgm(PATH.bossBgm); } catch (e) {} }, 160);
  }

  function exitBoss() {
    if (!state.isBoss) return;
    state.isBoss = false;
    stormOff();
    setBg(PATH.normalBg);
    if (isBattleActive()) {
      try { playBgm(PATH.normalBgm); } catch (e) {}
    }
  }

  function detect() {
    if (!isBattleActive()) {
      if (state.isBoss) exitBoss();
      return;
    }
    const src = getEnemySrc();
    const bossNow = isBossBySrc(src);
    if (bossNow) enterBoss();
    else exitBoss();
  }

  function startObserver() {
    const root = document.getElementById('enemy-view');
    if (!root) return false;
    const obs = new MutationObserver(() => setTimeout(detect, 0));
    obs.observe(root, { childList: true, subtree: true, attributes: true });
    return true;
  }

  let tries = 0;
  const bootTimer = setInterval(() => {
    tries++;
    detect();
    if (startObserver()) clearInterval(bootTimer);
    if (tries > 80) clearInterval(bootTimer);
  }, 120);

  setInterval(detect, 450);
})();

/* ===== Disable Boss Flash + Victory SE v1 ===== */
(function BossFlashOffAndVictorySeV1() {
  if (window.__BossFlashOffAndVictorySeV1) return;
  window.__BossFlashOffAndVictorySeV1 = true;

  const SE_WIN = './assets/se/bossbattle.end.se.mp3';
  const bgmEl = document.getElementById('bgm');

  function oneShot(src, vol = 0.95) {
    try {
      const a = new Audio(src);
      a.volume = vol;
      a.play().catch(() => {});
    } catch (e) {}
  }

  function fadeOutBgm(ms = 700) {
    if (!bgmEl) return Promise.resolve();
    const start = bgmEl.volume ?? 0.4;
    const t0 = performance.now();
    return new Promise((resolve) => {
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / ms);
        bgmEl.volume = Math.max(0, start * (1 - p));
        if (p >= 1) {
          try { bgmEl.pause(); } catch (e) {}
          bgmEl.volume = start;
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function killFlash() {
    const f = document.getElementById('bossfx-flash');
    if (f) {
      f.style.opacity = '0';
      f.style.transition = 'none';
      f.style.display = 'none';
    }
  }
  setInterval(killFlash, 200);
  setTimeout(killFlash, 0);

  const _alert = window.alert;
  window.alert = function (msg) {
    try {
      if (typeof msg === 'string' && msg.includes('愛知県クリア')) {
        if (!window.__bossVictorySePlayed) {
          window.__bossVictorySePlayed = true;
          fadeOutBgm(750).then(() => oneShot(SE_WIN, 0.95));
          setTimeout(() => { window.__bossVictorySePlayed = false; }, 2500);
        }
      }
    } catch (e) {}
    return _alert.apply(window, arguments);
  };
})();

/* ===== Boss VFX NO FLICKER v1 ===== */
(function BossVfxNoFlickerV1() {
  if (window.__BossVfxNoFlickerV1) return;
  window.__BossVfxNoFlickerV1 = true;

  function injectNoFlickerCSS() {
    if (document.getElementById('boss-vfx-noflicker-style')) return;
    const style = document.createElement('style');
    style.id = 'boss-vfx-noflicker-style';
    style.textContent = `
#boss-vfx, #bossfx-storm, #boss-banner, #bossfx-banner, #boss-flash, #bossfx-flash{
  animation:none !important;
  transition:none !important;
  filter:none !important;
  will-change:auto !important;
}
#bossfx-storm::before, #bossfx-storm::after{
  animation:none !important;
  transition:none !important;
  filter:none !important;
}
`;
    document.head.appendChild(style);
  }

  function hardLockVfx() {
    const v = document.getElementById('boss-vfx');
    if (v) v.style.filter = 'none';

    const s = document.getElementById('bossfx-storm');
    if (s) s.style.filter = 'none';

    const f1 = document.getElementById('boss-flash');
    if (f1) { f1.style.opacity = '0'; f1.style.display = 'none'; }

    const f2 = document.getElementById('bossfx-flash');
    if (f2) { f2.style.opacity = '0'; f2.style.display = 'none'; }
  }

  injectNoFlickerCSS();
  hardLockVfx();
  setInterval(() => { injectNoFlickerCSS(); hardLockVfx(); }, 120);
})();

/* ===== BOSS CINEMATIC PACK v1 ===== */
(function BossCinematicPackV1() {
  if (window.__BossCinematicPackV1) return;
  window.__BossCinematicPackV1 = true;

  const FREEZE_MS = 420;
  const BGM_DIP_VOL = 0.08;
  const BGM_DIP_IN = 120;
  const BGM_DIP_OUT = 220;

  const bgmEl = document.getElementById('bgm');

  function isBattleActive() {
    const s = document.getElementById('scene-battle');
    if (!s) return false;
    if (s.classList.contains('active')) return true;
    return (s.style.display !== 'none' && s.offsetParent !== null);
  }

  function getEnemyImg() {
    return document.querySelector('#enemy-view img, #enemy-image');
  }

  function isBossBySrc(src) {
    return /(^|\/)boss\.png(\?.*)?$/i.test(src || '');
  }

  function nowBoss() {
    if (!isBattleActive()) return false;
    const img = getEnemyImg();
    const src = img?.getAttribute('src') || img?.src || '';
    return isBossBySrc(src);
  }

  function injectCss() {
    if (document.getElementById('boss-cine-style')) return;
    const style = document.createElement('style');
    style.id = 'boss-cine-style';
    style.textContent = `
.boss-freeze, .boss-freeze *{
  transition:none !important;
  animation-play-state:paused !important;
}
.boss-hp-fill{
  background:linear-gradient(90deg, rgba(255,210,90,0.95), rgba(255,110,60,0.95), rgba(255,60,30,0.95)) !important;
  box-shadow:0 0 14px rgba(255,170,70,0.35), 0 0 28px rgba(255,90,40,0.18) !important;
  border-radius:999px !important;
}
.boss-hp-track{
  border-radius:999px !important;
  box-shadow:inset 0 0 0 1px rgba(255,220,130,0.18);
}
@keyframes bossBreath{
  0%,100%{ transform:translate(-50%,-55%) scale(1.000); filter:drop-shadow(0 22px 44px rgba(0,0,0,0.55)); }
  50%{ transform:translate(-50%,-55%) scale(1.018); filter:drop-shadow(0 26px 58px rgba(0,0,0,0.60)); }
}
#enemy-view.boss-breathing{
  animation:bossBreath 3.8s ease-in-out infinite;
  will-change:transform, filter;
}
#boss-tag{
  position:fixed;
  left:22px;
  top:132px;
  z-index:999990;
  padding:8px 12px;
  border-radius:999px;
  background:rgba(0,0,0,0.55);
  border:1px solid rgba(255,220,130,0.22);
  color:rgba(255,240,200,0.95);
  font-weight:900;
  letter-spacing:.12em;
  backdrop-filter:blur(10px);
  box-shadow:0 10px 30px rgba(0,0,0,.30);
  opacity:0;
  transform:translateY(-6px);
  transition:opacity 220ms ease, transform 220ms ease;
  pointer-events:none;
  white-space:nowrap;
}
#boss-tag.on{ opacity:1; transform:translateY(0); }
`;
    document.head.appendChild(style);
  }

  function ensureBossTag() {
    if (document.getElementById('boss-tag')) return;
    const tag = document.createElement('div');
    tag.id = 'boss-tag';
    tag.textContent = '👑 AREA BOSS';
    document.body.appendChild(tag);
  }

  function freezeOnce() {
    const s = document.getElementById('scene-battle');
    if (!s) return;
    if (freezeOnce.__cool && Date.now() - freezeOnce.__cool < 900) return;
    freezeOnce.__cool = Date.now();
    s.classList.add('boss-freeze');
    setTimeout(() => s.classList.remove('boss-freeze'), FREEZE_MS);
  }

  function bgmDipOnce() {
    if (!bgmEl) return;
    const base = (typeof bgmDipOnce.__baseVol === 'number') ? bgmDipOnce.__baseVol : (bgmEl.volume ?? 0.4);
    bgmDipOnce.__baseVol = base;

    if (bgmDipOnce.__cool && Date.now() - bgmDipOnce.__cool < 900) return;
    bgmDipOnce.__cool = Date.now();

    const start = bgmEl.volume ?? base;
    const minV = Math.max(0, Math.min(1, BGM_DIP_VOL));
    const inMs = BGM_DIP_IN;
    const outMs = BGM_DIP_OUT;

    const t0 = performance.now();
    function step(t) {
      const p = Math.min(1, (t - t0) / inMs);
      bgmEl.volume = start + (minV - start) * p;
      if (p < 1) return requestAnimationFrame(step);

      setTimeout(() => {
        const t1 = performance.now();
        function step2(tt) {
          const q = Math.min(1, (tt - t1) / outMs);
          bgmEl.volume = minV + (base - minV) * q;
          if (q < 1) return requestAnimationFrame(step2);
          bgmEl.volume = base;
        }
        requestAnimationFrame(step2);
      }, Math.max(0, FREEZE_MS - inMs));
    }
    requestAnimationFrame(step);
  }

  function applyBossHpBar(on) {
    const fill = document.getElementById('enemy-hp-fill');
    if (!fill) return;
    const track = fill.parentElement || document.querySelector('#enemy-hp, .enemy-hp, .hp-enemy, .hpbar-enemy');
    if (on) {
      fill.classList.add('boss-hp-fill');
      if (track) track.classList.add('boss-hp-track');
      try {
        if (track && track.style) track.style.height = '16px';
        fill.style.height = '16px';
      } catch (e) {}
    } else {
      fill.classList.remove('boss-hp-fill');
      if (track) track.classList.remove('boss-hp-track');
      try {
        if (track && track.style) track.style.height = '';
        fill.style.height = '';
      } catch (e) {}
    }
  }

  function applyBreath(on) {
    const ev = document.getElementById('enemy-view');
    if (!ev) return;
    ev.classList.toggle('boss-breathing', !!on);
  }

  let lastBoss = false;

  function onEnterBoss() {
    freezeOnce();
    bgmDipOnce();
    applyBossHpBar(true);
    applyBreath(true);

    ensureBossTag();
    const tag = document.getElementById('boss-tag');
    if (tag) {
      tag.classList.add('on');
      setTimeout(() => tag.classList.remove('on'), 1200);
    }
  }

  function onExitBoss() {
    applyBossHpBar(false);
    applyBreath(false);
    const tag = document.getElementById('boss-tag');
    if (tag) tag.classList.remove('on');
  }

  function tick() {
    if (!isBattleActive()) {
      if (lastBoss) {
        lastBoss = false;
        onExitBoss();
      }
      return;
    }

    const b = nowBoss();
    if (b && !lastBoss) {
      lastBoss = true;
      onEnterBoss();
      return;
    }
    if (!b && lastBoss) {
      lastBoss = false;
      onExitBoss();
      return;
    }
  }

  function watch() {
    injectCss();
    ensureBossTag();

    setInterval(tick, 120);

    const ev = document.getElementById('enemy-view');
    if (ev && !ev.__bossCineObs) {
      const obs = new MutationObserver(() => setTimeout(tick, 0));
      obs.observe(ev, { childList: true, subtree: true, attributes: true });
      ev.__bossCineObs = true;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watch, { once: true });
  } else {
    watch();
  }
})();

/* =========================================================
UI RECOVERY PATCH v1（末尾に追加）
========================================================= */
(function UiRecoveryPatchV1(){
  if (window.__UiRecoveryPatchV1) return;
  window.__UiRecoveryPatchV1 = true;

  function injectCssOnce(){
    if (document.getElementById('ui-recovery-patch-style')) return;
    const style = document.createElement('style');
    style.id = 'ui-recovery-patch-style';
    style.textContent = `
/* ===== タイトル：すりガラスが邪魔 → 透明寄りに（読める最低限は残す） ===== */
#scene-title .glass,
#scene-title .glass-panel,
#scene-title .frost,
#scene-title .frosted,
#scene-title .frosted-panel,
#scene-title .modal,
#scene-title .panel,
#scene-title .card,
#scene-title .hero-card {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  background: rgba(0,0,0,0.22) !important;
  border: 1px solid rgba(255,255,255,0.10) !important;
  box-shadow: 0 14px 50px rgba(0,0,0,0.35) !important;
}
#scene-title .glass::before,
#scene-title .glass::after,
#scene-title .glass-panel::before,
#scene-title .glass-panel::after,
#scene-title .frost::before,
#scene-title .frost::after,
#scene-title .frosted::before,
#scene-title .frosted::after {
  content: none !important;
}

/* ===== ログイン：上が黒い → 背景を上に寄せて全面フィット ===== */
#scene-login,
#scene-loginChoice,
#scene-login-choice,
#scene-login * {
  background-repeat: no-repeat;
}
#scene-login,
#scene-loginChoice,
#scene-login-choice {
  min-height: 100vh !important;
  background-position: center top !important;
  background-size: cover !important;
  background-color: #000 !important;
}
/* もし背景レイヤが別DOMならそれも強制 */
#scene-login .bg,
#scene-login .bg-layer,
#scene-login .background,
#scene-login .scene-bg,
#scene-loginChoice .bg,
#scene-loginChoice .bg-layer,
#scene-loginChoice .background,
#scene-loginChoice .scene-bg {
  position: absolute !important;
  inset: 0 !important;
  background-position: center top !important;
  background-size: cover !important;
}

/* ===== 地図：昨日より小さい → ちょい拡大＆中央寄せ ===== */
#tactical-map {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 100% !important;
  height: calc(100vh - 220px) !important;
  max-height: 74vh !important;
  overflow: hidden !important;
}
#tactical-map svg {
  width: min(1100px, 92vw) !important;
  height: auto !important;
  max-height: 72vh !important;
}

/* ===== 県ホバー発光（昨日の“少し光る”を復活） ===== */
#tactical-map .prefecture,
#tactical-map [data-code] {
  transition: filter 120ms ease, opacity 120ms ease, stroke-width 120ms ease !important;
  opacity: 0.98;
  stroke: rgba(255,255,255,0.22);
  stroke-width: 1;
}
#tactical-map .prefecture:hover,
#tactical-map [data-code]:hover {
  filter: drop-shadow(0 0 10px rgba(120,200,255,0.95)) drop-shadow(0 0 22px rgba(120,200,255,0.35)) !important;
  opacity: 1 !important;
  stroke: rgba(140,220,255,0.85) !important;
  stroke-width: 1.6 !important;
}
#tactical-map .prefecture.is-selected,
#tactical-map [data-code].is-selected {
  filter: drop-shadow(0 0 12px rgba(255,220,140,0.95)) drop-shadow(0 0 26px rgba(255,220,140,0.35)) !important;
  stroke: rgba(255,220,140,0.90) !important;
  stroke-width: 2.0 !important;
}
`;
    document.head.appendChild(style);
  }

  function boot(){
    injectCssOnce();
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
  setInterval(boot, 800);
})();

/* =========================================================
TITLE FROST KILL SWITCH v1（末尾に追加）
========================================================= */
(function TitleFrostKillSwitchV1(){
  if (window.__TitleFrostKillSwitchV1) return;
  window.__TitleFrostKillSwitchV1 = true;

  function isVisible(el){
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 40;
  }

  function kill(){
    const scene =
      document.getElementById('scene-title') ||
      document.querySelector('[data-scene="title"]') ||
      document.querySelector('.scene-title') ||
      document.querySelector('#title');

    if (!scene) return;

    if (!document.getElementById('title-frost-kill-style')){
      const st = document.createElement('style');
      st.id = 'title-frost-kill-style';
      st.textContent = `
#scene-title *, [data-scene="title"] *, .scene-title * {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
`;
      document.head.appendChild(st);
    }

    const all = Array.from(scene.querySelectorAll('*'));
    for (const el of all){
      if (!isVisible(el)) continue;

      const cs = getComputedStyle(el);
      const bf = cs.backdropFilter || cs.webkitBackdropFilter || '';
      const hasBackdrop = bf && bf !== 'none';

      const r = el.getBoundingClientRect();
      const cx = (r.left + r.right) / 2;
      const cy = (r.top + r.bottom) / 2;
      const nearCenter =
        Math.abs(cx - window.innerWidth / 2) < window.innerWidth * 0.25 &&
        Math.abs(cy - window.innerHeight / 2) < window.innerHeight * 0.25;

      const bg = cs.backgroundColor || '';
      const semiTransparent =
        (bg.startsWith('rgba') && !bg.endsWith(', 1)')) || bg.includes('gradient');

      if (hasBackdrop || (nearCenter && semiTransparent && r.width > 300 && r.height > 140)){
        el.style.backdropFilter = 'none';
        el.style.webkitBackdropFilter = 'none';
        el.style.background = 'transparent';
        el.style.backgroundColor = 'transparent';
        el.style.boxShadow = 'none';
        el.style.borderColor = 'transparent';
        el.style.outline = 'none';
      }
    }
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', () => {
      kill();
      setInterval(kill, 300);
    }, { once: true });
  } else {
    kill();
    setInterval(kill, 300);
  }
})();

/* =========================================================
LOGIN BACKGROUND FIX v1（末尾に追加）
========================================================= */
(function LoginBackgroundFixV1(){
  if (window.__LoginBackgroundFixV1) return;
  window.__LoginBackgroundFixV1 = true;

  function apply(){
    const login =
      document.getElementById('scene-login') ||
      document.querySelector('[data-scene="login"]') ||
      document.querySelector('.scene-login') ||
      document.getElementById('login');

    if (!document.getElementById('login-bg-fix-style')){
      const st = document.createElement('style');
      st.id = 'login-bg-fix-style';
      st.textContent = `
html, body { height: 100%; }
body { margin: 0; }

#scene-login, [data-scene="login"], .scene-login, #login {
  min-height: 100vh !important;
  height: 100vh !important;
  background-size: cover !important;
  background-position: center center !important;
  background-repeat: no-repeat !important;
  background-attachment: scroll !important;
}

#scene-login .bg, #scene-login .background, #scene-login .bg-layer,
[data-scene="login"] .bg, [data-scene="login"] .background, [data-scene="login"] .bg-layer,
.scene-login .bg, .scene-login .background, .scene-login .bg-layer,
#login .bg, #login .background, #login .bg-layer {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  min-height: 100vh !important;
  background-size: cover !important;
  background-position: center center !important;
  background-repeat: no-repeat !important;
}

#scene-login, [data-scene="login"], .scene-login, #login {
  position: relative !important;
  overflow: hidden !important;
}
`;
      document.head.appendChild(st);
    }

    if (login){
      login.style.minHeight = '100vh';
      login.style.height = '100vh';
      login.style.backgroundSize = 'cover';
      login.style.backgroundPosition = 'center center';
      login.style.backgroundRepeat = 'no-repeat';
    }
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', () => {
      apply();
      setInterval(apply, 300);
    }, { once: true });
  } else {
    apply();
    setInterval(apply, 300);
  }
})();

/* =========================
   ENEMY HIT FX (append only)
========================= */
(() => {
  function qs(sel, root=document){ try { return root.querySelector(sel); } catch { return null; } }
  function qsa(sel, root=document){ try { return Array.from(root.querySelectorAll(sel)); } catch { return []; } }

  function getEnemySpriteCandidate() {
    const ev = qs('#enemy-view') || qs('[data-scene="battle"]') || document.body;

    const candidates = [
      qs('#enemy-sprite', ev),
      qs('.enemy-sprite', ev),
      qs('img.enemy', ev),
      qs('img', ev),
      qs('canvas.enemy', ev),
      qs('canvas', ev),
      qs('svg.enemy', ev),
      qs('svg', ev),
      qs('.enemy', ev),
    ].filter(Boolean);

    let best = null;
    let bestArea = 0;
    for (const el of candidates) {
      const r = el.getBoundingClientRect?.();
      if (!r) continue;
      const area = r.width * r.height;
      if (area > bestArea && r.width > 80 && r.height > 80) {
        bestArea = area;
        best = el;
      }
    }
    return best || candidates[0] || null;
  }

  function getEnemyHpFillEl() {
    const roots = [
      qs('#enemy-view'),
      qs('[data-scene="battle"]'),
      document.body
    ].filter(Boolean);

    const selectors = [
      '#enemy-hp-fill',
      '.enemy-hp .fill',
      '.enemy-hp .bar-fill',
      '.enemy-hp-fill',
      '[data-role="enemy-hp-fill"]',
      '[data-ui="enemy-hp-fill"]',
      '.hp-enemy .fill',
      '.hp-enemy .bar-fill',
      '.hpbar.enemy .fill',
      '.hpbar.enemy .bar-fill'
    ];

    for (const root of roots) {
      for (const sel of selectors) {
        const el = qs(sel, root);
        if (el) return el;
      }
    }

    const all = [];
    for (const root of roots) {
      all.push(...qsa('.fill, .bar-fill, .hp-fill', root));
    }
    let best = null;
    let bestScore = -Infinity;
    for (const el of all) {
      const r = el.getBoundingClientRect?.();
      if (!r) continue;
      const score = (r.width - r.height * 2) - (r.top * 0.5);
      if (r.width > 120 && r.height > 6 && score > bestScore) {
        bestScore = score;
        best = el;
      }
    }
    return best;
  }

  function injectEnemyHitFxCssOnce(){
    if (document.getElementById('enemy-hitfx-style')) return;
    const st = document.createElement('style');
    st.id = 'enemy-hitfx-style';
    st.textContent = `
.enemy-sprite-wrap{
  position: relative;
  display: inline-block;
  will-change: transform, filter;
}
.enemy-sprite-wrap.enemy-hitfx{
  animation: enemyHitShake 220ms ease-in-out 1;
}
@keyframes enemyHitShake{
  0%{ transform: translate(0,0) scale(1); filter: brightness(1); }
  25%{ transform: translate(-6px,2px) scale(1.01); filter: brightness(1.25); }
  55%{ transform: translate(5px,-2px) scale(1.02); filter: brightness(1.18); }
  100%{ transform: translate(0,0) scale(1); filter: brightness(1); }
}
.enemy-sprite-wrap::after{
  content:'';
  position:absolute;
  inset:-6px;
  border-radius:16px;
  opacity:0;
  pointer-events:none;
  box-shadow: 0 0 18px rgba(255,120,80,0.35);
}
.enemy-sprite-wrap.enemy-hitfx::after{
  opacity:1;
  animation: enemyHitFlash 220ms ease-in-out 1;
}
@keyframes enemyHitFlash{
  0%{ opacity:0; }
  30%{ opacity:1; }
  100%{ opacity:0; }
}
`;
    document.head.appendChild(st);
  }

  function playEnemyHitFx() {
    injectEnemyHitFxCssOnce();

    const sprite = getEnemySpriteCandidate();
    if (!sprite) return;

    let target = sprite;
    if (sprite.tagName === 'IMG' || sprite.tagName === 'CANVAS' || sprite.tagName === 'SVG') {
      if (!sprite.parentElement?.classList?.contains('enemy-sprite-wrap')) {
        const wrap = document.createElement('div');
        wrap.className = 'enemy-sprite-wrap';
        sprite.parentNode.insertBefore(wrap, sprite);
        wrap.appendChild(sprite);
        target = wrap;
      } else {
        target = sprite.parentElement;
      }
    } else {
      const cs = window.getComputedStyle(sprite);
      if (cs.position === 'static') sprite.style.position = 'relative';
    }

    target.classList.remove('enemy-hitfx');
    void target.offsetWidth;
    target.classList.add('enemy-hitfx');

    setTimeout(() => {
      target.classList.remove('enemy-hitfx');
    }, 220);
  }

  function bindEnemyHpWatcher() {
    const hpFill = getEnemyHpFillEl();
    if (!hpFill) return;

    let lastMetric = null;
    let initialized = false;

    const readMetric = () => {
      const w = hpFill.getBoundingClientRect?.().width ?? 0;
      const st = hpFill.getAttribute('style') || '';
      const tf = window.getComputedStyle(hpFill).transform || '';
      return { w, st, tf };
    };

    const isDecrease = (prev, cur) => {
      if (typeof prev?.w === 'number' && typeof cur?.w === 'number') {
        if (cur.w < prev.w - 0.5) return true;
      }
      if (prev?.st && cur?.st && prev.st !== cur.st) {
        if (prev.tf !== cur.tf) return true;
      }
      return false;
    };

    const tick = () => {
      const cur = readMetric();
      if (!initialized) {
        lastMetric = cur;
        initialized = true;
        return;
      }
      if (isDecrease(lastMetric, cur)) {
        playEnemyHitFx();
      }
      lastMetric = cur;
    };

    const obs = new MutationObserver(() => {
      requestAnimationFrame(tick);
    });
    obs.observe(hpFill, { attributes: true, childList: true, subtree: true });

    setTimeout(() => { tick(); }, 50);
    window.__playEnemyHitFx = playEnemyHitFx;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindEnemyHpWatcher, { once: true });
  } else {
    bindEnemyHpWatcher();
  }
})();

/* --- バトルメッセージ配置変換スクリプト --- */
(function patchBattleUI() {
  setInterval(() => {
    const battleScene = document.getElementById('scene-battle');
    if (!battleScene || !battleScene.classList.contains('active')) return;

    const quizCard = document.getElementById('quiz-card');
    const originalNameEl = document.getElementById('battle-enemy-name');
    if (!quizCard || !originalNameEl) return;

    let newMsgBox = document.getElementById('patched-battle-msg');
    if (!newMsgBox) {
      newMsgBox = document.createElement('div');
      newMsgBox.id = 'patched-battle-msg';
      newMsgBox.className = 'dynamic-msg-area';
      quizCard.prepend(newMsgBox);
    }

    let rawName = originalNameEl.innerText || "";
    let formattedName = rawName.includes("あらわれた") ? rawName : rawName + "があらわれた！";

    if (newMsgBox.innerText !== formattedName && rawName !== "---") {
      newMsgBox.innerText = formattedName;
    }
  }, 200);
})();

/* =========================================================
   PATCH: Boss Breath Scale Up v1（末尾に追加）
========================================================= */
(function BossBreathScaleUpV1(){
  if (window.__BossBreathScaleUpV1) return;
  window.__BossBreathScaleUpV1 = true;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes bossBreath {
      0%, 100% {
        transform: translate(-50%, -55%) scale(1.000);
      }
      50% {
        transform: translate(-50%, -55%) scale(1.055);
      }
    }
  `;
  document.head.appendChild(style);
})();

/* =========================================================
   PLAYER DAMAGE SHAKE + SE v1（末尾に追加）
========================================================= */
(function PlayerDamageShakeSeV1(){
  if (window.__PlayerDamageShakeSeV1) return;
  window.__PlayerDamageShakeSeV1 = true;

  const SE_DAMAGE = './assets/se/battle-damege.mp3';
  const SHAKE_MS = 280;

  function isBattleActive(){
    const s = document.getElementById('scene-battle');
    if (!s) return false;
    if (s.classList.contains('active')) return true;
    return (s.style.display !== 'none' && s.offsetParent !== null);
  }

  function oneShot(src, vol=0.85){
    try{
      const a = new Audio(src);
      a.volume = vol;
      a.play().catch(()=>{});
    }catch(e){}
  }

  function injectCss(){
    if (document.getElementById('player-dmg-shake-style')) return;
    const style = document.createElement('style');
    style.id = 'player-dmg-shake-style';
    style.textContent = `
      @keyframes playerDmgShake {
        0%   { transform: translate(0,0) rotate(0deg); }
        10%  { transform: translate(-7px, 2px) rotate(-0.3deg); }
        20%  { transform: translate(6px, -3px) rotate(0.35deg); }
        30%  { transform: translate(-5px, -2px) rotate(-0.25deg); }
        40%  { transform: translate(7px, 3px) rotate(0.3deg); }
        50%  { transform: translate(-4px, 2px) rotate(-0.2deg); }
        60%  { transform: translate(5px, -2px) rotate(0.2deg); }
        70%  { transform: translate(-3px, 1px) rotate(-0.15deg); }
        80%  { transform: translate(3px, -1px) rotate(0.15deg); }
        90%  { transform: translate(-2px, 1px) rotate(-0.1deg); }
        100% { transform: translate(0,0) rotate(0deg); }
      }

      #scene-battle.player-dmg-shake {
        animation: playerDmgShake ${SHAKE_MS}ms ease-in-out 1;
      }

      #scene-battle.player-dmg-shake * {
        backface-visibility: hidden;
      }
    `;
    document.head.appendChild(style);
  }

  function getPlayerHpPctFromDom(){
    const fill = document.getElementById('player-hp-fill');
    if (!fill) return null;
    const w = parseFloat(fill.style.width);
    return Number.isFinite(w) ? w : null;
  }

  function getPlayerHpFromState(){
    try{
      const u = window.GameState?.user;
      if (!u) return null;
      if (typeof u.playerHp === 'number') return u.playerHp;
      return null;
    }catch(e){
      return null;
    }
  }

  function shake(){
    const battle = document.getElementById('scene-battle');
    if (!battle) return;
    battle.classList.remove('player-dmg-shake');
    void battle.offsetWidth;
    battle.classList.add('player-dmg-shake');
    setTimeout(() => battle.classList.remove('player-dmg-shake'), SHAKE_MS + 30);
  }

  function bind(){
    injectCss();

    const btn = document.getElementById('btn-quiz-submit');
    if (!btn) return;

    if (btn.__playerDmgShakeSeBound) return;
    btn.__playerDmgShakeSeBound = true;

    btn.addEventListener('click', () => {
      if (!isBattleActive()) return;

      const beforePct = getPlayerHpPctFromDom();
      const beforeHp  = getPlayerHpFromState();

      let fired = false;

      const judge = () => {
        if (fired) return;
        if (!isBattleActive()) return;

        const afterPct = getPlayerHpPctFromDom();
        const afterHp  = getPlayerHpFromState();

        if (beforeHp != null && afterHp != null) {
          if (afterHp < beforeHp) {
            fired = true;
            oneShot(SE_DAMAGE, 0.90);
            shake();
          }
          return;
        }

        if (beforePct != null && afterPct != null) {
          const delta = beforePct - afterPct;
          if (delta > 0.01) {
            fired = true;
            oneShot(SE_DAMAGE, 0.90);
            shake();
          }
        }
      };

      setTimeout(judge, 0);
      setTimeout(judge, 80);
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }

})();

/* =========================================================
   DIFFICULTY SELECT OVERLAY v1（末尾に追加）
========================================================= */
(function DifficultySelectOverlayV1(){
  if (window.__DifficultySelectOverlayV1) return;
  window.__DifficultySelectOverlayV1 = true;

  const DIFF = {
    easy:   { label: 'EASY',   jp: '初級', hpMul: 1.0, expMul: 1.0 },
    normal: { label: 'NORMAL', jp: '中級', hpMul: 1.5, expMul: 1.5 },
    hard:   { label: 'HARD',   jp: '上級', hpMul: 2.0, expMul: 2.0 },
  };

  let lastBattleActive = false;

  function isBattleActive(){
    const s = document.getElementById('scene-battle');
    if (!s) return false;
    if (s.classList.contains('active')) return true;
    return (s.style.display !== 'none' && s.offsetParent !== null);
  }

  function ensureBattleMeta(){
    if (!GameState || !GameState.user) return null;
    if (!GameState.user.battle) GameState.user.battle = {};
    return GameState.user.battle;
  }

  function lockInputs(lock){
    const input = document.getElementById('quiz-answer-input');
    const btn   = document.getElementById('btn-quiz-submit');
    if (input) input.disabled = !!lock;
    if (btn)   btn.disabled = !!lock;

    const card = document.getElementById('quiz-card') || input?.closest('.battle-panel,.quiz-panel,#battle-panel,#quiz-panel');
    if (card) card.style.opacity = lock ? '0.65' : '';
  }

  function removeOverlay(){
    const ov = document.getElementById('difficulty-overlay');
    if (ov) ov.remove();
  }

  function injectCssOnce(){
    if (document.getElementById('difficulty-overlay-style')) return;
    const st = document.createElement('style');
    st.id = 'difficulty-overlay-style';
    st.textContent = `
#difficulty-overlay{
  position:fixed;
  inset:0;
  z-index:1000000;
  display:flex;
  align-items:center;
  justify-content:center;
  background:rgba(0,0,0,0.70);
  backdrop-filter: blur(10px);
}
#difficulty-overlay .panel{
  width:min(520px, 92vw);
  border-radius:18px;
  border:1px solid rgba(255,255,255,0.18);
  background:rgba(10,10,12,0.78);
  box-shadow:0 18px 70px rgba(0,0,0,0.55);
  padding:18px 18px 16px;
}
#difficulty-overlay .title{
  font-weight:900;
  letter-spacing:.14em;
  color:rgba(255,255,255,0.95);
  font-size:14px;
  margin:0 0 10px;
  text-align:center;
}
#difficulty-overlay .sub{
  color:rgba(255,255,255,0.78);
  font-size:12px;
  line-height:1.55;
  margin:0 0 14px;
  text-align:center;
}
#difficulty-overlay .row{
  display:grid;
  grid-template-columns:1fr 1fr 1fr;
  gap:10px;
}
#difficulty-overlay button{
  appearance:none;
  border:none;
  border-radius:14px;
  padding:14px 10px;
  cursor:pointer;
  color:#fff;
  font-weight:900;
  letter-spacing:.10em;
  background:rgba(255,255,255,0.10);
  border:1px solid rgba(255,255,255,0.18);
  box-shadow:0 10px 26px rgba(0,0,0,0.25);
  transition: transform 120ms ease, background 120ms ease, border-color 120ms ease;
}
#difficulty-overlay button:hover{
  transform: translateY(-1px) scale(1.01);
  background:rgba(255,255,255,0.14);
  border-color:rgba(255,255,255,0.26);
}
#difficulty-overlay .meta{
  display:block;
  margin-top:6px;
  font-size:11px;
  font-weight:700;
  letter-spacing:.06em;
  color:rgba(255,255,255,0.72);
}
#difficulty-overlay .note{
  margin-top:12px;
  font-size:11px;
  color:rgba(255,255,255,0.62);
  line-height:1.55;
  text-align:center;
}
`;
    document.head.appendChild(st);
  }

  function showOverlay(){
    injectCssOnce();

    const b = ensureBattleMeta();
    if (!b) return;

    if (b.difficultyLocked) return;
    if (document.getElementById('difficulty-overlay')) return;

    lockInputs(true);

    const ov = document.createElement('div');
    ov.id = 'difficulty-overlay';

    ov.innerHTML = `
      <div class="panel">
        <div class="title">DIFFICULTY SELECT</div>
        <div class="sub">難易度を選択してください（戦闘開始後は変更できません）</div>
        <div class="row">
          <button type="button" data-diff="easy">
            EASY <span class="meta">HP×1.0 / EXP×1.0</span>
          </button>
          <button type="button" data-diff="normal">
            NORMAL <span class="meta">HP×1.5 / EXP×1.5</span>
          </button>
          <button type="button" data-diff="hard">
            HARD <span class="meta">HP×2.0 / EXP×2.0</span>
          </button>
        </div>
        <div class="note">※途中リタイア時はEXPなし（後で実装）</div>
      </div>
    `;

    ov.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button[data-diff]');
      if (!btn) return;

      const key = btn.getAttribute('data-diff');
      const d = DIFF[key] || DIFF.easy;

      b.difficulty = key;
      b.difficultyLabel = d.jp;
      b.hpMul = d.hpMul;
      b.expMul = d.expMul;
      b.difficultyLocked = true;

      removeOverlay();
      lockInputs(false);

      try {
        BattleEngine.loadEnemy?.();
        BattleEngine.updateHP?.();
      } catch (err) {
        console.warn('Difficulty reload failed', err);
      }
    });

    document.body.appendChild(ov);
  }

  function onExitBattle(){
    const b = ensureBattleMeta();
    if (b) {
      b.difficultyLocked = false;
    }
    removeOverlay();
    lockInputs(false);
  }

  setInterval(() => {
    const now = isBattleActive();
    if (now && !lastBattleActive) {
      setTimeout(showOverlay, 0);
      setTimeout(showOverlay, 80);
    }
    if (!now && lastBattleActive) {
      onExitBattle();
    }
    lastBattleActive = now;
  }, 150);
})();

/* =========================================================
   PATCH: Difficulty Overlay Label JP v1（main.js 末尾に追加）
========================================================= */
(function DifficultyOverlayLabelJP_V1(){
  if (window.__DifficultyOverlayLabelJP_V1) return;
  window.__DifficultyOverlayLabelJP_V1 = true;

  const MAP = {
    easy:   '初級',
    normal: '中級',
    hard:   '上級',
  };

  function apply(){
    const ov = document.getElementById('difficulty-overlay');
    if (!ov) return;

    ov.querySelectorAll('button[data-diff]').forEach(btn => {
      const key = btn.getAttribute('data-diff');
      const jp = MAP[key];
      if (!jp) return;

      const meta = btn.querySelector('.meta');
      const metaHTML = meta ? meta.outerHTML : '';

      if (btn.textContent.includes(jp)) return;

      btn.innerHTML = `${jp} ${metaHTML}`;
    });

    const title = ov.querySelector('.title');
    if (title) title.textContent = '難易度選択';

    const sub = ov.querySelector('.sub');
    if (sub) sub.textContent = '難易度を選択してください（戦闘開始後は変更できません）';
  }

  setInterval(apply, 120);
})();

/* =========================================================
   PATCH: Difficulty Overlay Font Boost v1（末尾に追加）
========================================================= */
(function DifficultyOverlayFontBoostV1(){
  if (window.__DifficultyOverlayFontBoostV1) return;
  window.__DifficultyOverlayFontBoostV1 = true;

  function inject(){
    if (document.getElementById('difficulty-overlay-fontboost-style')) return;
    const st = document.createElement('style');
    st.id = 'difficulty-overlay-fontboost-style';
    st.textContent = `
#difficulty-overlay .panel{
  width: min(720px, 94vw) !important;
  padding: 22px 22px 18px !important;
}

#difficulty-overlay .title{
  font-size: clamp(22px, 2.6vw, 30px) !important;
  letter-spacing: .18em !important;
  margin-bottom: 12px !important;
}

#difficulty-overlay .sub{
  font-size: clamp(12px, 1.6vw, 14px) !important;
  margin-bottom: 16px !important;
}

#difficulty-overlay .row{
  gap: 12px !important;
}

#difficulty-overlay button{
  padding: 18px 12px !important;
  font-size: clamp(18px, 2.2vw, 22px) !important;
  line-height: 1.15 !important;
}

#difficulty-overlay .meta{
  font-size: clamp(12px, 1.6vw, 14px) !important;
  margin-top: 8px !important;
}

@media (max-width: 640px){
  #difficulty-overlay .row{
    grid-template-columns: 1fr !important;
  }
}
`;
    document.head.appendChild(st);
  }

  setInterval(inject, 400);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject, { once: true });
  } else {
    inject();
  }
})();

/* =========================================================
   PATCH: Difficulty Select SE v1（末尾に追加）
========================================================= */
(function DifficultySelectSE_V1(){
  if (window.__DifficultySelectSE_V1) return;
  window.__DifficultySelectSE_V1 = true;

  const SE_LEVEL = './assets/se/battle_level.mp3';

  function oneShot(){
    try{
      const a = new Audio(SE_LEVEL);
      a.volume = 0.85;
      a.play().catch(()=>{});
    }catch(e){}
  }

  function bind(){
    const ov = document.getElementById('difficulty-overlay');
    if (!ov || ov.__levelSeBound) return;
    ov.__levelSeBound = true;

    ov.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button[data-diff]');
      if (!btn) return;
      oneShot();
    }, true);
  }

  setInterval(bind, 120);

})();

/* =========================================================
   PATCH: Difficulty Decide Fade + BATTLE START v6（末尾に追加）
========================================================= */
(function DifficultyDecideFadeBattleStartV6(){
  if (window.__DifficultyDecideFadeBattleStartV6) return;
  window.__DifficultyDecideFadeBattleStartV6 = true;

  const TOTAL_MS    = 1500;
  const FADE_IN_MS  = 450;
  const HOLD_MS     = 700;
  const FADE_OUT_MS = 350;

  const TEXT_DELAY  = 220;
  const TEXT_MS     = 1500;

  function injectCssOnce(){
    if (document.getElementById('difficulty-decide-fade-style-v6')) return;
    const st = document.createElement('style');
    st.id = 'difficulty-decide-fade-style-v6';
    st.textContent = `
#difficulty-decide-fade{
  position:fixed;
  inset:0;
  z-index:1000001;
  opacity:0;
  background: rgba(0,0,0,0.94);
  pointer-events:none;
  transition: opacity ${FADE_IN_MS}ms ease;
}

@keyframes difficultyDecideZoomV6 {
  0%   { transform: scale(1.000); }
  55%  { transform: scale(1.020); }
  100% { transform: scale(1.000); }
}
body.difficulty-decide-zoom-v6{
  animation: difficultyDecideZoomV6 ${TOTAL_MS}ms ease-in-out 1;
}

#battle-start-text{
  position:fixed;
  left:50%;
  top:50%;
  transform:translate(-50%,-50%) scale(0.96);
  z-index:1000002;
  pointer-events:none;
  opacity:0;
  font-weight:900;
  letter-spacing:0.22em;
  font-size:clamp(28px, 6vw, 54px);
  color:#fff;
  text-shadow:
    0 0 18px rgba(255,220,120,0.55),
    0 16px 54px rgba(0,0,0,0.88);
  transition: opacity 220ms ease, transform 260ms ease;
}
#battle-start-text.show{
  opacity:1;
  transform:translate(-50%,-50%) scale(1.05);
}
`;
    document.head.appendChild(st);
  }

  function ensureFade(){
    let el = document.getElementById('difficulty-decide-fade');
    if (!el){
      el = document.createElement('div');
      el.id = 'difficulty-decide-fade';
      document.body.appendChild(el);
    }
    return el;
  }

  function ensureText(){
    let el = document.getElementById('battle-start-text');
    if (!el){
      el = document.createElement('div');
      el.id = 'battle-start-text';
      el.textContent = 'BATTLE START';
      document.body.appendChild(el);
    }
    return el;
  }

  function lockBattleInputs(lock){
    const input = document.getElementById('quiz-answer-input');
    const btn   = document.getElementById('btn-quiz-submit');
    if (input) input.disabled = !!lock;
    if (btn)   btn.disabled = !!lock;
  }

  function cleanup(){
    lockBattleInputs(false);
    setTimeout(() => lockBattleInputs(false), 80);
    setTimeout(() => lockBattleInputs(false), 240);

    const fade = document.getElementById('difficulty-decide-fade');
    if (fade) fade.remove();

    const text = document.getElementById('battle-start-text');
    if (text) text.remove();

    document.body.classList.remove('difficulty-decide-zoom-v6');
  }

  function play(){
    injectCssOnce();

    if (play.__cool && Date.now() - play.__cool < (TOTAL_MS + 700)) return;
    play.__cool = Date.now();

    const fade = ensureFade();
    const text = ensureText();

    fade.style.opacity = '0';
    fade.style.pointerEvents = 'none';
    text.classList.remove('show');

    lockBattleInputs(true);

    requestAnimationFrame(() => {
      fade.style.transition = `opacity ${FADE_IN_MS}ms ease`;
      fade.style.opacity = '1';

      document.body.classList.remove('difficulty-decide-zoom-v6');
      void document.body.offsetWidth;
      document.body.classList.add('difficulty-decide-zoom-v6');
    });

    setTimeout(() => text.classList.add('show'), TEXT_DELAY);
    setTimeout(() => text.classList.remove('show'), TEXT_DELAY + TEXT_MS);

    setTimeout(() => {
      fade.style.transition = `opacity ${FADE_OUT_MS}ms ease`;
      fade.style.opacity = '0';
    }, FADE_IN_MS + HOLD_MS);

    setTimeout(cleanup, Math.max(TOTAL_MS, TEXT_DELAY + TEXT_MS) + 60);
    setTimeout(cleanup, 2600);
  }

  function bind(){
    const ov = document.getElementById('difficulty-overlay');
    if (!ov || ov.__fadeBattleV6Bound) return;
    ov.__fadeBattleV6Bound = true;

    ov.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button[data-diff]');
      if (!btn) return;
      play();
    }, true);
  }

  setInterval(bind, 120);
})();
/* =========================================================
   GAME CONFIRM FONT BOOST v1（下部追加専用）
   - 文字サイズだけ拡大
   - 既存ロジック一切不変更
========================================================= */
(function GameConfirmFontBoostV1(){
  if (window.__GameConfirmFontBoostV1) return;
  window.__GameConfirmFontBoostV1 = true;

  function inject(){
    if (document.getElementById('game-confirm-fontboost-style')) return;

    const style = document.createElement('style');
    style.id = 'game-confirm-fontboost-style';
    style.textContent = `
/* タイトル（DATA / SYSTEM など） */
#game-confirm-overlay .title{
  font-size: clamp(18px, 2.2vw, 22px) !important;
  letter-spacing: .18em !important;
  margin-bottom: 14px !important;
}

/* メッセージ本文 */
#game-confirm-overlay .msg{
  font-size: clamp(14px, 1.8vw, 18px) !important;
  line-height: 1.75 !important;
}

/* ボタン文字 */
#game-confirm-overlay button{
  font-size: clamp(14px, 1.8vw, 18px) !important;
  padding: 12px 18px !important;
}

/* ボタン間隔を少し広げる */
#game-confirm-overlay .row{
  gap: 14px !important;
}
`;
    document.head.appendChild(style);
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', inject, { once: true });
  } else {
    inject();
  }
})();
/* =========================================================
   PATCH: CLEAR ALERT → IN-GAME CINEMATIC v1（末尾に追加）
   - battleEngine.js にある alert('愛知県クリア！') を潰す
   - ゲーム内クリア演出（暗転 + テキスト + 金色グロー）に置換
   - 既存の勝利SE（./assets/se/bossbattle.end.se.mp3）を使用
   - 他の alert は今まで通り
========================================================= */
(function ClearAlertToCinematicV1(){
  if (window.__ClearAlertToCinematicV1) return;
  window.__ClearAlertToCinematicV1 = true;

  const SE_WIN = './assets/se/bossbattle.end.se.mp3';

  // 既にどこかで上書きされた alert を“元”として保持（今のmain.js内のalertラップも含む）
  const _prevAlert = window.alert.bind(window);

  function oneShot(src, vol = 0.95){
    try{
      const a = new Audio(src);
      a.volume = vol;
      a.play().catch(()=>{});
    }catch(e){}
  }

  function fadeOutBgm(ms = 750){
    const bgmEl = document.getElementById('bgm');
    if (!bgmEl) return Promise.resolve();
    const start = (typeof bgmEl.volume === 'number') ? bgmEl.volume : 0.4;
    const t0 = performance.now();
    return new Promise((resolve)=>{
      function tick(t){
        const p = Math.min(1, (t - t0) / ms);
        bgmEl.volume = Math.max(0, start * (1 - p));
        if (p >= 1){
          try{ bgmEl.pause(); }catch(e){}
          bgmEl.volume = start; // 復元（次BGM切替時に自然）
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  function injectCssOnce(){
    if (document.getElementById('clear-cine-style')) return;
    const st = document.createElement('style');
    st.id = 'clear-cine-style';
    st.textContent = `
#clear-cine-overlay{
  position:fixed; inset:0;
  z-index:2000000;
  display:flex;
  align-items:center;
  justify-content:center;
  background:rgba(0,0,0,0.92);
  opacity:0;
  pointer-events:none; /* ←操作不能バグ防止 */
  transition:opacity 260ms ease;
}
#clear-cine-overlay.show{ opacity:1; }

#clear-cine-panel{
  width:min(860px, 92vw);
  padding:26px 24px 24px;
  border-radius:22px;
  border:1px solid rgba(255,220,140,0.22);
  background:rgba(10,10,12,0.42);
  backdrop-filter: blur(10px);
  box-shadow: 0 22px 90px rgba(0,0,0,0.65);
  text-align:center;
}

#clear-cine-top{
  font-weight:900;
  letter-spacing:.22em;
  font-size:clamp(18px, 2.2vw, 24px);
  color:rgba(255,240,200,0.92);
  text-shadow:0 0 18px rgba(255,220,140,0.28);
  margin-bottom:10px;
}

#clear-cine-main{
  font-weight:1000;
  letter-spacing:.12em;
  font-size:clamp(34px, 5.6vw, 64px);
  color:#fff;
  text-shadow:
    0 0 22px rgba(255,220,140,0.55),
    0 18px 70px rgba(0,0,0,0.85);
  margin:0;
}

#clear-cine-sub{
  margin-top:12px;
  font-weight:800;
  letter-spacing:.18em;
  font-size:clamp(14px, 2.0vw, 18px);
  color:rgba(255,255,255,0.80);
}

@keyframes clearGlowPulse{
  0%,100%{ filter: drop-shadow(0 0 0 rgba(255,200,110,0.0)); }
  50%{ filter: drop-shadow(0 0 22px rgba(255,200,110,0.38)); }
}
#clear-cine-panel{
  animation: clearGlowPulse 1.6s ease-in-out infinite;
}
`;
    document.head.appendChild(st);
  }

  function removeOverlay(){
    const el = document.getElementById('clear-cine-overlay');
    if (el) el.remove();
  }

  function showClearCinematic(prefName = '愛知県'){
    injectCssOnce();

    // 連打防止（battleEngine側にalertが複数箇所あっても演出は1回）
    if (showClearCinematic.__cool && Date.now() - showClearCinematic.__cool < 3000) return;
    showClearCinematic.__cool = Date.now();

    removeOverlay();

    const ov = document.createElement('div');
    ov.id = 'clear-cine-overlay';
    ov.innerHTML = `
      <div id="clear-cine-panel">
        <div id="clear-cine-top">AREA LIBERATED</div>
        <div id="clear-cine-main">${prefName} 解放</div>
        <div id="clear-cine-sub">VICTORY</div>
      </div>
    `;
    document.body.appendChild(ov);

    // 表示
    requestAnimationFrame(()=> ov.classList.add('show'));

    // BGMフェード→勝利SE（すでにあるSE）
    fadeOutBgm(750).then(()=> oneShot(SE_WIN, 0.95));

    // 退出（自動）
    setTimeout(()=> ov.classList.remove('show'), 1550);
    setTimeout(()=> removeOverlay(), 2100);

    // 保険
    setTimeout(()=> removeOverlay(), 3200);
  }

  // alertフック：ここが本体
  window.alert = function(msg){
    try{
      const s = String(msg ?? '');
      if (s.includes('愛知県クリア')){
        // ここでブラウザalertを出さず、ゲーム内演出に差し替え
        showClearCinematic('愛知県');
        return; // ←重要：白いalertを出さない
      }
    }catch(e){}
    // それ以外は従来通り
    return _prevAlert.apply(window, arguments);
  };
})();
/* =========================================================
   PATCH: CLEAR CINEMATIC STAMP v2（末尾に追加）
   - 「愛知県クリア！」alertを、3秒表示の解放スタンプ演出に差し替え
   - スタンプは「ドン！」後、2秒しっかり大きいままキープ
   - 既存の勝利SE（./assets/se/bossbattle.end.se.mp3）を使用
   - 他の alert は今まで通り
========================================================= */
(function ClearCinematicStampV2(){
  if (window.__ClearCinematicStampV2) return;
  window.__ClearCinematicStampV2 = true;

  const SE_WIN = './assets/se/bossbattle.end.se.mp3';

  // すでにどこかで上書きされたalert（過去パッチ含む）を保持
  const _prevAlert = window.alert.bind(window);

  // ===== 調整ここだけ =====
  const SHOW_MS = 3000;          // 「愛知県 解放 / VICTORY」表示時間
  const SEAL_HOLD_MS = 2000;     // スタンプを大きいまま見せる時間
  const FADE_IN_MS = 180;
  const FADE_OUT_MS = 260;
  const OUT_DELAY_MS = 220;      // 消える前の余韻
  // ======================

  function oneShot(src, vol = 0.95){
    try{
      const a = new Audio(src);
      a.volume = vol;
      a.play().catch(()=>{});
    }catch(e){}
  }

  function fadeOutBgm(ms = 750){
    const bgmEl = document.getElementById('bgm');
    if (!bgmEl) return Promise.resolve();
    const start = (typeof bgmEl.volume === 'number') ? bgmEl.volume : 0.4;
    const t0 = performance.now();
    return new Promise((resolve)=>{
      function tick(t){
        const p = Math.min(1, (t - t0) / ms);
        bgmEl.volume = Math.max(0, start * (1 - p));
        if (p >= 1){
          try{ bgmEl.pause(); }catch(e){}
          bgmEl.volume = start;
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  function injectCssOnce(){
    if (document.getElementById('clear-stamp-style-v2')) return;
    const st = document.createElement('style');
    st.id = 'clear-stamp-style-v2';
    st.textContent = `
#clear-stamp-ov{
  position:fixed; inset:0;
  z-index:2000000;
  display:flex;
  align-items:center;
  justify-content:center;
  background:rgba(0,0,0,0.92);
  opacity:0;
  pointer-events:none;
  transition: opacity ${FADE_IN_MS}ms ease;
}
#clear-stamp-ov.show{ opacity:1; }

#clear-stamp-card{
  position:relative;
  width:min(860px, 92vw);
  padding:30px 24px 24px;
  border-radius:22px;
  border:1px solid rgba(255,220,140,0.22);
  background:rgba(10,10,12,0.40);
  backdrop-filter: blur(10px);
  box-shadow: 0 22px 90px rgba(0,0,0,0.65);
  text-align:center;
  overflow:hidden;
}

#clear-stamp-top{
  font-weight:900;
  letter-spacing:.22em;
  font-size:clamp(16px, 2.0vw, 22px);
  color:rgba(255,240,200,0.92);
  text-shadow:0 0 18px rgba(255,220,140,0.28);
  margin-bottom:12px;
}

#clear-stamp-main{
  font-weight:1000;
  letter-spacing:.12em;
  font-size:clamp(36px, 5.8vw, 68px);
  color:#fff;
  text-shadow:
    0 0 22px rgba(255,220,140,0.55),
    0 18px 70px rgba(0,0,0,0.85);
  margin:0;
}

#clear-stamp-sub{
  margin-top:14px;
  font-weight:800;
  letter-spacing:.18em;
  font-size:clamp(14px, 2.0vw, 18px);
  color:rgba(255,255,255,0.80);
}

/* === 金色スタンプ（ドン！→2秒キープ→消える直前に少し引く） === */
#clear-stamp-seal{
  position:absolute;
  right:22px;
  top:16px;
  width:190px;
  height:190px;
  border-radius:999px;
  border:3px solid rgba(255,210,120,0.70);
  box-shadow:
    0 0 0 6px rgba(255,210,120,0.12),
    0 0 48px rgba(255,190,90,0.24);
  background:
    radial-gradient(circle at 35% 30%, rgba(255,240,200,0.30), rgba(255,180,70,0.06) 55%, rgba(0,0,0,0) 56%),
    radial-gradient(circle at 65% 70%, rgba(255,230,170,0.22), rgba(255,160,60,0.05) 55%, rgba(0,0,0,0) 56%);

  transform: rotate(-18deg) scale(0.18);
  opacity:0;
}

/* 文字 */
#clear-stamp-seal::before{
  content:"解放";
  position:absolute;
  inset:0;
  display:flex;
  align-items:center;
  justify-content:center;
  font-weight:1000;
  letter-spacing:.26em;
  font-size:58px;
  color:rgba(255,220,140,0.92);
  text-shadow: 0 0 18px rgba(255,210,120,0.28);
}
#clear-stamp-seal::after{
  content:"LIBERATED";
  position:absolute;
  left:50%;
  bottom:30px;
  transform:translateX(-50%);
  font-weight:900;
  letter-spacing:.22em;
  font-size:12px;
  color:rgba(255,240,200,0.78);
  opacity:0.9;
}

/* ドン！→キープ→終盤で少し引く（＝見える時間が長い） */
@keyframes stampHoldV2 {
  0%   { transform: rotate(-18deg) scale(0.12); opacity:0; filter: blur(2px); }
  18%  { transform: rotate(-18deg) scale(1.18); opacity:1; filter: blur(0px); }
  26%  { transform: rotate(-18deg) scale(1.00); }
  86%  { transform: rotate(-18deg) scale(1.00); opacity:1; }
  100% { transform: rotate(-18deg) scale(0.92); opacity:1; }
}
#clear-stamp-ov.show #clear-stamp-seal{
  opacity:1;
  animation: stampHoldV2 ${SEAL_HOLD_MS}ms cubic-bezier(.18,.9,.18,1.0) 1 forwards;
}

/* 金粉スイープ（少しゆっくり） */
@keyframes sweepV2 {
  0%{ transform: translateX(-120%) skewX(-18deg); opacity:0; }
  18%{ opacity:0.55; }
  60%{ opacity:0.14; }
  100%{ transform: translateX(120%) skewX(-18deg); opacity:0; }
}
#clear-stamp-sweep{
  position:absolute;
  inset:-40px -80px;
  background: linear-gradient(90deg,
    rgba(255,255,255,0) 0%,
    rgba(255,230,170,0.18) 45%,
    rgba(255,255,255,0) 60%);
  transform: translateX(-120%) skewX(-18deg);
  pointer-events:none;
}
#clear-stamp-ov.show #clear-stamp-sweep{
  animation: sweepV2 1200ms ease 1;
}
`;
    document.head.appendChild(st);
  }

  function removeOverlay(){
    const el = document.getElementById('clear-stamp-ov');
    if (el) el.remove();
  }

  function showStamp(prefName){
    injectCssOnce();

    if (showStamp.__cool && Date.now() - showStamp.__cool < 4200) return;
    showStamp.__cool = Date.now();

    removeOverlay();

    const ov = document.createElement('div');
    ov.id = 'clear-stamp-ov';
    ov.innerHTML = `
      <div id="clear-stamp-card">
        <div id="clear-stamp-sweep"></div>
        <div id="clear-stamp-seal"></div>
        <div id="clear-stamp-top">AREA LIBERATED</div>
        <div id="clear-stamp-main">${prefName} 解放</div>
        <div id="clear-stamp-sub">VICTORY</div>
      </div>
    `;
    document.body.appendChild(ov);

    requestAnimationFrame(()=> ov.classList.add('show'));

    fadeOutBgm(750).then(()=> oneShot(SE_WIN, 0.95));

    // 3秒しっかり見せる → フェードアウト
    setTimeout(()=> ov.classList.remove('show'), SHOW_MS + OUT_DELAY_MS);
    setTimeout(()=> removeOverlay(), SHOW_MS + OUT_DELAY_MS + FADE_OUT_MS + 120);

    // 保険
    setTimeout(()=> removeOverlay(), 5200);
  }

  window.alert = function(msg){
    try{
      const s = String(msg ?? '');
      if (s.includes('愛知県クリア')){
        showStamp('愛知県');
        return;
      }
    }catch(e){}
    return _prevAlert.apply(window, arguments);
  };
})();
/* =========================================================
   UX PATCH: バトルは「答え入力→EnterでATTACK」固定
   - バトル画面表示時/問題更新時に入力へフォーカス
   - EnterキーでATTACKボタンをクリック
========================================================= */
(function BattleInputFocusAndEnterAttackV1(){
  if (window.__BattleInputFocusAndEnterAttackV1) return;
  window.__BattleInputFocusAndEnterAttackV1 = true;

  const INPUT_IDS = ['quiz-answer-input', 'quizAnswerInput', 'battle-answer-input'];
  const BTN_IDS   = ['btn-quiz-submit', 'btnQuizSubmit', 'battle-attack-btn', 'btn-attack', 'btnAttack'];

  function getFirstByIds(ids){
    for (const id of ids){
      const el = document.getElementById(id);
      if (el) return el;
    }
    return null;
  }

  function focusAnswer(){
    const input = getFirstByIds(INPUT_IDS);
    if (!input) return;
    // モバイルでも変なズームが起きにくいように、軽く遅延してフォーカス
    setTimeout(() => {
      input.focus({ preventScroll: true });
      // 既に値が入ってる時は末尾へ
      try {
        const v = input.value ?? '';
        input.setSelectionRange(v.length, v.length);
      } catch(e) {}
    }, 0);
  }

  function clickAttack(){
    const btn = getFirstByIds(BTN_IDS) || document.querySelector('#btn-quiz-submit');
    if (btn) btn.click();
  }

  // 1) Enterキーで攻撃（バトル画面の入力欄にいる時だけ）
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;

    const input = getFirstByIds(INPUT_IDS);
    if (!input) return;

    // 入力欄が存在し、かつ今フォーカス中ならEnterでATTACK
    if (document.activeElement === input) {
      e.preventDefault();
      clickAttack();
    }
  });

  // 2) バトル中は常に入力にフォーカス（クリックで外れても戻す）
  document.addEventListener('click', () => {
    // バトル画面に入力欄がある時だけ
    if (getFirstByIds(INPUT_IDS)) focusAnswer();
  }, true);

  // 3) BattleEngine.nextQuestion() 後に必ずフォーカス
  function hook(){
    if (!window.BattleEngine) return false;

    if (BattleEngine.nextQuestion && !BattleEngine.__patchedFocusAfterNextQuestion){
      const _nextQuestion = BattleEngine.nextQuestion.bind(BattleEngine);
      BattleEngine.nextQuestion = function(){
        _nextQuestion();
        focusAnswer();
      };
      BattleEngine.__patchedFocusAfterNextQuestion = true;
    }

    // loadEnemy後もフォーカス
    if (BattleEngine.loadEnemy && !BattleEngine.__patchedFocusAfterLoadEnemy){
      const _loadEnemy = BattleEngine.loadEnemy.bind(BattleEngine);
      BattleEngine.loadEnemy = function(){
        _loadEnemy();
        focusAnswer();
      };
      BattleEngine.__patchedFocusAfterLoadEnemy = true;
    }

    // 初回も
    focusAnswer();
    return true;
  }

  const t = setInterval(() => {
    if (hook()) clearInterval(t);
  }, 100);
})();
