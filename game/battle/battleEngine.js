import { QuestionGenerator } from '../quiz/questionGenerators.js';
import { GameState } from '../gameState.js';
import { SceneManager } from '../../engine/sceneManager.js';

/**
 * 愛知県：雑魚3 → 中ボス → 大ボス
 * ・画像は transform ではなく width でサイズ差を確実に出す（CSS干渉に強い）
 * ・敵名/問題表示は「ID違い」に備えて複数候補へ同時反映
 * ・HPバーは割合で表示（%計算）
 */
const ENEMY_SEQUENCE = [
  { type: 'mob',     img: 'mob_1.png',   hp: 40,  width: 280, label: '雑魚魔物' },
  { type: 'mob',     img: 'mob_2.png',   hp: 40,  width: 280, label: '雑魚魔物' },
  { type: 'mob',     img: 'mob_3.png',   hp: 40,  width: 280, label: '雑魚魔物' },
  { type: 'midboss', img: 'midboss.png', hp: 90,  width: 460, label: '中ボス'   },
  { type: 'boss',    img: 'boss.png',    hp: 140, width: 560, label: 'エリアボス' }
];

// いまの画面で実際に使われていそうな候補IDを広めに拾う（見つかった要素すべてに反映）
function setTextByIds(ids, text) {
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerText = text;
  });
}
function getFirstByIds(ids) {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) return el;
  }
  return null;
}

