// ==== Storage Key ====
const STORAGE_KEY = "arithwar_unlocked_prefs_v1";

// ==== 47都道府県 ====
const TOTAL_PREFS = 47;

// ==== SVG path ====
// sandbox-map から見るので 1つ上に戻って game/map を参照
const SVG_URL = "../game/map/japan.svg";

// ==== 都道府県名（01〜47の順） ====
// ※「県コードではなく都道府県名で扱いたい」要求に合わせ、ここで名前を正本にします
const PREF_NAMES = [
  "北海道",
  "青森県","岩手県","宮城県","秋田県","山形県","福島県",
  "茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県",
  "新潟県","富山県","石川県","福井県","山梨県","長野県",
  "岐阜県","静岡県","愛知県","三重県",
  "滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県",
  "鳥取県","島根県","岡山県","広島県","山口県",
  "徳島県","香川県","愛媛県","高知県",
  "福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県",
  "沖縄県"
];

let unlocked = new Set();
let selectedCode = null;

// 画面要素（sandbox-map/index.html にあるもの）
const mount = document.getElementById("mapMount");
const rateValue = document.getElementById("rateValue");
const saveBtn = document.getElementById("saveBtn");

// HUD/Panel（戦闘画面に切り替える時に非表示にする）
const hudEl = document.querySelector("header.hud");
const panelEl = document.querySelector("section.panel");

// 戦闘画面用（JSで生成する）
let battleOverlay = null;

boot();

async function boot() {
  // 1) SVGを読み込んでmount
  const svgText = await fetchText(SVG_URL);
  mount.innerHTML = svgText;

  // 2) SVGルート取得＆フィット設定
  const svgRoot = mount.querySelector("svg");
  if (!svgRoot) {
    console.error("SVGが見つかりません。japan.svgの中身を確認してください。");
    return;
  }

  // 枠内フィット（縦横比維持）
  svgRoot.setAttribute("preserveAspectRatio", "xMidYMid meet");
  svgRoot.removeAttribute("width");
  svgRoot.removeAttribute("height");

  // 3) state load
  unlocked = loadUnlocked();

  // 4) prefecture要素を取得
  const prefs = getPrefElements(svgRoot);
  if (prefs.length === 0) {
    console.error("都道府県要素が見つかりません。class='prefecture' と data-code を確認。");
    return;
  }

  // 5) 既存解放状態を反映
  applyUnlocked(prefs);
  updateRate();

  // 6) イベント
  prefs.forEach(el => {
    el.style.cursor = "pointer";
    el.addEventListener("click", (ev) => onPrefClick(ev, el, prefs));
  });

  saveBtn.addEventListener("click", () => {
    saveUnlocked();
    flashSaved();
  });
}

function getPrefElements(svgRoot) {
  const a = Array.from(svgRoot.querySelectorAll(".prefecture[data-code]"));
  const b = Array.from(svgRoot.querySelectorAll("[data-code]"))
    .filter(el => el.closest(".prefecture") == null);

  const merged = (a.length ? a : b);

  return merged.filter(el => {
    const code = Number(el.dataset.code);
    return Number.isFinite(code) && code >= 1 && code <= 47;
  });
}

/**
 * クリック時の動作ルール（迷子防止のため明記）
 * - 通常クリック：戦闘画面へ（都道府県名を渡す）
 * - Ctrlキーを押しながらクリック：解放/未解放の切替（従来機能を残す）
 */
function onPrefClick(ev, el, allPrefs) {
  const code = normalizeCode(el.dataset.code);

  // 選択表示（従来の見た目は維持）
  if (selectedCode && selectedCode !== code) {
    const prev = allPrefs.find(x => normalizeCode(x.dataset.code) === selectedCode);
    if (prev) prev.classList.remove("is-selected");
  }
  selectedCode = code;
  el.classList.add("is-selected");

  // Ctrl+クリック：解放切替（従来機能）
  if (ev && ev.ctrlKey) {
    if (unlocked.has(code)) unlocked.delete(code);
    else unlocked.add(code);

    el.classList.toggle("is-unlocked", unlocked.has(code));
    updateRate();
    return;
  }

  // 通常クリック：戦闘画面へ
  const prefName = codeToPrefName(code);
  showBattleScreen(prefName, code);
}

function applyUnlocked(prefs) {
  prefs.forEach(el => {
    const code = normalizeCode(el.dataset.code);
    el.classList.toggle("is-unlocked", unlocked.has(code));
  });
}

