// 工房のゲーム 試作のしくみ(画面に依らない部分)。
// 状態はただのオブジェクトで、そのまま保存できる。乱数も状態の中に持つ。
(function (root) {
  'use strict';
  const D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.KoboData;

  // ---- 乱数(種つき。テストと保存のため) ----
  function rand(state) {
    let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function randInt(state, min, max) { return min + Math.floor(rand(state) * (max - min + 1)); }
  function pick(state, list) { return list[Math.floor(rand(state) * list.length)]; }

  // ---- 始め方 ----
  function newGame(seed) {
    const s = {
      version: 5, // 12/30 1ターンを1週にした。前の保存(半月)は使わない
      rng: (seed === undefined ? Date.now() : seed) >>> 0,
      turn: 1,
      over: false,
      money: D.ECONOMY.startMoney,
      rep: { lord: 30, town: 30, outer: 10 },
      workers: D.WORKERS.filter((w) => !w.joinTurn).map((w) => ({ id: w.id, name: w.name, baseSkill: w.skill, exp: 0, mood: 80 })),
      materials: { iron: 2, stone: 3, wood: 3, fur: 1, straw: 4 },
      items: [],
      nextItemId: 1,
      requests: [], // 受けた依頼
      offers: [], // 掲示板に出ている依頼(受けるかどうか選ぶ)
      usedRequests: [],
      lord: { delivered: { sword: 0, armor: 0 }, done: false, failed: false, extra: 0 },
      unlocked: { bases: D.START_BASES.slice(), board: false, lord: false, mass: false, aim: false, deep: false, copy: false, library: false },
      merchantUntil: 0,
      soldThisTurn: 0,
      choice: null,
      quest: newQuest(),
      lots: [], // 個性のある素材(1つずつ)。materials の数にも含まれる
      nextLotId: 1,
      favorites: [], // お気に入りの素材(素材と個性の組み)
      settings: { autoDeliver: true, autoLord: true, autoSell: true, autoQuest: true, skipPriorityAsk: false, kuroPicks: false },
      kuroKeep: {}, // クロに任せても倉に残す分(段階ごとの数。作者「最低どれだけ残すみたいな設定はしたい」12/31)
      board: [],
      forest: { reached: 0, floors: {} },
      facts: [],
      seenTidbits: [],
      thief: false,
      furnace: null,
      demand: {},
      // 役割(作者「役割に当てはめる感じ」)。止めなければ続く。鍛冶はポイントを貯めるだけ
      plans: {
        master: { action: 'smith', until: 'cycle' },
        kuro: { action: 'smith', until: 'cycle' },
      },
      // 季節の作成計画(作者の例「工房主 低×9 普×2、クロ 低×3」)。1ターンに貯める段階ごとのポイント
      smithPlan: Object.assign(JSON.parse(JSON.stringify(D.SMITH.startPlan)), { joint: false }),
      smithOrder: { master: 'high', kuro: 'high' }, // 計画を高い方から打つか、低い方から打つか
      smithNext: { master: null, kuro: null }, // 次の回りから使う計画 { alloc, order }。今の回りが終わったら入れ替わる
      smithProg: { master: 0, kuro: 0 }, // 計画1回りのうち、どこまで打ったか(ポイント)。ほかの役割の間も残る
      // 貯めたポイント { owner, tier, n, turn }。古いものから使う。始めから少しある(作者「開始時点で鍛治ポイントは10くらい」)
      pool: Object.keys(D.SMITH.startPool).reduce((a, o) => a.concat(Object.keys(D.SMITH.startPool[o]).map((t) => ({ owner: o, tier: t, n: D.SMITH.startPool[o][t], turn: 0 }))), []),
      lastSkills: null, // 腕が上がったか見るため
      specialCharge: 0, // 二人がかりで特別に向けて貯めている分
      home: D.HOME.start, // 部屋のきれいさ(家事)
      roleEnded: [],
      // 次の仕事の予約(作者「いまの作り終わったらそっちの仕事入るね」)
      nextPlans: { master: null, kuro: null },
      // 後回しにした仕事(作者「依頼対応中の看板」)。今の役割が終わったら、続きから戻る
      held: { master: null, kuro: null },
      // 倉庫から出ていった品(作者「作ったものが倉庫に入っていない気がする」)。新しい40件まで
      outgoing: [],
      log: [],
      stats: { made: 0, sold: 0, sales: 0, taxed: 0, improved: 0, delivered: 0, requestsDone: 0, names: [] },
      // 週ごとの記録(作者「毎週の金額やレベル、最高売り上げ金額などCSVかしとくと、最後にレポート出せたり」)
      history: [],
      week: newWeek(),
      parties: {}, // 相手ごとのお金 { id: { got, paid } }
      planOpen: true, // はじめは計画を見直せる
      planWhy: '始まり',
      records: newRecords(),
    };
    Object.keys(D.BASES).forEach((b) => { s.demand[b] = 1; });
    addLog(s, 'event', '領主の使い: 「北の封印のことは、いずれ話す。まずは腕を見せてもらおう」');
    refreshOffers(s);
    s.lastSkills = { master: skillOf(getWorker(s, 'master')), kuro: skillOf(getWorker(s, 'kuro')) };
    return s;
  }

  function addLog(state, kind, text) { state.log.push({ turn: state.turn, kind, text }); }

  // ---- 出来ることが増える(仮の条件) ----
  const UNLOCK_RULES = [
    { id: 'board', when: (s) => s.turn >= 3, apply: (s) => { s.unlocked.board = true; } },
    { id: 'armor', when: (s) => s.turn >= 5, apply: (s) => { s.unlocked.bases.push('armor'); } },
    { id: 'lord', when: (s) => s.turn >= 5, apply: (s) => { s.unlocked.lord = true; openPlan(s, '領主の物納'); addLog(s, 'event', '領主の物納: ' + D.LORD_ORDER.text + '(領主の品にだけ高のポイントが使える。鍛冶の計画を見直せる)'); } },
    { id: 'cloak', when: (s) => s.turn >= 7 || s.rep.town >= 36, apply: (s) => { s.unlocked.bases.push('cloak'); } },
    { id: 'mass', when: (s) => getWorker(s, 'kuro').exp >= 8 || s.turn >= 9, apply: (s) => { s.unlocked.mass = true; } },
    { id: 'aim', when: (s) => s.stats.made >= 10 || s.turn >= 13, apply: (s) => { s.unlocked.aim = true; } },
    { id: 'furnace', when: (s) => s.turn >= 11, apply: (s) => { s.unlocked.bases.push('furnace'); } },
    { id: 'deep', when: (s) => s.forest.reached >= 5 || s.rep.outer >= 16, apply: (s) => { s.unlocked.deep = true; } },
    // 資料室は最初の設計書(鎧の型紙、またはお題の作り方)が手に入った時に
    { id: 'library', when: (s) => (s.unlockedIds || []).includes('armor') || s.quest.known.some((k) => k.startsWith('how:')), apply: (s) => { s.unlocked.library = true; } },
    { id: 'copy', when: (s) => skillOf(getWorker(s, 'kuro')) >= D.COPY_SKILL, apply: (s) => { s.unlocked.copy = true; } },
    { id: 'merchant', when: (s) => s.turn >= 15, apply: (s) => { s.merchantUntil = s.turn + 4; } },
    { id: 'quest', when: (s) => s.turn >= D.QUEST.arrive, apply: (s) => { s.quest.active = true; openPlan(s, '領主のお題'); addLog(s, 'event', D.QUEST.who + 'のお題「' + D.QUEST.title + '」: ' + D.QUEST.text + '。期日は' + D.QUEST.deadlineText); } },
  ];

  // 途中で来る人(ねいろのお手伝い)
  function checkJoins(state) {
    D.WORKERS.filter((d) => d.joinTurn && state.turn >= d.joinTurn && !getWorker(state, d.id)).forEach((d) => {
      state.workers.push({ id: d.id, name: d.name, baseSkill: d.skill, exp: 0, mood: 80 });
      state.plans[d.id] = { action: 'gather', until: 'cycle', progress: 0 };
      state.nextPlans[d.id] = null;
      state.held[d.id] = null;
      addLog(state, 'event', d.name + 'がお手伝いに来た。家事と採取ならできる(鍛冶はできない)。最初は採取');
      mark(state, 'join', d.name + 'がお手伝いに来た');
    });
  }
  function checkUnlocks(state) {
    state.unlockedIds = state.unlockedIds || [];
    UNLOCK_RULES.forEach((r) => {
      if (state.unlockedIds.includes(r.id) || !r.when(state)) return;
      state.unlockedIds.push(r.id);
      r.apply(state);
      addLog(state, 'unlock', '新しく: ' + D.UNLOCKS[r.id].text);
      mark(state, 'unlock', D.UNLOCKS[r.id].text);
      state.log[state.log.length - 1].unlock = r.id;
    });
  }

  // ---- 週ごとの記録と、終わった後のレポート ----
  // flow の種類。入り(+)と出(-)のどちらにもなるものがある(出来事・ギルドの払い戻し)
  const FLOWS = [
    ['sell', '市場の売上'], ['request', '依頼の報酬'], ['lord', '領主の報奨'], ['salary', '給料'], ['event', '出来事'],
    ['tax', '税'], ['materials', '素材'], ['snack', 'お菓子代'], ['rest', '休み(旅行・探索)'], ['guild', 'ギルド(依頼料・噂)'], ['shop', '店の品'], ['copy', '複製'],
  ];
  function newWeek() { return { flow: {}, made: 0, bestQuality: -1, bestRarity: -1, marks: [] }; }
  function newRecords() { return { bestSale: null, bestWeekSales: null, bestMoney: null, firstRarity: {} }; }
  // party は相手(有力組織・町の人・冒険者の id)。どこにいくら落とし、どこからいくらもらったかを裏で残す(作者「どの所属にどれだけお金落としたまたはもらったかは裏でみえるように」)
  function flow(state, kind, amount, party) {
    state.money += amount;
    if (!state.week) state.week = newWeek();
    state.week.flow[kind] = (state.week.flow[kind] || 0) + amount;
    if (!amount) return;
    if (!state.parties) state.parties = {};
    const p = state.parties[party || 'others'] || (state.parties[party || 'others'] = { got: 0, paid: 0 });
    if (amount > 0) p.got += amount; else p.paid -= amount;
  }
  // 名前から相手の id を探す(選ぶ場面の「行商人」など)。見つからなければ「その他」
  function partyOf(name) {
    const all = [].concat(D.ORGANIZATIONS || [], D.TOWNSFOLK || [], D.ADVENTURERS || []);
    const hit = all.find((x) => x.name === name);
    return hit ? hit.id : 'others';
  }
  function partyName(id) {
    if (id === 'others') return 'その他';
    const all = [].concat(D.ORGANIZATIONS || [], D.TOWNSFOLK || [], D.ADVENTURERS || []);
    const hit = all.find((x) => x.id === id);
    return hit ? hit.name : id;
  }
  // 節目(工房の歩みに出す)
  function mark(state, kind, text) {
    if (!state.week) state.week = newWeek();
    state.week.marks.push({ kind, text });
  }
  function noteSale(state, price, name) {
    const r = state.records || (state.records = newRecords());
    if (!r.bestSale || price > r.bestSale.amount) r.bestSale = { amount: price, turn: state.turn, name };
  }
  function noteMade(state, item) {
    const wk = state.week || (state.week = newWeek());
    wk.made++;
    wk.bestQuality = Math.max(wk.bestQuality, qualityIndex(item.quality));
    const rank = Math.max(0, ...item.traits.map((t) => traitRarity(t).rank));
    wk.bestRarity = Math.max(wk.bestRarity, rank);
    const r = state.records || (state.records = newRecords());
    item.traits.forEach((t) => {
      const id = (D.TRAITS[t] && D.TRAITS[t].rarity) || 'normal';
      if (id === 'normal' || r.firstRarity[id]) return;
      r.firstRarity[id] = { turn: state.turn, name: item.name };
      mark(state, 'rarity', 'はじめての' + D.RARITIES[id].name + ': ' + item.name);
    });
    if (item.quality === 'special' && !r.firstSpecial) { r.firstSpecial = { turn: state.turn, name: item.name }; mark(state, 'special', 'はじめての特別: ' + item.name); }
  }
  // 週の終わりに1行残す
  function recordWeek(state) {
    const wk = state.week || newWeek();
    const income = Object.values(wk.flow).filter((v) => v > 0).reduce((a, v) => a + v, 0);
    const spend = Object.values(wk.flow).filter((v) => v < 0).reduce((a, v) => a + v, 0);
    const skills = {};
    const gather = {};
    state.workers.forEach((w) => { skills[w.id] = skillOf(w); gather[w.id] = gatherLv(w); });
    const sales = (wk.flow.sell || 0) + (wk.flow.request || 0);
    const row = {
      turn: state.turn, season: seasonOf(state.turn).name, money: state.money, income, spend: -spend, flow: Object.assign({}, wk.flow),
      skills, gather, made: wk.made,
      bestQuality: wk.bestQuality >= 0 ? D.QUALITIES[wk.bestQuality].id : null,
      bestRarity: wk.bestRarity >= 0 ? (Object.keys(D.RARITIES).find((k) => D.RARITIES[k].rank === wk.bestRarity) || null) : null,
      sales, rep: Object.assign({}, state.rep), rank: rankOf(state), marks: wk.marks.slice(),
    };
    if (!state.history) state.history = [];
    state.history.push(row);
    const r = state.records || (state.records = newRecords());
    if (sales > 0 && (!r.bestWeekSales || sales > r.bestWeekSales.amount)) r.bestWeekSales = { amount: sales, turn: state.turn };
    if (!r.bestMoney || state.money > r.bestMoney.amount) r.bestMoney = { amount: state.money, turn: state.turn };
    state.week = newWeek();
    return row;
  }
  // 週の記録を CSV に(表計算で開ける)
  function csvCell(v) { const t = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }
  function historyCsv(state) {
    const ids = D.WORKERS.map((w) => w.id);
    const name = (id) => D.WORKERS.find((w) => w.id === id).name;
    const head = ['週', '季節', '所持金', '入り', '出']
      .concat(FLOWS.map((f) => f[1]))
      .concat(ids.map((id) => name(id) + 'の腕'), ids.map((id) => name(id) + 'の採取'))
      .concat(['作った数', '最高品質', '最高レア度', '売上', '領主の信頼', '町の声', '外の評判', 'ランク', '節目']);
    const rows = (state.history || []).map((h) => [h.turn, h.season, h.money, h.income, h.spend]
      .concat(FLOWS.map((f) => h.flow[f[0]] || 0))
      .concat(ids.map((id) => (h.skills[id] === undefined ? '' : h.skills[id])), ids.map((id) => (h.gather[id] === undefined ? '' : h.gather[id])))
      .concat([h.made, h.bestQuality ? D.QUALITIES[qualityIndex(h.bestQuality)].name : '', h.bestRarity ? D.RARITIES[h.bestRarity].name : '', h.sales, h.rep.lord, h.rep.town, h.rep.outer, h.rank, h.marks.map((m) => m.text).join(' / ')]));
    return [head].concat(rows).map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
  }
  // 収支の帳面と工房の歩み
  function report(state) {
    const hist = state.history || [];
    const totals = {};
    hist.forEach((h) => Object.keys(h.flow).forEach((k) => { totals[k] = (totals[k] || 0) + h.flow[k]; }));
    const lines = FLOWS.map(([id, label]) => ({ id, label, amount: totals[id] || 0 })).filter((l) => l.amount !== 0);
    const income = lines.filter((l) => l.amount > 0).reduce((a, l) => a + l.amount, 0);
    const spend = -lines.filter((l) => l.amount < 0).reduce((a, l) => a + l.amount, 0);
    const steps = [];
    hist.forEach((h) => h.marks.forEach((m) => steps.push({ turn: h.turn, kind: m.kind, text: m.text })));
    const parties = Object.keys(state.parties || {}).map((id) => ({ id, name: partyName(id), got: state.parties[id].got, paid: state.parties[id].paid }))
      .sort((a, b) => (b.got + b.paid) - (a.got + a.paid));
    return {
      weeks: hist.length, startMoney: D.ECONOMY.startMoney, money: state.money, income, spend, lines, parties,
      records: state.records || newRecords(), steps,
    };
  }

  function isUnlocked(state, id) { return (state.unlockedIds || []).includes(id); }

  // ---- お題(小目標) ----
  function newQuest() {
    const mats = {};
    Object.keys(D.QUEST_MATS).forEach((m) => { mats[m] = 0; });
    const made = {};
    Object.keys(D.RECIPES).forEach((r) => { made[r] = false; });
    return { active: false, route: null, known: [], mats, made, done: false, failed: false, rumorTurn: 0 };
  }

  // 前の保存にお題が無い時に足す
  function migrate(state) {
    if (!state.quest) state.quest = newQuest();
    if (!state.lots) { state.lots = []; state.nextLotId = 1; }
    if (!state.favorites) state.favorites = [];
    if (!state.settings) state.settings = { autoDeliver: true, autoLord: true, autoSell: true, autoQuest: true };
    if (!state.nextPlans) state.nextPlans = { master: null, kuro: null };
    if (!state.offers) state.offers = [];
    if (!state.smithPlan) state.smithPlan = Object.assign(JSON.parse(JSON.stringify(D.SMITH.startPlan)), { joint: false });
    if (!state.smithOrder) state.smithOrder = { master: 'high', kuro: 'high' };
    if (!state.smithProg) state.smithProg = { master: 0, kuro: 0 };
    if (!state.smithNext) state.smithNext = { master: null, kuro: null };
    if (!state.pool) state.pool = [];
    if (state.home === undefined) state.home = D.HOME.start;
    if (!state.lastSkills) state.lastSkills = { master: skillOf(getWorker(state, 'master')), kuro: skillOf(getWorker(state, 'kuro')) };
    if (state.settings && state.settings.kuroPicks === undefined) state.settings.kuroPicks = false;
    if (!state.kuroKeep) state.kuroKeep = {};
    if (state.stats && state.stats.requestsDone === undefined) state.stats.requestsDone = 0;
    if (!state.held) state.held = { master: null, kuro: null };
    if (!state.outgoing) state.outgoing = [];
    state.items.forEach((x) => { if (x.made === undefined) x.made = 0; });
    if (state.settings.skipPriorityAsk === undefined) state.settings.skipPriorityAsk = false;
    // 前の保存は、資料室と複製の解放が無い。条件に合えば次のターンに開く
    if (state.unlocked.copy === undefined) state.unlocked.copy = false;
    if (state.unlocked.library === undefined) state.unlocked.library = false;
    if (!state.history) state.history = [];
    if (!state.week) state.week = newWeek();
    if (!state.records) state.records = newRecords();
    if (!state.parties) state.parties = {};
    // 前の保存は、見直せるのが「そのターンだけ」(数)だった
    if (typeof state.planOpen === 'number' || state.planOpen === undefined) state.planOpen = state.planOpen === state.turn || seasonOf(state.turn).index === 1;
    return state;
  }

  // 分かることの一覧: 作り方(how)と素材の場所(where)
  function questPieces(route) {
    const recipes = route ? D.QUEST.routes[route].recipes : Object.keys(D.RECIPES);
    const out = [];
    recipes.forEach((r) => {
      out.push('how:' + r);
      Object.keys(D.RECIPES[r].mats).filter((m) => D.QUEST_MATS[m]).forEach((m) => { if (!out.includes('where:' + m)) out.push('where:' + m); });
    });
    return out;
  }
  function knows(state, piece) { return state.quest.known.includes(piece); }

  function learn(state, piece, source) {
    if (knows(state, piece)) return false;
    state.quest.known.push(piece);
    const [kind, id] = piece.split(':');
    const text = kind === 'how'
      ? D.RECIPES[id].name + 'の作り方: ' + D.RECIPES[id].how
      : D.QUEST_MATS[id].name + 'のありか: ' + D.QUEST_MATS[id].where;
    addLog(state, 'info', 'わかった(' + source + '): ' + text);
    return true;
  }

  // 選んだ行き方の分からない所を先に選ぶ
  function nextUnknown(state) {
    const q = state.quest;
    let left = questPieces(q.route).filter((p) => !knows(state, p));
    if (!left.length) left = questPieces(null).filter((p) => !knows(state, p));
    return left.length ? pick(state, left) : null;
  }
  function revealOne(state, source) {
    const piece = nextUnknown(state);
    if (piece) learn(state, piece, source);
    return piece;
  }

  // 分からない所の難しさ: ありかはやさしい、作り方はふつう、良い炉の要る作り方はむずかしい
  function pieceLevel(piece) {
    const [kind, id] = piece.split(':');
    if (kind === 'where') return 'easy';
    return D.RECIPES[id].tool === 'good' ? 'hard' : 'normal';
  }
  function pieceName(piece) {
    const [kind, id] = piece.split(':');
    return kind === 'how' ? D.RECIPES[id].name + 'の作り方' : D.QUEST_MATS[id].name + 'のありか';
  }
  // 調べものの的: 行き方を選んでいればその分、選んでいなければ全部
  function studyGoal(state) { return questPieces(state.quest.route); }
  // 今どこまで分かったか(作者「今何割わかっているか」)。割合は難しさの重みで、調べかけの分も入れる
  function studyProgress(state) {
    const goal = studyGoal(state);
    const need = (p) => D.RESEARCH.levels[pieceLevel(p)].need;
    const total = goal.reduce((a, p) => a + need(p), 0);
    let got = goal.filter((p) => knows(state, p)).reduce((a, p) => a + need(p), 0);
    const st = studyInfo(state);
    if (st && goal.includes(st.piece)) got += Math.min(st.pts, st.need - 1);
    const known = goal.filter((p) => knows(state, p)).length;
    return { known, total: goal.length, pct: total ? Math.floor((100 * got) / total) : 0, done: known === goal.length, route: state.quest.route ? D.QUEST.routes[state.quest.route].name : null };
  }

  // 今調べている所(噂や森で先に分かったら、次の所へ移る。たまった分は持ち越す)
  function studyInfo(state) {
    const st = state.quest.study;
    if (!st || !st.piece || knows(state, st.piece)) return null;
    const lv = D.RESEARCH.levels[pieceLevel(st.piece)];
    return { piece: st.piece, name: pieceName(st.piece), pts: st.pts, need: lv.need, level: lv.name };
  }
  // 1ターン分の調べもの。分かった数を返す。もう調べることが無ければ null
  function nextGoalPiece(state) {
    const left = studyGoal(state).filter((p) => !knows(state, p));
    return left.length ? pick(state, left) : null;
  }
  function researchTurn(state, w) {
    const q = state.quest;
    if (!q.study) q.study = { piece: null, pts: 0 };
    if (!q.study.piece || knows(state, q.study.piece) || !studyGoal(state).includes(q.study.piece)) q.study.piece = nextGoalPiece(state);
    if (!q.study.piece) return null;
    const roll = randInt(state, 1, D.RESEARCH.die);
    const bonus = Math.floor(skillOf(w) / 2);
    const flash = roll === D.RESEARCH.die ? D.RESEARCH.flash : 0;
    q.study.pts += roll + bonus + flash;
    const parts = ['サイコロ' + roll].concat(bonus ? ['腕+' + bonus] : []).concat(flash ? ['ひらめき+' + flash] : []);
    const first = studyInfo(state);
    addLog(state, 'work', w.name + ': 調べもの(' + parts.join('、') + ')。' + first.name + ' ' + Math.min(q.study.pts, first.need) + '/' + first.need + '(' + first.level + ')');
    let found = 0;
    for (let info = studyInfo(state); info && q.study.pts >= info.need; info = studyInfo(state)) {
      q.study.pts -= info.need;
      learn(state, info.piece, w.name + 'の調べもの');
      found++;
      q.study.piece = nextGoalPiece(state);
      if (!q.study.piece) { q.study.pts = 0; break; }
    }
    return found;
  }

  function setRoute(state, route) {
    if (!state.quest.active) return 'まだお題がない';
    if (!D.QUEST.routes[route]) return '知らない行き方';
    state.quest.route = route;
    return null;
  }

  // お題の情報は3本立て(作者 12/30「毎週5%ずつ増える」「ギルドに頼むと1依頼ごとに１つ中身がわかる」「いままで通り自分で調査もできる」)
  // 自然に分かる: 分かった数が、週ごとに増える割合(全体×割合)より少なければ、足りない分が町の噂で分かる。調べた分は先に進んだまま
  function naturalStudy(state) {
    const q = state.quest;
    if (!q.active || q.done || q.failed) return;
    q.natural = Math.min(1, (q.natural || 0) + D.QUEST_STUDY.naturalRate);
    const all = questPieces(null);
    const target = Math.floor(q.natural * all.length + 1e-9);
    // 乱数は使わない(選んだ行き方の分から順に)。乱数の流れを変えると、ほかの出来事まで変わってしまう
    while (all.filter((p) => knows(state, p)).length < target) {
      const left = questPieces(q.route).concat(all).filter((p) => !knows(state, p));
      if (!left.length) break;
      learn(state, left[0], '町の噂');
    }
  }
  // ギルドに調べを頼む: 1依頼で1つ必ず分かる。分かるのは guildWeeks 週後
  function askGuildStudy(state) {
    const q = state.quest;
    if (!state.unlocked.board) return { error: 'まだ掲示板がない' };
    if (!q.active || q.done || q.failed) return { error: '調べることがない' };
    const left = questPieces(null).filter((p) => !knows(state, p)).length - (q.guildAsks || []).length;
    if (left <= 0) return { error: '分からない所は、もう全部頼んである' };
    if (state.money < D.QUEST_STUDY.guildFee) return { error: 'お金が足りない' };
    flow(state, 'guild', -D.QUEST_STUDY.guildFee, 'guild');
    if (!q.guildAsks) q.guildAsks = [];
    q.guildAsks.push({ due: state.turn + D.QUEST_STUDY.guildWeeks });
    addLog(state, 'trade', 'ギルドに調べを頼んだ(' + D.QUEST_STUDY.guildFee + '銀貨、' + D.QUEST_STUDY.guildWeeks + '週で1つ分かる)');
    return { ok: true };
  }
  function guildStudyTurn(state) {
    const q = state.quest;
    if (!q.guildAsks || !q.guildAsks.length) return;
    q.guildAsks = q.guildAsks.filter((a) => {
      if (a.due > state.turn + 1) return true; // 週の終わりに1週たつ。頼んだ週の終わりで1週
      revealOne(state, 'ギルドの調べ');
      return false;
    });
  }

  // ギルドで噂を聞く(1ターンに1回、外れもある)
  function hearRumor(state) {
    const q = state.quest;
    if (!q.active) return { error: 'まだ聞くことがない' };
    if (q.rumorTurn === state.turn) return { error: '今ターンはもう聞いた' };
    if (state.money < D.RUMOR_COST) return { error: 'お金が足りない' };
    flow(state, 'guild', -D.RUMOR_COST, 'guild');
    q.rumorTurn = state.turn;
    if (rand(state) < 0.5) {
      const p = revealOne(state, 'ギルドの噂');
      if (p) return { piece: p };
    }
    addLog(state, 'info', 'ギルドの噂: ' + pick(state, D.RUMOR_MISS) + '(役には立たなかった)');
    return { piece: null };
  }

  function recipeMissing(state, id) {
    const r = D.RECIPES[id];
    const lack = [];
    if (!knows(state, 'how:' + id)) lack.push('作り方が分からない');
    Object.keys(r.mats).forEach((m) => {
      if (D.QUEST_MATS[m] && state.quest.mats[m] < r.mats[m]) lack.push(D.QUEST_MATS[m].name + 'が足りない');
    });
    if (r.tool && furnaceQuality(state) < qualityIndex(r.tool)) lack.push('炉が' + D.QUALITIES[qualityIndex(r.tool)].name + '以上でない');
    return lack;
  }
  // 古い炉は低品質あつかい
  function furnaceQuality(state) { return state.furnace ? qualityIndex(state.furnace.quality) : 0; }

  function routeReady(state, route) {
    return D.QUEST.routes[route].recipes.every((r) => state.quest.made[r]);
  }

  function deliverQuest(state) {
    const q = state.quest;
    if (!q.active || q.done || q.failed) return { error: 'いま納めるお題はない' };
    const route = Object.keys(D.QUEST.routes).find((r) => routeReady(state, r));
    if (!route) return { error: 'どちらかの行き方の品を全部作ってから' };
    q.done = true;
    q.doneRoute = route;
    closeLordTiers(state);
    flow(state, 'lord', D.QUEST.reward, 'lord');
    mark(state, 'quest', 'お題「' + D.QUEST.title + '」を果たした');
    state.rep.lord = clamp(state.rep.lord + 10);
    state.rep.outer = clamp(state.rep.outer + 5);
    addLog(state, 'event', '領主: 「' + D.QUEST.routes[route].name + 'で行くか。よく揃えた」お題を果たした。' + D.QUEST.reward + '銀貨、領主の信頼+10、外の評判+5');
    return { route };
  }

  // 自動で持っていってよい品か(作者「作って依頼品として渡そうと思ったらなくなってた」)。
  // 非売品と、依頼に任せて作った取り置きは、自動では動かさない(取り置きは、その依頼への納品だけ)
  function reservedFor(state, x) {
    return x.forRequest && state.requests.some((r) => r.id === x.forRequest) ? x.forRequest : null;
  }
  // reqId に 'lord' を渡すと物納に使えるか。領主の品(高で作った品)は物納にだけ使う
  function autoUsable(state, x, reqId) {
    if (x.forLord) return reqId === 'lord';
    if (x.notForSale) return false;
    const r = reservedFor(state, x);
    return !r || r === reqId;
  }

  // 余った品を売る。毎ターンではなく、止めてから「▶ 自動で進める」か「1ターン」を押した時に呼ぶ
  // (作者「停止して再びスタート押したタイミングがよい」「3日間作り続けて1日目のなくなってると悲しい」)
  function sellSurplus(state) {
    // 依頼・物納・選ぶ場面に使えそうな物と、炉は残す
    const keep = new Set();
    state.requests.forEach((req) => {
      const def = requestDef(req.id);
      state.items.filter((x) => matchesRequest(def, x)).slice(0, def.count).forEach((x) => keep.add(x.id));
    });
    if (state.unlocked.lord && !state.lord.done) {
      Object.keys(D.LORD_ORDER.needs).forEach((b) => {
        const left = D.LORD_ORDER.needs[b] - state.lord.delivered[b];
        state.items.filter((x) => x.base === b && lordEligible(x)).slice(0, left).forEach((x) => keep.add(x.id));
      });
    }
    // 次のターンの選ぶ場面で渡す物(祭りの鍋・訓練の剣)も残す。渡すのは評価の低い物からなので、そちらを残す
    D.CHOICES.filter((c) => c.turn === state.turn + 1).forEach((c) => {
      c.options.forEach((o) => {
        Object.keys((o.effect && o.effect.give) || {}).forEach((b) => {
          state.items.filter((x) => x.base === b && !keep.has(x.id)).sort((a, z) => itemValue(a) - itemValue(z)).slice(0, o.effect.give[b]).forEach((x) => keep.add(x.id));
        });
      });
    });
    const sell = state.items.filter((x) => !keep.has(x.id) && x.base !== 'furnace' && autoUsable(state, x)).sort((a, b) => sellPrice(state, b) - sellPrice(state, a));
    let total = 0;
    let n = 0;
    for (const x of sell) {
      if (state.soldThisTurn >= D.ECONOMY.sellLimit) break;
      const r = sellItem(state, x.id);
      if (r.error) break;
      total += r.price; n++;
    }
    if (n) addLog(state, 'town', '町で: ' + n + '点売った(' + total + '銀貨)');
    return { count: n, total };
  }

  // ---- 町の手間を自動にする(止めなければ進むので) ----
  function autoTown(state) {
    const st = state.settings || {};
    const notes = [];
    // 良い炉ができたら据える
    const better = state.items.filter((x) => x.base === 'furnace' && qualityIndex(x.quality) > furnaceQuality(state)).sort((a, b) => qualityIndex(b.quality) - qualityIndex(a.quality))[0];
    if (better) { installFurnace(state, better.id); notes.push('炉を据え替えた'); }
    if (st.autoQuest && state.quest.active && !state.quest.done && !state.quest.failed && Object.keys(D.QUEST.routes).some((r) => routeReady(state, r))) {
      deliverQuest(state); notes.push('お題を領主に納めた');
    }
    if (st.autoLord && state.unlocked.lord && !state.lord.done && !state.lord.failed) {
      const r = deliverLord(state, state.items.filter((x) => lordEligible(x) && autoUsable(state, x, 'lord')).map((x) => x.id));
      if (!r.error) notes.push('騎士団に' + r.count + '点');
    }
    if (st.autoDeliver) {
      state.requests.slice().forEach((req) => {
        const def = requestDef(req.id);
        // 取り置きを先に、あとは評価の低い物から
        const ok = state.items.filter((x) => matchesRequest(def, x) && autoUsable(state, x, req.id)).sort((a, b) => (reservedFor(state, b) ? 1 : 0) - (reservedFor(state, a) ? 1 : 0) || itemValue(a) - itemValue(b)).slice(0, def.count);
        if (ok.length === def.count && !deliverRequest(state, req.id, ok.map((x) => x.id)).error) notes.push(def.who + 'に納品');
      });
    }
    if (notes.length) addLog(state, 'town', '町で: ' + notes.join('、'));
  }

  // 依頼の品の注文。段階は依頼の決まり(無ければ低)
  function requestLine(def, reqId) {
    const line = { base: def.base, tier: minTierFor(def.base, def.tier), count: def.count, made: 0, forRequest: reqId, aim: 'auto' };
    const want = def.traits.filter((t) => t !== 'cheap');
    if (want.length) { line.want = want[0]; line.wants = want; }
    if (def.traits.includes('cheap')) line.aim = 'cheap';
    return line;
  }

  // 依頼対応中に「工房を優先」: 依頼は後回しにして、後回しにしていた工房の仕事があれば続きから戻る。無ければ休む
  function preferWorkshop(state, workerId) {
    const cur = state.plans[workerId];
    if (!cur || !cur.forRequest) return 'いまは依頼の仕事をしていない';
    const back = state.held[workerId] && !state.held[workerId].forRequest ? state.held[workerId] : null;
    cur.resting = false;
    state.held[workerId] = cur;
    state.plans[workerId] = back || { action: 'rest', until: 'full', progress: 0 };
    return null;
  }

  // 依頼が片づいた(納品・期限切れ)時に、その依頼の仕事を終える
  function releaseRequest(state, reqId, text) {
    state.workers.forEach((w) => {
      if ((state.held[w.id] || {}).forRequest === reqId) {
        state.held[w.id] = null;
        addLog(state, 'role', w.name + ': 後回しにしていた依頼は、' + text);
      }
      const p = state.plans[w.id] || {};
      if (p.lines) p.lines = p.lines.filter((l) => l.forRequest !== reqId);
      if (p.forRequest === reqId) endRole(state, w, text);
    });
  }

  function setSetting(state, key, value) {
    if (!state.settings || !(key in state.settings)) return '知らない設定';
    state.settings[key] = !!value;
    return null;
  }

  // ---- 選ぶ場面 ----
  function openChoice(state) {
    if (state.choice) return;
    // 腕が低い時にしか起きない出来事もある(作者「低レベルの時にしか起きないイベントあっても面白い」)
    const c = D.CHOICES.find((x) => x.turn === state.turn && (x.maxSkill === undefined || skillOf(getWorker(state, 'master')) <= x.maxSkill));
    state.choice = c ? c.id : null;
    if (c) addLog(state, 'choice', c.who + ': 「' + c.text + '」');
  }

  // イベント指示カードも選ぶ場面として出す(id は 'card:' + カードの id)
  function cardDef(id) { return D.EVENT_CARDS.find((c) => c.id === id); }
  function choiceDef(id) {
    if (id && id.startsWith('card:')) {
      const c = cardDef(id.slice(5));
      return c && { id, card: c, who: c.title, text: c.lines.join(' '), options: c.choices };
    }
    return D.CHOICES.find((x) => x.id === id);
  }
  // 休みの行き先(作者「休みにどこ行くか指定できて」)。季節に合わない時やお金が足りない時は家で休む
  function placeOpen(state, id) {
    const v = D.VACATIONS[id];
    return !!v && (!v.seasons || v.seasons.includes(seasonOf(state.turn).name));
  }
  // 休んだ人と行き先に合うカードを探す。選ぶ場面が他に無い時に開く(無ければ次の週へ持ち越す)
  function findCard(state, w, place) {
    return D.EVENT_CARDS.find((c) => {
      const k = c.when || {};
      if (k.place && k.place !== place) return false;
      if (k.who && k.who !== w.id) return false;
      if (k.season && k.season !== seasonOf(state.turn).name) return false;
      if (k.once && (state.cardsSeen || []).includes(c.id)) return false;
      if (k.chance !== undefined && rand(state) >= k.chance) return false;
      return true;
    });
  }
  function openCard(state) {
    if (state.choice || !state.pendingCard) return;
    const c = cardDef(state.pendingCard);
    state.pendingCard = null;
    if (!c) return;
    state.cardsSeen = (state.cardsSeen || []).concat(c.id);
    state.choice = 'card:' + c.id;
    addLog(state, 'event', c.title + ': ' + c.lines.join(' '));
  }

  function canChoose(state, opt) {
    const e = opt.effect;
    if (e.money && e.money < 0 && state.money < -e.money) return 'お金が足りない';
    if (e.give) {
      for (const b of Object.keys(e.give)) {
        if (state.items.filter((x) => x.base === b && autoUsable(state, x)).length < e.give[b]) return D.BASES[b].name + 'が足りない(非売品と取り置きは渡さない)';
      }
    }
    return null;
  }

  function resolveChoice(state, index) {
    const c = choiceDef(state.choice);
    if (!c) return '選ぶことはない';
    const opt = c.options[index];
    if (!opt) return '選べない';
    const err = canChoose(state, opt);
    if (err) return err;
    const e = opt.effect;
    if (e.give) {
      Object.keys(e.give).forEach((b) => {
        state.items.filter((x) => x.base === b && autoUsable(state, x)).sort((a, z) => itemValue(a) - itemValue(z)).slice(0, e.give[b]).forEach((x) => takeItem(state, x.id, c.who + 'に渡した'));
      });
    }
    if (e.money) flow(state, 'event', e.money, c.card ? 'others' : partyOf(c.who));
    if (e.mats) Object.keys(e.mats).forEach((m) => { state.materials[m] = (state.materials[m] || 0) + e.mats[m]; });
    if (e.kuroMood) { const k = getWorker(state, 'kuro'); k.mood = Math.max(0, Math.min(100, k.mood + e.kuroMood)); }
    if (e.masterMood) { const m = getWorker(state, 'master'); m.mood = Math.max(0, Math.min(100, m.mood + e.masterMood)); }
    if (e.masterExp) getWorker(state, 'master').exp += e.masterExp;
    if (e.kuroExp) getWorker(state, 'kuro').exp += e.kuroExp;
    if (e.town) state.rep.town = clamp(state.rep.town + e.town);
    if (e.lord) state.rep.lord = clamp(state.rep.lord + e.lord);
    if (e.outer) state.rep.outer = clamp(state.rep.outer + e.outer);
    let note = opt.result ? '。' + opt.result : '';
    if (e.rareLot) {
      // 珍しい素材: 素材と、その素材に出る良い個性(表の前の2つ)
      const got = [];
      for (let i = 0; i < e.rareLot; i++) {
        const m = pick(state, Object.keys(D.MAT_RANDOM));
        got.push(lotName(addLot(state, m, [pick(state, D.MAT_RANDOM[m].slice(0, 2))])));
      }
      note += '(' + got.join('、') + ')';
    }
    if (e.gamble) {
      if (rand(state) < 0.5) { state.materials.iron = (state.materials.iron || 0) + 4; note = '。割ってみたら鉄の塊だった(鉄×4)'; }
      else { state.materials.stone = (state.materials.stone || 0) + 1; note = '。……ただの石だった'; }
    }
    addLog(state, 'choice', '→ ' + opt.label + note);
    state.choice = null;
    return null;
  }

  // ---- 季節と人 ----
  function seasonOf(turn) {
    let t = turn;
    for (const se of D.SEASONS) {
      if (t <= se.turns) return { name: se.name, index: t, length: se.turns };
      t -= se.turns;
    }
    const last = D.SEASONS[D.SEASONS.length - 1];
    return { name: last.name, index: last.turns, length: last.turns };
  }

  function skillOf(worker) {
    const step = worker.id === 'kuro' ? 5 : 8; // クロは経験の共有で伸びが早い(仮の値)
    return worker.baseSkill + Math.floor(worker.exp / step);
  }
  function getWorker(state, id) { return state.workers.find((w) => w.id === id); }

  // ---- 作る仕組み ----
  function traitCandidates(mats, extra) {
    const out = [];
    mats.filter(Boolean).forEach((m) => {
      D.MATERIALS[m].traits.forEach((t) => { if (!out.includes(t)) out.push(t); });
    });
    (extra || []).forEach((t) => { if (!out.includes(t)) out.push(t); });
    return out;
  }

  // ---- 個性のある素材 ----
  function addLot(state, m, extra, lv) {
    const lot = { id: state.nextLotId++, mat: m, extra: extra.slice() };
    if (lv && lv > 1 && lot.extra.length) lot.lv = lv; // 個性のLv(作者「素材の個性にもLvをつける 丈夫Lv1とか」)
    state.lots.push(lot);
    state.materials[m] = (state.materials[m] || 0) + 1;
    return lot;
  }
  // 採取の腕(作者「採取は採取レベル作りましょうか」)。拾った数で上がる
  function gatherLv(w) { return 1 + Math.floor((w.gatherExp || 0) / D.GATHER.expPerLv); }
  // 採取した1つ。一定の確率でランダムな個性が付く。採取の腕が高いと付きやすく、個性のLvも上がりやすい
  function gatherOne(state, m, glv) {
    const up = Math.max(0, (glv || 1) - 1);
    if (rand(state) < Math.min(0.9, D.LOT_CHANCE + up * D.GATHER.lotChanceUp)) {
      const t = pick(state, D.MAT_RANDOM[m].filter((x) => !D.MATERIALS[m].traits.includes(x)));
      const r = rand(state);
      const lv = r < Math.min(0.25, up * D.GATHER.lv3Chance) ? 3 : r < Math.min(0.6, up * D.GATHER.lv2Chance) ? 2 : 1;
      return addLot(state, m, [t], lv);
    }
    state.materials[m] = (state.materials[m] || 0) + 1;
    return null;
  }
  function lotName(lot) {
    return lot.extra.map((t) => D.TRAITS[t].adj).join('') + D.MATERIALS[lot.mat].name + (lot.lv > 1 ? '(Lv' + lot.lv + ')' : '');
  }
  function lotScore(baseId, lot) { return lot.extra.reduce((a, t) => a + traitScore(baseId, t), 0) * (lot.lv || 1); }
  function lotKey(lot) { return lot.mat + ':' + lot.extra.join(',') + (lot.lv > 1 ? ':' + lot.lv : ''); }
  function isFavorite(state, lot) { return (state.favorites || []).includes(lotKey(lot)); }

  // お気に入り(作者「お気に入り素材選べるようにしてそれが出るようにする」)
  function toggleFavorite(state, key) {
    state.favorites = state.favorites || [];
    if (state.favorites.includes(key)) state.favorites = state.favorites.filter((k) => k !== key);
    else state.favorites.push(key);
    return state.favorites.includes(key);
  }

  // 倉庫のタグ(作者「倉庫のタグ必要かな」)。個性から自動で付く
  function lotTags(state, lot) {
    const tags = [];
    if (isFavorite(state, lot)) tags.push('★お気に入り');
    (state.unlocked ? state.unlocked.bases : Object.keys(D.BASES)).forEach((b) => {
      const sc = lotScore(b, lot);
      if (sc > 0) tags.push(D.BASES[b].name + 'に良い');
      else if (sc < 0) tags.push(D.BASES[b].name + 'に困る');
    });
    if (lot.extra.some((t) => D.TRAITS[t].kind === 'bad')) tags.push('困った個性');
    if (state.quest && state.quest.active && !state.quest.done && questUses(state, lot.mat)) tags.push('お題に使う');
    return tags;
  }
  function questUses(state, m) {
    const routes = state.quest.route ? [state.quest.route] : Object.keys(D.QUEST.routes);
    return routes.some((r) => D.QUEST.routes[r].recipes.some((id) => D.RECIPES[id].mats[m]));
  }

  // 目的に合うおすすめの素材(同じ個性はまとめる)。want は欲しい特性
  function recommendLots(state, baseId, want) {
    const groups = {};
    state.lots.forEach((l) => {
      if (baseId && !D.BASES[baseId].slots.flat().includes(l.mat)) return;
      const hit = (want || []).filter((t) => l.extra.includes(t)).length;
      const sc = baseId ? lotScore(baseId, l) : l.extra.reduce((a, t) => a + (D.TRAITS[t].kind === 'bad' ? -1 : 1), 0);
      if (!hit && sc <= 0 && !isFavorite(state, l)) return;
      const key = lotKey(l);
      if (!groups[key]) groups[key] = { key, name: lotName(l), count: 0, rank: hit * 10 + sc + (isFavorite(state, l) ? 5 : 0), fav: isFavorite(state, l) };
      groups[key].count++;
    });
    return Object.values(groups).sort((a, b) => b.rank - a.rank);
  }

  // 作る時に使われる素材の見込み(状態は変えない)
  function previewMaterials(state, mats, baseId) {
    const copy = { materials: Object.assign({}, state.materials), lots: state.lots.slice(), favorites: state.favorites };
    return mats.filter(Boolean).map((m) => {
      if ((copy.materials[m] || 0) <= 0) return D.MATERIALS[m].name + '(買う)';
      const extra = takeMaterial(copy, m, baseId);
      return (extra && extra.length ? extra.map((t) => D.TRAITS[t].adj).join('') : '') + D.MATERIALS[m].name;
    });
  }

  // 素材を1つ使う。その物に良い個性の素材を先に、なければ個性なし、最後に残った個性つき
  // info を渡すと、使った素材の個性のLvを info.lv に入れる
  function takeMaterial(state, m, baseId, lotId, info) {
    if ((state.materials[m] || 0) <= 0) return null;
    const mine = state.lots.filter((l) => l.mat === m);
    let lot = lotId ? mine.find((l) => l.id === lotId) : null;
    // お気に入りを先に使う
    if (!lot) lot = mine.filter((l) => isFavorite(state, l)).sort((a, b) => (baseId ? lotScore(baseId, b) - lotScore(baseId, a) : 0))[0];
    if (!lot && baseId) lot = mine.filter((l) => lotScore(baseId, l) > 0).sort((a, b) => lotScore(baseId, b) - lotScore(baseId, a))[0];
    const plain = state.materials[m] - mine.length;
    if (!lot && plain <= 0) lot = mine.sort((a, b) => (baseId ? lotScore(baseId, b) - lotScore(baseId, a) : 0))[0];
    state.materials[m]--;
    if (!lot) return [];
    state.lots = state.lots.filter((l) => l !== lot);
    if (info) info.lv = lot.lv || 1;
    return lot.extra.slice();
  }

  function traitScore(baseId, traitId) {
    const base = D.BASES[baseId];
    if (base.override && base.override[traitId] !== undefined) return base.override[traitId];
    return D.TRAITS[traitId].value[base.scene];
  }

  function qualityOf(score) {
    let q = D.QUALITIES[0];
    D.QUALITIES.forEach((x) => { if (score >= x.min) q = x; });
    return q;
  }
  function qualityIndex(id) { return D.QUALITIES.findIndex((q) => q.id === id); }

  function furnaceBonus(state) { return furnaceBonusOf(state.furnace); }
  // 炉を据えた時の品質の足し(炉を替えるか決めるために、倉庫でも見せる)
  function furnaceBonusOf(f) {
    if (!f) return 0;
    return 4 + qualityIndex(f.quality) * 4 + (f.traits.includes('flammable') ? 4 : 0);
  }

  function qualityScore(state, worker) {
    let score = skillOf(worker) * 12 + randInt(state, 0, 25) + furnaceBonus(state);
    if (worker.mood < 30) score -= 15;
    else if (worker.mood >= 70) score += 5;
    return score;
  }

  // 狙った特性を先に、残りはその物に良い順で、品質で決まる数だけ引き継ぐ
  function inheritTraits(baseId, mats, chosen, keep, extra) {
    const cands = traitCandidates(mats, extra);
    const first = (chosen || []).filter((t) => cands.includes(t));
    const rest = cands.filter((t) => !first.includes(t))
      .sort((a, b) => traitScore(baseId, b) - traitScore(baseId, a))
      .filter((t) => traitScore(baseId, t) > 0 || t === 'cheap');
    return first.concat(rest).slice(0, keep);
  }

  // 作る時の狙い: auto=おまかせ、cheap=安く作る、それ以外は狙う特性のID
  function aimOptions(baseId) {
    const base = D.BASES[baseId];
    const out = [];
    base.slots.flat().filter(Boolean).forEach((m) => D.MATERIALS[m].traits.forEach((t) => {
      if (!out.includes(t) && traitScore(baseId, t) > 0) out.push(t);
    }));
    if (!out.includes('flame') && (base.scene === 'fight' || baseId === 'furnace')) out.push('flame');
    return out;
  }

  // 狙いから素材を決める(自分で選んだ素材があればそれ)
  function planMats(plan) {
    const base = D.BASES[plan.base];
    if (!base) return [];
    if (plan.mats && !checkPlan(plan.base, plan.mats)) return plan.mats.slice();
    const aim = plan.aim || 'auto';
    if (aim === 'cheap') {
      return base.slots.map((opts, i) => {
        if (i > 0 && opts.includes('straw')) return 'straw';
        if (i > 0 && opts.includes(null)) return null;
        return opts.filter(Boolean).sort((a, b) => D.MATERIALS[a].price - D.MATERIALS[b].price)[0];
      });
    }
    // 良い特性の点が高い組み合わせ。狙いの特性が出る素材を優先
    let best = null;
    let bestScore = -Infinity;
    base.slots[0].forEach((a) => (base.slots[1] || [null]).forEach((b) => {
      const mats = [a, b];
      const cands = traitCandidates(mats);
      let score = cands.reduce((acc, t) => acc + Math.max(0, traitScore(plan.base, t)), 0);
      if (aim !== 'auto' && cands.includes(aim)) score += 100;
      if (plan.want && cands.includes(plan.want)) score += 100;
      score -= mats.filter(Boolean).reduce((acc, m) => acc + D.MATERIALS[m].price, 0) / 100;
      if (score > bestScore) { bestScore = score; best = mats; }
    }));
    return best;
  }

  function makeItem(state, baseId, mats, chosen, score, extra) {
    const q = qualityOf(score);
    const traits = inheritTraits(baseId, mats, chosen, q.keep, extra);
    const notes = [];
    // 最高品質は工具(炉)の特性を1つ上乗せ
    if (q.id === 'best' && state.furnace) {
      const tool = state.furnace.traits.map((t) => D.FURNACE_TOOL_TRAIT[t]).find((t) => t && !traits.includes(t));
      if (tool) { traits.push(tool); notes.push('炉の癖で「' + D.TRAITS[tool].name + '」が付いた'); }
    }
    // 困った特性(品質が低いほど混じりやすい)
    if (rand(state) < q.badChance) {
      const bad = pick(state, D.BAD_TRAITS);
      if (!traits.includes(bad)) traits.push(bad);
    }
    // 良い品でも、困った特性2つと強い特性が付いた「捨て難い」物が出る
    if ((q.id === 'good' || q.id === 'best') && rand(state) < 0.08) {
      const strong = traits.includes('flame') ? 'sturdy' : 'flame';
      if (!traits.includes(strong)) traits.push(strong);
      D.BAD_TRAITS.filter((b) => !traits.includes(b)).slice(0, 2).forEach((b) => traits.push(b));
      notes.push('癖が強い。でも捨て難い');
    }
    const item = {
      id: state.nextItemId++,
      base: baseId,
      mats: mats.filter(Boolean),
      traits,
      quality: q.id,
      score: Math.round(score),
      made: state.turn,
    };
    item.name = itemName(item);
    item.notes = notes;
    return item;
  }

  function itemName(item) {
    const matNames = [];
    item.mats.forEach((m) => { const n = D.MATERIALS[m].name; if (!matNames.includes(n)) matNames.push(n); });
    const traits = nameTraits(item).sort((a, b) => (D.TRAITS[a].noun ? 1 : 0) - (D.TRAITS[b].noun ? 1 : 0));
    // 名詞の前に来る最後の形容だけ「〜い/〜な」、それより前は「〜くて/〜で」(例: 重くてお腹が空く焔の剣)
    let lastAdj = -1;
    traits.forEach((t, i) => { if (!D.TRAITS[t].noun) lastAdj = i; });
    let phrase = '';
    traits.forEach((t, i) => { phrase += D.TRAITS[t].noun || i === lastAdj ? D.TRAITS[t].adj : D.TRAITS[t].te; });
    const base = D.BASES[item.base].name;
    const head = matNames.join('と') + 'でできた';
    return phrase ? head + '、' + phrase + base : head + base;
  }

  // 個性のレア度とLv
  function traitRarity(t) { return D.RARITIES[(D.TRAITS[t] && D.TRAITS[t].rarity) || 'normal']; }
  function traitLvOf(item, t) { return (item.traitLv && item.traitLv[t]) || 1; }
  // 名前に出す特性は3つまで。レア度が高い順、同じなら品質(Lv)が高い順(作者「名前は個性を全部出すよりレア度が高く、同じレア度の場合は品質が高いもの優先に３つまでつく、4つ目以降はアイテムの詳細見ないとわからない」)。
  // 前のねいろの案(困った特性を先に)は、この決まりに置き換えた
  function nameTraits(item) {
    const ranked = item.traits.map((t, i) => ({ t, i })).sort((a, b) => (traitRarity(b.t).rank - traitRarity(a.t).rank) || (traitLvOf(item, b.t) - traitLvOf(item, a.t)) || (a.i - b.i));
    const pickSet = ranked.slice(0, D.NAME_TRAIT_LIMIT).map((x) => x.t);
    // 並びは付いた順のまま(例: 重くてお腹が空く焔の剣)
    return item.traits.filter((t) => pickSet.includes(t));
  }
  function hiddenTraits(item) {
    const shown = nameTraits(item);
    return item.traits.filter((t) => !shown.includes(t));
  }

  // 評価額(場面ごとの良し悪しと品質で決まる)
  function itemValue(item) {
    const base = D.BASES[item.base];
    const q = D.QUALITIES[qualityIndex(item.quality)];
    const matCost = item.mats.reduce((a, m) => a + D.MATERIALS[m].price, 0);
    const score = item.traits.reduce((a, t) => a + traitScore(item.base, t), 0);
    let v = (base.price + matCost) * q.mult * Math.max(0.3, 1 + 0.15 * score) * (1 + (item.bonus || 0));
    if (item.traits.includes('cheap')) v *= 0.7;
    return Math.max(5, Math.round(v));
  }

  function sellPrice(state, item) {
    const rate = item.random ? D.ECONOMY.randomSellRate : D.ECONOMY.sellRate;
    const merchant = state.turn <= (state.merchantUntil || 0) && !item.random && qualityIndex(item.quality) >= 2 ? D.ECONOMY.merchantRate : 1;
    return Math.max(1, Math.round(itemValue(item) * rate * merchant * (state.demand[item.base] || 1)));
  }

  // 計画に要る素材
  function planCost(plan) {
    const cost = {};
    if (plan && plan.action === 'recipe' && D.RECIPES[plan.recipe]) {
      const mats = D.RECIPES[plan.recipe].mats;
      Object.keys(mats).filter((m) => D.MATERIALS[m]).forEach((m) => { cost[m] = mats[m]; });
      return cost;
    }
    if (!plan || (plan.action !== 'craft' && plan.action !== 'mass')) return cost;
    const n = plan.action === 'mass' ? D.ECONOMY.massCount : 1;
    planMats(plan).filter(Boolean).forEach((m) => { cost[m] = (cost[m] || 0) + n; });
    return cost;
  }

  function checkPlan(baseId, mats) {
    const base = D.BASES[baseId];
    if (!base) return '作る物を選んで';
    if (!mats || !mats[0]) return '素材を選んで';
    for (let i = 0; i < base.slots.length; i++) {
      const m = mats[i] === undefined ? null : mats[i];
      if (!base.slots[i].includes(m)) return base.name + 'に' + (m ? D.MATERIALS[m].name : 'なし') + 'は使えない';
    }
    return null;
  }

  // 足りない素材を買うのにいくらかかるか
  function buyCost(lack) {
    return Object.keys(lack).reduce((a, m) => a + D.MATERIALS[m].price * lack[m], 0);
  }

  // 2人の計画を合わせて、素材が足りるか
  function shortage(state, plans) {
    const need = {};
    Object.keys(plans).forEach((k) => {
      let p = plans[k];
      const c = planCost(p);
      Object.keys(c).forEach((m) => { need[m] = (need[m] || 0) + c[m]; });
    });
    const lack = {};
    Object.keys(need).forEach((m) => { if (need[m] > (state.materials[m] || 0)) lack[m] = need[m] - (state.materials[m] || 0); });
    return lack;
  }

  function checkRole(state, workerId, plan) {
    if (state.over) return 'もう終わっている';
    if (!getWorker(state, workerId)) return '人がいない';
    const wdef = D.WORKERS.find((x) => x.id === workerId);
    if (wdef && wdef.can && !wdef.can.includes(plan.action)) return wdef.name + 'は' + wdef.can.map((a) => ({ chores: '家事', gather: '採取', rest: '休む' }[a] || a)).join('・') + 'だけ(鍛冶はできない)';
    if (plan.action === 'mass' && workerId !== 'kuro') return '量産はクロの仕事';
    if (plan.action === 'mass' && !state.unlocked.mass) return '量産はまだできない';
    if (plan.action === 'random' && workerId !== 'kuro') return 'でたらめ製作はクロの仕事';
    if (plan.action === 'copy' && workerId !== 'kuro') return '素材の複製はクロの仕事';
    if (plan.action === 'copy' && !state.unlocked.copy) return '素材の複製はまだできない';
    if (plan.action === 'copy' && !state.lots.some((l) => l.id === plan.lotId)) return '複製する素材を選んで';
    if (plan.action === 'craft' || plan.action === 'mass') {
      if (!D.BASES[plan.base]) return '作る物を選んで';
      if (!state.unlocked.bases.includes(plan.base)) return D.BASES[plan.base].name + 'はまだ作れない';
      if (plan.mats) { const err = checkPlan(plan.base, plan.mats); if (err) return err; }
      const aim = plan.aim || 'auto';
      if (aim !== 'auto' && aim !== 'cheap' && !aimOptions(plan.base).includes(aim)) return 'その特性は狙えない';
      if (aim !== 'auto' && aim !== 'cheap' && !state.unlocked.aim) return '特性を狙うのはまだできない';
    } else if (plan.action === 'smith' || plan.action === 'chores') {
      // 鍛冶はポイントを貯めるだけ。何をどれだけ貯めるかは季節の計画で決める
    } else if (plan.action === 'research') {
      if (!state.quest.active) return 'まだ調べることがない';
      if (studyProgress(state).done) return 'もう全部分かっている';
    } else if (plan.action === 'recipe') {
      return 'お題の品は、資料室のレシピ帳から作る(高のポイントを使う)';
    } else if (plan.action === 'rest' && plan.place && !D.VACATIONS[plan.place]) {
      return '知らない行き先';
    } else if (!['rest', 'gather', 'random', 'copy', 'chores'].includes(plan.action)) return '知らない行動';
    return null;
  }

  function setPlan(state, workerId, plan) {
    const err = checkRole(state, workerId, plan);
    if (err) return err;
    const p = JSON.parse(JSON.stringify(plan));
    if (!p.until) p.until = p.action === 'rest' ? 'full' : 'cycle';
    // 同じ依頼の仕事のまま狙いや素材を変えた時は、作った数を持ち越す
    const old = state.plans[workerId];
    p.progress = p.forRequest && old && old.forRequest === p.forRequest ? old.progress || 0 : 0;
    p.resting = false;
    // 旅行は工房を閉めて全員で行く(作者「工房占めて旅行(全員)」)。費用は1人ずつ掛かる(作者「人数増えたら分費用かかるように」)
    // 旅行の前の仕事は覚えておいて、帰ったら続きに戻る
    const v = p.action === 'rest' && p.place && D.VACATIONS[p.place];
    const keep = (id, plan) => { if (plan && plan.action !== 'rest' && state.held && !state.held[id]) state.held[id] = Object.assign({}, plan, { resting: false }); };
    if (v && v.trip) keep(workerId, old);
    state.plans[workerId] = p;
    if (v && v.trip) {
      state.workers.forEach((o) => {
        if (o.id === workerId) return;
        keep(o.id, state.plans[o.id]);
        // 依頼の仕事をしていても旅行に行く。受けた依頼は町の一覧に残る
        state.plans[o.id] = { action: 'rest', place: p.place, until: p.until, progress: 0, resting: false };
      });
    }
    return null;
  }

  // 次の仕事を予約する。今の役割が終わったら、そのまま切り替わる。null で取り消し
  function setNext(state, workerId, plan) {
    if (!getWorker(state, workerId)) return '人がいない';
    if (!plan) { state.nextPlans[workerId] = null; return null; }
    const err = checkRole(state, workerId, plan);
    if (err) return err;
    const p = JSON.parse(JSON.stringify(plan));
    if (!p.until) p.until = p.action === 'rest' ? 'full' : 'cycle';
    state.nextPlans[workerId] = p;
    return null;
  }

  const PLAN_WORDS = { smith: '鍛冶', chores: '家事', rest: '休む', gather: '採取', random: 'でたらめ製作', copy: '素材の複製', research: '調べもの' };
  function planLabel(plan) {
    if (!plan) return '';
    if (plan.forRequest) return requestDef(plan.forRequest).who + 'の依頼(' + D.BASES[plan.base].name + ')';
    if (plan.action === 'craft') return D.BASES[plan.base].name + 'を作る';
    if (plan.action === 'mass') return D.BASES[plan.base].name + 'を量産';
    if (plan.action === 'recipe') return D.RECIPES[plan.recipe].name + 'を作る';
    return PLAN_WORDS[plan.action] || plan.action;
  }

  // ---- 鍛冶ポイント(12/29 作り直し、仕様書18章) ----
  // 作者「シーズンの初めに計画を立てる」「1ターンで低が12、中が2溜まる」「溜まった鍛治ポイントでまとめて鍛治を行う」
  // 鍛冶の役割では作らない。段階ごとのポイントを貯めて、好きな時にまとめて作る(ターンは使わない)
  function tierDef(id) { return D.TIERS.find((t) => t.id === id); }
  function tierIndex(id) { return D.TIERS.findIndex((t) => t.id === id); }
  // 品物を作れる一番下の段階(難しさ)と、依頼の段階の高い方
  function minTierFor(base, tierId) {
    const lv = (D.BASES[base] && D.BASES[base].level) || 'low';
    return tierIndex(tierId || 'low') >= tierIndex(lv) ? (tierId || 'low') : lv;
  }
  // 1ターンに貯められるポイント = 腕 × 5(仮)。クロは一人だと10が限度(作者)
  function smithCap(state, w) {
    const p = skillOf(w) * D.SMITH.pointsPerSkill;
    return w.id === 'kuro' ? Math.min(p, D.SMITH.kuroCap) : p;
  }
  // 計画1回りの上限 = 2週で打てる分(半月で腕×3。作者「2週続けてやると前後が終わるので腕の3倍」「腕の上限を超えて設定できてしまう」)
  function planCap(state, w) { return smithCap(state, w) * 2; }
  // 疲れていると減る
  function smithPoints(state, w) {
    const p = smithCap(state, w);
    return w.mood < 30 ? Math.floor(p * D.SMITH.tiredRate) : p;
  }
  // 領主の品(物納・お題)がある間だけ、高が使える(作者「領主のイベントのアイテムだけ高」)
  function lordWorkOpen(state) {
    return !!((state.unlocked.lord && !state.lord.done && !state.lord.failed) || (state.quest.active && !state.quest.done && !state.quest.failed));
  }
  function lordBase(base) { return Object.prototype.hasOwnProperty.call(D.LORD_ORDER.needs, base); }
  // この段階を計画や作るのに使えるか。wid は計画する人
  function tierOpen(state, t, wid) {
    if (!t) return false;
    if (t.lordOnly) return lordWorkOpen(state);
    if (t.only && wid && t.only !== wid) return false;
    if (t.joint) return skillOf(getWorker(state, 'kuro')) >= t.needSkill;
    if (t.needSkill) return skillOf(getWorker(state, t.only || 'master')) >= t.needSkill;
    return true;
  }
  // 計画を見直せる印(作者「レベルが上がる、または季節が変わるタイミングで計画見直し可能のフラグが立つ」「タイミング逃すと変えるタイミングがない」)。
  // 季節の初め・腕が上がった・領主から品の話が来た時に立つ。立ったら、計画を変えるまで残る。変えたら、そのターンの終わりに倒れる
  function openPlan(state, why) {
    const was = state.planOpen && state.planWhy;
    state.planWhy = was && !was.split('・').includes(why) ? was + '・' + why : was || why;
    state.planOpen = true;
  }
  function planEditable(state) { return !!state.planOpen; }
  // 領主の品(物納・お題)が終わったら、計画から高を外し、倉の高は普に直す(仮)。計画を見直せる印を立てる
  // 作者「領主の目的を達成すると高の計画が立てられなくなる影響か、主の計画見直しが行えなくなる」(12/31)
  function closeLordTiers(state) {
    if (lordWorkOpen(state)) return false;
    const lordTiers = D.TIERS.filter((t) => t.lordOnly).map((t) => t.id);
    let planned = 0;
    ['master', 'kuro'].forEach((wid) => {
      [state.smithPlan[wid], state.smithNext[wid] && state.smithNext[wid].alloc].forEach((a) => {
        if (!a) return;
        lordTiers.forEach((id) => { if (a[id]) { planned += a[id]; delete a[id]; } });
      });
      const total = planUsed(state.smithPlan[wid]);
      if ((state.smithProg[wid] || 0) > total) state.smithProg[wid] = total;
    });
    let pooled = 0;
    state.pool.forEach((l) => { if (lordTiers.includes(l.tier)) { pooled += l.n; l.tier = D.SMITH.lordLeftover; } });
    if (!planned && !pooled) return false;
    openPlan(state, '領主の品が終わった');
    addLog(state, 'work', '領主の品の話が終わったので、計画から' + tierDef(lordTiers[0]).name + 'を外した' + (pooled ? '。倉の' + tierDef(lordTiers[0]).name + ' ' + pooled + 'は' + tierDef(D.SMITH.lordLeftover).name + 'として使う' : '') + '。計画を見直せる');
    return true;
  }
  function planTouched(state) { state.planTouched = state.turn; }
  function nextPlanTurn(state) {
    let start = 1;
    for (const se of D.SEASONS) { if (start > state.turn) return start; start += se.turns; }
    return null;
  }
  function planUsed(alloc) { return Object.keys(alloc || {}).reduce((a, t) => a + (alloc[t] || 0) * tierDef(t).cost, 0); }
  // 計画1回りで打つ順。高い方から/低い方から(作者「高いものから作る、低い方から作るを選べて」)
  function planSeq(state, wid) {
    const alloc = state.smithPlan[wid] || {};
    const tiers = D.TIERS.filter((t) => alloc[t.id]);
    if ((state.smithOrder || {})[wid] !== 'low') tiers.reverse();
    const out = [];
    tiers.forEach((t) => { for (let i = 0; i < alloc[t.id]; i++) out.push(t.id); });
    return out;
  }
  // 今の回りの進み: 打ったポイント、1回りのポイント、いま打っている段階とその進み
  function smithProgress(state, wid) {
    const total = planUsed(state.smithPlan[wid]);
    const done = Math.min((state.smithProg || {})[wid] || 0, total);
    let cum = 0;
    for (const t of planSeq(state, wid)) {
      const c = tierDef(t).cost;
      if (done < cum + c) return { done, total, tier: t, part: done - cum, cost: c };
      cum += c;
    }
    return { done, total, tier: null, part: 0, cost: 0 };
  }
  // 計画を変えた時は、作り途中があれば「次の回りから」にする。今すぐ替えたい時は applyNextNow(作り途中は捨てる)
  // 作者「計画を変更する場合は次の作業から採用すると、作り途中は破棄して今すぐ新しい計画に取り掛かるが選べる方が良い」
  function samePlan(a, b) {
    const ka = Object.keys(a || {}).filter((k) => a[k]);
    const kb = Object.keys(b || {}).filter((k) => b[k]);
    return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
  }
  // 画面で直している計画(次の回りの計画があればそちら)
  function planDraft(state, wid) {
    const n = (state.smithNext || {})[wid];
    return n ? { alloc: n.alloc, order: n.order } : { alloc: state.smithPlan[wid] || {}, order: state.smithOrder[wid] || 'high' };
  }
  function putPlan(state, wid, alloc, order) {
    if (samePlan(state.smithPlan[wid], alloc) && state.smithOrder[wid] === order) { state.smithNext[wid] = null; return; }
    if ((state.smithProg[wid] || 0) > 0) { state.smithNext[wid] = { alloc, order }; return; }
    state.smithPlan[wid] = alloc;
    state.smithOrder[wid] = order;
    state.smithNext[wid] = null;
  }
  function applyNextNow(state, wid) {
    const n = state.smithNext[wid];
    if (!n) return '次の回りの計画はない';
    state.smithPlan[wid] = n.alloc;
    state.smithOrder[wid] = n.order;
    state.smithNext[wid] = null;
    state.smithProg[wid] = 0;
    return null;
  }
  function setSmithOrder(state, wid, order) {
    if (!planEditable(state)) return planClosed(state);
    if (order !== 'high' && order !== 'low') return '順を選んで';
    if (!getWorker(state, wid)) return '人がいない';
    putPlan(state, wid, planDraft(state, wid).alloc, order);
    planTouched(state);
    return null;
  }
  function setSmithPlan(state, wid, alloc) {
    if (state.over) return 'もう終わっている';
    if (!planEditable(state)) return planClosed(state);
    const w = getWorker(state, wid);
    if (!w) return '人がいない';
    const clean = {};
    for (const id of Object.keys(alloc || {})) {
      const t = tierDef(id);
      const n = Math.max(0, Math.floor(Number(alloc[id]) || 0));
      if (!t) return '段階を選んで';
      if (!n) continue;
      if (t.joint) return t.name + 'は二人がかりで貯める';
      // 閉じた段階(領主の品が終わった後の高など)は、増やす時だけ止める。残っている分は黙って外す(外さないと計画を直せなくなる)
      if (!tierOpen(state, t, wid)) {
        if (n > (planDraft(state, wid).alloc[id] || 0)) return t.name + 'はまだ使えない';
        continue;
      }
      clean[id] = n;
    }
    if (planUsed(clean) > planCap(state, w)) return w.name + 'の計画の1回りは' + planCap(state, w) + 'ポイントまで(2週で打てる分)';
    putPlan(state, wid, clean, planDraft(state, wid).order);
    planTouched(state);
    return null;
  }
  function planClosed(state) { return '計画を見直せるのは、季節が変わった時か腕が上がった時' + (nextPlanTurn(state) ? '(次の季節は' + nextPlanTurn(state) + 'ターン目)' : ''); }
  // 二人がかりで特別を貯める(作者「2人がかりで専念しないと特別は作れない」)
  function setJoint(state, on) {
    if (!planEditable(state)) return planClosed(state);
    if (on && !tierOpen(state, tierDef('special'))) return '特別はまだ作れない';
    state.smithPlan.joint = !!on;
    planTouched(state);
    return null;
  }
  function bothSmithing(state) {
    return ['master', 'kuro'].every((id) => { const p = state.plans[id]; return p && p.action === 'smith' && !p.resting; });
  }

  // 来週の鍛冶で倉があふれそうか(作者「倉は溢れるまえに一言欲しいかな」12/31)。鍛冶の役割の人が今のまま打った見込み(仮)
  function poolSoon(state) {
    let est = 0;
    if (state.smithPlan.joint && bothSmithing(state)) est = state.workers.filter((w) => w.id === 'master' || w.id === 'kuro').reduce((a, w) => a + smithPoints(state, w), 0);
    else state.workers.forEach((w) => { const p = state.plans[w.id]; if (p && p.action === 'smith' && !p.resting && planUsed(state.smithPlan[w.id])) est += smithPoints(state, w); });
    return { est, now: poolValue(state), cap: D.SMITH.poolCap, over: est > 0 && poolValue(state) + est > D.SMITH.poolCap };
  }
  function warnPool(state) {
    const p = poolSoon(state);
    if (p.over && !state.poolNear) {
      state.poolWarnAt = state.turn;
      addLog(state, 'event', 'クロ: ……倉、来週あふれる(いま' + p.now + '/' + p.cap + '、来週の見込み+' + p.est + ')。今のうちに作るか、鍛冶を休ませて');
    }
    state.poolNear = p.over;
  }

  // ---- 貯めたポイント(誰がいつ貯めたか付き。古いものから使う) ----
  function poolValue(state) { return state.pool.reduce((a, l) => a + l.n * tierDef(l.tier).cost, 0); }
  function poolCount(state, tierId) { return state.pool.filter((l) => l.tier === tierId).reduce((a, l) => a + l.n, 0); }
  // 倉の上限を超えた分は、あふれて消える。上の段階から入れる
  function addPoints(state, owner, got) {
    const lost = {};
    D.TIERS.slice().reverse().forEach((t) => {
      let n = got[t.id] || 0;
      if (!n) return;
      const room = Math.floor((D.SMITH.poolCap - poolValue(state)) / t.cost);
      const keep = Math.max(0, Math.min(n, room));
      if (keep < n) lost[t.id] = n - keep;
      n = keep;
      if (!n) return;
      const same = state.pool.find((l) => l.owner === owner && l.tier === t.id && l.turn === state.turn);
      if (same) same.n += n;
      else state.pool.push({ owner, tier: t.id, n, turn: state.turn });
    });
    return lost;
  }
  function pointsWords(got) {
    return D.TIERS.filter((t) => got[t.id]).map((t) => t.name + got[t.id]).join('・');
  }
  // 鍛冶の役割: 計画どおりにポイントを貯める。疲れて足りない時は、下の段階から削れる
  function smithTurn(state, w) {
    const budget0 = smithPoints(state, w);
    if (state.smithPlan.joint && bothSmithing(state) && tierOpen(state, tierDef('special'))) {
      state.specialCharge = (state.specialCharge || 0) + budget0;
      const got = {};
      while (state.specialCharge >= tierDef('special').cost) { state.specialCharge -= tierDef('special').cost; got.special = (got.special || 0) + 1; }
      const lost = got.special ? addPoints(state, 'both', got) : {};
      addLog(state, 'work', (w.id === 'kuro' ? 'クロ: ……二人で、特別に専念' : '工房主: クロと二人で特別に専念') + '(' + state.specialCharge + '/' + tierDef('special').cost + ')' + (got.special ? '。特別+' + got.special : '') + (lost.special ? '。倉があふれて消えた' : ''));
      return got.special || 0;
    }
    // 計画を順に打つ。1週で打てるのは腕の分(疲れていると減る)。途中で終わった段階は、次に鍛冶をした時に続きから。
    // 1回り打ち終えて腕が余ったら、余りは次の回りの頭に回す(無駄にしない。作者「ゲーマーのストレスになりそう」)。
    // 1週に貯まる量は腕の分で決まるので、計画を小さくしても増えない。次の回りの計画があれば、回りの切れ目で入れ替わる
    const got = {};
    let budget = budget0;
    let rounds = 0;
    let switched = false;
    for (let guard = 0; budget > 0 && guard < 200; guard++) {
      const total = planUsed(state.smithPlan[w.id]);
      if (!total) break;
      const before = Math.min(state.smithProg[w.id] || 0, total);
      const after = Math.min(total, before + budget);
      budget -= after - before;
      let cum = 0;
      planSeq(state, w.id).forEach((t) => {
        cum += tierDef(t).cost;
        if (cum > before && cum <= after) got[t] = (got[t] || 0) + 1;
      });
      if (after < total) { state.smithProg[w.id] = after; break; }
      state.smithProg[w.id] = 0;
      rounds++;
      if (state.smithNext[w.id]) { applyNextNow(state, w.id); switched = true; }
    }
    const total = planUsed(state.smithPlan[w.id]);
    let note = '';
    if (total) {
      const pr = smithProgress(state, w.id);
      note = '(' + (rounds ? '計画を' + rounds + '回り打ち終えた' + (switched ? '。次の回りから新しい計画' : '') + '。' : '') + '今の回り ' + pr.done + '/' + pr.total + (pr.part ? '、' + tierDef(pr.tier).name + 'は ' + pr.part + '/' + pr.cost : '') + ')';
    }
    const lost = addPoints(state, w.id, got);
    const words = pointsWords(got);
    addLog(state, 'work', (w.id === 'kuro' ? 'クロ: ……' : '工房主: ') + (!total && !Object.keys(got).length ? '計画が空なので、鍛冶ポイントは貯まらなかった' : (words ? '鍛冶ポイント ' + words + ' を貯めた' : '打っている途中') + note) +
      (Object.keys(lost).length ? '。倉があふれて ' + pointsWords(lost) + ' が消えた(上限' + D.SMITH.poolCap + ')' : ''));
    return Object.keys(got).reduce((a, k) => a + got[k], 0);
  }

  // 品の段階に使えるポイント: 同じ段階、無ければ上の段階を格下げ(作者「上の段階のポイントで下の物」)。
  // 特別は格下げしない。高は領主の品にだけ使う
  function usableTiers(tierId, lord) {
    const i = D.TIERS.findIndex((t) => t.id === tierId);
    return D.TIERS.slice(i).filter((t) => t.id === tierId || (t.id !== 'special' && (!t.lordOnly || lord))).map((t) => t.id);
  }
  function pointsAvail(state, tierId, lord) { return usableTiers(tierId, lord).reduce((a, t) => a + poolCount(state, t), 0); }
  // 古いものから使う。使った時に、貯めた人に経験が入る(作者「貯めとくだけでは経験値にならない」)
  function takePoints(state, tierId, n, lord) {
    const out = [];
    usableTiers(tierId, lord).forEach((t) => {
      state.pool.filter((l) => l.tier === t).sort((a, b) => a.turn - b.turn).forEach((l) => {
        while (l.n > 0 && out.length < n) { l.n--; out.push({ owner: l.owner, tier: t, turn: l.turn }); }
      });
    });
    state.pool = state.pool.filter((l) => l.n > 0);
    out.forEach((p) => {
      const exp = tierDef(p.tier).cost * D.SMITH.expPerPoint;
      const who = p.owner === 'both' ? ['master', 'kuro'] : [p.owner];
      who.forEach((id) => { getWorker(state, id).exp += exp / who.length; });
      // クロは経験を共有する: 工房主の打ったポイントからも少し学ぶ
      if (p.owner === 'master') getWorker(state, 'kuro').exp += exp * D.SMITH.kuroShare;
    });
    return out;
  }

  // まとめて作る時の見積もり(画面とクロに任せる時の両方で使う)
  function makeOrderCheck(state, order) {
    const base = D.BASES[order.base];
    if (!base) return { error: '作る物を選んで' };
    if (!state.unlocked.bases.includes(order.base)) return { error: base.name + 'はまだ作れない' };
    const t = tierDef(order.tier);
    if (!t) return { error: '段階を選んで' };
    // 品物の難しさより下の段階では作れない(剣・鎧・炉は普以上。作者「普通の品質のものも、低の鍛治ポイントで作れてしまい」)
    if (tierIndex(t.id) < tierIndex(base.level || 'low')) return { error: base.name + 'は' + tierDef(base.level).name + '以上のポイントで作る(難しさ ' + tierDef(base.level).name + ')' };
    const lord = !!(order.lord || (t.lordOnly && lordBase(order.base)));
    if (t.lordOnly && !(lordBase(order.base) && lordWorkOpen(state))) return { error: t.name + 'は領主の品(物納の剣・鎧)にだけ使える' };
    const count = Math.floor(order.count || 0);
    if (count < 1) return { error: '数を選んで' };
    const extra = Math.max(0, Math.min(D.SMITH.extraMax, Math.floor(order.extra || 0)));
    const need = count * (1 + extra);
    const have = pointsAvail(state, t.id, lord);
    // 格下げで使う分の内訳
    const down = {};
    let left = need - Math.min(need, poolCount(state, t.id));
    usableTiers(t.id, lord).slice(1).forEach((u) => { const k = Math.min(left, poolCount(state, u)); if (k) { down[u] = k; left -= k; } });
    const mats = planMats(order);
    const needMats = {};
    mats.filter(Boolean).forEach((m) => { needMats[m] = (needMats[m] || 0) + count; });
    const lack = {};
    Object.keys(needMats).forEach((m) => { if (needMats[m] > (state.materials[m] || 0)) lack[m] = needMats[m] - (state.materials[m] || 0); });
    const buy = Math.ceil(buyCost(lack) * (order.buyRate || 1));
    const res = { tier: t.id, count, extra, need, have, down, lack, buy, mats, lord };
    if (have < need) res.error = t.name + 'のポイントが足りない(要る' + need + '、ある' + have + ')';
    else if (buy > state.money) res.error = '素材を買うお金が足りない(' + buy + '銀貨)';
    return res;
  }

  // 貯めたポイントで、まとめて作る。品質は段階で決まり、ポイントを貯めた人の腕と足したポイントで少し上がる
  function makeItems(state, order) {
    const chk = makeOrderCheck(state, order);
    if (chk.error) return chk;
    if (Object.keys(chk.lack).length) {
      Object.keys(chk.lack).forEach((m) => { state.materials[m] = (state.materials[m] || 0) + chk.lack[m]; });
      flow(state, 'materials', -chk.buy, 'shops');
      addLog(state, 'trade', (order.by === 'kuro' ? 'クロが' : '') + '素材を買い足した: ' + Object.keys(chk.lack).map((m) => D.MATERIALS[m].name + '×' + chk.lack[m]).join('、') + '(' + chk.buy + '銀貨' + (order.buyRate > 1 ? '、割高' : '') + ')');
    }
    const line = Object.assign({}, order, { tier: chk.tier, extra: chk.extra });
    const made = [];
    const used = {};
    for (let i = 0; i < chk.count; i++) {
      const pts = takePoints(state, chk.tier, 1 + chk.extra, chk.lord);
      pts.forEach((p) => { used[p.tier] = (used[p.tier] || 0) + 1; });
      const owner = pts[0].owner === 'both' ? getWorker(state, 'kuro') : getWorker(state, pts[0].owner);
      const extraTraits = [];
      const lvMap = {};
      // 個性のLv: 品物に残った個性について、良い個性はLvの分だけ品質の数と評価額が上がり、困った個性は下がる
      chk.mats.filter(Boolean).forEach((m) => {
        const info = { lv: 1 };
        const got = takeMaterial(state, m, line.base, null, info) || [];
        got.forEach((t) => { extraTraits.push(t); if (info.lv > (lvMap[t] || 1)) lvMap[t] = info.lv; });
      });
      const item = makeSmithItem(state, owner, Object.assign({}, line, { lvMap }), chk.mats, extraTraits);
      // 素材の個性のLvを品物に残す(名前の並びと詳細に使う)
      const tl = {};
      item.traits.forEach((t) => { if (lvMap[t] > 1) tl[t] = lvMap[t]; });
      if (Object.keys(tl).length) item.traitLv = tl;
      applyAim(state, item, line);
      if (owner.id === 'kuro' && state.unlocked.mass && i > 0) {
        // まとめて作ると、クロがたまにしれっと改善(最初の1回は必ず)
        const first = !state.firstImproveDone && i === 1;
        if (first || rand(state) < D.ECONOMY.improveChance) { if (improve(state, item, chk.mats)) state.firstImproveDone = true; }
      }
      if (line.forRequest) item.forRequest = line.forRequest;
      if (tierDef(chk.tier).lordOnly) {
        item.forLord = true;
        item.notes.push('領主の品');
        // 逸品の個性「紋章入り」(作者「今回は依頼用のスーパーレアまで」)
        if (!item.traits.includes('crest')) { item.traits.push('crest'); item.name = itemName(item); }
      }
      state.items.push(item);
      made.push(item);
      noteMade(state, item);
      state.stats.made++;
      if (state.stats.names.length < 200) state.stats.names.push(item.name);
    }
    const groups = {};
    made.forEach((x) => { const k = D.BASES[x.base].name + '(' + D.QUALITIES[qualityIndex(x.quality)].name + ')'; groups[k] = (groups[k] || 0) + 1; });
    const notes = made.filter((x) => x.notes.length && !(x.notes.length === 1 && x.notes[0] === '領主の品')).map((x) => x.name + ' ※' + x.notes.join('、'));
    addLog(state, 'work', (order.by === 'kuro' ? 'クロ: ……' : '') + 'まとめて作った: ' + Object.keys(groups).map((k) => k + '×' + groups[k]).join('、') + '(' + pointsWords(used) + 'を使った)' + (notes.length ? ' / ' + notes.join(' / ') : ''));
    return { items: made, used, bought: chk.buy };
  }

  function makeSmithItem(state, w, line, mats, extraTraits) {
    const tier = tierDef(line.tier);
    const q = D.QUALITIES[qualityIndex(tier.quality)];
    const traits = inheritTraits(line.base, mats, aimChosen(state, line), q.keep, extraTraits);
    const notes = [];
    if ((q.id === 'best' || q.id === 'special') && state.furnace) {
      const tool = state.furnace.traits.map((t) => D.FURNACE_TOOL_TRAIT[t]).find((t) => t && !traits.includes(t));
      if (tool) { traits.push(tool); notes.push('炉の癖で「' + D.TRAITS[tool].name + '」が付いた'); }
    }
    // 特別: 素材に無い強い特性が、たまたま付いてしまう
    if (q.id === 'special') {
      const strong = Object.keys(D.TRAITS).filter((t) => D.TRAITS[t].kind !== 'bad' && t !== 'cheap' && D.TRAITS[t].rarity !== 'super' && !traits.includes(t) && traitScore(line.base, t) > 0);
      for (let i = 0; i < 2 && strong.length; i++) traits.push(strong.splice(Math.floor(rand(state) * strong.length), 1)[0]);
      notes.push(pick(state, D.SPECIAL_NOTES));
    }
    const lvMap = line.lvMap || {};
    const matLv = traits.reduce((a, t) => a + ((lvMap[t] || 1) - 1) * (D.TRAITS[t].kind === 'bad' ? -1 : 1), 0);
    const bad = q.badChance - skillOf(w) * 0.02 - (line.extra || 0) * 0.05;
    if (rand(state) < bad) {
      const b = pick(state, D.BAD_TRAITS);
      if (!traits.includes(b)) traits.push(b);
    }
    // 品質の数(作者「品質は数字で出してもらえると良い」)。段階の中で、腕・足したポイント・炉で上がる
    const qi = qualityIndex(q.id);
    const next = D.QUALITIES[qi + 1] && q.id !== 'special' ? D.QUALITIES[qi + 1].min - 1 : 999;
    const floor = q.id === 'special' ? 100 : q.min;
    const score = Math.max(floor, Math.min(next, floor + skillOf(w) * 2 + (line.extra || 0) * 4 + furnaceBonus(state) + matLv * D.GATHER.traitLvScore + randInt(state, 0, 8)));
    const item = {
      id: state.nextItemId++,
      base: line.base,
      mats: mats.filter(Boolean),
      traits,
      quality: q.id,
      score,
      made: state.turn,
      bonus: Math.round(Math.max(0, (line.extra || 0) * D.SMITH.extraBonus + skillOf(w) * D.SMITH.skillBonus + furnaceBonus(state) * 0.01 + matLv * D.GATHER.traitLvBonus) * 100) / 100,
    };
    item.name = itemName(item);
    item.notes = notes;
    return item;
  }

  // 依頼の品を、貯めたポイントで作る。倉庫に合う品があれば、その分は作らない
  function requestOrder(state, reqId) {
    const def = requestDef(reqId);
    const line = requestLine(def, reqId);
    const have = state.items.filter((x) => matchesRequest(def, x) && autoUsable(state, x, reqId)).length;
    line.count = Math.max(0, def.count - have);
    return line;
  }
  function makeForRequest(state, reqId, opts) {
    const o = opts || {};
    if (!state.requests.some((r) => r.id === reqId)) return { error: '依頼がない' };
    const def = requestDef(reqId);
    const order = Object.assign(requestOrder(state, reqId), { by: o.by, buyRate: o.buyRate || 1 });
    let res = { items: [] };
    if (order.count > 0) { res = makeItems(state, order); if (res.error) return res; }
    const ok = state.items.filter((x) => matchesRequest(def, x) && autoUsable(state, x, reqId)).sort((a, b) => itemValue(a) - itemValue(b)).slice(0, def.count);
    if (ok.length === def.count) res.delivered = deliverRequest(state, reqId, ok.map((x) => x.id));
    else res.short = def.count - ok.length; // 特性が付かなかった
    return res;
  }

  // お題の品は高のポイントで作る(領主の品)
  function makeRecipe(state, id) {
    const r = D.RECIPES[id];
    if (!r) return 'レシピを選んで';
    if (state.quest.made[id]) return 'もうできている';
    const lack = recipeMissing(state, id);
    if (lack.length) return lack.join('、');
    const cost = D.SMITH.recipeCost;
    if (pointsAvail(state, D.SMITH.recipeTier, true) < cost) return tierDef(D.SMITH.recipeTier).name + 'のポイントが' + cost + 'つ要る';
    const need = {};
    Object.keys(r.mats).filter((m) => D.MATERIALS[m]).forEach((m) => { if ((state.materials[m] || 0) < r.mats[m]) need[m] = r.mats[m] - (state.materials[m] || 0); });
    const price = buyCost(need);
    if (price > state.money) return '素材を買うお金が足りない';
    Object.keys(need).forEach((m) => buyMaterial(state, m, need[m]));
    const pts = takePoints(state, D.SMITH.recipeTier, cost, true);
    const w = getWorker(state, pts[0].owner === 'both' ? 'kuro' : pts[0].owner);
    return craftRecipe(state, w, id) ? null : '作れなかった';
  }

  // 腕が上がったら、そのターンは鍛冶の計画を見直せる(作者「うでがあがったら計画見直しできると嬉しい」)
  function skillCheck(state) {
    const now = {};
    state.workers.forEach((w) => { now[w.id] = skillOf(w); });
    const before = state.lastSkills;
    state.lastSkills = now;
    if (!before) return;
    const up = state.workers.filter((w) => before[w.id] !== undefined && now[w.id] > before[w.id]);
    if (!up.length) return;
    openPlan(state, '腕が上がった');
    addLog(state, 'event', up.map((w) => w.name + 'の腕が' + now[w.id] + 'に上がった').join('、') + '。鍛冶の計画を見直せる');
    up.forEach((w) => mark(state, 'skill', w.name + 'の腕が' + now[w.id] + 'に'));
  }

  // 特別が近づくとクロがそわそわ。倉があふれそうな時も言う
  function kuroFidget(state) {
    state.fidget = null;
    const sp = tierDef('special');
    if (poolCount(state, 'special') > 0) state.fidget = pick(state, D.FIDGET.ready);
    else if (state.smithPlan.joint && (state.specialCharge || 0) >= sp.cost * 0.6) state.fidget = pick(state, D.FIDGET.near);
    else if (poolValue(state) >= D.SMITH.poolCap * 0.8) state.fidget = pick(state, D.FIDGET.full);
    if (state.fidget) addLog(state, 'role', 'クロ: ' + state.fidget);
  }

  // 足りない素材を勝手に買ってくる。割高(作者「買ってきた素材は多少高くつくので、利益は減る」)
  function autoBuyCost(lack) { return Math.ceil(buyCost(lack) * D.SMITH.autoBuyRate); }

  // ---- 売り買い ----
  function buyMaterial(state, mat, n) {
    const m = D.MATERIALS[mat];
    if (!m) return '知らない素材';
    const cost = m.price * n;
    if (state.money < cost) return 'お金が足りない';
    flow(state, 'materials', -cost, 'shops');
    state.materials[mat] = (state.materials[mat] || 0) + n;
    return null;
  }

  // 非売品(作者「右に非売品のチェックをつける」)。売らないだけで、依頼や物納には納められる
  function setNotForSale(state, ids, value) {
    let n = 0;
    ids.forEach((id) => { const x = state.items.find((i) => i.id === id); if (x) { x.notForSale = !!value; n++; } });
    return n ? null : '品物がない';
  }

  // to: どこへ出ていったか(倉庫の「最近出ていった品」に出す)
  function takeItem(state, id, to) {
    const i = state.items.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const item = state.items.splice(i, 1)[0];
    if (to) {
      state.outgoing.push({ turn: state.turn, name: item.name, quality: item.quality, random: !!item.random, to });
      if (state.outgoing.length > 40) state.outgoing.splice(0, state.outgoing.length - 40);
    }
    return item;
  }

  function earn(state, amount, kind, party) {
    // 売り上げの1割は自動で納税(決定)。税は領主へ
    const tax = Math.round(amount * D.ECONOMY.taxRate);
    flow(state, kind || 'sell', amount, party || 'market');
    flow(state, 'tax', -tax, 'lord');
    state.stats.sales += amount;
    state.stats.taxed += tax;
    return tax;
  }

  function sellItem(state, id) {
    const item = state.items.find((x) => x.id === id);
    if (!item) return { error: '品物がない' };
    if (item.notForSale) return { error: '非売品は売らない' };
    if (item.forLord) return { error: '領主の品は売らない' };
    if (state.soldThisTurn >= D.ECONOMY.sellLimit) return { error: 'このターンはもう売れない(' + D.ECONOMY.sellLimit + '点まで)' };
    state.soldThisTurn++;
    const price = sellPrice(state, item);
    takeItem(state, id, '市場で' + price + '銀貨で売った');
    const tax = earn(state, price, 'sell');
    noteSale(state, price, item.name);
    state.demand[item.base] = Math.max(0.4, (state.demand[item.base] || 1) - D.ECONOMY.demandDrop);
    state.stats.sold++;
    if (item.traits.includes('cheap')) state.rep.town = clamp(state.rep.town + 1);
    addLog(state, 'trade', item.name + 'を' + price + '銀貨で売った(納税' + tax + ')');
    return { price, tax };
  }

  function salaryOf(state) { return D.ECONOMY.salary + (state.salaryBonus || 0); }

  // 4. 店の良い炉(1台だけ)
  function buyShopFurnace(state) {
    const f = D.SHOP_FURNACE;
    if (state.shopFurnaceSold) return 'もう売り切れ';
    if (!state.unlocked.bases.includes('furnace')) return 'まだ店に並んでいない';
    if (state.money < f.price) return 'お金が足りない';
    flow(state, 'shop', -f.price, 'shops');
    state.shopFurnaceSold = true;
    const item = { id: state.nextItemId++, base: 'furnace', mats: f.mats.slice(), traits: f.traits.slice(), quality: f.quality, made: state.turn, notes: ['店で買った'] };
    item.name = itemName(item);
    state.items.push(item);
    addLog(state, 'trade', '店で' + item.name + 'を' + f.price + '銀貨で買った。工房に据えると品質が上がる');
    return null;
  }

  function clamp(v) { return Math.max(0, Math.min(100, v)); }

  // ---- 依頼の掲示板(12/29 決定、仕様書18章) ----
  function rankIndexOf(state) {
    let i = 0;
    D.RANKS.forEach((r, k) => { if ((state.stats.requestsDone || 0) >= r.done) i = k; });
    return i;
  }
  function rankOf(state) { return D.RANKS[rankIndexOf(state)].id; }
  function requestRankIndex(def) { return Math.max(0, D.RANKS.findIndex((r) => r.id === (def.rank || 'C'))); }
  function offerLocked(state, def) { return requestRankIndex(def) > rankIndexOf(state); }
  // 報酬は、品の値打ちから決める(作者「煉瓦5個とか、値段みあってるかな？」)
  function rewardOf(def, urgent) {
    const B = D.REQUEST_BOARD;
    const tier = tierDef(def.tier || 'low');
    const mats = planMats({ base: def.base, aim: def.traits.includes('cheap') ? 'cheap' : 'auto', want: def.traits.find((t) => t !== 'cheap') });
    const matCost = mats.filter(Boolean).reduce((a, m) => a + D.MATERIALS[m].price, 0);
    // 品の値打ち(基本の値 × 段階の品質の倍率)。材料代より安くはしない
    const worth = D.BASES[def.base].price * D.QUALITIES[qualityIndex(tier.quality)].mult;
    const per = Math.max(worth, matCost);
    let r = per * def.count * B.margin + B.traitPrice * def.traits.filter((t) => t !== 'cheap').length;
    if (urgent) r *= B.urgentRate;
    return Math.max(10, Math.round(r / 5) * 5);
  }
  // 掲示板を入れ替える。受けなかった依頼は、減点なしで剥がれる
  function refreshOffers(state) {
    const B = D.REQUEST_BOARD;
    state.offers = (state.offers || []).filter((o) => o.until >= state.turn);
    const taken = new Set(state.offers.map((o) => o.id).concat(state.requests.map((r) => r.id)));
    const favored = D.SEASON_BASES[seasonOf(state.turn).name] || [];
    const lockedNow = () => state.offers.filter((o) => offerLocked(state, requestDef(o.id))).length;
    let guard = 0;
    // 1ターンに新しく貼られるのは数件まで(最初のターンは全部並ぶ)
    let fresh = state.turn === 1 ? B.size : B.perTurn;
    while (state.offers.length < B.size && fresh-- > 0 && guard++ < 50) {
      const pool = D.TOWN_REQUESTS.filter((r) => !taken.has(r.id) && (offerLocked(state, r) ? lockedNow() < 2 : state.unlocked.bases.includes(r.base)));
      if (!pool.length) break;
      const weighted = [];
      pool.forEach((r) => { const w = favored.includes(r.base) ? 3 : 1; for (let i = 0; i < w; i++) weighted.push(r); });
      const r = pick(state, weighted);
      taken.add(r.id);
      const urgent = !offerLocked(state, r) && rand(state) < B.urgentChance;
      state.offers.push({ id: r.id, urgent, until: state.turn + B.stay - 1, reward: rewardOf(r, urgent) });
      if (urgent) addLog(state, 'event', '緊急の依頼(' + r.who + '): 「' + r.text + '」' + B.urgentDeadline + 'ターンで');
    }
  }
  function acceptRequest(state, id) {
    const B = D.REQUEST_BOARD;
    const offer = (state.offers || []).find((o) => o.id === id);
    if (!offer) return '掲示板にない依頼';
    const def = requestDef(id);
    if (offerLocked(state, def)) return (def.rank || 'C') + 'ランクにならないと受けられない';
    if (!state.unlocked.bases.includes(def.base)) return D.BASES[def.base].name + 'はまだ作れない';
    if (state.requests.length >= B.limit) return '受けられるのは' + B.limit + '件まで';
    const days = offer.urgent ? B.urgentDeadline : D.REQUEST_DEADLINE;
    state.requests.push({ id, due: state.turn + days - 1, urgent: offer.urgent, reward: offer.reward });
    state.offers = state.offers.filter((o) => o !== offer);
    addLog(state, 'event', '依頼を受けた(' + def.who + '): 「' + def.text + '」' + days + 'ターン以内、' + offer.reward + '銀貨');
    return null;
  }
  // クロに任せても倉に残す分(段階ごと)
  function keepOf(state, tierId) { return Math.max(0, Math.floor(((state.kuroKeep || {})[tierId]) || 0)); }
  function setKuroKeep(state, tierId, n) {
    const t = tierDef(tierId);
    if (!t || t.joint) return '段階を選んで';
    if (!state.kuroKeep) state.kuroKeep = {};
    state.kuroKeep[tierId] = Math.max(0, Math.floor(Number(n) || 0));
    return null;
  }
  // takePoints と同じ順に取った後も、どの段階も残す分を下回らないか
  function keepAfterTake(state, tierId, n) {
    let left = n;
    for (const t of usableTiers(tierId, false)) {
      const have = poolCount(state, t);
      const take = Math.min(left, have);
      if (have - take < keepOf(state, t)) return false;
      left -= take;
      if (!left) return true;
    }
    return left <= 0;
  }

  // クロに任せる: 掲示板から、貯まったポイントで作れて報酬の良い依頼を受けて、そのポイントで作って納める。
  // 足りない素材は割高で買ってくる(作者「要望に合わせてお任せで作ってくれる」)
  function kuroPick(state) {
    let picked = 0;
    const need = {}; // 受けている依頼に、まだ要るポイント
    const want = (id) => { const o = requestOrder(state, id); const t = tierDef(o.tier); need[t.id] = (need[t.id] || 0) + o.count; };
    state.requests.forEach((r) => want(r.id));
    // 残す分(kuroKeep)には手を付けない
    const spare = (tierId) => usableTiers(tierId, false).reduce((a, t) => a + Math.max(0, poolCount(state, t) - keepOf(state, t)) - (need[t] || 0), 0);
    while (state.requests.length < D.REQUEST_BOARD.limit) {
      const ok = (state.offers || []).filter((o) => {
        const def = requestDef(o.id);
        const t = tierDef(minTierFor(def.base, def.tier));
        return !offerLocked(state, def) && state.unlocked.bases.includes(def.base) && !t.lordOnly && spare(t.id) >= def.count;
      }).sort((a, b) => b.reward - a.reward);
      if (!ok.length) break;
      if (acceptRequest(state, ok[0].id)) break;
      want(ok[0].id);
      addLog(state, 'role', 'クロ: ……「' + requestDef(ok[0].id).text + '」、受けといた');
      picked++;
    }
    // 受けている依頼を、ポイントがあるものから作って納める
    state.requests.slice().forEach((r) => {
      const o = requestOrder(state, r.id);
      if (o.count > 0 && makeOrderCheck(state, Object.assign({}, o, { buyRate: D.SMITH.autoBuyRate })).error) return;
      if (o.count > 0 && !keepAfterTake(state, o.tier, o.count + (o.extra || 0) * o.count)) return;
      makeForRequest(state, r.id, { by: 'kuro', buyRate: D.SMITH.autoBuyRate });
    });
    return picked;
  }

  // 前の作りの名残り(テストと前の保存のため)。今は掲示板に1件足す
  function addTownRequest(state) {
    const open = (r) => !state.unlocked || state.unlocked.bases.includes(r.base);
    let pool = D.TOWN_REQUESTS.filter((r) => open(r) && !state.usedRequests.includes(r.id));
    if (pool.length === 0) { state.usedRequests = state.requests.map((r) => r.id); pool = D.TOWN_REQUESTS.filter((r) => open(r) && !state.usedRequests.includes(r.id)); }
    if (pool.length === 0) return null;
    // 季節で出やすい依頼が変わる(春は鍋・煉瓦・炉、夏は剣・鎧・外套)
    const favored = D.SEASON_BASES[seasonOf(state.turn).name] || [];
    const weighted = [];
    pool.forEach((r) => { const w = favored.includes(r.base) ? 3 : 1; for (let i = 0; i < w; i++) weighted.push(r); });
    const r = pick(state, weighted);
    state.usedRequests.push(r.id);
    const req = { id: r.id, due: state.turn + D.REQUEST_DEADLINE };
    state.requests.push(req);
    addLog(state, 'event', '依頼(' + r.who + '): 「' + r.text + '」');
    return req;
  }

  function requestDef(id) { return D.TOWN_REQUESTS.find((r) => r.id === id); }

  function matchesRequest(def, item) {
    if (item.base !== def.base) return false;
    if (!def.traits.every((t) => item.traits.includes(t))) return false;
    if (def.noTraits && def.noTraits.some((t) => item.traits.includes(t))) return false;
    return true;
  }

  function deliverRequest(state, reqId, itemIds) {
    const req = state.requests.find((r) => r.id === reqId);
    if (!req) return { error: '依頼がない' };
    const def = requestDef(reqId);
    const items = itemIds.map((id) => state.items.find((x) => x.id === id));
    if (items.length !== def.count || items.some((x) => !x)) return { error: def.count + '個えらんで' };
    if (!items.every((x) => matchesRequest(def, x))) return { error: '条件に合わない品がある' };
    items.forEach((x) => takeItem(state, x.id, def.who + 'の依頼に納めた'));
    const fine = items.every((x) => qualityIndex(x.quality) >= 2);
    const reward = Math.round((req.reward || rewardOf(def, req.urgent)) * (fine ? 1.2 : 1));
    const before = rankIndexOf(state);
    state.stats.requestsDone = (state.stats.requestsDone || 0) + 1;
    if (rankIndexOf(state) > before) { addLog(state, 'unlock', '工房のランクが' + rankOf(state) + 'に上がった。上のランクの依頼が受けられる'); mark(state, 'rank', '工房のランクが' + rankOf(state) + 'に上がった'); }
    const tax = earn(state, reward, 'request', def.client || partyOf(def.who));
    state.rep.town = clamp(state.rep.town + (def.town || 2) + (fine ? 1 : 0));
    state.requests = state.requests.filter((r) => r.id !== reqId);
    state.stats.delivered += items.length;
    addLog(state, 'trade', def.who + 'に納品。' + reward + '銀貨(納税' + tax + ')' + (fine ? '。「いい品だね」' : ''));
    releaseRequest(state, reqId, def.who + 'に納めた');
    return { reward, tax };
  }

  function lordEligible(item) {
    return Object.prototype.hasOwnProperty.call(D.LORD_ORDER.needs, item.base) && qualityIndex(item.quality) >= qualityIndex(D.LORD_ORDER.minQuality);
  }

  function deliverLord(state, itemIds) {
    const lord = state.lord;
    if (!state.unlocked.lord) return { error: 'まだ物納の依頼はない' };
    if (lord.done || lord.failed) return { error: '物納は終わっている' };
    let count = 0;
    for (const id of itemIds) {
      const item = state.items.find((x) => x.id === id);
      if (!item || !lordEligible(item)) continue;
      if (lord.delivered[item.base] >= D.LORD_ORDER.needs[item.base]) continue;
      takeItem(state, id, '騎士団に納めた(物納)');
      lord.delivered[item.base]++;
      if (qualityIndex(item.quality) >= 2) lord.extra++;
      count++;
    }
    if (count === 0) return { error: '納められる品がない(剣か鎧、普通以上)' };
    state.stats.delivered += count;
    addLog(state, 'trade', '騎士団に' + count + '点を納めた');
    const done = Object.keys(D.LORD_ORDER.needs).every((b) => lord.delivered[b] >= D.LORD_ORDER.needs[b]);
    if (done) {
      lord.done = true;
      flow(state, 'lord', D.LORD_ORDER.reward, 'lord'); // 報奨は売り上げではないので税なし(仮)
      mark(state, 'lord', '領主の物納を果たした');
      state.salaryBonus = D.LORD_ORDER.salaryUp; // 物納を果たすと、その場で給料が上がる
      state.rep.lord = clamp(state.rep.lord + 10 + lord.extra);
      state.rep.outer = clamp(state.rep.outer + 2);
      addLog(state, 'event', '領主: 「期限より早いな。報奨だ」' + D.LORD_ORDER.reward + '銀貨。給料が' + (D.ECONOMY.salary + D.LORD_ORDER.salaryUp) + '銀貨に上がった。良い品' + lord.extra + '点で信頼がさらに上がった');
    }
    if (done) closeLordTiers(state);
    return { count, done };
  }

  // ---- 炉 ----
  function installFurnace(state, id) {
    const item = state.items.find((x) => x.id === id);
    if (!item || item.base !== 'furnace') return '炉を選んで';
    takeItem(state, id, '工房に据えた');
    const old = state.furnace;
    state.furnace = item;
    addLog(state, 'work', item.name + 'を工房に据えた' + (old ? '(前の炉は片付けた)' : ''));
    return null;
  }

  // ---- 掲示板と探索 ----
  // 掲示板に出せる依頼。お題の素材は、ありかが分かると出せる
  function boardJobs(state) {
    const jobs = D.BOARD_JOBS.slice();
    if (state.quest && state.quest.active && !state.quest.done) {
      Object.keys(D.QUEST_MATS).forEach((m) => { if (knows(state, 'where:' + m)) jobs.push(questJob(m)); });
    }
    return jobs;
  }
  function questJob(m) {
    const qm = D.QUEST_MATS[m];
    return { id: 'q:' + m, text: qm.name + 'を採ってきてほしい(外周' + qm.floor + '階)', questMat: m, count: 2, fee: qm.fee };
  }
  // 貼った後でお題が終わっても、貼った依頼は読めるようにする
  function findJob(state, id) {
    if (id.startsWith('q:') && D.QUEST_MATS[id.slice(2)]) return questJob(id.slice(2));
    return D.BOARD_JOBS.find((j) => j.id === id);
  }

  function postBoard(state, jobId, lendItemId) {
    const job = boardJobs(state).find((j) => j.id === jobId);
    if (!job) return '知らない依頼';
    if (!state.unlocked.board) return '掲示板はまだない';
    if (state.board.some((b) => b.status === 'posted')) return '掲示板に出せるのは一度に1件(仮)';
    if (state.money < job.fee) return 'お金が足りない';
    let lent = null;
    if (lendItemId) {
      lent = takeItem(state, lendItemId, '冒険者に持たせた');
      if (!lent) return '持たせる品がない';
    }
    flow(state, 'guild', -job.fee, 'guild');
    state.board.push({ job: jobId, posted: state.turn, due: state.turn + D.BOARD_DEADLINE, status: 'posted', lent });
    addLog(state, 'board', '掲示板に「' + job.text + '」を貼った(' + job.fee + '銀貨)' + (lent ? '。持たせる品: ' + lent.name : ''));
    return null;
  }

  function lentPower(state, item) {
    if (!item) return 0;
    const scene = Math.max(item.traits.reduce((a, t) => a + D.TRAITS[t].value.carry, 0), item.traits.reduce((a, t) => a + D.TRAITS[t].value.fight, 0));
    let p = scene * 2 + qualityIndex(item.quality) * 2;
    if (item.traits.includes('flame') && state.facts.some((f) => f.includes('大猪は焔に弱い'))) p += 6;
    return Math.max(0, p);
  }

  function runExpedition(state, post) {
    const job = findJob(state, post.job);
    const power = 8 + randInt(state, 0, 10) + lentPower(state, post.lent);
    // 素材集めは入り口から、奥の探索とお題の素材は前に着いた階から進む
    const base = job.material ? 1 : state.forest.reached;
    // お題の素材集めは、ギルドの許しが無くても奥まで行き、進みも速い(仮)
    const cap = state.unlocked.deep || job.questMat ? 10 : 5;
    const step = job.questMat ? 5 : 7;
    const maxFloor = Math.max(1, Math.min(cap, base + 1 + Math.floor(power / step)));
    const days = 1 + Math.floor(maxFloor / 3);
    let clearSum = 0;
    let kills = 0;
    let chests = 0;
    for (let f = 1; f <= maxFloor; f++) {
      const rec = state.forest.floors[f] || { runs: 0, clear: 0, chest: 0, kills: 0 };
      const clear = Math.max(20, Math.min(100, 100 - f * 6 + randInt(state, -15, 15) + power));
      const chest = Math.max(0, Math.min(100, clear - randInt(state, 10, 40)));
      const k = randInt(state, 0, 2 + Math.floor(f / 3));
      rec.runs++;
      rec.clear = Math.max(rec.clear, clear);
      rec.chest = Math.max(rec.chest, chest);
      rec.kills += k;
      state.forest.floors[f] = rec;
      clearSum += clear;
      kills += k;
      chests += chest;
    }
    const lastClear = state.forest.floors[maxFloor].clear;
    const avgClear = Math.round(clearSum / maxFloor);
    let collect = Math.max(20, Math.min(100, Math.round(chests / maxFloor) + 20 - (state.thief ? 20 : 0)));
    const lines = [];
    const firstDeep = maxFloor > state.forest.reached;
    state.forest.reached = Math.max(state.forest.reached, maxFloor);
    lines.push('南の森 外周　' + days + '日目、' + maxFloor + '階層　踏破率' + lastClear + '%で帰還。平均踏破率' + avgClear + '%、回収率' + collect + '%');
    lines.push('撃破　' + kills + '体(' + D.FOREST_FLOORS[maxFloor - 1].monsters.join('、') + 'など)');
    // 着いた階で、お題の素材のありかが分かる
    if (state.quest && state.quest.active) {
      Object.keys(D.QUEST_MATS).forEach((m) => {
        if (D.QUEST_MATS[m].floor <= maxFloor && learn(state, 'where:' + m, '森の報告')) lines.push('ひとこと(手がかり)　' + D.QUEST_MATS[m].floor + '階で' + D.QUEST_MATS[m].name + 'を見かけた');
      });
    }
    if (job.questMat) {
      const qm = D.QUEST_MATS[job.questMat];
      const got = maxFloor >= qm.floor ? job.count : 0;
      state.quest.mats[job.questMat] += got;
      lines.push('採取目標　' + (got ? '達成' : '未達(' + qm.floor + '階まで届かなかった)'));
      lines.push('取得アイテム　' + (got ? qm.name + '×' + got : 'なし'));
    } else if (job.material) {
      const reachable = D.FOREST_FLOORS.slice(0, maxFloor).some((f) => f.drop.includes(job.material));
      let got = reachable ? Math.min(job.count, Math.max(1, Math.round(job.count * (0.5 + collect / 100)))) : 0;
      if (state.thief && got > 1 && rand(state) < 0.3) { got--; lines.push('袋の中身が、少し減っていた気がする'); }
      const names = [];
      for (let i = 0; i < got; i++) { const lot = gatherOne(state, job.material); names.push(lot ? lotName(lot) : D.MATERIALS[job.material].name); }
      lines.push('採取目標　' + (got >= job.count ? '達成' : '未達(' + got + '/' + job.count + ')'));
      lines.push('取得アイテム　' + (got ? names.join('、') : 'なし'));
    } else {
      lines.push('取得アイテム　' + pick(state, D.FOUND_JUNK) + '、' + pick(state, D.FOUND_JUNK) + '(依頼の品ではないので冒険者の物)');
      if (firstDeep) state.rep.outer = clamp(state.rep.outer + 2);
      if (maxFloor >= 10 && !state.facts.includes('外周10階まで踏破した')) {
        state.facts.push('外周10階まで踏破した');
        state.rep.outer = clamp(state.rep.outer + 5);
        lines.push('外周10階に到達。古い野営の跡があった。内側への道が見える(試作ではここまで)');
      }
    }
    lines.push('諦めたもの　' + pick(state, D.GIVEN_UP));
    if (post.lent) lines.push('持たせた品　' + post.lent.name + '(役に立ったらしい)');
    if (rand(state) < 0.75) {
      const fresh = D.TIDBITS.filter((t) => !state.seenTidbits.includes(t.text));
      const tb = pick(state, fresh.length ? fresh : D.TIDBITS);
      if (!state.seenTidbits.includes(tb.text)) state.seenTidbits.push(tb.text);
      lines.push('ひとこと(' + tb.kind + ')　' + tb.text);
      if (tb.effect.fact && !state.facts.includes(tb.effect.fact)) state.facts.push(tb.effect.fact);
      if (tb.effect.thief) state.thief = true;
    }
    addLog(state, 'report', lines.join('\n'));
  }

  // ---- ターンを進める ----
  function endTurn(state) {
    if (state.over) return { error: 'もう終わっている' };
    if (state.choice) {
      const c = choiceDef(state.choice);
      resolveChoice(state, c.options.length - 1);
    }
    state.roleEnded = [];
    const order = state.workers.map((w) => w.id);
    order.forEach((wid) => {
      const w = getWorker(state, wid);
      const role = state.plans[wid] || { action: 'rest', until: 'full' };
      let plan = role.resting ? { action: 'rest', reason: '疲れたので' } : role;
      let fail = null;
      // 足りない素材は作る前に店で買う(お金が足りなければ休む)
      const lack = shortage(state, { [wid]: plan });
      if (Object.keys(lack).length) {
        const price = buyCost(lack);
        if (state.money >= price) {
          Object.keys(lack).forEach((m) => buyMaterial(state, m, lack[m]));
          addLog(state, 'trade', w.name + 'の分の素材を買い足した: ' + Object.keys(lack).map((m) => D.MATERIALS[m].name + '×' + lack[m]).join('、') + '(' + price + '銀貨)');
        } else {
          plan = { action: 'rest', reason: '素材を買うお金が足りなくて' };
          fail = '素材を買うお金が足りない';
        }
      }
      const res = doAction(state, w, plan);
      if (res.allKnown && role.action === 'research') { endRole(state, w, (state.quest.route ? '「' + D.QUEST.routes[state.quest.route].name + '」の分が' : '') + '全部分かった'); return; }
      updateRole(state, w, role, fail || res.fail, res.count, res);
    });
    // クロに任せる: 貯まったポイントで依頼を選んで作る
    if (state.settings && state.settings.kuroPicks) kuroPick(state);
    kuroFidget(state);
    // 部屋は少しずつ散らかる
    state.home = Math.max(0, (state.home || 0) - D.HOME.decay);

    // 掲示板
    state.board.filter((b) => b.status === 'posted').forEach((b) => {
      const jobDef = findJob(state, b.job);
      if (rand(state) < (jobDef && jobDef.questMat ? D.QUEST_ACCEPT_CHANCE : D.BOARD_ACCEPT_CHANCE)) {
        b.status = 'done';
        runExpedition(state, b);
      } else if (state.turn >= b.due) {
        b.status = 'expired';
        const job = findJob(state, b.job);
        flow(state, 'guild', job.fee, 'guild');
        if (b.lent) state.items.push(b.lent);
        addLog(state, 'board', '「' + job.text + '」は誰も受けなかった。依頼料は戻った');
      }
    });

    // お金の出入り
    const salary = salaryOf(state);
    flow(state, 'salary', salary, 'lord');
    flow(state, 'snack', -D.ECONOMY.snackCost, 'shops');
    addLog(state, 'money', '給料' + salary + '銀貨、クロのお菓子代' + D.ECONOMY.snackCost + '銀貨');

    // 町の自動は期日の判定より先に。期日のターンに作り終えた物も納められる
    autoTown(state);

    // 期限切れ
    state.requests = state.requests.filter((r) => {
      if (state.turn >= r.due) {
        state.rep.town = clamp(state.rep.town - (r.urgent ? 3 : 2));
        addLog(state, 'event', requestDef(r.id).who + 'の依頼は期限が過ぎた。町の声-' + (r.urgent ? 3 : 2));
        return false;
      }
      return true;
    });
    // 期限が過ぎた依頼の仕事を終える。後回しのまま期限が近い依頼は知らせる
    state.workers.forEach((w) => {
      ['held', 'plans'].forEach((k) => {
        const p = state[k][w.id];
        if (p && p.forRequest && !state.requests.some((r) => r.id === p.forRequest)) releaseRequest(state, p.forRequest, '期限が過ぎた');
      });
      const h = state.held[w.id];
      const req = h && h.forRequest && state.requests.find((r) => r.id === h.forRequest);
      if (req && req.due - state.turn === 1) addLog(state, 'role', w.name + ': 後回しにしている' + requestDef(req.id).who + 'の依頼は、期限があと1ターン');
    });

    // お題の情報: ギルドに頼んだ分と、自然に分かる分
    guildStudyTurn(state);
    naturalStudy(state);

    // お題の期日(27週目の開始まで)
    if (state.quest.active && !state.quest.done && !state.quest.failed && state.turn >= D.QUEST.deadline) {
      state.quest.failed = true;
      state.rep.lord = clamp(state.rep.lord - 10);
      addLog(state, 'event', '領主: 「北へ出す者たちは、道具なしで発った」お題は果たせなかった。領主の信頼-10');
      mark(state, 'quest', 'お題を果たせなかった');
    }

    // 相場は少しずつ戻る
    Object.keys(state.demand).forEach((b) => { state.demand[b] = Math.min(1, state.demand[b] + D.ECONOMY.demandRecover); });

    if (state.turn >= D.TOTAL_TURNS) {
      if (state.unlocked.lord && !state.lord.done) {
        state.lord.failed = true;
        state.rep.lord = clamp(state.rep.lord - 15);
        addLog(state, 'event', '領主: 「物納が揃っていない。次はないぞ」');
        mark(state, 'lord', '物納が揃わなかった');
      }
      recordWeek(state);
      state.over = true;
      addLog(state, 'event', '夏が終わった。試作はここまで');
      return { over: true };
    }

    if (state.planOpen && state.planTouched === state.turn) { state.planOpen = false; state.planWhy = null; }
    closeLordTiers(state);
    checkUnlocks(state);
    recordWeek(state);
    state.turn++;
    warnPool(state);
    state.soldThisTurn = 0;
    const se = seasonOf(state.turn);
    if (se.index === 1) { openPlan(state, se.name + 'になった'); addLog(state, 'event', se.name + 'になった。鍛冶の計画を見直せる'); }
    checkUnlocks(state);
    checkJoins(state);
    openChoice(state);
    openCard(state);
    refreshOffers(state);
    skillCheck(state);
    return { over: false };
  }

  function doAction(state, w, plan) {
    const res = { count: 1, fail: null };
    // 1週あたり(前の半月の半分)
    const mood = { chores: -3, smith: w.id === 'kuro' ? -8 : -5, craft: w.id === 'kuro' ? -8 : -5, mass: -10, random: -5, gather: -5, research: -5, recipe: -8, copy: -10, rest: 18 };
    if (plan.action === 'rest') {
      // へとへとの時の休みは、いつも自宅(作者「体力なくなったら強制的に休む」)
      let place = !plan.reason && plan.place && plan.place !== 'home' ? plan.place : 'home';
      const v = D.VACATIONS[place];
      if (place !== 'home' && !placeOpen(state, place)) { addLog(state, 'work', w.name + ': ' + v.name + 'は今の季節は行けない。自宅で休んだ'); place = 'home'; }
      else if (place !== 'home' && state.money < v.cost) { addLog(state, 'work', w.name + ': ' + v.name + 'のお金が足りない。自宅で休んだ'); place = 'home'; }
      if (place === 'home') addLog(state, 'work', w.name + ': ' + (plan.reason ? plan.reason + '、' : '') + '休んだ' + (w.id === 'kuro' ? '。……お菓子、うまい' : ''));
      else {
        flow(state, 'rest', -v.cost, v.trip ? 'travel' : 'shops');
        w.mood = Math.max(0, Math.min(100, w.mood + v.moodPlus));
        const flavor = { sea: '。……しょっぱい', spa: '。……ぽかぽか', forest: '。……どんぐり拾った', town: '。……屋台のにおい' }[place] || '';
        addLog(state, 'work', w.name + ': ' + v.name + (v.trip ? '(工房は閉めた)' : '') + (v.cost ? '(' + v.cost + '銀貨)' : '') + (w.id === 'kuro' ? flavor : ''));
        const card = findCard(state, w, place);
        if (card && !state.pendingCard) state.pendingCard = card.id;
      }
    } else if (plan.action === 'gather') {
      // 腕が上がると多く拾える(12/29: 採取を「利益のために行く」選び方にする。勝手に買うより安い)
      // 1週あたり。前の半月の量の半分(端数は確率で1つ。一月で見ると前と同じ)
      // 採取の腕で量が変わる(作者「採取の量と質が変わる」)
      const glv = gatherLv(w);
      const half = (randInt(state, 1, 2) + glv + (seasonOf(state.turn).name === '夏' ? 1 : 0)) / 2;
      const n = Math.floor(half) + (rand(state) < half - Math.floor(half) ? 1 : 0);
      const names = [];
      for (let i = 0; i < n; i++) {
        const m = pick(state, ['wood', 'straw', 'stone']);
        const lot = gatherOne(state, m, glv);
        names.push(lot ? lotName(lot) : D.MATERIALS[m].name);
      }
      w.gatherExp = (w.gatherExp || 0) + n;
      const up = gatherLv(w) > glv;
      addLog(state, 'work', w.name + ': 町はずれで採取。' + names.join('、') + (up ? '。採取の腕が' + gatherLv(w) + 'に上がった' : ''));
    } else if (plan.action === 'random') {
      res.count = Math.max(0, randomCraft(state, w));
    } else if (plan.action === 'research') {
      const found = researchTurn(state, w);
      if (found === null) { addLog(state, 'work', w.name + ': 調べたが、もう新しいことは無かった'); res.fail = '調べることが無くなった'; }
      else res.count = found;
      if (studyProgress(state).done) res.allKnown = true; // 全部分かったら休む(作者)
    } else if (plan.action === 'recipe') {
      if (!craftRecipe(state, w, plan.recipe)) res.fail = 'レシピの品が作れない';
      else res.done = true;
    } else if (plan.action === 'copy') {
      // 2週で1つ(前の半月で1つと同じ)
      w.copyStep = (w.copyStep || 0) + 1;
      if (w.copyStep < 2) addLog(state, 'work', 'クロ: ……複製の途中(1/2)');
      else { w.copyStep = 0; if (!copyLot(state, w, plan.lotId)) res.fail = '複製ができない'; }
    } else if (plan.action === 'smith') {
      res.count = smithTurn(state, w);
    } else if (plan.action === 'chores') {
      // 家事(作者「高いと部屋が綺麗になって、美味しいもの食べれて体力消費が減る」)
      state.home = Math.min(100, (state.home || 0) + D.HOME.chores);
      addLog(state, 'work', w.name + ': 家事をした。部屋がきれいになった(' + state.home + ')' + (w.id === 'kuro' ? '。……お茶、うまく入れられた' : ''));
    } else {
      const n = plan.action === 'mass' ? D.ECONOMY.massCount : 1;
      const mats = planMats(plan);
      const baseScore = qualityScore(state, w);
      const made = [];
      for (let i = 0; i < n; i++) {
        const extra = [];
        mats.filter(Boolean).forEach((m) => { (takeMaterial(state, m, plan.base) || []).forEach((t) => extra.push(t)); });
        const score = n > 1 ? baseScore + randInt(state, -5, 5) : baseScore;
        const item = makeItem(state, plan.base, mats, aimChosen(state, plan), score, extra);
        applyAim(state, item, plan);
        if (plan.action === 'mass' && i > 0) {
          // 最初の量産では必ず1回しれっと改善する
          const first = !state.firstImproveDone && i === 1;
          if (first || rand(state) < D.ECONOMY.improveChance) { if (improve(state, item, mats)) state.firstImproveDone = true; }
        }
        if (plan.forRequest) item.forRequest = plan.forRequest; // 依頼の取り置き
        finishItem(state, w, item, made);
      }
      logMade(state, w, made, '');
      res.count = made.length;
    }
    let dm = mood[plan.action] || 0;
    // 部屋がきれいだと、体力の減りが少なく、休むとよく戻る
    if ((state.home || 0) >= D.HOME.clean) dm = dm < 0 ? Math.round(dm * D.HOME.workSave) : dm + D.HOME.restPlus;
    w.mood = Math.max(0, Math.min(100, w.mood + dm));
    if (res.done) res.fail = null;
    return res;
  }

  // 役割の続き方。止める条件(until): cycle=疲れたら休んで続ける、tired=体力20で終わる、count3/count5=作った数、full=休んで体力が満ちるまで
  const ROLE_UNTIL = {
    cycle: '疲れたら休んで続ける',
    tired: '体力が20になるまで',
    count1: '1つ作るまで',
    count3: '3つ作るまで',
    count5: '5つ作るまで',
    full: '体力が満ちるまで',
  };
  function endRole(state, w, text) {
    const held = state.held && state.held[w.id];
    if (held) {
      state.held[w.id] = null;
      held.resting = false;
      state.plans[w.id] = held;
      addLog(state, 'role', w.name + ': ' + text + '。途中だった「' + planLabel(held) + '」に、続きから戻る');
      return;
    }
    const next = state.nextPlans && state.nextPlans[w.id];
    if (next) {
      state.nextPlans[w.id] = null;
      const err = setPlan(state, w.id, next);
      if (!err) { addLog(state, 'role', w.name + ': ' + text + '。予約していた「' + planLabel(next) + '」に入る'); return; }
      addLog(state, 'role', w.name + ': 予約していた「' + planLabel(next) + '」には入れなかった(' + err + ')');
    }
    // 次の役割が無い時は休んで待つ。fallback の休みは、体力が満ちても終わったことにしない(毎ターン止まらないように)
    state.plans[w.id] = { action: 'rest', until: 'full', progress: 0, fallback: true };
    state.roleEnded.push({ worker: w.id, text });
    addLog(state, 'role', w.name + 'の役割が終わった: ' + text);
  }
  function updateRole(state, w, role, fail, count, res) {
    if (role.action === 'recipe' && !fail) { endRole(state, w, D.RECIPES[role.recipe].name + 'ができた'); return; }
    if (fail) { endRole(state, w, fail); return; }
    const hasNext = !!(state.nextPlans && state.nextPlans[w.id]);
    if (role.resting) {
      if (w.mood >= 80 && hasNext) endRole(state, w, '休んで元気が戻った');
      else if (w.mood >= 80) { role.resting = false; addLog(state, 'role', w.name + ': 休んで元気が戻った。役割に戻る'); }
      return;
    }
    role.progress = (role.progress || 0) + (count || 0);
    if (role.action === 'rest') {
      // 旅行は1回(1週)で帰る(作者「旅行は一回で止まるべきだと考えてるよー」12/31)
      const v = role.place && D.VACATIONS[role.place];
      if (v && v.trip) { endRole(state, w, '旅行から帰った'); return; }
      if (w.mood >= 100 && !role.fallback) endRole(state, w, '体力が満ちた');
      return;
    }
    if (role.until === 'tired' && w.mood <= 20) endRole(state, w, '体力が20になった');
    else if (/^count\d+$/.test(role.until || '') && role.progress >= Number(role.until.slice(5))) endRole(state, w, role.until.slice(5) + (role.action === 'research' ? 'つ分かった' : 'つ作った'));
    else if (role.until === 'cycle' && hasNext) endRole(state, w, '今の仕事を片づけた');
    else if (role.until === 'cycle' && w.mood <= 20) { role.resting = true; addLog(state, 'role', w.name + ': 疲れたので、しばらく休む'); }
  }

  // 狙いは確率が上がるだけ(必ずではない、仮の値)
  function aimChosen(state, plan) {
    const aim = plan.aim || 'auto';
    if (plan.wants && aim === 'auto') return plan.wants.slice();
    if (plan.want && aim === 'auto') return [plan.want]; // 依頼から任せた時は、欲しい特性を先に引き継ぐ
    if (aim === 'auto' || aim === 'cheap') return [];
    return rand(state) < D.ECONOMY.aimChance ? [aim] : [];
  }
  function applyAim(state, item, plan) {
    const aim = plan.aim || 'auto';
    let changed = false;
    if (aim === 'cheap' && !item.traits.includes('cheap')) { item.traits.push('cheap'); changed = true; }
    // 素材に無い特性(焔など)は、狙うと時々付く
    if (aim !== 'auto' && aim !== 'cheap' && !traitCandidates(item.mats).includes(aim) && !item.traits.includes(aim) && rand(state) < D.ECONOMY.aimExtraChance) {
      item.traits.push(aim); item.notes.push('狙いどおり「' + D.TRAITS[aim].name + '」が付いた'); changed = true;
    }
    if (changed) item.name = itemName(item);
  }

  function finishItem(state, w, item, made) {
    state.items.push(item);
    made.push(item);
    noteMade(state, item);
    w.exp++;
    state.stats.made++;
    if (state.stats.names.length < 200) state.stats.names.push(item.name);
  }

  function logMade(state, w, made, lead) {
    const head = w.id === 'kuro' ? 'クロ: ……' + (lead || 'できた。') : '工房主: ';
    addLog(state, 'work', head + made.map((x) => x.name + '(' + D.QUALITIES[qualityIndex(x.quality)].name + ')' + (x.notes.length ? ' ※' + x.notes.join('、') : '')).join(' / '));
  }

  // クロの素材の複製: 個性ごと同じ素材をもう1つ作る(作者「クロは素材の複製が出来る(同じ個性持たせられる)」)
  function copyLot(state, w, lotId) {
    const lot = state.lots.find((l) => l.id === lotId);
    if (!lot) { addLog(state, 'work', 'クロ: ……元の素材が無い'); return false; }
    if (state.money < D.COPY_COST) { addLog(state, 'work', 'クロ: ……お菓子が買えない。複製できない'); return false; }
    flow(state, 'copy', -D.COPY_COST, 'shops');
    addLot(state, lot.mat, lot.extra, lot.lv);
    const scene = Math.floor(rand(state) * D.COPY_SCENES.length);
    addLog(state, 'copy', D.COPY_SCENES[scene].replace('{x}', lotName(lot)) + '(お菓子代' + D.COPY_COST + '銀貨)');
    state.log[state.log.length - 1].scene = scene; // 画面の仮の動きを場面に合わせる
    return true;
  }

  // レシピで作る(お題の品)
  function craftRecipe(state, w, id) {
    const r = D.RECIPES[id];
    const lack = recipeMissing(state, id);
    if (state.quest.made[id]) { addLog(state, 'work', w.name + ': ' + r.name + 'はもうできている。休んだ'); return false; }
    if (lack.length) { addLog(state, 'work', w.name + ': ' + r.name + 'は作れなかった(' + lack.join('、') + ')'); return false; }
    Object.keys(r.mats).forEach((m) => {
      if (D.QUEST_MATS[m]) state.quest.mats[m] -= r.mats[m];
      else for (let i = 0; i < r.mats[m]; i++) takeMaterial(state, m, null);
    });
    state.quest.made[id] = true;
    w.exp++;
    addLog(state, 'work', (w.id === 'kuro' ? 'クロ: ……' : w.name + ': ') + r.name + 'ができた。レシピ帳に印を付けた');
    return true;
  }

  // でたらめ製作: 工房にある素材で、クロが勝手に何か作る
  function randomCraft(state, w) {
    const made = [];
    for (let i = 0; i < D.ECONOMY.randomCount; i++) {
      const bases = Object.keys(D.BASES).filter((b) => D.BASES[b].slots[0].some((m) => (state.materials[m] || 0) > 0));
      if (!bases.length) break;
      const baseId = pick(state, bases);
      const slots = D.BASES[baseId].slots;
      const m1 = pick(state, slots[0].filter((m) => (state.materials[m] || 0) > 0));
      const extra = (takeMaterial(state, m1, null) || []).slice();
      const opts2 = (slots[1] || [null]).filter((m) => m === null || (state.materials[m] || 0) > 0);
      const m2 = pick(state, opts2);
      if (m2) (takeMaterial(state, m2, null) || []).forEach((t) => extra.push(t));
      const mats = [m1, m2];
      // 選ぶ順もでたらめ。たまに冴える(仮)
      const order = traitCandidates(mats, extra).sort(() => rand(state) - 0.5);
      const score = qualityScore(state, w) + (rand(state) < 0.15 ? 20 : 0);
      const item = makeItem(state, baseId, mats, order, score, extra);
      item.random = true; // でたらめ製作の品は安くしか売れない(決定)
      item.notes.push('でたらめ品');
      finishItem(state, w, item, made);
    }
    if (!made.length) {
      // 素材が無ければ、町はずれで集めてくる(役割は続く)
      const names = [];
      for (let i = 0; i < 2; i++) { const m = pick(state, ['wood', 'straw', 'stone']); const lot = gatherOne(state, m); names.push(lot ? lotName(lot) : D.MATERIALS[m].name); }
      addLog(state, 'work', 'クロ: ……素材がない。町はずれで拾ってきた。' + names.join('、'));
      return -1;
    }
    logMade(state, w, made, 'あるもので作った。');
    return made.length;
  }

  // クロのしれっと改善: 困った特性を1つ外すか、良い特性を1つ足す
  function improve(state, item, mats) {
    const bad = item.traits.find((t) => D.TRAITS[t].kind === 'bad');
    if (bad) {
      item.traits = item.traits.filter((t) => t !== bad);
      item.notes.push('「' + D.TRAITS[bad].name + '」を外しといた');
    } else {
      let add = traitCandidates(mats).find((t) => !item.traits.includes(t) && traitScore(item.base, t) > 0);
      if (!add) add = ['sturdy', 'light', 'warm', 'fireproof'].find((t) => !item.traits.includes(t) && traitScore(item.base, t) > 0);
      if (!add) return false;
      item.traits.push(add);
      item.notes.push('「' + D.TRAITS[add].name + '」を足しといた');
    }
    item.name = itemName(item);
    state.stats.improved++;
    return true;
  }

  const api = {
    newGame, seasonOf, skillOf, getWorker, traitCandidates, traitScore, qualityOf, qualityIndex,
    inheritTraits, aimOptions, planMats, buyCost, makeItem, itemName, itemValue, sellPrice, planCost, checkPlan, shortage, setPlan,
    buyMaterial, sellItem, requestDef, matchesRequest, deliverRequest, lordEligible, deliverLord,
    installFurnace, postBoard, endTurn, rand, furnaceBonus, furnaceBonusOf,
    migrate, questPieces, knows, setRoute, hearRumor, recipeMissing, routeReady, deliverQuest, boardJobs, furnaceQuality,
    lotName, lotScore, lotKey, lotTags, toggleFavorite, isFavorite, recommendLots, previewMaterials, preferWorkshop, studyInfo, studyProgress, pieceName, pieceLevel, setNotForSale, sellSurplus, autoUsable, reservedFor,
    takeMaterial, addLot, autoTown, setSetting, setKuroKeep, keepOf, poolSoon, closeLordTiers, ROLE_UNTIL, setNext, planLabel,
    nameTraits, hiddenTraits, salaryOf, buyShopFurnace,
    recordWeek, historyCsv, report, FLOWS, openPlan, partyOf, partyName, askGuildStudy, naturalStudy,
    checkUnlocks, checkJoins, nameTraits, traitRarity, traitLvOf, isUnlocked, choiceDef, cardDef, placeOpen, gatherLv, gatherOne, canChoose, resolveChoice,
    tierDef, tierIndex, minTierFor, planCap, smithPoints, smithCap, autoBuyCost, tierOpen, planEditable, nextPlanTurn, planUsed, planSeq, smithProgress, planDraft, applyNextNow, setSmithOrder, setSmithPlan, setJoint, bothSmithing, poolValue, poolCount, pointsAvail, usableTiers, takePoints, makeOrderCheck, makeItems, makeForRequest, makeRecipe, requestOrder, lordWorkOpen, lordBase, rankOf, rankIndexOf, offerLocked, rewardOf, refreshOffers, acceptRequest, kuroPick, addTownRequest,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KoboGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