export const BattleEngine = {
  index: 0,

  // HP（現在/最大）
  eHP: 100,
  eMaxHP: 100,
  pHP: 100,
  pMaxHP: 100,

  target: null,
  current: null,

  init(pref) {
    this.target = pref;
    this.index = 0;

    this.pMaxHP = 100;
    this.pHP = this.pMaxHP;

    // 初期表示
    this.loadEnemy();
    this.updateHP();
  },

  loadEnemy() {
    const enemy = ENEMY_SEQUENCE[this.index];
    if (!enemy) return;

    this.eMaxHP = enemy.hp;
    this.eHP = this.eMaxHP;

    // 県名/敵名表示（ID違いに備えて全部更新）
    // ここは「左の敵名」っぽいのと、「上の battle-enemy-name」両方を狙う
    setTextByIds(
      ['battle-enemy-name', 'enemy-name', 'enemy-name-left', 'enemy-title', 'battleEnemyName'],
      enemy.label
    );

    // 画像表示
    const img =
      document.getElementById('enemy-image') ||
      document.getElementById('enemyImage') ||
      document.querySelector('#enemy-image img') ||
      document.querySelector('.enemy-image img') ||
      document.querySelector('.enemy-area img');

    if (img) {
      // src
      img.src = `assets/enemies/aichi/${enemy.img}`;

      // サイズ差を「確実に出す」ため width を直指定（transform依存をやめる）
      img.style.width = `${enemy.width}px`;
      img.style.height = 'auto';
      img.style.maxWidth = 'none';
      img.style.maxHeight = 'none';
      img.style.objectFit = 'contain';

      // 画像が親要素に潰されるケース対策（可能なら親も広げる）
      if (img.parentElement) {
        img.parentElement.style.maxWidth = 'none';
        img.parentElement.style.maxHeight = 'none';
      }
    }

    // 次の問題
    this.nextQuestion();

    // HPバー更新
    this.updateHP();
  },

  nextQuestion() {
    this.current = QuestionGenerator.generate(GameState.user.grade);

    // 「q」じゃない実装もあり得るので吸収
    const qText =
      (this.current && (this.current.q ?? this.current.question ?? this.current.text)) ?? '';

    // 問題表示ID候補へ反映
    setTextByIds(
      ['quiz-question-text', 'quizQuestionText', 'battle-question-text', 'battleQuestionText'],
      qText
    );

    // 属性アイコン（存在すれば）
    const attr =
      (this.current && (this.current.attr ?? this.current.attribute ?? '')) ?? '';
    setTextByIds(
      ['quiz-attribute-icon', 'quizAttributeIcon', 'battle-attribute-icon'],
      attr
    );

    // 入力欄クリア
    const input = getFirstByIds(['quiz-answer-input', 'quizAnswerInput', 'battle-answer-input']);
    if (input) input.value = '';
  },

  check(val) {
    const answer = parseInt(val, 10);
    const correct = (this.current && (this.current.ans ?? this.current.answer)) ?? null;

    if (answer === correct) {
      // ダメージ（敵最大HPに応じて少し調整：雑魚早め/ボスは少し硬め）
      const enemy = ENEMY_SEQUENCE[this.index];
      let dmg = 35;
      if (enemy?.type === 'mob') dmg = 40;
      if (enemy?.type === 'midboss') dmg = 35;
      if (enemy?.type === 'boss') dmg = 30;

      this.eHP -= dmg;

      if (this.eHP <= 0) {
        this.index++;

        // 全撃破で県クリア
        if (this.index >= ENEMY_SEQUENCE.length) {
          alert('愛知県クリア！');
          if (this.target?.id != null) GameState.clearPref(this.target.id);
          SceneManager.show('homeMap');
          return;
        }

        // 次の敵へ（雑魚3→中ボス→大ボス）
        this.loadEnemy();
        return;
      }
    } else {
      // プレイヤーダメージ
      this.pHP -= 20;
      if (this.pHP <= 0) {
        alert('敗北...');
        SceneManager.show('homeMap');
        return;
      }
    }

    this.updateHP();
    this.nextQuestion();
  },

  updateHP() {
    const enemyFill = document.getElementById('enemy-hp-fill');
    const playerFill = document.getElementById('player-hp-fill');

    const ePct = Math.max(0, Math.min(100, (this.eHP / this.eMaxHP) * 100));
    const pPct = Math.max(0, Math.min(100, (this.pHP / this.pMaxHP) * 100));

    if (enemyFill) enemyFill.style.width = `${ePct}%`;
    if (playerFill) playerFill.style.width = `${pPct}%`;
  }
};
/* =========================================================
   PATCH (append-only): Aichi enemy names + HP up v1
   - ENEMY_SEQUENCE は const のため上書き不可
   - BattleEngine.loadEnemy / check を“安全に”差し替えて
     新しい敵データ(名前/HP)を使う
========================================================= */
(function PatchAichiEnemyNamesAndHpV1(){
  if (BattleEngine.__PatchAichiEnemyNamesAndHpV1) return;
  BattleEngine.__PatchAichiEnemyNamesAndHpV1 = true;

  // ここで “愛知県5体” の正式名＋HPを定義
  // HPは「Lv1で一撃撃破にならない」方向に増やした（硬め寄り）
  const PATCH_SEQ = [
    { type: 'mob',     img: 'mob_1.png',   hp: 140, width: 280, name: 'コーチン火鶏' },
    { type: 'mob',     img: 'mob_2.png',   hp: 160, width: 280, name: '歯車ゴーレム' },
    { type: 'mob',     img: 'mob_3.png',   hp: 180, width: 280, name: 'ミソ悪魔' },
    { type: 'midboss', img: 'midboss.png', hp: 320, width: 460, name: '愛知パープルドラゴン' },
    { type: 'boss',    img: 'boss.png',    hp: 520, width: 560, name: '金鯱獅子キング' }
  ];

  // 既存ヘルパを再利用（このファイル内に定義済みの前提）
  const _setTextByIds = (typeof setTextByIds === 'function')
    ? setTextByIds
    : (ids, text) => ids.forEach(id => { const el = document.getElementById(id); if (el) el.innerText = text; });

  // 元メソッド控え（何かあれば戻せるように）
  const _origLoadEnemy = BattleEngine.loadEnemy?.bind(BattleEngine);
  const _origCheck = BattleEngine.check?.bind(BattleEngine);

  // 差し替え：敵ロード
  BattleEngine.loadEnemy = function patchedLoadEnemy(){
    const enemy = PATCH_SEQ[this.index];
    if (!enemy) {
      // 念のため：想定外なら元へ
      if (_origLoadEnemy) return _origLoadEnemy();
      return;
    }

    // HP反映
    this.eMaxHP = enemy.hp;
    this.eHP = this.eMaxHP;

    // 表示：敵名 + 「があらわれた！」
    const appearText = `${enemy.name}があらわれた！`;
    _setTextByIds(
      ['battle-enemy-name', 'enemy-name', 'enemy-name-left', 'enemy-title', 'battleEnemyName'],
      appearText
    );

    // 画像反映（既存ロジック踏襲）
    const img =
      document.getElementById('enemy-image') ||
      document.getElementById('enemyImage') ||
      document.querySelector('#enemy-image img') ||
      document.querySelector('.enemy-image img') ||
      document.querySelector('.enemy-area img');

    if (img) {
      img.src = `assets/enemies/aichi/${enemy.img}`;
      img.style.width = `${enemy.width}px`;
      img.style.height = 'auto';
      img.style.maxWidth = 'none';
      img.style.maxHeight = 'none';
      img.style.objectFit = 'contain';

      if (img.parentElement) {
        img.parentElement.style.maxWidth = 'none';
        img.parentElement.style.maxHeight = 'none';
      }
    }

    // 次の問題
    this.nextQuestion?.();

    // HPバー更新
    this.updateHP?.();
  };

  // 差し替え：正解時ダメージ調整（HP増やしたので、テンポ落ちすぎないように）
  BattleEngine.check = function patchedCheck(val){
    const answer = parseInt(val, 10);
    const correct = (this.current && (this.current.ans ?? this.current.answer)) ?? null;

    if (answer === correct) {
      const enemy = PATCH_SEQ[this.index];

      // 「硬くした分、ワンパンにならないが、ダルすぎない」バランス
      // 雑魚：45 / 50 / 55 くらい、 中ボス：55, ボス：60
      let dmg = 55;
      if (enemy?.type === 'mob') {
        // mobの番号で少し変える（戦ってる感UP）
        if (this.index === 0) dmg = 45;
        else if (this.index === 1) dmg = 50;
        else dmg = 55;
      }
      if (enemy?.type === 'midboss') dmg = 55;
      if (enemy?.type === 'boss') dmg = 60;

      this.eHP -= dmg;

      if (this.eHP <= 0) {
        this.index++;

        if (this.index >= PATCH_SEQ.length) {
          alert('愛知県クリア！');
          if (this.target?.id != null) GameState.clearPref(this.target.id);
          SceneManager.show('homeMap');
          return;
        }

        this.loadEnemy();
        return;
      }
    } else {
      // ミス時ダメージ（20は重めなので、少しだけ緩和：18）
      this.pHP -= 18;
      if (this.pHP <= 0) {
        alert('敗北...');
        SceneManager.show('homeMap');
        return;
      }
    }

    this.updateHP?.();
    this.nextQuestion?.();
  };

  // init直後の初回ロードもパッチ版が必ず使われるように軽く同期
  // （既にinit内でloadEnemy呼んでるので基本不要だが、保険）
  setTimeout(() => {
    try {
      const s = document.getElementById('scene-battle');
      if (s && s.classList.contains('active')) {
        BattleEngine.loadEnemy();
        BattleEngine.updateHP?.();
      }
    } catch(e) {}
  }, 0);
})();
/* =========================================================
   PATCH (append-only): Aichi EnemyType x QuestionType v1
   - 敵の順番（愛知5体）に合わせて問題タイプを固定
     0:炎=足し算 / 1:雷=掛け算 / 2:物質=引き算
     3:中ボス=四則ランダム(単発) / 4:ボス=四則混合(2演算まで)
   - マイナス禁止 / 割り切れない割り算禁止 を生成側で保証
   - 既存UI更新(setTextByIds/getFirstByIds)を再利用
========================================================= */
(function PatchAichiEnemyTypeQuestionTypeV1(){
  if (BattleEngine.__PatchAichiEnemyTypeQuestionTypeV1) return;
  BattleEngine.__PatchAichiEnemyTypeQuestionTypeV1 = true;

  // 既存ヘルパ再利用（無ければ保険）
  const _setTextByIds = (typeof setTextByIds === 'function')
    ? setTextByIds
    : (ids, text) => ids.forEach(id => { const el = document.getElementById(id); if (el) el.innerText = text; });

  const _getFirstByIds = (typeof getFirstByIds === 'function')
    ? getFirstByIds
    : (ids) => {
        for (const id of ids) { const el = document.getElementById(id); if (el) return el; }
        return null;
      };

  // 元の nextQuestion を控え（何かあれば戻せるように）
  const _origNextQuestion = BattleEngine.nextQuestion?.bind(BattleEngine);

  function clamp(n, min, max){ return Math.max(min, Math.min(max, n)); }
  function randInt(min, max){ return Math.floor(Math.random() * (max - min + 1)) + min; }
  function pick(arr){ return arr[randInt(0, arr.length - 1)]; }

  // grade をざっくり難度に変換（未設定でも動く）
  function levelFromGrade(g){
    // 例：小1=1, 小2=2 ... 中学以降はMAX寄り
    const n = parseInt(g, 10);
    if (!Number.isFinite(n)) return 2;
    return clamp(n, 1, 6);
  }

  // 難度パラメータ（必要なら後で調整）
  function params(level){
    const L = clamp(level, 1, 6);
    return {
      addMax: [9, 20, 50, 99, 150, 200][L - 1],
      subMax: [20, 50, 99, 150, 200, 300][L - 1],
      mulA:  [9, 12, 20, 30, 50, 60][L - 1],
      mulB:  [9,  9,  9, 12, 12, 15][L - 1],
      divB:  [9, 10, 12, 12, 15, 18][L - 1],
      divC:  [9, 10, 12, 15, 20, 25][L - 1],
    };
  }

  // QuestionGenerator互換の形（q/ans/attr）で返す
  function makeQ(q, ans, attr){
    return { q, ans, attr };
  }

  function genAdd(level){
    const p = params(level);
    const a = randInt(1, p.addMax);
    const b = randInt(1, p.addMax);
    return makeQ(`${a} + ${b}`, a + b, '🔥');
  }

  function genSub(level){
    const p = params(level);
    const a = randInt(1, p.subMax);
    const b = randInt(1, Math.min(a, p.subMax)); // a>=b でマイナス禁止
    return makeQ(`${a} - ${b}`, a - b, '⚙');
  }

  function genMul(level){
    const p = params(level);
    const a = randInt(2, p.mulA);
    const b = randInt(2, p.mulB);
    return makeQ(`${a} × ${b}`, a * b, '⚡');
  }

  function genDiv(level){
    const p = params(level);
    const b = randInt(2, p.divB);
    const c = randInt(2, p.divC);
    const a = b * c; // 必ず割り切れる
    return makeQ(`${a} ÷ ${b}`, c, '💧');
  }

  function genRandomOne(level){
    return pick([genAdd, genSub, genMul, genDiv])(level);
  }

  // ボス：混合（2演算まで）—安全テンプレのみ
  function genBossMixed(level){
    const p = params(level);

    const templates = [
      // (a + b) × c
      () => {
        const a = randInt(1, p.addMax);
        const b = randInt(1, p.addMax);
        const c = randInt(2, Math.max(2, Math.min(12, p.mulB)));
        return makeQ(`(${a} + ${b}) × ${c}`, (a + b) * c, '👑');
      },
      // (a × b) - c （prod>=c）
      () => {
        const a = randInt(2, p.mulA);
        const b = randInt(2, p.mulB);
        const prod = a * b;
        const c = randInt(1, Math.min(prod, p.subMax));
        return makeQ(`(${a} × ${b}) - ${c}`, prod - c, '👑');
      },
      // (a + b) - c（sum>=c）
      () => {
        const a = randInt(1, p.addMax);
        const b = randInt(1, p.addMax);
        const sum = a + b;
        const c = randInt(1, Math.min(sum, p.subMax));
        return makeQ(`(${a} + ${b}) - ${c}`, sum - c, '👑');
      },
      // a ÷ (b - c)（b-c=d, a=d*q）
      () => {
        const d = randInt(2, 12);
        const q = randInt(2, Math.max(2, p.divC));
        const a = d * q;
        const c = randInt(1, 20);
        const b = c + d;
        return makeQ(`${a} ÷ (${b} - ${c})`, q, '👑');
      },
    ];

    // 低学年は除算混合を出しにくく
    const pool = [];
    templates.forEach((fn, idx) => {
      const isDivMix = idx === 3;
      const w = isDivMix ? (level >= 4 ? 1 : 0) : 2;
      for (let i = 0; i < w; i++) pool.push(fn);
    });

    return pick(pool)();
  }

  // 愛知5体の「順番」から出題タイプを決定
  function genByAichiIndex(enemyIndex, level){
    if (enemyIndex === 0) return genAdd(level);         // ①炎
    if (enemyIndex === 1) return genMul(level);         // ②雷
    if (enemyIndex === 2) return genSub(level);         // ③物質
    if (enemyIndex === 3) return genRandomOne(level);   // ④中ボス：単発ランダム
    return genBossMixed(level);                         // ⑤ボス：混合
  }

  // nextQuestion を差し替え（既存UI更新仕様に合わせる）
  BattleEngine.nextQuestion = function patchedNextQuestion(){
    try{
      const grade = GameState?.user?.grade;
      const level = levelFromGrade(grade);

      // 愛知戦を前提（今はフェーズA）
      this.current = genByAichiIndex(this.index, level);

      const qText = (this.current && (this.current.q ?? this.current.question ?? this.current.text)) ?? '';

      _setTextByIds(
        ['quiz-question-text', 'quizQuestionText', 'battle-question-text', 'battleQuestionText'],
        qText
      );

      const attr = (this.current && (this.current.attr ?? this.current.attribute ?? '')) ?? '';
      _setTextByIds(
        ['quiz-attribute-icon', 'quizAttributeIcon', 'battle-attribute-icon'],
        attr
      );

      const input = _getFirstByIds(['quiz-answer-input', 'quizAnswerInput', 'battle-answer-input']);
      if (input) input.value = '';

      return;
    }catch(e){
      // 何かあれば元にフォールバック
      if (_origNextQuestion) return _origNextQuestion();
    }
  };

})();
/* =========================================================
   PATCH (append-only): Difficulty + Better Subtraction v2
   - 引き算が 1-1 / 4-4 みたいに0連発になる問題を解消
   - 難易度(初/中/上)で
       ・出題レンジUP
       ・敵HP倍率 1.0/1.5/2.0
       ・獲得EXP倍率 1.0/1.5/2.0
   - プレイヤーLv/進化で与ダメ倍率UP
========================================================= */
(function PatchDifficultyAndBetterSubV2(){
  if (BattleEngine.__PatchDifficultyAndBetterSubV2) return;
  BattleEngine.__PatchDifficultyAndBetterSubV2 = true;

  // ====== 既存ヘルパ（無ければ保険）======
  const _setTextByIds = (typeof setTextByIds === 'function')
    ? setTextByIds
    : (ids, text) => ids.forEach(id => { const el = document.getElementById(id); if (el) el.innerText = text; });

  const _getFirstByIds = (typeof getFirstByIds === 'function')
    ? getFirstByIds
    : (ids) => { for (const id of ids){ const el = document.getElementById(id); if (el) return el; } return null; };

  function clamp(n,min,max){ return Math.max(min, Math.min(max, n)); }
  function randInt(min,max){ return Math.floor(Math.random()*(max-min+1))+min; }
  function pick(arr){ return arr[randInt(0, arr.length-1)]; }
  function makeQ(q, ans, attr){ return { q, ans, attr }; }

  // ====== 愛知5体（名前/画像/基礎HP）======
  // ※前パッチのPATCH_SEQに依存しない（独立して動く）
  const AICHI_SEQ = [
    { type: 'mob',     img: 'mob_1.png',   baseHp: 140, width: 280, name: 'コーチン火鶏', enemyType: 'fire' },
    { type: 'mob',     img: 'mob_2.png',   baseHp: 160, width: 280, name: '歯車ゴーレム', enemyType: 'thunder' },
    { type: 'mob',     img: 'mob_3.png',   baseHp: 180, width: 280, name: 'ミソ悪魔',     enemyType: 'material' },
    { type: 'midboss', img: 'midboss.png', baseHp: 320, width: 460, name: '愛知パープルドラゴン', enemyType: 'midboss' },
    { type: 'boss',    img: 'boss.png',    baseHp: 520, width: 560, name: '金鯱獅子キング', enemyType: 'boss' }
  ];

  // ====== 難易度設定 ======
  // GameState.user.difficulty に保存（'easy'|'normal'|'hard'）
  function ensureDifficulty(){
    if (!GameState.user) GameState.user = {};
    if (!GameState.user.difficulty) GameState.user.difficulty = 'easy'; // 初期は初級
    const d = GameState.user.difficulty;
    if (d !== 'easy' && d !== 'normal' && d !== 'hard') GameState.user.difficulty = 'easy';
    return GameState.user.difficulty;
  }
  function diffMul(d){
    if (d === 'hard') return 2.0;
    if (d === 'normal') return 1.5;
    return 1.0; // easy
  }
  function diffLabel(d){
    if (d === 'hard') return '上級';
    if (d === 'normal') return '中級';
    return '初級';
  }

  // ====== プレイヤー成長（Lv/進化）======
  // user.level: 1〜 / user.evo: 0/1/2
  function ensurePlayerProgress(){
    if (!GameState.user) GameState.user = {};
    if (typeof GameState.user.level !== 'number') GameState.user.level = 1;
    if (typeof GameState.user.exp !== 'number') GameState.user.exp = 0;
    if (typeof GameState.user.evo !== 'number') GameState.user.evo = 0; // 0:未進化 1:1進化 2:2進化
    GameState.user.level = clamp(Math.floor(GameState.user.level), 1, 999);
    GameState.user.evo = clamp(Math.floor(GameState.user.evo), 0, 2);
  }

  function playerDamageMul(){
    ensurePlayerProgress();
    const lv = GameState.user.level;
    const evo = GameState.user.evo;

    const evoMul = (evo === 2) ? 1.55 : (evo === 1) ? 1.25 : 1.00;
    const lvMul = 1.0 + clamp(lv, 1, 200) * 0.02; // Lv10=1.20 / Lv25=1.50 くらい
    // 伸びすぎ防止（後で調整しやすい）
    return clamp(evoMul * lvMul, 1.0, 3.2);
  }

  // ====== EXP設計（簡易）======
  // 目標：戦ってれば自然に上がる。後で調整OK。
  function expForEnemy(enemy){
    // 基礎EXP（敵の格）
    const base = (enemy.type === 'boss') ? 120
               : (enemy.type === 'midboss') ? 70
               : 35;

    const d = ensureDifficulty();
    return Math.floor(base * diffMul(d));
  }

  function needExpForNextLevel(lv){
    // ゆるい指数（後で調整OK）
    // Lv1->2: 60 / Lv5->6: 120 / Lv10->11: 220 程度
    return Math.floor(50 + lv * 12 + lv * lv * 0.8);
  }

  function addExpAndMaybeLevelUp(gain){
    ensurePlayerProgress();
    GameState.user.exp += Math.max(0, gain);

    let leveled = false;
    while (GameState.user.exp >= needExpForNextLevel(GameState.user.level)) {
      GameState.user.exp -= needExpForNextLevel(GameState.user.level);
      GameState.user.level += 1;
      leveled = true;

      // 進化条件（暫定）：Lv10で1進化、Lv25で2進化
      if (GameState.user.level >= 25) GameState.user.evo = 2;
      else if (GameState.user.level >= 10) GameState.user.evo = 1;
    }
    return leveled;
  }

  // ====== 出題レンジ（難易度で上げる）======
  // 初級：小3 / 中級：小4-5 / 上級：小6
  function paramsByDifficulty(d){
    // あなたのゲームは「算数」なので、桁は控えめに気持ちよく
    if (d === 'hard') {
      return {
        add: { a: [20, 200], b: [10, 200] },    // 2〜3桁
        sub: { a: [30, 250], b: [5, 220], minAns: 5 }, // 0禁止＋小さすぎ禁止
        mul: { a: [6, 25], b: [6, 19] },        // 〜3桁台の積が多い
        div: { b: [3, 18], q: [3, 25] }         // 割り切れる
      };
    }
    if (d === 'normal') {
      return {
        add: { a: [10, 120], b: [5, 120] },
        sub: { a: [15, 160], b: [3, 140], minAns: 3 },
        mul: { a: [4, 20], b: [4, 12] },
        div: { b: [2, 12], q: [2, 18] }
      };
    }
    // easy
    return {
      add: { a: [1, 40], b: [1, 40] },
      sub: { a: [5, 60], b: [1, 50], minAns: 2 },
      mul: { a: [2, 12], b: [2, 9] },
      div: { b: [2, 10], q: [2, 12] }
    };
  }

  // ====== 生成（安全：マイナス禁止・割り切れない禁止・0答え減らす）======
  function genAdd(d){
    const p = paramsByDifficulty(d);
    const a = randInt(p.add.a[0], p.add.a[1]);
    const b = randInt(p.add.b[0], p.add.b[1]);
    return makeQ(`${a} + ${b}`, a + b, '🔥');
  }

  // ★改善点：答えが0にならない＆小さすぎない
  // 方式：答え(ans)を先に決めて、a=b+ans にする
  function genSubNonZero(d){
    const p = paramsByDifficulty(d);

    // 小さすぎる答えを抑える（easy:2以上 / normal:3以上 / hard:5以上）
    const minAns = p.sub.minAns;

    // b を先に決める → ans を決める → a=b+ans
    // a が上限を超えたらやり直す（最大20回）
    for (let i=0; i<20; i++){
      const b = randInt(p.sub.b[0], p.sub.b[1]);
      const ans = randInt(minAns, Math.max(minAns, 60)); // ansの最大は適度に
      const a = b + ans;

      // a をレンジに収める
      if (a >= p.sub.a[0] && a <= p.sub.a[1]) {
        return makeQ(`${a} - ${b}`, ans, '⚙');
      }
    }

    // どうしても決まらなければ保険（それでも0にならない）
    const b = randInt(1, 30);
    const ans = randInt(minAns, minAns + 20);
    const a = b + ans;
    return makeQ(`${a} - ${b}`, ans, '⚙');
  }

  function genMul(d){
    const p = paramsByDifficulty(d);
    const a = randInt(p.mul.a[0], p.mul.a[1]);
    const b = randInt(p.mul.b[0], p.mul.b[1]);
    return makeQ(`${a} × ${b}`, a * b, '⚡');
  }

  function genDiv(d){
    const p = paramsByDifficulty(d);
    const b = randInt(p.div.b[0], p.div.b[1]);
    const q = randInt(p.div.q[0], p.div.q[1]);
    const a = b * q; // 必ず割り切れる
    return makeQ(`${a} ÷ ${b}`, q, '💧');
  }

  function genRandomOne(d){
    return pick([() => genAdd(d), () => genSubNonZero(d), () => genMul(d), () => genDiv(d)])();
  }

  function genBossMixed(d){
    // 2演算混合。安全テンプレのみ。
    // ※hard でも破綻しないように値は控えめ寄り
    const p = paramsByDifficulty(d);

    const templates = [
      // (a + b) × c
      () => {
        const a = randInt(p.add.a[0], p.add.a[1]);
        const b = randInt(p.add.b[0], p.add.b[1]);
        const c = randInt(2, Math.min(15, p.mul.b[1]));
        return makeQ(`(${a} + ${b}) × ${c}`, (a + b) * c, '👑');
      },
      // (a × b) - c（0禁止 & マイナス禁止）
      () => {
        const a = randInt(p.mul.a[0], p.mul.a[1]);
        const b = randInt(p.mul.b[0], p.mul.b[1]);
        const prod = a * b;
        const minAns = p.sub.minAns;
        // prod - c = ans >= minAns ⇒ c <= prod - minAns
        const cMax = Math.max(1, prod - minAns);
        const c = randInt(1, Math.min(cMax, p.sub.b[1]));
        return makeQ(`(${a} × ${b}) - ${c}`, prod - c, '👑');
      },
      // a ÷ (b - c)（割り切れ＆0禁止）
      () => {
        const d2 = randInt(2, 15); // (b-c)
        const q = randInt(p.div.q[0], p.div.q[1]);
        const a = d2 * q;
        const c = randInt(1, 30);
        const b = c + d2;
        return makeQ(`${a} ÷ (${b} - ${c})`, q, '👑');
      },
    ];

    // easy は除算混合出しにくく
    const pool = [];
    templates.forEach((fn, idx) => {
      const isDivMix = (idx === 2);
      const w = isDivMix ? ((d === 'hard') ? 2 : (d === 'normal') ? 1 : 0) : 2;
      for (let i=0;i<w;i++) pool.push(fn);
    });

    return pick(pool)();
  }

  // 敵Index→問題タイプ（愛知の今の並び）
  function genByIndex(enemyIndex, d){
    if (enemyIndex === 0) return genAdd(d);          // ①炎
    if (enemyIndex === 1) return genMul(d);          // ②雷
    if (enemyIndex === 2) return genSubNonZero(d);   // ③物質（改善版）
    if (enemyIndex === 3) return genRandomOne(d);    // ④中ボス：単発ランダム
    return genBossMixed(d);                          // ⑤ボス：混合
  }

  // ====== nextQuestion 差し替え ======
  BattleEngine.nextQuestion = function(){
    const d = ensureDifficulty();
    this.current = genByIndex(this.index, d);

    const qText = (this.current && (this.current.q ?? this.current.question ?? this.current.text)) ?? '';
    _setTextByIds(
      ['quiz-question-text', 'quizQuestionText', 'battle-question-text', 'battleQuestionText'],
      qText
    );

    const attr = (this.current && (this.current.attr ?? this.current.attribute ?? '')) ?? '';
    _setTextByIds(
      ['quiz-attribute-icon', 'quizAttributeIcon', 'battle-attribute-icon'],
      attr
    );

    const input = _getFirstByIds(['quiz-answer-input', 'quizAnswerInput', 'battle-answer-input']);
    if (input) input.value = '';
  };

  // ====== loadEnemy 差し替え（敵HPに難易度倍率を反映）======
  const _origLoadEnemy = BattleEngine.loadEnemy?.bind(BattleEngine);
  BattleEngine.loadEnemy = function(){
    const enemy = AICHI_SEQ[this.index];
    if (!enemy) return _origLoadEnemy ? _origLoadEnemy() : undefined;

    const d = ensureDifficulty();
    const mul = diffMul(d);

    // 難易度でHP倍率
    const hp = Math.floor(enemy.baseHp * mul);

    this.eMaxHP = hp;
    this.eHP = hp;

    // 表示：敵名 + 難易度
    const appearText = `${enemy.name}があらわれた！（${diffLabel(d)}）`;
    _setTextByIds(
      ['battle-enemy-name', 'enemy-name', 'enemy-name-left', 'enemy-title', 'battleEnemyName'],
      appearText
    );

    // 画像
    const img =
      document.getElementById('enemy-image') ||
      document.getElementById('enemyImage') ||
      document.querySelector('#enemy-image img') ||
      document.querySelector('.enemy-image img') ||
      document.querySelector('.enemy-area img');

    if (img) {
      img.src = `assets/enemies/aichi/${enemy.img}`;
      img.style.width = `${enemy.width}px`;
      img.style.height = 'auto';
      img.style.maxWidth = 'none';
      img.style.maxHeight = 'none';
      img.style.objectFit = 'contain';
      if (img.parentElement) {
        img.parentElement.style.maxWidth = 'none';
        img.parentElement.style.maxHeight = 'none';
      }
    }

    this.nextQuestion?.();
    this.updateHP?.();
  };

  // ====== check 差し替え（与ダメ成長 / 撃破EXP / テンポ維持）======
  const _origCheck = BattleEngine.check?.bind(BattleEngine);
  BattleEngine.check = function(val){
    const answer = parseInt(val, 10);
    const correct = (this.current && (this.current.ans ?? this.current.answer)) ?? null;

    const enemy = AICHI_SEQ[this.index] || null;

    if (answer === correct) {
      // ベースダメ（今のテンポを維持しつつ成長で伸ばす）
      let base = 55;
      if (enemy?.type === 'mob') {
        base = (this.index === 0) ? 45 : (this.index === 1) ? 50 : 55;
      }
      if (enemy?.type === 'midboss') base = 55;
      if (enemy?.type === 'boss') base = 60;

      // 成長倍率（Lv/進化）
      const mul = playerDamageMul();
      const dmg = Math.max(1, Math.floor(base * mul));

      this.eHP -= dmg;

      if (this.eHP <= 0) {
        // 撃破EXP
        try{
          const gain = expForEnemy(enemy || { type:'mob' });
          const leveled = addExpAndMaybeLevelUp(gain);

          // レベルアップしたら一言だけ（演出は後で豪華に）
          if (leveled) {
            // alertは邪魔なら後で演出に差し替え
            // alert(`LEVEL UP! Lv.${GameState.user.level}`);
          }
        }catch(e){}

        this.index++;

        if (this.index >= AICHI_SEQ.length) {
          alert('愛知県クリア！');
          if (this.target?.id != null) GameState.clearPref(this.target.id);
          SceneManager.show('homeMap');
          return;
        }

        this.loadEnemy();
        return;
      }

    } else {
      // ミス時ダメージ（現状18のままでOK。難易度で増やしたければここで調整可能）
      this.pHP -= 18;
      if (this.pHP <= 0) {
        alert('敗北...');
        SceneManager.show('homeMap');
        return;
      }
    }

    this.updateHP?.();
    this.nextQuestion?.();
  };

  // ====== デバッグ用：難易度切替（コンソールで叩ける）======
  // 例：__setDifficulty('normal') / __setDifficulty('hard')
  window.__setDifficulty = (d) => {
    if (!GameState.user) GameState.user = {};
    GameState.user.difficulty = d;
    try{
      // 今戦闘中なら即反映
      const s = document.getElementById('scene-battle');
      if (s && s.classList.contains('active')) {
        BattleEngine.loadEnemy();
        BattleEngine.updateHP?.();
      }
    }catch(e){}
    return GameState.user.difficulty;
  };

})();
/* =========================================================
   PATCH Step1b: Fix Difficulty Label on Enemy Name (append-only)
   - check() は触らない（ATTACKは壊さない）
   - 既存の（初級/中級/上級）を削除して、選択難度を付け直す
========================================================= */
(function PatchStep1b_FixDifficultyLabel(){
  if (BattleEngine.__PatchStep1b_FixDifficultyLabel) return;
  BattleEngine.__PatchStep1b_FixDifficultyLabel = true;

  const LABEL = { easy:'初級', normal:'中級', hard:'上級' };

  const _origLoadEnemy = BattleEngine.loadEnemy?.bind(BattleEngine);

  function getDifficultyKey(){
    try{
      const key = GameState?.user?.battle?.difficulty;
      if (key === 'easy' || key === 'normal' || key === 'hard') return key;
    }catch(e){}
    return 'easy';
  }

  function rewriteEnemyNameLabel(){
    const key = getDifficultyKey();
    const jp = LABEL[key] || '初級';

    const ids = ['battle-enemy-name','enemy-name','enemy-name-left','enemy-title','battleEnemyName'];
    ids.forEach((id)=>{
      const el = document.getElementById(id);
      if (!el) return;

      let t = (el.innerText || '').trim();
      if (!t) return;

      // 末尾の（初級）（中級）（上級）を除去（どこにあってもOKにするなら globalでも可）
      t = t.replace(/（初級）|（中級）|（上級）/g, '').trim();

      // すでに「（」で終わってたり変な空白が残るのを軽く掃除
      t = t.replace(/\s+$/,'');

      el.innerText = `${t}（${jp}）`;
    });
  }

  BattleEngine.loadEnemy = function patchedLoadEnemy(){
    const r = _origLoadEnemy ? _origLoadEnemy() : undefined;

    // 元のloadEnemyが表示を作った“あと”で付け替える
    try { rewriteEnemyNameLabel(); } catch(e){}

    return r;
  };
})();