function updateRate() {
  const pct = Math.floor((unlocked.size / TOTAL_PREFS) * 100);
  rateValue.textContent = String(pct);
}

function saveUnlocked() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...unlocked]));
}

function loadUnlocked() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.map(normalizeCode));
  } catch {
    return new Set();
  }
}

function normalizeCode(codeLike) {
  const n = Number(codeLike);
  if (!Number.isFinite(n)) return String(codeLike || "");
  return String(n).padStart(2, "0");
}

function codeToPrefName(code2) {
  // code2: "01"〜"47"
  const n = Number(code2);
  if (!Number.isFinite(n) || n < 1 || n > 47) return "不明";
  return PREF_NAMES[n - 1];
}

async function fetchText(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`SVG fetch failed: ${res.status}`);
  return await res.text();
}

function flashSaved() {
  const original = saveBtn.textContent;
  saveBtn.textContent = "保存しました";
  saveBtn.disabled = true;
  setTimeout(() => {
    saveBtn.textContent = original;
    saveBtn.disabled = false;
  }, 900);
}

/* =========================
   戦闘画面（sandbox内の疑似）
   ========================= */

function showBattleScreen(prefName, code2) {
  // HUDとパネルを隠す（index.htmlは触らず、JSで切替）
  if (hudEl) hudEl.style.display = "none";
  if (panelEl) panelEl.style.display = "none";

  // 既に作ってあれば再利用
  if (!battleOverlay) {
    battleOverlay = document.createElement("div");
    battleOverlay.id = "battleOverlay";
    battleOverlay.style.position = "fixed";
    battleOverlay.style.inset = "0";
    battleOverlay.style.zIndex = "9999";
    battleOverlay.style.background = "rgba(0,0,0,0.92)";
    battleOverlay.style.color = "#fff";
    battleOverlay.style.padding = "16px";
    battleOverlay.style.fontFamily = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";

    battleOverlay.innerHTML = `
      <div style="max-width: 1000px; margin: 0 auto;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px;">
          <div>
            <div style="opacity:0.75; font-size:12px;">BATTLE (sandbox)</div>
            <div id="battleTitle" style="font-size:24px; font-weight:700; margin-top:6px;">---</div>
          </div>
          <button id="battleBackBtn"
            style="padding:10px 14px; border-radius:10px; border:1px solid #777; background:#111; color:#fff; cursor:pointer;">
            マップへ戻る
          </button>
        </div>

        <div style="margin-top:14px; border:1px solid #444; border-radius:12px; padding:14px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px;">
            <div style="font-size:18px;">
              📍 <span id="battlePrefName">---</span>
            </div>
            <div style="opacity:0.7; font-size:12px;">
              （県コード: <span id="battlePrefCode">--</span>）
            </div>
          </div>

          <div style="margin-top:12px; opacity:0.85;">
            ここから先で「敵・問題・HP」などを入れていきます。<br>
            いまは「県を選んだら戦闘画面に切り替わる」動作確認用です。
          </div>

          <div style="margin-top:14px; border-top:1px solid #333; padding-top:12px; display:flex; gap:12px; flex-wrap:wrap;">
            <div style="padding:10px 12px; border:1px solid #333; border-radius:10px; min-width:220px;">
              敵：<b>仮モンスター</b>
            </div>
            <div style="padding:10px 12px; border:1px solid #333; border-radius:10px; min-width:220px;">
              問題：<b>仮（足し算など）</b>
            </div>
            <div style="padding:10px 12px; border:1px solid #333; border-radius:10px; min-width:220px;">
              状態：<b>準備中</b>
            </div>
          </div>

          <div style="margin-top:14px; opacity:0.55; font-size:12px;">
            ※解放切替を使いたい場合：マップで「Ctrlを押しながら県をクリック」
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(battleOverlay);

    const backBtn = battleOverlay.querySelector("#battleBackBtn");
    backBtn.addEventListener("click", () => {
      hideBattleScreen();
    });
  }

  // 表示内容を更新
  battleOverlay.querySelector("#battleTitle").textContent = "戦闘開始";
  battleOverlay.querySelector("#battlePrefName").textContent = prefName;
  battleOverlay.querySelector("#battlePrefCode").textContent = code2;

  battleOverlay.style.display = "block";
}

function hideBattleScreen() {
  if (battleOverlay) battleOverlay.style.display = "none";
  if (hudEl) hudEl.style.display = "";
  if (panelEl) panelEl.style.display = "";
}
