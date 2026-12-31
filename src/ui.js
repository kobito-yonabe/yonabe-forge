// 工房のゲーム 試作の画面。建物ごとのタブで分ける。毎回ぜんぶ描き直す素朴な作り。
(function () {
  'use strict';
  const D = window.KoboData;
  const G = window.KoboGame;
  const S = window.KoboStage;
  const SAVE_KEY = 'kobo-game-proto-v5'; // 12/30 1ターンを1週にした。前の保存は使わない
  const app = document.getElementById('app');
  let state = load() || G.newGame();
  let flash = '';
  const draft = {}; // 画面だけで持つ作る物の下書き(人ごと)
  // 下書きを全員分捨てる(ねいろなど、後から来た人の分も。前は工房主とクロだけで、ねいろの下書きが残って画面と中身がずれた)
  function clearDrafts() { Object.keys(draft).forEach((k) => { draft[k] = null; }); }
  let resetArmed = false;
  // 気づいたことの記録(作者「デバックボタン見たいのが欲しく、置いたら画面のハードコピーと確認内容を書く欄が出てきて書き込める。終わった後にクロに見てもらえる」12/31)。
  // この端末の中だけに残す。外へは「書き出す」を押した時だけ(公開の置き場には入れない)
  const NOTE_KEY = 'kobo-game-notes-v1';
  const NOTE_MAX = 30;
  const NOTE_IMAGE_W = 1000; // 写真の横幅(これより広い画面は縮める)
  let note = null; // 開いている時: { at, turn, tab, screen }
  let noteClearArmed = false;
  let showResult = false;
  let tab = 'workshop';
  // 依頼と工房の仕事を替える時の確かめ(作者「工房優先でよい？って聞く」「2回目以降確認不要のチェック」)
  let ask = null;
  // 自動の間に押せるのは、止める・速さ・見る所の切り替えだけ(作者「自動で動いてるときはボタン押せない」)
  const AUTO_OK = ['pause', 'tab', 'lib', 'lot-filter', 'history-csv', 'note-open'];
  const newTabs = new Set(); // 新しく出来るようになった物があるタブ
  const openPanels = new Set(); // 描き直しても、開いた畳みは開いたままにする
  function openAttr(key) { return ' data-key="' + key + '"' + (openPanels.has(key) ? ' open' : ''); }
  const closedPanels = new Set(); // 最初は開いていて、畳んだら畳んだままにするもの(ターンの結果)

  // 自動で進める(作者「ユーザーが止めなければそのまま進む」「イベントだけ選択したら」)
  // 1ターン=1週になってターンが倍になったので、ふつうとはやいを少し速くした(仮)
  const SPEEDS = { slow: { name: 'ゆっくり', ms: 2000 }, normal: { name: 'ふつう', ms: 1000 }, fast: { name: 'はやい', ms: 400 } };
  let speed = 'normal';
  let auto = null;
  // 自動で進めている間の知らせは流して、止まった時にまとめて見せる(作者「眺めながら進められる設計なのに、毎ターン何かしら入力があってバタバタ」)
  let sinceTurn = null;
  function startAuto() {
    if (auto || state.over || state.choice) return;
    ask = null;
    sinceTurn = state.turn;
    auto = setInterval(() => {
      advance(false);
      const why = stopReason();
      if (why) { stopAuto(); flash = '止まった: ' + why; }
      render();
    }, SPEEDS[speed].ms);
  }
  function stopAuto() { if (auto) { clearInterval(auto); auto = null; } }
  function stopReason() {
    if (state.over) return '夏が終わった';
    if (state.choice) return '選ぶことがある';
    if (state.poolWarnAt === state.turn) return '倉が来週あふれそう(鍛冶のタブ)';
    if (state.roleEnded && state.roleEnded.length) return state.roleEnded.map((r) => G.getWorker(state, r.worker).name + 'の役割が終わった(' + r.text + ')').join('、');
    return '';
  }
  function advance(manual) {
    // 下書きは変えた時に役割へ入れてある。ここで入れ直すと、役割の進み(1/3など)が毎ターン0に戻る
    G.endTurn(state);
    clearDrafts();
    showResult = true;
    state.log.filter((l) => l.kind === 'unlock' && l.turn >= state.turn - 1 && !l.seen).forEach((l) => { newTabs.add(D.UNLOCKS[l.unlock].tab); l.seen = true; });
    save();
  }

  const TABS = [['workshop', '工房'], ['smith', '鍛冶'], ['store', '倉庫'], ['recipes', '資料室'], ['town', '町'], ['guild', 'ギルド'], ['manor', '領主の館'], ['history', '歩み']];

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && s.version === 5 ? G.migrate(s) : null;
    } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* 保存できなくても遊べる */ }
  }
  // claude.ai の上で開いた時は、ページの入れ替えでも状態を持ち越す
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => state);

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const qName = (id) => D.QUALITIES[G.qualityIndex(id)].name;

  function planOf(wid) {
    if (!draft[wid]) draft[wid] = JSON.parse(JSON.stringify(state.plans[wid] || { action: 'rest' }));
    return draft[wid];
  }

  function commit(wid) {
    const p = planOf(wid);
    if (p.action === 'craft' || p.action === 'mass') {
      if (!p.base || !state.unlocked.bases.includes(p.base)) p.base = state.unlocked.bases[0];
      if (p.aim && p.aim !== 'auto' && p.aim !== 'cheap' && (!state.unlocked.aim || !G.aimOptions(p.base).includes(p.aim))) p.aim = 'auto';
      delete p.traits;
    }
    if (p.action === 'copy' && !state.lots.some((l) => l.id === p.lotId) && state.lots.length) p.lotId = lotGroups()[0].lot.id;
    if (p.action === 'recipe' && !p.recipe) p.recipe = knownRecipes().find((r) => !state.quest.made[r]) || knownRecipes()[0];
    const err = G.setPlan(state, wid, p);
    if (err) { flash = err; draft[wid] = null; }
    // 旅行は全員の役割を変えるので、ほかの人の下書きも捨てる
    Object.keys(draft).forEach((k) => { if (k !== wid) draft[k] = null; });
    save();
  }

  // ---- 動く数字 ----
  // 前に見せた値を覚えておき、描き直した後に、前の値から今の値へ動かす
  let shown = null;
  function numbersNow() {
    const mood = {};
    state.workers.forEach((w) => { mood[w.id] = w.mood; });
    return { money: state.money, items: state.items.length, mats: Object.keys(state.materials).reduce((a, m) => a + (state.materials[m] || 0), 0), mood };
  }
  function delta(key) {
    if (!shown || shown[key] === numbersNow()[key]) return '';
    const d = numbersNow()[key] - shown[key];
    return '<span class="delta ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '') + d + '</span>';
  }
  function countUp(key) {
    const now = numbersNow()[key];
    return '<b data-count-from="' + (shown ? shown[key] : now) + '" data-count-to="' + now + '">' + (shown ? shown[key] : now) + '</b>';
  }
  function animateNumbers() {
    const raf = window.requestAnimationFrame || ((f) => f(Date.now()));
    const before = shown;
    shown = numbersNow();
    if (!app.querySelectorAll || !before) return;
    app.querySelectorAll('[data-bar-to]').forEach((el) => { raf(() => raf(() => { el.style.width = el.dataset.barTo + '%'; })); });
    app.querySelectorAll('[data-count-to]').forEach((el) => {
      const from = Number(el.dataset.countFrom);
      const to = Number(el.dataset.countTo);
      if (from === to) return;
      const start = Date.now();
      const step = () => {
        const t = Math.min(1, (Date.now() - start) / 600);
        el.textContent = String(Math.round(from + (to - from) * t));
        if (t < 1) raf(step);
      };
      raf(step);
    });
  }
  function lastCopyScene() {
    const l = state.log.slice().reverse().find((x) => x.kind === 'copy' && x.turn >= state.turn - 1);
    return l ? l.scene : null;
  }

  // ---- 描く ----
  function render() {
    const se = G.seasonOf(state.turn);
    let h = '<div class="top"><h1>冬が来るまでの工房(仮)</h1>';
    h += '<span>1年目 <b>' + se.name + '</b> ' + se.index + '/' + se.length + '・ターン <b>' + state.turn + '</b>/' + D.TOTAL_TURNS + '<span class="muted">(1ターン=1週)</span></span>';
    h += '<span>銀貨 ' + countUp('money') + delta('money') + '</span>';
    h += '<span>倉庫 品物<b>' + state.items.length + '</b>' + delta('items') + ' 素材<b>' + numbersNow().mats + '</b>' + delta('mats') + '</span>';
    h += '<span>評判 領主<b>' + state.rep.lord + '</b> 町<b>' + state.rep.town + '</b> 外<b>' + state.rep.outer + '</b></span>';
    h += '<button class="mini note-btn" data-act="note-open">🐞 気づいたこと</button>';
    h += '</div>';
    if (note) h += renderNote();
    if (flash) { h += '<p class="warn">' + esc(flash) + '</p>'; flash = ''; }
    if (state.over) h += renderEnd();
    h += S.stageHtml(state, D, { auto: !!auto, ms: SPEEDS[speed].ms, copyScene: lastCopyScene(), study: state.quest.active ? G.studyProgress(state) : null });
    h += renderChoice();
    h += renderAsk();
    h += renderLastTurn();
    h += '<nav class="tabs">';
    if (tab === 'recipes' && !state.unlocked.library) tab = 'workshop';
    TABS.forEach(([id, label]) => {
      if (id === 'recipes' && !state.unlocked.library) return; // 資料室は最初の設計書が手に入ってから
      const badge = tabBadge(id);
      h += '<button class="tab' + (tab === id ? ' on' : '') + '" data-act="tab" data-tab="' + id + '">' + label + (badge ? '<span class="badge">' + esc(badge) + '</span>' : '') + '</button>';
    });
    h += '</nav><section class="box' + (auto ? ' locked' : '') + '">';
    if (auto) h += '<p class="muted">自動で進めている間は見るだけ。変える時は「⏸ 止める」</p>';
    if (tab === 'workshop') h += renderWorkshop();
    else if (tab === 'smith') h += renderSmith();
    else if (tab === 'town') h += renderTown();
    else if (tab === 'guild') h += renderGuild();
    else if (tab === 'recipes') h += renderLibrary();
    else if (tab === 'store') h += renderStore();
    else if (tab === 'history') h += renderHistory();
    else h += renderManor();
    h += '</section>';
    const lack = G.shortage(state, state.plans);
    const price = G.buyCost(lack);
    h += '<div class="bar">' + (price ? '<span class="muted">買い足し ' + price + '銀貨' + (price > state.money ? '<span class="warn">(足りない)</span>' : '') + '</span>' : '') +
      '<button class="main" data-act="play"' + (auto || state.over || state.choice ? ' disabled' : '') + '>▶ 自動で進める</button>' +
      '<button class="main" data-act="pause"' + (auto ? '' : ' disabled') + '>⏸ 止める</button>' +
      (auto ? '<span class="muted">自動で進めている……</span>' : '<button data-act="end"' + (state.over || state.choice ? ' disabled' : '') + '>1ターン</button>') +
      '<select data-act="speed">' + Object.keys(SPEEDS).map((k) => '<option value="' + k + '"' + (speed === k ? ' selected' : '') + '>' + SPEEDS[k].name + '</option>').join('') + '</select></div>';
    const keepNote = note && app.querySelector && app.querySelector('#note-text') ? app.querySelector('#note-text').value : null;
    app.innerHTML = h;
    if (keepNote && app.querySelector && app.querySelector('#note-text')) app.querySelector('#note-text').value = keepNote;
    if (auto && app.querySelectorAll) {
      app.querySelectorAll('section.box button, section.box select, section.box input').forEach((el) => { if (!AUTO_OK.includes(el.dataset.act)) el.disabled = true; });
    }
    animateNumbers();
  }

  function tabBadge(id) {
    if (newTabs.has(id)) return '新';
    if (id === 'smith' && state.planOpen && state.planTouched !== state.turn) return '見直し';
    if (id === 'town' && state.requests.length) return String(state.requests.length);
    if (id === 'manor' && state.unlocked.lord && !state.lord.done && !state.lord.failed) return '!';
    if (id === 'recipes' && state.quest.active && !state.quest.done && !state.quest.failed) return '!';
    return '';
  }

  // 選ぶ場面
  function renderChoice() {
    if (!state.choice || state.over) return '';
    const c = G.choiceDef(state.choice);
    let h = c.card ? cardHtml(c.card) : '<section class="box choice"><b>' + esc(c.who) + '</b>「' + esc(c.text) + '」<div class="row">';
    c.options.forEach((o, i) => {
      const err = G.canChoose(state, o);
      h += '<button data-act="choose" data-i="' + i + '"' + (err ? ' disabled' : '') + '>' + esc(o.label) + '</button>' + (err ? '<span class="muted">' + esc(err) + '</span>' : '');
    });
    return h + '</div><p class="muted">選ばずに進めると「' + esc(c.options[c.options.length - 1].label) + '」になる</p></section>';
  }

  // イベント指示カード: 絵の枠と文の枠。絵が届いていなければ仮の絵(クロを並べるだけ)
  function cardHtml(card) {
    const art = card.art || {};
    let pic;
    if (art.image) pic = '<img src="' + esc(art.image) + '" alt="' + esc(card.title) + '">';
    else {
      const n = (art.placeholder && art.placeholder.kuro) || 1;
      pic = '<div class="crowd">' + Array.from({ length: n }, () => (S ? S.figure('kuro') : '')).join('') + '</div><p class="muted">絵の枠「' + esc(art.slot || card.id) + '」(仮の絵)</p>';
    }
    return '<section class="box choice card"><h3>' + esc(card.title) + '</h3><div class="art">' + pic + '</div>' +
      card.lines.map((l) => '<p>' + esc(l) + '</p>').join('') + '<div class="row">';
  }

  // 依頼と工房の仕事を替える時の確かめ
  function askText(a) {
    const w = G.getWorker(state, a.wid);
    const cur = state.plans[a.wid] || {};
    if (a.kind === 'request') {
      const def = G.requestDef(a.reqId);
      if (cur.forRequest) return w.name + 'は今' + G.requestDef(cur.forRequest).who + 'の依頼をしている。' + def.who + 'の依頼に替えてよい？(前の依頼は町の一覧に残る)';
      return '依頼を優先してよい？ ' + w.name + 'の「' + G.planLabel(cur) + '」は後回しにして、' + def.who + 'の依頼が済んだら続きから戻る';
    }
    const req = state.requests.find((r) => r.id === cur.forRequest);
    const held = state.held[a.wid];
    const back = held && !held.forRequest ? '「' + G.planLabel(held) + '」に続きから戻る' : (a.kind === 'workshop' ? '工房の仕事に入る' : '休んで待つ。役割は止めて選び直せる');
    return '工房を優先してよい？ ' + G.planLabel(cur) + 'は後回しにして、' + back + '。' + (req ? '依頼の期限はあと' + (req.due - state.turn) + 'ターン' : '');
  }
  function renderAsk() {
    if (!ask) return '';
    return '<section class="box choice"><p>' + esc(askText(ask)) + '</p><div class="row"><button class="main" data-act="ask-yes">はい</button><button data-act="ask-no">やめる</button>' +
      '<label class="chk"><input type="checkbox" data-act="ask-skip"> 次から聞かない</label></div></section>';
  }
  // 余った品は、止めてから進め始めた時に売る(倉庫を見て非売品を付ける間がある)
  function sellOnStart() {
    if (!state.settings.autoSell || state.over) return;
    const r = G.sellSurplus(state);
    if (r.count) flash = '進める前に余った品を' + r.count + '点売った(' + r.total + '銀貨)。売りたくない品は倉庫で「非売品」に';
    save();
  }
  function needAsk() { return !state.settings.skipPriorityAsk; }
  function doPrefer(wid) {
    const err = G.preferWorkshop(state, wid);
    draft[wid] = null;
    flash = err || G.getWorker(state, wid).name + 'は工房を優先。依頼は後回し';
    save();
  }

  // 進めた直後に、そのターンの結果を上に出す
  function renderLastTurn() {
    const t = state.over ? state.turn : state.turn - 1;
    if (t < 1 || !showResult) return '';
    const quiet = (l) => ['money', 'trade', 'choice'].includes(l.kind) || (l.kind === 'info' && l.text.startsWith('ギルドの噂'));
    // 自動で進めて止まった時は、進め始めてからの知らせをまとめて(鍛冶で貯めた・作ったの行は省く)
    const from = !auto && sinceTurn !== null && sinceTurn < t ? sinceTurn : t;
    const busy = (l) => from < t && l.kind === 'work';
    let logs = state.log.filter((l) => (l.turn >= from && l.turn <= t && !quiet(l) && !busy(l)) || (l.turn === t + 1 && (l.kind === 'event' || l.kind === 'unlock')));
    if (!logs.length) return '';
    if (logs.length > 40) logs = logs.slice(-40);
    // 畳める。畳んだら次のターンも畳んだまま(作者「上の情報が多すぎて、実際の操作まで行くのと終わった後、うえに戻るのが手間」)
    let h = '<details class="box result"' + (closedPanels.has('result') ? '' : ' open') + ' data-close-key="result"><summary><b>' + (from < t ? 'ターン' + from + '〜' + t + 'の知らせ(止まるまで流した分)' : 'ターン' + t + 'の結果') + '</b><span class="muted">(' + logs.length + '件)</span></summary><div class="log">';
    logs.forEach((l) => { h += '<p class="' + (l.kind === 'report' ? 'report' : l.kind === 'unlock' ? 'unlock' : l.kind === 'info' ? 'info' : l.kind === 'role' ? 'role' : l.kind === 'copy' ? 'copy' : '') + '">' + esc(l.text) + '</p>'; });
    return h + '</div></details>';
  }

  const ACTIONS = { smith: '鍛冶(ポイントを貯める)', chores: '家事', rest: '休む(行き先を選ぶ)', gather: '町はずれで採取', craft: '作る', mass: '量産(1ターン' + D.ECONOMY.massCount + 'つ)', random: 'でたらめ製作', copy: '素材の複製', research: '調べもの(お題)', recipe: 'レシピで作る(お題)' };
  function aimName(aim) { return aim === 'cheap' ? '安く作る' : aim && aim !== 'auto' ? '「' + D.TRAITS[aim].name + '」を狙う' : 'おまかせ'; }

  function renderWorkshop() {
    let h = '<h2>工房</h2>';
    state.workers.forEach((w) => {
      const p = planOf(w.id);
      const role = state.plans[w.id] || {};
      h += '<div class="worker"><div class="row"><b>' + esc(w.name) + '</b><span class="muted">腕 ' + G.skillOf(w) + '・採取 ' + G.gatherLv(w) + '</span>' +
        '<span class="hp"><span style="width:' + (shown ? shown.mood[w.id] : w.mood) + '%" data-bar-to="' + w.mood + '"></span></span><span class="muted">体力 ' + w.mood + (role.resting ? '(休憩中)' : '') + '</span>' +
        (state.nextPlans[w.id] ? '<span class="next">次: ' + esc(G.planLabel(state.nextPlans[w.id])) + '</span>' : '') +
        (state.held[w.id] ? '<span class="next">後回し: ' + esc(G.planLabel(state.held[w.id])) + '</span>' : '') + '</div>';
      h += signHtml(w, role);
      h += '<div class="row"><span class="muted">役割</span><select data-act="action" data-w="' + w.id + '">';
      actionsFor(w.id).forEach((v) => { h += '<option value="' + v + '"' + (p.action === v ? ' selected' : '') + '>' + ACTIONS[v] + '</option>'; });
      h += '</select>';
      if (p.action === 'smith') {
        h += '</div>' + smithRoleHtml(w);
      } else if (p.action === 'chores') {
        h += '</div><p class="muted">部屋を片づけて、お茶と料理を用意する。部屋のきれいさが' + D.HOME.clean + '以上だと、2人とも体力の減りが半分、休むと+' + D.HOME.restPlus + '。いま ' + (state.home || 0) + '(毎ターン-' + D.HOME.decay + ')</p>';
      } else if (p.action === 'craft' || p.action === 'mass') {
        h += '<select data-act="base" data-w="' + w.id + '">';
        state.unlocked.bases.forEach((b) => { h += '<option value="' + b + '"' + (p.base === b ? ' selected' : '') + '>' + D.BASES[b].name + '</option>'; });
        h += '</select><select data-act="aim" data-w="' + w.id + '">';
        ['auto', 'cheap'].concat(state.unlocked.aim ? G.aimOptions(p.base) : []).forEach((a) => { h += '<option value="' + a + '"' + ((p.aim || 'auto') === a ? ' selected' : '') + '>' + esc(aimName(a)) + '</option>'; });
        h += '</select></div>';
        const mats = G.planMats(p);
        const price = G.buyCost(G.shortage(state, { [w.id]: p }));
        h += '<p class="muted">使う素材: ' + esc(G.previewMaterials(state, mats, p.base).join('と')) + (price ? '(足りない分は' + price + '銀貨で買う)' : '') + (p.want ? '。欲しい特性「' + esc(D.TRAITS[p.want].name) + '」' : '') + '</p>';
        h += '<details' + openAttr('mats-' + w.id) + '><summary class="muted">素材を自分で選ぶ</summary><div class="row">';
        D.BASES[p.base].slots.forEach((opts, i) => {
          h += '<select data-act="mat" data-w="' + w.id + '" data-i="' + i + '">';
          opts.forEach((m) => { h += '<option value="' + (m || '') + '"' + (mats[i] === m ? ' selected' : '') + '>' + (m ? D.MATERIALS[m].name + '(' + (state.materials[m] || 0) + ')' : 'なし') + '</option>'; });
          h += '</select>';
        });
        h += (p.mats ? '<button data-act="mat-auto" data-w="' + w.id + '">狙いに任せる</button>' : '') + '</div></details>';
      } else if (p.action === 'research') {
        h += '</div><p class="muted">古い本と町の人の話から、お題で分からない所を調べる' + (state.quest.route ? '(「' + D.QUEST.routes[state.quest.route].name + '」の分を先に)' : '') + '。' + researchRule() + '</p>';
        h += studyHtml();
      } else if (p.action === 'random') {
        h += '</div><p class="muted">工房にある素材で、クロが勝手に' + D.ECONOMY.randomCount + 'つ作る。何ができるかはお楽しみ。でたらめ品は安くしか売れないが、依頼や物納には使える</p>';
      } else if (p.action === 'copy') {
        h += '<select data-act="lot" data-w="' + w.id + '">';
        lotGroups().forEach((g) => { h += '<option value="' + g.lot.id + '"' + (p.lotId === g.lot.id || g.ids.includes(p.lotId) ? ' selected' : '') + '>' + esc(g.name) + '(' + g.ids.length + ')</option>'; });
        h += '</select></div><p class="muted">同じ個性の素材を2週で1つ増やす。お菓子代' + D.COPY_COST + '銀貨と体力を使う</p>';
      } else if (p.action === 'rest') {
        // 休みの行き先(作者「休みにどこ行くか指定できて、バカンスとかイベントあっても良いね」)
        h += '<select data-act="place" data-w="' + w.id + '">';
        Object.keys(D.VACATIONS).forEach((k) => {
          const v = D.VACATIONS[k];
          const open = G.placeOpen(state, k);
          const cost = v.trip ? v.cost * state.workers.length : v.cost; // 旅行は全員分
          h += '<option value="' + k + '"' + ((p.place || 'home') === k ? ' selected' : '') + (open ? '' : ' disabled') + '>' + v.name + (v.cost ? '(' + cost + (v.trip ? '銀貨、' + state.workers.length + '人分・1週' : '銀貨/週') + ')' : '') + (open ? '' : '(' + v.seasons.join('・') + 'だけ)') + '</option>';
        });
        h += '</select></div>';
        const pv = D.VACATIONS[p.place || 'home'];
        const pn = pv.trip ? '工房を閉めて、全員で1週行く。費用は1人' + pv.cost + '銀貨ずつ。体力が+' + pv.moodPlus + '多く戻る。帰ったら前の仕事の続きに戻る' : pv.moodPlus < 0 ? '休みながら歩き回る。体力の戻りは週に' + (-pv.moodPlus) + '少ない' : 'ゆっくり休む。へとへとの時はいつもここ';
        h += '<p class="muted">' + pn + (p.place && p.place !== 'home' ? '。何か起きるかもしれない' : '') + '</p>';
      } else {
        h += '</div>';
      }
      if (p.action !== 'rest') {
        h += '<div class="row"><span class="muted">止める条件</span><select data-act="until" data-w="' + w.id + '">';
        const opts = untilOptions(p.action);
        if (p.until && !opts.includes(p.until)) opts.push(p.until);
        opts.forEach((u) => { h += '<option value="' + u + '"' + ((p.until || 'cycle') === u ? ' selected' : '') + '>' + untilLabel(p.action, u) + '</option>'; });
        h += '</select></div>';
      } else {
        h += '<p class="muted">体力が満ちたら止まって知らせる</p>';
      }
      h += renderNext(w);
      h += '</div>';
    });
    const locked = Object.keys(D.BASES).filter((b) => !state.unlocked.bases.includes(b)).map((b) => D.BASES[b].name);
    if (locked.length) h += '<p class="muted">まだ作れない: ' + locked.join('・') + '</p>';
    h += '<p class="muted">役割は止める条件まで続く。据えた炉: ' + (state.furnace ? esc(state.furnace.name) + '(品質+' + G.furnaceBonus(state) + ')' : '古い炉') + '</p>';
    h += '<p class="muted">できた品と素材は倉庫に' + (state.unlocked.library ? '、設計書と分かったことは資料室にある' : 'ある') + '。</p>';
    return h;
  }

  // ---- 鍛冶(12/29 作り直し): 季節の計画で貯めて、倉のポイントで好きな時にまとめて作る ----
  const tierWords = (got) => D.TIERS.filter((t) => got && got[t.id]).map((t) => t.name + got[t.id]).join('・');
  function smithRoleHtml(w) {
    const a = state.smithPlan[w.id] || {};
    const joint = state.smithPlan.joint && G.tierOpen(state, G.tierDef('special'));
    const pts = G.smithPoints(state, w);
    return '<p class="muted">' + (joint ? '二人がかりで特別に専念する(' + (state.specialCharge || 0) + '/' + G.tierDef('special').cost + ')' :
      '今季の計画: ' + (tierWords(a) || 'なし') + '(' + G.planUsed(a) + '/' + G.smithCap(state, w) + ')。毎ターン倉に貯まる') +
      (pts < G.smithCap(state, w) ? '。<span class="warn">疲れていて、貯まるのは' + pts + 'まで</span>' : '') + '。作るのは鍛冶のタブで</p>';
  }
  function renderPlan() {
    const edit = G.planEditable(state);
    const next = G.nextPlanTurn(state);
    let h = '<section class="box"><h3>今季の鍛冶の計画</h3><p class="muted">' + (edit ? '<b>見直せる</b>(' + esc(state.planWhy || '') + ')。変えたら、このターンの終わりに閉じる。変えなければ、変えるまで開いたまま。鍛冶の役割の人が、計画を順に打って倉に貯める。1週に打てるのは腕の分。1回りは2週で打てる分(腕×3)まで' : '見直せるのは、季節が変わった時か腕が上がった時。' + (next ? '次の季節は' + next + 'ターン目' : 'この試作では、次の季節は無い')) + '</p>';
    h += '<table class="lines"><tr><th></th>';
    const tiers = D.TIERS.filter((t) => !t.joint);
    tiers.forEach((t) => { h += '<th>' + t.name + '(' + t.cost + ')</th>'; });
    h += '<th>1回り/上限</th><th>順</th><th>今の回り</th></tr>';
    state.workers.filter((w) => w.id === 'master' || w.id === 'kuro').forEach((w) => {
      const dr = G.planDraft(state, w.id);
      const a = dr.alloc;
      h += '<tr><td>' + esc(w.name) + (state.smithNext[w.id] ? '<br><span class="muted">次の回りから</span>' : '') + '</td>';
      tiers.forEach((t) => {
        const open = G.tierOpen(state, t, w.id);
        const n = a[t.id] || 0;
        if (!open) { h += '<td class="muted">' + (t.only && t.only !== w.id ? '—' : '🔒') + '</td>'; return; }
        h += '<td>' + (edit ? '<button class="mini" data-act="plan-count" data-w="' + w.id + '" data-t="' + t.id + '" data-d="-1"' + (n <= 0 ? ' disabled' : '') + '>−</button> ' : '') + '<b>' + n + '</b>' +
          (edit ? ' <button class="mini" data-act="plan-count" data-w="' + w.id + '" data-t="' + t.id + '" data-d="1"' + (G.planUsed(a) + t.cost > G.planCap(state, w) ? ' disabled' : '') + '>＋</button>' : '') + '</td>';
      });
      const used = G.planUsed(a);
      const cap = G.smithCap(state, w);
      h += '<td>' + used + '/' + G.planCap(state, w) + '<br><span class="muted">1週に' + cap + (used > cap ? '、' + Math.ceil(used / cap) + '週で1回り' : '') + '</span></td>';
      const ord = dr.order;
      const ordName = { high: '高い方から', low: '低い方から' };
      h += '<td>' + (edit ? ['high', 'low'].map((o) => '<button class="mini" data-act="plan-order" data-w="' + w.id + '" data-o="' + o + '"' + (ord === o ? ' disabled' : '') + '>' + ordName[o] + '</button>').join(' ') : ordName[ord]) + '</td>';
      const pr = G.smithProgress(state, w.id);
      h += '<td>' + (pr.total ? pr.done + '/' + pr.total + (pr.tier ? '<br><span class="muted">次は' + G.tierDef(pr.tier).name + (pr.part ? '(' + pr.part + '/' + pr.cost + ')' : '') + '</span>' : '') : '—') +
        (state.smithNext[w.id] ? '<br><button class="mini" data-act="plan-now" data-w="' + w.id + '">今すぐ新しい計画に(作り途中' + pr.done + 'は捨てる)</button>' : '') + '</td></tr>';
    });
    h += '</table>';
    const sp = G.tierDef('special');
    if (G.tierOpen(state, sp)) {
      h += '<div class="row"><label class="chk"><input type="checkbox" data-act="joint"' + (state.smithPlan.joint ? ' checked' : '') + (edit ? '' : ' disabled') + '> 二人がかりで特別に専念する(2人とも鍛冶の時だけ。' + sp.cost + 'で特別1)</label></div>';
    }
    h += '<p class="muted">高は領主の品(物納の剣・鎧、お題の品)にだけ使う。' + (G.lordWorkOpen(state) ? '' : 'いまは領主の品の話がない。') + '最高は工房主の腕' + G.tierDef('best').needSkill + '、特別はクロの腕' + sp.needSkill + 'で開いて、二人がかりで貯める(仮)。途中で調べものなどに切り替えても、今の回りの進みは残り、鍛冶に戻ると続きから。1回り打ち終えて余った腕は次の回りに回す。打っている途中に計画や順を変えると次の回りから。今すぐ替えると、作り途中は捨てて頭から</p>';
    return h + '</section>';
  }
  function renderPool() {
    const v = G.poolValue(state);
    let h = '<section class="box"><h3>倉の鍛冶ポイント ' + v + '/' + D.SMITH.poolCap + '</h3><span class="work"><span style="width:' + Math.min(100, Math.round(100 * v / D.SMITH.poolCap)) + '%"></span></span>';
    const rows = D.TIERS.filter((t) => G.poolCount(state, t.id) > 0).map((t) => {
      const lots = state.pool.filter((l) => l.tier === t.id);
      const by = {};
      lots.forEach((l) => { by[l.owner] = (by[l.owner] || 0) + l.n; });
      const who = Object.keys(by).map((o) => (o === 'both' ? '二人' : G.getWorker(state, o).name) + by[o]).join('・');
      return '<b>' + t.name + ' ' + G.poolCount(state, t.id) + '</b><span class="muted">(' + esc(who) + '、古いのは' + Math.min.apply(null, lots.map((l) => l.turn)) + 'ターン目)</span>';
    });
    h += '<p>' + (rows.length ? rows.join('<br>') : '<span class="muted">まだ空。鍛冶の役割で貯まる</span>') + '</p>';
    const soon = G.poolSoon(state);
    if (soon.over) h += '<p class="warn">来週あふれる見込み(いま' + soon.now + '、来週+' + soon.est + '、上限' + soon.cap + ')。作って使うか、鍛冶の役割を休ませて</p>';
    h += '<p class="muted">古いものから使う。使った時に、貯めた人に経験が入る(貯めるだけでは入らない)。上限を超えた分はあふれて消える。あふれそうな週の前に、クロが一言言う</p>';
    if (state.fidget) h += '<p class="role">クロ: ' + esc(state.fidget) + '</p>';
    return h + '</section>';
  }
  let mk = { base: 'pot', tier: 'low', count: 1, extra: 0, aim: 'auto' };
  // 鍛冶のタブ(作者「鍛治は別タブの方が良さそう」)
  function renderSmith() {
    return '<h2>鍛冶</h2>' + renderPool() + renderMake() + renderQuestMake() + renderPlan();
  }
  // お題の品も鍛冶で作る(作者「こっそりの品…鍛治で作る対象として出てきませんでした」)
  function renderQuestMake() {
    const q = state.quest;
    if (!q.active || q.done || q.failed) return '';
    const t = G.tierDef(D.SMITH.recipeTier);
    const ids = (q.route ? D.QUEST.routes[q.route].recipes : Object.keys(D.RECIPES));
    let h = '<section class="box"><h3>お題の品(' + t.name + D.SMITH.recipeCost + 'で作る)</h3>';
    ids.forEach((id) => {
      const r = D.RECIPES[id];
      if (q.made[id]) { h += '<p><b>' + esc(r.name) + '</b> <span class="good">できた</span></p>'; return; }
      const lack = G.recipeMissing(state, id);
      const have = G.pointsAvail(state, t.id, true);
      if (have < D.SMITH.recipeCost) lack.push(t.name + 'のポイントが' + D.SMITH.recipeCost + 'つ要る(倉に' + have + ')');
      h += '<div class="row"><b>' + esc(r.name) + '</b><button data-act="make-recipe" data-r="' + id + '"' + (lack.length ? ' disabled' : '') + '>作る</button>' + (lack.length ? '<span class="muted">' + esc(lack.join('、')) + '</span>' : '') + '</div>';
    });
    return h + '<p class="muted">作り方と素材は資料室のレシピ帳に。高のポイントは、お題の話が来たターンに計画へ入れられる</p></section>';
  }
  function makeTiers() {
    const lv = G.tierIndex((D.BASES[mk.base] || {}).level || 'low');
    return D.TIERS.filter((t) => G.tierIndex(t.id) >= lv && (G.poolCount(state, t.id) > 0 || t.id === 'low' || t.id === 'normal' || (t.lordOnly && G.lordBase(mk.base) && G.lordWorkOpen(state))));
  }
  function renderMake() {
    if (!state.unlocked.bases.includes(mk.base)) mk.base = state.unlocked.bases[0];
    if (!makeTiers().some((t) => t.id === mk.tier)) mk.tier = G.minTierFor(mk.base, 'low');
    if (mk.aim !== 'auto' && mk.aim !== 'cheap' && (!state.unlocked.aim || !G.aimOptions(mk.base).includes(mk.aim))) mk.aim = 'auto';
    let h = '<section class="box"><h3>まとめて作る(ターンは使わない)</h3><div class="row">';
    h += '<select data-act="mk-base">' + state.unlocked.bases.map((b) => '<option value="' + b + '"' + (mk.base === b ? ' selected' : '') + '>' + D.BASES[b].name + '(難しさ ' + G.tierDef(D.BASES[b].level).name + ')</option>').join('') + '</select>';
    h += '<select data-act="mk-tier">' + makeTiers().map((t) => '<option value="' + t.id + '"' + (mk.tier === t.id ? ' selected' : '') + '>' + t.name + (t.lordOnly ? '(領主の品)' : '') + '</option>').join('') + '</select>';
    h += '<button class="mini" data-act="mk-count" data-d="-1"' + (mk.count <= 1 ? ' disabled' : '') + '>−</button> <b>' + mk.count + '</b>個 <button class="mini" data-act="mk-count" data-d="1">＋</button>';
    h += '<select data-act="mk-extra">';
    for (let e = 0; e <= D.SMITH.extraMax; e++) h += '<option value="' + e + '"' + (mk.extra === e ? ' selected' : '') + '>質を足す+' + e + '</option>';
    h += '</select>';
    if (state.unlocked.aim) h += '<select data-act="mk-aim">' + ['auto', 'cheap'].concat(G.aimOptions(mk.base)).map((a) => '<option value="' + a + '"' + (mk.aim === a ? ' selected' : '') + '>' + esc(aimName(a)) + '</option>').join('') + '</select>';
    h += '</div>';
    // 素材を選ぶ(作者「通常の鍛治では素材を選べるようにしてほしい」)。選ばなければ狙いに合わせて決める
    const mats = G.planMats(mk);
    h += '<div class="row"><span class="muted">素材</span>';
    D.BASES[mk.base].slots.forEach((opts, i) => {
      h += '<select data-act="mk-mat" data-i="' + i + '">' + opts.map((m) => '<option value="' + (m || '') + '"' + (mats[i] === m ? ' selected' : '') + '>' + (m ? D.MATERIALS[m].name + '(' + (state.materials[m] || 0) + ')' : 'なし') + '</option>').join('') + '</select>';
    });
    h += (mk.mats ? '<button class="mini" data-act="mk-mat-auto">おまかせに戻す</button>' : '<span class="muted">おまかせ</span>') + '</div>';
    const chk = G.makeOrderCheck(state, mk);
    const t = G.tierDef(mk.tier);
    const use = chk.need ? t.name + (chk.need - Object.keys(chk.down || {}).reduce((a, k) => a + chk.down[k], 0)) : '';
    const down = tierWords(chk.down);
    h += '<p class="' + (chk.error ? 'warn' : 'muted') + '">' + (chk.error ? esc(chk.error) : '使う: ' + esc(use) + (down ? '・格下げ ' + esc(down) + '(もったいない)' : '') + (chk.buy ? '。足りない素材は' + chk.buy + '銀貨で買う' : '')) + '</p>';
    h += '<div class="row"><button class="main" data-act="make"' + (chk.error ? ' disabled' : '') + '>作る</button></div>';
    h += '<p class="muted">品1個にその段階のポイント1。段階で品質が決まる。上の段階のポイントで下の品は作れる(格下げ)、逆は無理。質を足すと1個にポイントを足して少し値が上がる</p>';
    return h + '</section>';
  }

  // 依頼対応中の看板。押すと「工房を優先してよい？」
  function signHtml(w, role) {
    if (!role.forRequest) return '';
    const def = G.requestDef(role.forRequest);
    const req = state.requests.find((r) => r.id === role.forRequest);
    const n = Number((role.until || '').slice(5)) || def.count;
    return '<div class="sign-wrap"><button class="sign" data-act="sign" data-w="' + w.id + '" aria-label="依頼対応中の看板。押すと工房を優先できる">' +
      '<b>依頼対応中</b><span>' + esc(def.who) + '・' + esc(D.BASES[def.base].name) + ' ' + Math.min(role.progress || 0, n) + '/' + n + (req ? '・あと' + (req.due - state.turn) + 'ターン' : '') + '</span></button></div>';
  }

  // 止める条件は仕事に合わせる(作者「調査が3つ作るとか、5つ作るだとよくわからない」)
  function untilOptions(action) {
    if (action === 'research') return ['cycle', 'tired', 'count1', 'count3'];
    if (action === 'craft' || action === 'mass' || action === 'random') return ['cycle', 'tired', 'count1', 'count3', 'count5'];
    if (action === 'smith' || action === 'chores') return ['cycle', 'tired'];
    return ['cycle', 'tired'];
  }
  function untilLabel(action, u) {
    if (/^count\d+$/.test(u)) return u.slice(5) + (action === 'research' ? 'つ分かるまで' : 'つ作るまで');
    if (u === 'cycle' && action === 'research') return '全部分かるまで(分かったら休む)';
    return G.ROLE_UNTIL[u] || u;
  }
  function researchRule() {
    const lv = D.RESEARCH.levels;
    return '毎ターン サイコロ1つ(1〜' + D.RESEARCH.die + ')に腕の半分を足してためる。' + D.RESEARCH.die + 'はひらめきで+' + D.RESEARCH.flash + '。難しさ: ありかは' + lv.easy.name + '(' + lv.easy.need + ')、作り方は' + lv.normal.name + '(' + lv.normal.need + ')、良い炉の要る作り方は' + lv.hard.name + '(' + lv.hard.need + ')';
  }
  function studyHtml() {
    const pr = G.studyProgress(state);
    let h = '<div class="row"><span>' + (pr.route ? '「' + esc(pr.route) + '」の分' : '全部') + ' <b>' + pr.pct + '%</b> 分かった(' + pr.known + '/' + pr.total + ')' + (pr.done ? '。もう調べることはない' : '') + '</span>' +
      '<span class="work"><span style="width:' + pr.pct + '%"></span></span></div>';
    const st = G.studyInfo(state);
    if (!st || pr.done) return h;
    return h + '<div class="row"><span class="muted">調べている: ' + esc(st.name) + '(' + esc(st.level) + ')</span><span class="work"><span style="width:' + Math.round(100 * Math.min(st.pts, st.need) / st.need) + '%"></span></span><span class="muted">' + st.pts + '/' + st.need + '</span></div>';
  }

  function actionsFor(wid) {
    const wdef = D.WORKERS.find((x) => x.id === wid);
    return Object.keys(ACTIONS).filter((v) => {
      if (wdef && wdef.can && !wdef.can.includes(v)) return false; // ねいろは家事・採取・休むだけ
      if (v === 'craft' || v === 'mass') return false; // 作るのは鍛冶ポイントの割り振りで(12/29)
      if ((v === 'mass' || v === 'random' || v === 'copy') && wid !== 'kuro') return false;
      if (v === 'copy' && (!state.unlocked.copy || !state.lots.length)) return false;
      if (v === 'mass' && !state.unlocked.mass) return false;
      if (v === 'recipe') return false; // お題の品は資料室のレシピ帳から作る(12/29)
      if (v === 'research' && (!state.quest.active || state.quest.done || state.quest.failed)) return false;
      return true;
    });
  }

  // 次の仕事の予約。今の役割が終わったら切り替わる(疲れたら休んで続ける役割なら、今の仕事を片づけた所で)
  function renderNext(w) {
    const n = state.nextPlans[w.id];
    let h = '<details' + openAttr('next-' + w.id) + '><summary class="muted">次の仕事を予約' + (n ? '(' + esc(G.planLabel(n)) + ')' : '') + '</summary><div class="row">';
    h += '<select data-act="next-action" data-w="' + w.id + '"><option value="">なし</option>';
    actionsFor(w.id).forEach((v) => { h += '<option value="' + v + '"' + (n && n.action === v ? ' selected' : '') + '>' + ACTIONS[v] + '</option>'; });
    h += '</select>';
    if (n && (n.action === 'craft' || n.action === 'mass')) {
      h += '<select data-act="next-base" data-w="' + w.id + '">';
      state.unlocked.bases.forEach((b) => { h += '<option value="' + b + '"' + (n.base === b ? ' selected' : '') + '>' + D.BASES[b].name + '</option>'; });
      h += '</select>';
    }
    if (n && n.action === 'recipe') {
      h += '<select data-act="next-recipe" data-w="' + w.id + '">';
      knownRecipes().forEach((r) => { h += '<option value="' + r + '"' + (n.recipe === r ? ' selected' : '') + '>' + D.RECIPES[r].name + '</option>'; });
      h += '</select>';
    }
    if (n && n.action !== 'rest') {
      h += '<select data-act="next-until" data-w="' + w.id + '">';
      const nopts = untilOptions(n.action);
      if (n.until && !nopts.includes(n.until)) nopts.push(n.until);
      nopts.forEach((u) => { h += '<option value="' + u + '"' + (n.until === u ? ' selected' : '') + '>' + untilLabel(n.action, u) + '</option>'; });
      h += '</select>';
    }
    const role = state.plans[w.id] || {};
    const when = role.until === 'cycle' || !role.until ? '今の仕事を片づけたら' : '今の役割が終わったら';
    return h + '</div><p class="muted">' + (n ? when + '「' + esc(G.planLabel(n)) + '」に入る。止めずに切り替わる' : '予約しておくと、今の役割が終わった所で止まらずに切り替わる') + '</p></details>';
  }

  function nextPlanFrom(wid, act, value) {
    const old = state.nextPlans[wid];
    const n = old ? JSON.parse(JSON.stringify(old)) : { until: 'cycle', aim: 'auto' };
    if (act === 'next-action') {
      if (!value) return null;
      n.action = value;
    } else if (act === 'next-base') n.base = value;
    else if (act === 'next-recipe') n.recipe = value;
    else if (act === 'next-until') n.until = value;
    if ((n.action === 'craft' || n.action === 'mass') && !state.unlocked.bases.includes(n.base)) n.base = state.unlocked.bases[0];
    if (n.action === 'recipe' && !n.recipe) n.recipe = knownRecipes().find((r) => !state.quest.made[r]) || knownRecipes()[0];
    if (n.action === 'copy' && !state.lots.some((l) => l.id === n.lotId) && state.lots.length) n.lotId = lotGroups()[0].lot.id;
    if (n.action === 'rest') n.until = 'full';
    else if (n.until === 'full') n.until = 'cycle';
    return n;
  }

  function renderStore() {
    return '<h2>品物(' + state.items.length + ')</h2>' + itemList(false) + renderMaterials() + renderOutgoing() + renderLots();
  }

  // 素材(作者「素材も倉庫で見た記憶なくて」)。数は個性のある素材も含む
  function renderMaterials() {
    const ms = Object.keys(D.MATERIALS);
    let h = '<h2>素材(' + ms.reduce((a, m) => a + (state.materials[m] || 0), 0) + ')</h2><ul class="items mats">';
    ms.forEach((m) => {
      const n = state.materials[m] || 0;
      h += '<li' + (n ? '' : ' class="muted"') + '>' + D.MATERIALS[m].name + ' <b>' + n + '</b> <span class="muted">' + D.MATERIALS[m].traits.map((t) => D.TRAITS[t].name).join('・') + '</span></li>';
    });
    const q = state.quest;
    const qm = Object.keys(q.mats || {}).filter((m) => q.mats[m]);
    if (qm.length) h += '<li>お題の素材: ' + qm.map((m) => D.QUEST_MATS[m].name + ' <b>' + q.mats[m] + '</b>').join('、') + '</li>';
    return h + '</ul><p class="muted">足りない分は、作る時に町の店で自動で買う。個性のある素材は下に。</p>';
  }

  // 最近出ていった品(作者「作ったものが倉庫に入っていない気がする」)。町の自動で出ていった物も見えるように
  function renderOutgoing() {
    const out = state.outgoing.slice().reverse();
    let h = '<h2>最近出ていった品</h2>';
    if (!out.length) return h + '<p class="muted">まだない。売ったり納めたりすると、ここに残る。</p>';
    const row = (o) => '<li><span class="muted">ターン' + o.turn + '</span> ' + esc(o.name) + '(' + esc(qName(o.quality)) + ')' + (o.random ? '<span class="muted">でたらめ品</span>' : '') + ' → ' + esc(o.to) + '</li>';
    h += '<ul class="items">' + out.slice(0, 8).map(row).join('') + '</ul>';
    if (out.length > 8) h += '<details' + openAttr('outgoing') + '><summary class="muted">もっと前(' + (out.length - 8) + ')</summary><ul class="items">' + out.slice(8).map(row).join('') + '</ul></details>';
    return h + '<p class="muted">町の自動(納品・物納・売る)の設定は町のタブ。売るのは、止めてから進め始めた時だけ。非売品と、依頼に任せて作った取り置きは、自動では動かさない。</p>';
  }

  // 資料室(作者「資料室みたいな感じです設計書置き場もあると良き」): レシピ帳・設計書・集めた情報
  let libSection = 'recipes';
  function renderLibrary() {
    const secs = [['recipes', 'レシピ帳(お題)'], ['designs', '設計書'], ['notes', '集めた情報']];
    let h = '<div class="row">' + secs.map(([id, label]) => '<button class="chip' + (libSection === id ? ' on' : '') + '" data-act="lib" data-s="' + id + '">' + label + '</button>').join('') + '</div>';
    if (libSection === 'recipes') return h + renderRecipes();
    if (libSection === 'designs') return h + renderDesigns();
    return h + renderNotes();
  }

  function renderDesigns() {
    const scene = { home: '家・町', carry: '持ち歩き', fight: '戦う' };
    let h = '<h2>設計書</h2><p class="muted">作れる物の設計書。素材の枠と、その物に良い特性・困る特性</p>';
    state.unlocked.bases.forEach((b) => {
      const base = D.BASES[b];
      const traits = Object.keys(D.TRAITS);
      const good = traits.filter((t) => G.traitScore(b, t) > 0).map((t) => D.TRAITS[t].name);
      const bad = traits.filter((t) => G.traitScore(b, t) < 0).map((t) => D.TRAITS[t].name);
      const slots = base.slots.map((o) => o.map((m) => (m ? D.MATERIALS[m].name : 'なし')).join('か')).join(' ＋ ');
      h += '<div class="card"><b>' + esc(base.name) + '</b><table class="card-t"><tr><th>使う場面</th><td>' + scene[base.scene] + '</td></tr><tr><th>素材</th><td>' + esc(slots) + '</td></tr><tr><th>良い</th><td>' + esc(good.join('・')) + '</td></tr><tr><th>困る</th><td>' + esc(bad.join('・')) + '</td></tr></table></div>';
    });
    const known = knownRecipes();
    if (known.length) {
      h += '<h2>お題の設計書</h2>';
      known.forEach((r) => { h += '<div class="card"><b>' + esc(D.RECIPES[r].name) + '</b>' + (state.quest.made[r] ? ' <span class="good">できた</span>' : '') + '<br>' + esc(D.RECIPES[r].how) + '</div>'; });
    }
    const locked = Object.keys(D.BASES).filter((b) => !state.unlocked.bases.includes(b));
    if (locked.length) h += '<p class="muted">まだ無い設計書: ' + locked.map((b) => D.BASES[b].name).join('・') + '</p>';
    return h;
  }

  function renderNotes() {
    const notes = state.log.filter((l) => l.kind === 'info' && !l.text.includes('役に立たなかった')).slice().reverse();
    let h = '<h2>集めた情報</h2>';
    if (state.facts.length) h += '<div class="worker"><b>わかったこと</b><br>' + state.facts.map(esc).join('<br>') + '</div>';
    if (!notes.length && !state.facts.length) return h + '<p class="muted">まだ何もない。調べもの、ギルドの噂、森の報告で増える。</p>';
    h += '<div class="log">' + notes.map((l) => '<p class="info">ターン' + l.turn + ' ' + esc(l.text) + '</p>').join('') + '</div>';
    return h;
  }

  // 倉庫の素材: 同じ個性はまとめ、タグで絞り込み、お気に入りに印
  let lotFilter = 'all';
  function renderLots() {
    const groups = lotGroups();
    let h = '<h2>個性のある素材(' + state.lots.length + ')</h2>';
    if (!groups.length) return h + '<p class="muted">採取や森の素材集めで手に入る。</p>';
    const tagCount = {};
    groups.forEach((g) => g.tags.forEach((t) => { tagCount[t] = (tagCount[t] || 0) + g.ids.length; }));
    const tags = Object.keys(tagCount).sort((a, b) => (b.startsWith('★') ? 1 : 0) - (a.startsWith('★') ? 1 : 0) || tagCount[b] - tagCount[a]);
    h += '<div class="row tags"><button class="chip' + (lotFilter === 'all' ? ' on' : '') + '" data-act="lot-filter" data-f="all">すべて</button>';
    tags.forEach((t) => { h += '<button class="chip' + (lotFilter === t ? ' on' : '') + '" data-act="lot-filter" data-f="' + esc(t) + '">' + esc(t) + '(' + tagCount[t] + ')</button>'; });
    h += '</div><ul class="items">';
    groups.filter((g) => lotFilter === 'all' || g.tags.includes(lotFilter)).forEach((g) => {
      h += '<li><button class="fav' + (g.fav ? ' on' : '') + '" data-act="fav" data-k="' + esc(g.key) + '" aria-label="お気に入り">' + (g.fav ? '★' : '☆') + '</button> ' + esc(g.name) + ' ×' + g.ids.length +
        ' <span class="muted">' + esc(g.tags.filter((t) => !t.startsWith('★')).join('・')) + '</span></li>';
    });
    return h + '</ul><p class="muted">★お気に入りは、作る時と複製で先に使う。それ以外は、その物に良い個性から使う</p>';
  }

  // 同じ個性の素材をまとめる
  function lotGroups() {
    const map = {};
    state.lots.forEach((l) => {
      const key = l.mat + ':' + l.extra.join(',');
      if (!map[key]) map[key] = { lot: l, key: G.lotKey(l), name: G.lotName(l), ids: [], tags: G.lotTags(state, l), fav: G.isFavorite(state, l) };
      map[key].ids.push(l.id);
    });
    return Object.values(map).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || b.ids.length - a.ids.length);
  }

  function knownRecipes() { return Object.keys(D.RECIPES).filter((r) => G.knows(state, 'how:' + r)); }

  // レシピ帳: お題ごとのカード(作者の形: 目的・作り方・素材・道具・期日)
  function renderRecipes() {
    const q = state.quest;
    let h = '<h2>レシピ帳(お題)</h2>';
    if (!q.active) return h + '<p class="muted">まだお題はない。</p>';
    h += '<div class="worker"><b>お題「' + esc(D.QUEST.title) + '」</b>(' + esc(D.QUEST.who) + ')<br>' + esc(D.QUEST.text) + '<br><span class="muted">期日: ' + esc(D.QUEST.deadlineText) + '・報酬' + D.QUEST.reward + '銀貨。行き方はどちらか1つを揃えればいい</span>';
    if (q.done) h += '<p class="good">果たした(' + esc(D.QUEST.routes[q.doneRoute].name) + ')</p>';
    else if (q.failed) h += '<p class="bad">期日に間に合わなかった</p>';
    else {
      const ready = Object.keys(D.QUEST.routes).some((r) => G.routeReady(state, r));
      h += '<div class="row"><button class="main" data-act="quest-deliver"' + (ready ? '' : ' disabled') + '>領主に納める</button></div>';
    }
    h += '</div>';
    if (!q.done && !q.failed) h += studyHtml();
    Object.keys(D.QUEST.routes).forEach((rid) => {
      const route = D.QUEST.routes[rid];
      const on = q.route === rid;
      h += '<h2>' + esc(route.name) + ' <span class="muted">' + esc(route.text) + '</span></h2>';
      if (!q.done && !q.failed) h += '<div class="row">' + (on ? '<span class="good">この行き方で調べている</span>' : '<button data-act="route" data-r="' + rid + '">この行き方で行く</button>') + '</div>';
      route.recipes.forEach((id) => { h += recipeCard(id); });
    });
    h += '<p class="muted">分からない所は、工房の「調べもの」、ギルドの噂、森の報告で埋まっていく。お題の素材は、ありかが分かるとギルドに頼める。</p>';
    return h;
  }

  function recipeCard(id) {
    const r = D.RECIPES[id];
    const q = state.quest;
    const how = G.knows(state, 'how:' + id);
    const rows = [['目的', r.purpose], ['作り方', how ? r.how : '分からない']];
    let mats = '';
    if (!how) mats = '分からない';
    const parts = [];
    Object.keys(r.mats).forEach((m) => {
      const qm = D.QUEST_MATS[m];
      if (qm) {
        const where = G.knows(state, 'where:' + m);
        if (how || where) parts.push(qm.name + '×' + r.mats[m] + '(手元' + q.mats[m] + ')' + '・' + (where ? qm.where : '場所は分からない'));
      } else if (how) {
        parts.push(D.MATERIALS[m].name + '×' + r.mats[m]);
      }
    });
    if (parts.length) mats = (how ? '' : '分からない<br>') + parts.map(esc).join('<br>');
    if (how) {
      const normal = Object.keys(r.mats).filter((m) => D.MATERIALS[m]);
      const rec = G.recommendLots(state, null, []).filter((g) => normal.includes(g.key.split(':')[0])).slice(0, 2);
      if (rec.length) mats += '<br><span class="muted">おすすめ: ' + esc(rec.map((g) => (g.fav ? '★' : '') + g.name + '×' + g.count).join('、')) + '</span>';
    }
    rows.push(['素材', mats]);
    rows.push(['道具', r.tool ? '炉 ' + D.QUALITIES[G.qualityIndex(r.tool)].name + '以上' : 'なし']);
    rows.push(['期日', D.QUEST.deadlineText]);
    let h = '<div class="card' + (q.made[id] ? ' made' : '') + '"><b>' + esc(r.name) + '</b>' + (q.made[id] ? ' <span class="good">できた</span>' : '') + '<table class="card-t">';
    rows.forEach(([k, v]) => { h += '<tr><th>' + k + '</th><td>' + (k === '素材' ? v : esc(v)) + '</td></tr>'; });
    h += '</table>';
    if (!q.made[id] && how && q.active && !q.done && !q.failed) {
      const lack = G.recipeMissing(state, id);
      const t = G.tierDef(D.SMITH.recipeTier);
      const have = G.pointsAvail(state, t.id, true);
      if (have < D.SMITH.recipeCost) lack.push(t.name + 'のポイントが' + D.SMITH.recipeCost + 'つ要る(倉に' + have + ')');
      h += '<div class="row"><button data-act="make-recipe" data-r="' + id + '"' + (lack.length ? ' disabled' : '') + '>作る(' + t.name + D.SMITH.recipeCost + ')</button>' + (lack.length ? '<span class="muted">' + esc(lack.join('、')) + '</span>' : '') + '</div>';
    }
    return h + '</div>';
  }

  function itemList(selling) {
    if (state.items.length === 0) return '<p class="muted">まだ何もない。</p>';
    let h = '<ul class="items">';
    // 同じ名前・同じ品質の品はまとめて出す
    const seen = {};
    const groups = [];
    state.items.slice().reverse().forEach((x) => {
      const k = x.name + '|' + x.quality + '|' + (x.score || '') + '|' + (x.random ? 1 : 0) + '|' + (x.notForSale ? 1 : 0) + '|' + (x.forLord ? 1 : 0) + '|' + (G.reservedFor(state, x) || '');
      if (seen[k]) { seen[k].n++; seen[k].ids.push(x.id); return; }
      seen[k] = { x, n: 1, ids: [x.id] };
      groups.push(seen[k]);
    });
    groups.forEach(({ x, n, ids }) => {
      const hidden = G.hiddenTraits(x);
      const nfs = x.base === 'furnace' || x.forLord ? '' : '<label class="chk nfs"><input type="checkbox" data-act="nfs" data-ids="' + ids.join(',') + '"' + (x.notForSale ? ' checked' : '') + '> 非売品</label>';
      const rsv = G.reservedFor(state, x);
      h += '<li class="item-row"><div class="item-main">' + (rsv ? '<span class="next">取り置き: ' + esc(G.requestDef(rsv).who) + '</span> ' : '') + '<span class="q-' + x.quality + '">[' + qName(x.quality) + (x.score !== undefined ? ' ' + x.score : '') + ']</span> ' + esc(x.name) + (n > 1 ? ' <b>×' + n + '</b>' : '') +
        // 名前に出ない個性(4つ目から)は、詳細でレア度とLvを見せる(作者「4つ目以降はアイテムの詳細見ないとわからない」)
        (x.traits.length ? ' <details class="traits"><summary class="muted">個性' + x.traits.length + (hidden.length ? '(名前に出ないもの' + hidden.length + ')' : '') + '</summary>' +
          x.traits.map((t) => '<span class="trait r-' + ((D.TRAITS[t].rarity) || 'normal') + '">' + esc(D.TRAITS[t].name) + (G.traitLvOf(x, t) > 1 ? ' Lv' + G.traitLvOf(x, t) : '') + '<small>' + G.traitRarity(t).name + '</small></span>').join('') + '</details>' : '') +
        (x.notes && x.notes.length ? ' <span class="muted">※' + esc(x.notes.join('、')) + '</span>' : '');
      if (selling && !x.notForSale && !x.forLord) h += '<div class="row"><button data-act="sell" data-id="' + x.id + '"' + (state.soldThisTurn >= D.ECONOMY.sellLimit ? ' disabled' : '') + '>売る ' + G.sellPrice(state, x) + '</button></div>';
      else if (!selling && x.base === 'furnace') h += '<div class="row"><button data-act="furnace" data-id="' + x.id + '">工房に据える</button><span class="muted">据えると品質+' + G.furnaceBonusOf(x) + '(今の炉は+' + G.furnaceBonus(state) + ')</span></div>';
      h += '</div>' + nfs + '</li>';
    });
    return h + '</ul>';
  }

  function renderTown() {
    const B = D.REQUEST_BOARD;
    let h = '<h2>受けた依頼(' + state.requests.length + '/' + B.limit + ')</h2><p class="muted">工房のランク <b>' + G.rankOf(state) + '</b>(こなした依頼 ' + (state.stats.requestsDone || 0) + '件)。受けて期限を過ぎると町の声が下がる。受けていない依頼では下がらない</p>';
    if (state.requests.length === 0) h += '<p class="muted">いまはない。下の掲示板から選ぶ。</p>';
    state.requests.forEach((r) => {
      const def = G.requestDef(r.id);
      const cond = [D.BASES[def.base].name + '×' + def.count].concat(def.traits.map((t) => '「' + D.TRAITS[t].name + '」')).concat((def.noTraits || []).map((t) => '「' + D.TRAITS[t].name + '」なし'));
      const ok = state.items.filter((x) => G.matchesRequest(def, x) && (!G.reservedFor(state, x) || G.reservedFor(state, x) === r.id));
      h += '<div class="worker">' + (r.urgent ? '<span class="badge">緊急</span> ' : '') + '<b>' + esc(def.who) + '</b>「' + esc(def.text) + '」<br><span class="muted">' + esc(cond.join('・')) + (def.tier ? '・' + G.tierDef(def.tier).name + '以上' : '') + '・報酬' + (r.reward || G.rewardOf(def, r.urgent)) + '銀貨・あと' + (r.due - state.turn + 1) + 'ターン</span>';
      const rec = G.recommendLots(state, def.base, def.traits).slice(0, 3);
      if (rec.length) h += '<span class="muted">おすすめ素材: ' + esc(rec.map((g) => (g.fav ? '★' : '') + g.name + '×' + g.count).join('、')) + '</span>';
      const o = G.requestOrder(state, r.id);
      const chk = o.count > 0 ? G.makeOrderCheck(state, o) : {};
      h += '<div class="row"><button data-act="req" data-r="' + r.id + '"' + (ok.length >= def.count ? '' : ' disabled') + '>納品(合う品' + ok.length + ')</button>' +
        (o.count > 0 ? '<button data-act="make-req" data-r="' + r.id + '"' + (chk.error ? ' disabled' : '') + '>作って納める(' + G.tierDef(o.tier).name + o.count + (chk.buy ? '・素材' + chk.buy + '銀貨' : '') + ')</button>' + (chk.error ? '<span class="muted">' + esc(chk.error) + '</span>' : '') : '') + '</div></div>';
    });
    const st = state.settings;
    const box = (k, label) => '<label class="chk"><input type="checkbox" data-act="setting" data-k="' + k + '"' + (st[k] ? ' checked' : '') + '> ' + label + '</label>';
    h += '<h2>掲示板</h2><p class="muted">全部は受けきれない数が並ぶ。受けなければ、そのうち剥がれる(減点なし)。緊急は' + B.urgentDeadline + 'ターンで、報酬は' + B.urgentRate + '倍</p>';
    h += '<div class="row">' + box('kuroPicks', 'クロに任せる(倉のポイントで作れる依頼を、クロが選んで受けて作る。足りない素材は割高で買ってくる)') + '</div>';
    h += '<div class="row"><span>クロに任せても倉に残す分:</span>' + D.TIERS.filter((t) => !t.joint && !t.lordOnly).map((t) => {
      const n = G.keepOf(state, t.id);
      return '<span class="keep">' + t.name + ' <button class="mini" data-act="kuro-keep" data-t="' + t.id + '" data-d="-1"' + (n <= 0 ? ' disabled' : '') + '>−</button> <b>' + n + '</b> <button class="mini" data-act="kuro-keep" data-t="' + t.id + '" data-d="1">＋</button></span>';
    }).join(' ') + '<span class="muted">(領主の品の分など。この数より減るなら、クロは手を付けない)</span></div>';
    if (!state.offers.length) h += '<p class="muted">いまは貼られていない。</p>';
    state.offers.forEach((o) => {
      const def = G.requestDef(o.id);
      const locked = G.offerLocked(state, def);
      const cond = [D.BASES[def.base].name + '×' + def.count].concat(def.traits.map((t) => '「' + D.TRAITS[t].name + '」')).concat((def.noTraits || []).map((t) => '「' + D.TRAITS[t].name + '」なし'));
      const full = state.requests.length >= B.limit;
      h += '<div class="worker offer' + (locked ? ' locked-offer' : '') + '">' + (locked ? '<span class="lock">🔒 ' + esc(def.rank) + 'ランクから</span> ' : '') + (o.urgent ? '<span class="badge">緊急</span> ' : '') +
        '<b>' + esc(def.who) + '</b>「' + esc(def.text) + '」<br><span class="muted">' + esc(cond.join('・')) + (def.tier ? '・' + G.tierDef(def.tier).name + '以上' : '') + '・報酬' + o.reward + '銀貨・' + (o.urgent ? B.urgentDeadline : D.REQUEST_DEADLINE) + 'ターン以内・掲示はあと' + (o.until - state.turn + 1) + 'ターン</span>' +
        (locked ? '' : '<div class="row"><button data-act="accept" data-r="' + o.id + '"' + (full ? ' disabled' : '') + '>受ける</button>' + (full ? '<span class="muted">受けられるのは' + B.limit + '件まで</span>' : '') + '</div>') + '</div>';
    });
    h += '<h2>町のことを自動で</h2><div class="row">' + box('autoDeliver', '合う品があれば依頼に納品') + box('autoLord', '物納に納める') + box('autoQuest', 'お題の品がそろったら納める') + box('autoSell', '余った品を売る(止めてから▶か1ターンを押した時に' + D.ECONOMY.sellLimit + '点まで。非売品と取り置きは売らない)') + '</div>';
    const merchant = state.turn <= (state.merchantUntil || 0);
    h += '<h2>市場</h2><p class="muted">このターンはあと' + Math.max(0, D.ECONOMY.sellLimit - state.soldThisTurn) + '点売れる。同じ物ばかり売ると値が下がる。売り上げの1割は自動で納税' + (merchant ? '。<b>夏の市: 良質以上は高く売れる</b>' : '') + '</p>';
    h += itemList(true);
    h += '<h2>店</h2>';
    if (state.unlocked.bases.includes('furnace') && !state.shopFurnaceSold) {
      h += '<div class="worker">良い炉(良質)が1台だけある。工房に据えると品質が上がる<div class="row"><button data-act="shop-furnace"' + (state.money >= D.SHOP_FURNACE.price ? '' : ' disabled') + '>買う ' + D.SHOP_FURNACE.price + '銀貨</button></div></div>';
    }
    h += '<details' + openAttr('store') + '><summary class="muted">素材を買う(作る時に足りない分は自動で買う)</summary><div class="row">';
    Object.keys(D.MATERIALS).forEach((m) => {
      const mt = D.MATERIALS[m];
      h += '<span class="worker">' + mt.name + ' <b>' + (state.materials[m] || 0) + '</b> <span class="muted">' + mt.traits.map((t) => D.TRAITS[t].name).join('・') + '</span><br><button data-act="buy" data-m="' + m + '" data-n="1">+1 (' + mt.price + ')</button> <button data-act="buy" data-m="' + m + '" data-n="5">+5</button></span>';
    });
    return h + '</div></details>';
  }

  function renderGuild() {
    let h = '<h2>ギルドの掲示板(南の森の外周)</h2>';
    if (!state.unlocked.board) return h + '<p class="muted">まだ掲示板がない。</p>';
    if (state.quest.active && !state.quest.done && !state.quest.failed) {
      h += '<div class="row"><button data-act="rumor"' + (state.quest.rumorTurn === state.turn || state.money < D.RUMOR_COST ? ' disabled' : '') + '>酒場で噂を聞く(' + D.RUMOR_COST + '銀貨、1ターン1回)</button><span class="muted">お題の手がかりが聞けることがある</span></div>';
      const asks = (state.quest.guildAsks || []).length;
      h += '<div class="row"><button data-act="guild-study"' + (state.money < D.QUEST_STUDY.guildFee ? ' disabled' : '') + '>調べを頼む(' + D.QUEST_STUDY.guildFee + '銀貨)</button><span class="muted">1つ頼むと、' + D.QUEST_STUDY.guildWeeks + '週で必ず1つ分かる' + (asks ? '。頼んでいる分 ' + asks : '') + '。何もしなくても、週に' + Math.round(D.QUEST_STUDY.naturalRate * 100) + '%ずつ町の噂で分かっていく</span></div>';
    }
    const posted = state.board.find((b) => b.status === 'posted');
    if (posted) {
      const job = G.boardJobs(state).find((j) => j.id === posted.job) || D.BOARD_JOBS.find((j) => j.id === posted.job) || { text: 'お題の素材集め' };
      h += '<p>貼り出し中:「' + esc(job.text) + '」<span class="muted">期日まであと' + (posted.due - state.turn) + 'ターン。誰が受けるかは分からない</span></p>';
    } else {
      h += '<div class="row"><span class="muted">持たせる品:</span><select data-act="lend"><option value="">なし</option>';
      state.items.forEach((x) => { h += '<option value="' + x.id + '">' + esc(x.name) + '</option>'; });
      h += '</select></div><div class="row">';
      G.boardJobs(state).forEach((j) => { h += '<button data-act="post" data-j="' + j.id + '"' + (state.money >= j.fee ? '' : ' disabled') + '>' + esc(j.text) + '(' + j.fee + ')</button>'; });
      h += '</div><p class="muted">持たせた品は冒険者の物になる。良い外套や剣なら奥まで行ける。' + (state.unlocked.deep ? '' : 'いまは外周5階まで。') + '</p>';
    }
    h += '<details' + openAttr('forest') + '><summary class="muted">南の森の記録(外周' + state.forest.reached + '階まで)</summary><table><tr><th>階</th><th>攻略回数</th><th>踏破率</th><th>宝箱回収率</th><th>撃破数</th></tr>';
    for (let f = 1; f <= 10; f++) {
      const r = state.forest.floors[f];
      h += '<tr><td>' + f + '</td>' + (r ? '<td>' + r.runs + '</td><td>' + r.clear + '%</td><td>' + r.chest + '%</td><td>' + r.kills + '</td>' : '<td colspan="4" class="muted">まだ</td>') + '</tr>';
    }
    h += '</table></details>';
    if (state.facts.length) h += '<p><b>わかったこと</b><br>' + state.facts.map(esc).join('<br>') + '</p>';
    const reports = state.log.filter((l) => l.kind === 'report').slice(-3).reverse();
    if (reports.length) h += '<h2>最近の報告</h2><div class="log">' + reports.map((l) => '<p class="report">' + esc(l.text) + '</p>').join('') + '</div>';
    return h;
  }

  function renderManor() {
    const lord = state.lord;
    let h = '<h2>領主の館</h2>';
    if (state.quest.active && !state.quest.done && !state.quest.failed) {
      h += '<div class="worker"><b>お題「' + esc(D.QUEST.title) + '」</b><br>' + esc(D.QUEST.text) + '<br><span class="muted">期日は' + esc(D.QUEST.deadlineText) + '。' +
        (state.unlocked.library ? '作り方と素材は資料室のレシピ帳に' : '設計書が手に入ったら、資料室にレシピ帳を置く') + '</span></div>';
    }
    if (!state.unlocked.lord) {
      h += '<p class="muted">まだ領主からの依頼はない。</p>';
    } else {
      h += '<div class="worker"><b>物納</b><br>' + esc(D.LORD_ORDER.text) + '<br><span class="muted">剣' + lord.delivered.sword + '/' + D.LORD_ORDER.needs.sword + '・鎧' + lord.delivered.armor + '/' + D.LORD_ORDER.needs.armor + '。果たすと給料が上がる。良い品は領主の信頼が上がる</span>';
      if (lord.done) h += '<p class="good">果たした</p>';
      else if (lord.failed) h += '<p class="bad">揃わなかった</p>';
      else {
        const ok = state.items.filter((x) => G.lordEligible(x) && G.autoUsable(state, x, 'lord')).filter((x) => lord.delivered[x.base] < D.LORD_ORDER.needs[x.base]);
        h += '<div class="row"><button data-act="lord"' + (ok.length ? '' : ' disabled') + '>倉庫から納める(' + ok.length + '点)</button></div>';
      }
      h += '</div>';
    }
    h += '<p>給料 ' + G.salaryOf(state) + '銀貨/ターン。クロのお菓子代 ' + D.ECONOMY.snackCost + '銀貨/ターン。これまでの納税 ' + state.stats.taxed + '銀貨</p>';
    h += '<p class="muted">評判: 領主の信頼は物納と納品の質、町の声は町の依頼、外の評判は森の探索と物納で上がる。</p>';
    h += '<details' + openAttr('log') + '><summary>工房の日誌(これまでの記録)</summary><div class="log">';
    let turn = null;
    state.log.slice().reverse().forEach((l) => {
      if (l.turn !== turn) { turn = l.turn; h += '<p class="turnhead">ターン' + turn + '</p>'; }
      h += '<p class="' + (l.kind === 'report' ? 'report' : '') + '">' + esc(l.text) + '</p>';
    });
    h += '</div></details><div class="row"><button data-act="reset">はじめから</button></div>';
    return h;
  }

  // ---- 歩み: 週ごとの線と節目、収支の帳面(作者「CIVのクリア後のグラフ」「一部軌跡を表示してくれる」) ----
  const LINE_COLORS = ['#7a4b1e', '#1f5f8a', '#2f6b2f', '#a3361b'];
  function lineChart(title, series, hist, steps) {
    const W = 560, H = 140, L = 40, R = 8, T = 14, B = 20;
    const n = hist.length;
    const vals = series.reduce((a, s) => a.concat(s.values.filter((v) => v !== undefined)), []);
    let lo = Math.min(0, ...vals), hi = Math.max(1, ...vals);
    if (hi === lo) hi = lo + 1;
    const x = (i) => L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1));
    const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    let g = '<figure class="chart"><figcaption>' + esc(title) + '</figcaption><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title) + '">';
    g += '<line class="axis" x1="' + L + '" y1="' + y(lo) + '" x2="' + (W - R) + '" y2="' + y(lo) + '"/>';
    g += '<text class="tick" x="' + (L - 4) + '" y="' + (y(hi) + 4) + '" text-anchor="end">' + Math.round(hi) + '</text>';
    g += '<text class="tick" x="' + (L - 4) + '" y="' + (y(lo) + 4) + '" text-anchor="end">' + Math.round(lo) + '</text>';
    g += '<text class="tick" x="' + L + '" y="' + (H - 4) + '">' + hist[0].turn + '週</text>';
    g += '<text class="tick" x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end">' + hist[n - 1].turn + '週</text>';
    steps.forEach((st) => {
      const i = hist.findIndex((h) => h.turn === st.turn);
      if (i < 0) return;
      g += '<line class="step" x1="' + x(i) + '" y1="' + T + '" x2="' + x(i) + '" y2="' + y(lo) + '"><title>' + st.turn + '週目: ' + esc(st.texts.join(' / ')) + '</title></line>';
      g += '<circle class="step-dot" cx="' + x(i) + '" cy="' + (T - 6) + '" r="6"/><text class="step-n" x="' + x(i) + '" y="' + (T - 2) + '" text-anchor="middle">' + st.n + '</text>';
    });
    series.forEach((s, k) => {
      const pts = s.values.map((v, i) => (v === undefined ? null : x(i) + ',' + y(v))).filter(Boolean);
      if (pts.length) g += '<polyline fill="none" stroke="' + LINE_COLORS[k % LINE_COLORS.length] + '" stroke-width="2" points="' + pts.join(' ') + '"/>';
    });
    g += '</svg><div class="legend">' + series.map((s, k) => '<span><i style="background:' + LINE_COLORS[k % LINE_COLORS.length] + '"></i>' + esc(s.name) + '</span>').join('') + '</div></figure>';
    return g;
  }
  function renderHistory() {
    const hist = state.history || [];
    if (!hist.length) return '<h2>工房の歩み</h2><p class="muted">まだ記録が無い。1週進めると、週の終わりに1行ずつ残る。</p>';
    const rep = G.report(state);
    // 節目は週ごとにまとめて番号を振る(線の上の印と、下の一覧が同じ番号)
    const steps = [];
    rep.steps.forEach((st) => {
      const last = steps[steps.length - 1];
      if (last && last.turn === st.turn) last.texts.push(st.text);
      else steps.push({ turn: st.turn, texts: [st.text], n: steps.length + 1 });
    });
    const workers = D.WORKERS.filter((w) => hist.some((h) => h.skills[w.id] !== undefined));
    let h = '<h2>工房の歩み<span class="muted">(' + hist.length + '週分)</span></h2>';
    h += lineChart('銀貨', [{ name: '所持金', values: hist.map((x) => x.money) }], hist, steps);
    h += lineChart('腕', workers.map((w) => ({ name: w.name, values: hist.map((x) => x.skills[w.id]) })), hist, steps);
    h += lineChart('評判', [{ name: '領主の信頼', values: hist.map((x) => x.rep.lord) }, { name: '町の声', values: hist.map((x) => x.rep.town) }, { name: '外の評判', values: hist.map((x) => x.rep.outer) }], hist, steps);
    h += '<ol class="steps">' + steps.map((st) => '<li value="' + st.n + '"><b>' + st.turn + '週目</b> ' + st.texts.map(esc).join('。') + '</li>').join('') + '</ol>';
    h += '<h2>収支の帳面</h2><table class="ledger"><tr><th>項目</th><th>銀貨</th></tr>';
    h += '<tr><td>はじめの所持金</td><td>' + rep.startMoney + '</td></tr>';
    rep.lines.forEach((l) => { h += '<tr><td>' + esc(l.label) + '</td><td class="' + (l.amount < 0 ? 'bad' : 'good') + '">' + (l.amount > 0 ? '+' : '') + l.amount + '</td></tr>'; });
    h += '<tr><th>入り / 出</th><th>+' + rep.income + ' / -' + rep.spend + '</th></tr><tr><th>いまの所持金</th><th>' + rep.money + '</th></tr></table>';
    const r = rep.records;
    const rec = [];
    if (r.bestSale) rec.push('いちばん高く売れた品: ' + esc(r.bestSale.name) + '(' + r.bestSale.amount + '銀貨、' + r.bestSale.turn + '週目)');
    if (r.bestWeekSales) rec.push('いちばん稼いだ週: ' + r.bestWeekSales.turn + '週目(売上と依頼で' + r.bestWeekSales.amount + '銀貨)');
    if (r.bestMoney) rec.push('いちばん持っていた銀貨: ' + r.bestMoney.amount + '(' + r.bestMoney.turn + '週目)');
    if (rec.length) h += '<p>' + rec.join('<br>') + '</p>';
    // 相手ごとのお金(裏帳簿。作者「どの所属にどれだけお金落としたまたはもらったかは裏でみえるように」)
    if (rep.parties.length) {
      h += '<details class="box"' + openAttr('parties') + '><summary>裏帳簿(相手ごとのお金)</summary><table class="ledger"><tr><th>相手</th><th>もらった</th><th>払った</th></tr>';
      rep.parties.forEach((p) => { h += '<tr><td>' + esc(p.name) + '</td><td class="good">' + (p.got ? '+' + p.got : '') + '</td><td class="bad">' + (p.paid ? '-' + p.paid : '') + '</td></tr>'; });
      h += '</table><p class="muted">税と給料は領主。素材・お菓子・店の品は町の店にまとめた(仮)</p></details>';
    }
    h += '<div class="row"><button data-act="history-csv">記録をCSVで保存</button><span class="muted">週ごとの1行(お金の出入り・腕・採取・作った数・評判・節目)。表計算で開ける</span></div>';
    return h;
  }
  function loadNotes() {
    try { const a = JSON.parse(localStorage.getItem(NOTE_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  // 写真は大きいので、置き場がいっぱいなら古い記録の写真から外して入れ直す(文字と状態は残す)
  function saveNotes(list) {
    const keep = list.slice(-NOTE_MAX);
    for (;;) {
      try { localStorage.setItem(NOTE_KEY, JSON.stringify(keep)); return true; } catch (e) {
        const old = keep.find((x) => x.image);
        if (!old) return false;
        old.image = null;
        old.imageNote = '置き場がいっぱいで写真を外した';
      }
    }
  }
  // 画面の写真(作者「写真も撮れるように」12/31)。html2canvas(MIT、src/vendor)で、この端末の中で絵にする。どこにも送らない
  function snapNote(n) {
    const h2c = typeof window !== 'undefined' && window.html2canvas;
    if (!h2c || !document.body) { n.imageError = '写真の道具が読めなかった。文字と状態だけ残す'; return; }
    n.imaging = true;
    Promise.resolve().then(() => h2c(app, {
      scale: Math.min(1, NOTE_IMAGE_W / Math.max(1, app.scrollWidth || NOTE_IMAGE_W)),
      backgroundColor: '#f3efe6', logging: false,
      ignoreElements: (el) => !!(el.classList && el.classList.contains('note')),
    })).then((canvas) => {
      n.image = canvas.toDataURL('image/jpeg', 0.72);
    }).catch(() => { n.imageError = '写真を撮れなかった。文字と状態だけ残す'; })
      .then(() => { n.imaging = false; if (note === n) render(); });
  }
  function noteStamp(at) {
    const d = new Date(at);
    const pad = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }
  function downloadDataUrl(name, url) {
    if (typeof document === 'undefined' || !document.createElement) { flash = 'この画面では保存できない'; return; }
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 0);
  }
  function renderNote() {
    const n = loadNotes().length;
    let h = '<section class="box note"><h3>🐞 気づいたこと(' + note.turn + 'ターン目・' + esc((TABS.find((t) => t[0] === note.tab) || [0, note.tab])[1]) + 'のタブ)</h3>';
    h += '<p class="muted">押した時の画面の写真と文字、ゲームの状態をいっしょに残す。残すのはこの端末の中だけ(どこにも送らない)</p>';
    if (note.imaging) h += '<p class="muted">写真を撮っている……</p>';
    else if (note.image) h += '<div class="row"><img class="note-shot" src="' + note.image + '" alt="押した時の画面"><button data-act="note-photo">写真をファイルに保存</button></div>';
    else if (note.imageError) h += '<p class="muted">' + esc(note.imageError) + '</p>';
    h += '<textarea id="note-text" rows="4" placeholder="おかしかった所、こうしたい所"></textarea>';
    h += '<div class="row"><button data-act="note-save">残す</button><button data-act="note-cancel">やめる</button></div>';
    h += '<p class="muted">残した記録 ' + n + '件(' + NOTE_MAX + '件まで、古いものから消える)</p>';
    if (n) h += '<div class="row"><button data-act="note-export">まとめて書き出す</button><button data-act="note-clear">全部消す</button><span class="muted">書き出したファイルを、非公開の置き場か、チャットでクロに渡す</span></div>';
    return h + '</section>';
  }
  function downloadText(name, text, type) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) { flash = 'この画面では保存できない'; return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/csv;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function renderEnd() {
    const st = state.stats;
    const names = st.names.slice().sort((a, b) => b.length - a.length).slice(0, 5);
    let h = '<section class="box end"><h2>夏が終わった(試作はここまで)</h2>';
    h += '<p>銀貨 ' + state.money + '・作った数 ' + st.made + '・売った数 ' + st.sold + '・納品 ' + st.delivered + '・納税 ' + st.taxed + '・クロの改善 ' + st.improved + '</p>';
    h += '<p>お題「' + esc(D.QUEST.title) + '」は' + (state.quest.done ? '果たした(' + esc(D.QUEST.routes[state.quest.doneRoute].name) + ')' : '果たせなかった') + '</p>';
    h += '<p>評判 領主' + state.rep.lord + '・町' + state.rep.town + '・外' + state.rep.outer + '。物納は' + (state.lord.done ? '果たした' : '揃わなかった') + '。南の森は' + state.forest.reached + '階まで</p>';
    h += '<p><b>長い名前の品</b><br>' + names.map(esc).join('<br>') + '</p>';
    h += '<p>「歩み」のタブに、収支の帳面と工房の歩み(週ごとの線と節目)がある。</p>';
    h += '<p class="muted">また作りたくなったら、領主の館の「はじめから」。</p></section>';
    return h;
  }

  // ---- 操作 ----
  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    // 選ぶ欄とチェックの欄は change で扱う(click で描き直すと、チェックが付く前に戻ってしまう)
    if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    const act = el.dataset.act;
    if (auto && !AUTO_OK.includes(act)) return;
    if (act !== 'reset') resetArmed = false;
    if (act !== 'note-clear') noteClearArmed = false;
    if (act === 'note-open') {
      stopAuto();
      note = { at: new Date().toISOString(), turn: state.turn, tab, screen: String(app.innerText || app.textContent || '').slice(0, 20000) };
      snapNote(note);
      render();
      return;
    }
    if (act === 'note-photo') {
      if (note && note.image) downloadDataUrl('kobo-note-' + noteStamp(note.at) + '.jpg', note.image);
      render();
      return;
    }
    if (act === 'note-cancel') { note = null; render(); return; }
    if (act === 'note-save') {
      const ta = app.querySelector ? app.querySelector('#note-text') : null;
      const text = ta ? ta.value.trim() : '';
      if (!text) { flash = '何か書いてから「残す」'; render(); if (app.querySelector && app.querySelector('#note-text')) app.querySelector('#note-text').value = ''; return; }
      const list = loadNotes();
      const rec = Object.assign({}, note, { note: text, version: state.version, state: JSON.parse(JSON.stringify(state)) });
      delete rec.imaging;
      list.push(rec);
      flash = saveNotes(list) ? '残した(' + Math.min(list.length, NOTE_MAX) + '件目)。続きはそのまま遊べる' : '残せなかった(この端末の置き場がいっぱい)';
      note = null;
      render();
      return;
    }
    if (act === 'note-export') {
      const list = loadNotes();
      const d = new Date();
      downloadText('kobo-notes-' + noteStamp(d) + '.json', JSON.stringify({ kind: 'kobo-game-notes', exportedAt: d.toISOString(), notes: list }, null, 1), 'application/json;charset=utf-8');
      render();
      return;
    }
    if (act === 'note-clear') {
      if (!noteClearArmed) { noteClearArmed = true; flash = 'もう一度「全部消す」を押すと、残した記録が消える'; render(); return; }
      noteClearArmed = false;
      saveNotes([]);
      flash = '残した記録を消した';
      render();
      return;
    }
    if (act === 'end') {
      sinceTurn = null;
      sellOnStart();
      advance(true);
      const why = stopReason();
      if (why && !state.over) flash = why;
    } else if (act === 'lib') {
      libSection = el.dataset.s;
    } else if (act === 'lot-filter') {
      lotFilter = el.dataset.f;
    } else if (act === 'fav') {
      G.toggleFavorite(state, el.dataset.k);
      save();
    } else if (act === 'accept') {
      flash = G.acceptRequest(state, el.dataset.r) || '受けた。倉のポイントで「作って納める」';
      save();
    } else if (act === 'plan-order') {
      flash = G.setSmithOrder(state, el.dataset.w, el.dataset.o) || '';
      save();
    } else if (act === 'plan-now') {
      flash = G.applyNextNow(state, el.dataset.w) || '新しい計画に替えた。作り途中は捨てた';
      save();
    } else if (act === 'kuro-keep') {
      flash = G.setKuroKeep(state, el.dataset.t, G.keepOf(state, el.dataset.t) + Number(el.dataset.d)) || '';
      save();
    } else if (act === 'plan-count') {
      const a = Object.assign({}, G.planDraft(state, el.dataset.w).alloc);
      a[el.dataset.t] = Math.max(0, (a[el.dataset.t] || 0) + Number(el.dataset.d));
      flash = G.setSmithPlan(state, el.dataset.w, a) || '';
      save();
    } else if (act === 'mk-mat-auto') {
      delete mk.mats;
    } else if (act === 'mk-count') {
      mk.count = Math.max(1, mk.count + Number(el.dataset.d));
    } else if (act === 'make') {
      const r = G.makeItems(state, mk);
      flash = r.error || r.items.length + '個できた。倉庫にある';
      save();
    } else if (act === 'make-req') {
      const r = G.makeForRequest(state, el.dataset.r);
      flash = r.error || (r.delivered ? '作って納めた' : r.short ? '作ったが、条件に合わない品があった(あと' + r.short + '個)' : '');
      save();
    } else if (act === 'make-recipe') {
      flash = G.makeRecipe(state, el.dataset.r) || D.RECIPES[el.dataset.r].name + 'ができた';
      save();
    } else if (act === 'sign') {
      if (needAsk()) ask = { kind: 'sign', wid: el.dataset.w };
      else doPrefer(el.dataset.w);
    } else if (act === 'ask-no') {
      ask = null;
    } else if (act === 'ask-yes') {
      const a = ask;
      ask = null;
      const skip = app.querySelector('[data-act="ask-skip"]');
      if (skip && skip.checked) G.setSetting(state, 'skipPriorityAsk', true);
      if (a && a.kind === 'sign') doPrefer(a.wid);
      else if (a && a.kind === 'workshop') { doPrefer(a.wid); applyChange(a.wid, a.act, a.value, a.i); }
    } else if (act === 'play') {
      if (!state.over && !state.choice) sellOnStart();
      startAuto();
    } else if (act === 'pause') {
      stopAuto();
      flash = '止めた。工房で役割を変えたり、次の仕事を予約したりできる';
    } else if (act === 'history-csv') {
      downloadText('kobo-history.csv', '\uFEFF' + G.historyCsv(state));
    } else if (act === 'tab') {
      tab = el.dataset.tab;
      newTabs.delete(tab);
    } else if (act === 'route') {
      flash = G.setRoute(state, el.dataset.r) || '';
      save();
    } else if (act === 'quest-deliver') {
      const r = G.deliverQuest(state);
      if (r.error) flash = r.error;
      save();
    } else if (act === 'guild-study') {
      const r = G.askGuildStudy(state);
      flash = r.error || 'ギルドに調べを頼んだ。' + D.QUEST_STUDY.guildWeeks + '週で1つ分かる';
      save();
    } else if (act === 'rumor') {
      const r = G.hearRumor(state);
      flash = r.error || (r.piece ? '噂から、レシピ帳が1つ埋まった' : '……役に立たない噂だった');
      save();
    } else if (act === 'choose') {
      flash = G.resolveChoice(state, Number(el.dataset.i)) || '';
      save();
    } else if (act === 'mat-auto') {
      delete planOf(el.dataset.w).mats;
      commit(el.dataset.w);
    } else if (act === 'buy') {
      flash = G.buyMaterial(state, el.dataset.m, Number(el.dataset.n)) || '';
      save();
    } else if (act === 'shop-furnace') {
      flash = G.buyShopFurnace(state) || '買った。工房の倉庫から据えられる';
      save();
    } else if (act === 'sell') {
      const r = G.sellItem(state, Number(el.dataset.id));
      if (r.error) flash = r.error;
      save();
    } else if (act === 'furnace') {
      flash = G.installFurnace(state, Number(el.dataset.id)) || '';
      save();
    } else if (act === 'lord') {
      const r = G.deliverLord(state, state.items.filter((x) => G.lordEligible(x) && G.autoUsable(state, x, 'lord')).map((x) => x.id));
      if (r.error) flash = r.error;
      save();
    } else if (act === 'req') {
      const def = G.requestDef(el.dataset.r);
      // 合う品のうち、評価の低い物から出す
      const ok = state.items.filter((x) => G.matchesRequest(def, x) && (!G.reservedFor(state, x) || G.reservedFor(state, x) === el.dataset.r)).sort((a, b) => (G.reservedFor(state, b) ? 1 : 0) - (G.reservedFor(state, a) ? 1 : 0) || G.itemValue(a) - G.itemValue(b)).slice(0, def.count);
      const r = G.deliverRequest(state, el.dataset.r, ok.map((x) => x.id));
      if (r.error) flash = r.error;
      save();
    } else if (act === 'post') {
      const lend = app.querySelector('[data-act="lend"]');
      flash = G.postBoard(state, el.dataset.j, lend && lend.value ? Number(lend.value) : null) || '';
      save();
    } else if (act === 'reset') {
      // 確認の窓は使えない所もあるので、2回押しで消す
      if (!resetArmed) { resetArmed = true; flash = 'もう一度「はじめから」を押すと、今の記録が消える'; render(); return; }
      resetArmed = false;
      stopAuto();
      state = G.newGame();
      clearDrafts();
      showResult = false; tab = 'workshop'; newTabs.clear();
      shown = null;
      save();
    }
    render();
  });

  app.addEventListener('toggle', (e) => {
    const ck = e.target && e.target.dataset && e.target.dataset.closeKey;
    if (ck) { if (e.target.open) closedPanels.delete(ck); else closedPanels.add(ck); return; }
    const key = e.target && e.target.dataset && e.target.dataset.key;
    if (!key) return;
    if (e.target.open) openPanels.add(key); else openPanels.delete(key);
  }, true);

  app.addEventListener('change', (e) => {
    const el = e.target;
    const act = el.dataset.act;
    const wid = el.dataset.w;
    if (act === 'speed') { speed = el.value; if (auto) { stopAuto(); startAuto(); } render(); return; }
    if (auto) { render(); return; }
    if (act === 'setting') { G.setSetting(state, el.dataset.k, el.checked); save(); render(); return; }
    if (act === 'joint') { flash = G.setJoint(state, el.checked) || ''; save(); render(); return; }
    if (act === 'mk-base') {
      mk.base = el.value; mk.aim = 'auto'; delete mk.mats;
      const lv = D.BASES[mk.base].level;
      if (makeTiers().some((t) => t.id === lv)) mk.tier = lv; // 難しさの段階を先に選ぶ
      render(); return;
    }
    if (act === 'mk-mat') { mk.mats = G.planMats(mk); mk.mats[Number(el.dataset.i)] = el.value || null; render(); return; }
    if (act === 'mk-tier') { mk.tier = el.value; render(); return; }
    if (act === 'mk-extra') { mk.extra = Number(el.value); render(); return; }
    if (act === 'mk-aim') { mk.aim = el.value; delete mk.mats; render(); return; }
    if (act === 'nfs') { flash = G.setNotForSale(state, el.dataset.ids.split(',').map(Number), el.checked) || ''; save(); render(); return; }
    if (!wid) return;
    if (act && act.startsWith('next-')) {
      flash = G.setNext(state, wid, nextPlanFrom(wid, act, el.value)) || '';
      save(); render(); return;
    }
    // 依頼の仕事の最中に、工房の仕事(役割・作る物)へ替える時は聞く
    if ((act === 'action' || act === 'base') && (state.plans[wid] || {}).forRequest) {
      if (needAsk()) { ask = { kind: 'workshop', wid, act, value: el.value }; draft[wid] = null; render(); return; }
      doPrefer(wid);
    }
    applyChange(wid, act, el.value, el.dataset.i);
    render();
  });

  function applyChange(wid, act, value, i) {
    const p = planOf(wid);
    if (act === 'action') {
      p.action = value;
    } else if (act === 'base') {
      if (p.action !== 'craft' && p.action !== 'mass') p.action = 'craft';
      p.base = value; delete p.mats; delete p.want; p.aim = 'auto';
    } else if (act === 'aim') {
      p.aim = value; delete p.mats;
    } else if (act === 'recipe') {
      p.recipe = value;
    } else if (act === 'until') {
      p.until = value;
    } else if (act === 'lot') {
      p.lotId = Number(value);
    } else if (act === 'place') {
      p.place = value;
    } else if (act === 'mat') {
      p.mats = G.planMats(p);
      p.mats[Number(i)] = value || null;
    }
    // 工房の仕事に替えた時は、依頼の印を外す
    if (act === 'action' || act === 'base') { delete p.forRequest; delete p.want; }
    commit(wid);
  }

  if (hot && hot.ready) {
    hot.ready((d) => { if (d && d.version === 5 && !load()) state = d; render(); });
  }
  render();
})();
