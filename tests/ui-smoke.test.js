// 画面の素朴な確かめ: ブラウザが無くても、ui.js が描けて、ボタン操作で最後まで進むか。
// 見た目は確かめていない(ブラウザでの確認は別)。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function boot(preset) {
  const handlers = {};
  const timers = [];
  const app = { innerHTML: '', addEventListener: (t, f) => { handlers[t] = f; }, querySelector: () => null };
  const store = Object.assign({}, preset || {});
  const window = {
    localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    scrollTo: () => {},
    setInterval: (f) => { timers.push(f); return timers.length; },
    clearInterval: (id) => { timers[id - 1] = null; },
  };
  window.window = window;
  window.document = { getElementById: () => app, querySelector: () => null };
  const ctx = vm.createContext(window);
  ['tables.js', 'events.js', 'data.js', 'game.js', 'stage.js', 'ui.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f }));
  // チェックの欄は value に true/false を渡すと checked になる
  const el = (data, tag = 'BUTTON', value) => ({ tagName: tag, dataset: data, value, checked: value === true, closest() { return this; } });
  return {
    app, store, ctx, timers,
    click: (data) => handlers.click({ target: el(data) }),
    clickInput: (data) => handlers.click({ target: el(data, 'INPUT') }),
    change: (data, value) => handlers.change({ target: el(data, 'SELECT', value) }),
    toggle: (key, open) => handlers.toggle({ target: { dataset: { key }, open } }),
  };
}

test('画面が描けて、28ターン目まで進んで終わりの画面が出る', () => {
  const u = boot();
  assert.match(u.app.innerHTML, /冬が来るまでの工房/);
  assert.match(u.app.innerHTML, /自動で進める/);
  u.change({ act: 'action', w: 'kuro' }, 'random');
  assert.match(u.app.innerHTML, /お楽しみ/);
  u.change({ act: 'action', w: 'master' }, 'craft');
  assert.doesNotMatch(u.app.innerHTML, /<option value="cloak"/, '外套は最初は作れない');
  ['store', 'recipes', 'town', 'guild', 'manor', 'workshop'].forEach((t) => { u.click({ act: 'tab', tab: t }); assert.match(u.app.innerHTML, /class="tab on"/); });
  u.click({ act: 'tab', tab: 'town' });
  u.click({ act: 'buy', m: 'iron', n: '5' });
  for (let i = 0; i < 28; i++) {
    u.click({ act: 'end' });
    if (i === 1) assert.match(u.app.innerHTML, /行商人/);
    if (/data-act="choose"/.test(u.app.innerHTML)) u.click({ act: 'choose', i: '0' });
    if (i === 4) { u.click({ act: 'tab', tab: 'guild' }); u.click({ act: 'post', j: 'wood' }); u.click({ act: 'rumor' }); }
    if (i === 6) {
      u.click({ act: 'tab', tab: 'recipes' });
      assert.match(u.app.innerHTML, /北の大地へ行く道具/);
      assert.match(u.app.innerHTML, /分からない/);
      u.click({ act: 'route', r: 'force' });
      assert.match(u.app.innerHTML, /この行き方で調べている/);
      u.click({ act: 'lib', s: 'designs' });
      assert.match(u.app.innerHTML, /設計書/);
      u.click({ act: 'lib', s: 'notes' });
      assert.match(u.app.innerHTML, /集めた情報/);
      u.click({ act: 'lib', s: 'recipes' });
      u.click({ act: 'tab', tab: 'workshop' });
      u.change({ act: 'action', w: 'master' }, 'research');
      assert.match(u.app.innerHTML, /ちからわざ」の分を先に/);
    }
  }
  assert.match(u.app.innerHTML, /新しく:|夏が終わった/);
  assert.match(u.app.innerHTML, /夏が終わった/);
  const saved = JSON.parse(u.store['kobo-game-proto-v5']);
  assert.strictEqual(saved.over, true);
  assert.ok(saved.stats.made > 0);
  // 歩み: 週ごとの線と節目、収支の帳面
  assert.strictEqual(saved.history.length, 28);
  assert.match(u.app.innerHTML, /「歩み」のタブ/);
  u.click({ act: 'tab', tab: 'history' });
  assert.match(u.app.innerHTML, /工房の歩み/);
  assert.strictEqual((u.app.innerHTML.match(/<figure class="chart">/g) || []).length, 3);
  assert.match(u.app.innerHTML, /class="step"/);
  assert.match(u.app.innerHTML, /収支の帳面/);
  assert.match(u.app.innerHTML, /data-act="history-csv"/);
});

test('歩みのタブは、記録が無いうちはそう言う', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'history' });
  assert.match(u.app.innerHTML, /まだ記録が無い/);
});

test('描き直しても、開いた畳みは開いたまま', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'town' });
  u.toggle('store', true);
  u.click({ act: 'buy', m: 'iron', n: '1' });
  assert.match(u.app.innerHTML, /data-key="store" open/);
  u.toggle('store', false);
  u.click({ act: 'buy', m: 'iron', n: '1' });
  assert.doesNotMatch(u.app.innerHTML, /data-key="store" open/);
});

test('自動で進める: 押せばターンが進み、選ぶ場面で止まる', () => {
  const u = boot();
  u.click({ act: 'play' });
  assert.match(u.app.innerHTML, /止める/);
  for (let i = 0; i < 5 && u.timers.some(Boolean); i++) u.timers.filter(Boolean).forEach((f) => f());
  assert.match(u.app.innerHTML, /止まった: /);
  assert.match(u.app.innerHTML, /行商人/, '2ターン目の選ぶ場面で止まる');
  assert.ok(!u.timers.some(Boolean), 'タイマーは止まっている');
});

test('はじめからは2回押しで消える', () => {
  const u = boot();
  u.click({ act: 'end' });
  u.click({ act: 'tab', tab: 'manor' });
  u.click({ act: 'reset' });
  assert.match(u.app.innerHTML, /もう一度/);
  assert.strictEqual(JSON.parse(u.store['kobo-game-proto-v5']).turn, 2);
  u.click({ act: 'reset' });
  assert.strictEqual(JSON.parse(u.store['kobo-game-proto-v5']).turn, 1);
});

test('止めるボタンと次の仕事の予約: 止めて予約すると、名前の横に「次:」が出る', () => {
  const u = boot();
  assert.match(u.app.innerHTML, /data-act="pause" disabled/, '動いていない時の止めるは押せない');
  u.click({ act: 'play' });
  assert.match(u.app.innerHTML, /data-act="play" disabled/);
  u.click({ act: 'pause' });
  assert.match(u.app.innerHTML, /止めた。/);
  assert.ok(!u.timers.some(Boolean), 'タイマーは止まっている');
  u.change({ act: 'next-action', w: 'master' }, 'craft');
  u.change({ act: 'next-base', w: 'master' }, 'pot');
  assert.match(u.app.innerHTML, /次: 鍋を作る/);
  assert.match(u.app.innerHTML, /今の仕事を片づけたら「鍋を作る」に入る/);
  u.change({ act: 'next-action', w: 'master' }, '');
  assert.doesNotMatch(u.app.innerHTML, /次: 鍋を作る/);
});

test('資料室のタブは、最初の設計書が手に入るまで出ない', () => {
  const u = boot();
  assert.doesNotMatch(u.app.innerHTML, /data-tab="recipes"/);
  u.click({ act: 'tab', tab: 'recipes' });
  assert.match(u.app.innerHTML, /<h2>工房<\/h2>/, '押しても工房のまま');
  for (let i = 0; i < 5; i++) { u.click({ act: 'choose', i: '1' }); u.click({ act: 'end' }); }
  assert.match(u.app.innerHTML, /data-tab="recipes"/);
  assert.match(u.app.innerHTML, /資料室を作った/);
});

test('工房の様子: 仮の姿と、していることと、動く数字が出る', () => {
  const u = boot();
  assert.match(u.app.innerHTML, /class="stage"/);
  assert.match(u.app.innerHTML, /鍛冶ポイントを貯めている/, '最初は2人とも鍛冶');
  assert.match(u.app.innerHTML, /class="actor hammer"/, '鍛冶はとんかん');
  u.click({ act: 'play' });
  assert.match(u.app.innerHTML, /class="fill" style="animation-duration:1000ms"/, '自動の間は1ターンかけて進みが満ちる');
  u.click({ act: 'pause' });
  u.click({ act: 'end' });
  assert.match(u.app.innerHTML, /data-count-from="\d+" data-count-to="\d+"/);
  assert.match(u.app.innerHTML, /class="delta (up|down)"/, '銀貨や倉庫が変わると増減が出る');
});

test('工房の様子: 複製の場面に合わせて、分裂・とんかん・きらっと動く', () => {
  const u = boot();
  const S = u.ctx.KoboStage;
  assert.strictEqual(S.motionOf({ action: 'copy' }, 0), 'split');
  assert.strictEqual(S.motionOf({ action: 'copy' }, 1), 'hammer');
  assert.strictEqual(S.motionOf({ action: 'copy' }, 3), 'sparkle');
  assert.strictEqual(S.motionOf({ action: 'craft', resting: true }), 'sleep');
  assert.strictEqual(S.motionOf({ action: 'rest' }, null, 'kuro'), 'snacking', '休む時のクロはお菓子');
  assert.strictEqual(S.motionOf({ action: 'rest' }, null, 'master'), 'sleep');
  const kuro = S.figure('kuro');
  ['class="wing left"', 'class="eye"', 'class="snack"', 'class="arm"', '#2e8b85', '#8b3a2a'].forEach((k) => assert.ok(kuro.includes(k), 'クロの絵に ' + k));
  const html = S.stageHtml({ workers: [{ id: 'kuro', name: 'クロ', mood: 50 }], plans: { kuro: { action: 'copy' } } }, u.ctx.KoboData, { auto: false, ms: 1000, copyScene: 0 });
  assert.match(html, /class="clone"/, '分裂の時はクロが2人');
  assert.match(html, /ポン/);
});

function savedOf(u) { return JSON.parse(u.store['kobo-game-proto-v5']); }

test('工房のタブを開いたまま進めても、役割の進みは毎ターン0に戻らない', () => {
  const u = boot();
  u.change({ act: 'until', w: 'master' }, 'count3');
  for (let i = 0; i < 3 && savedOf(u).turn < 4; i++) u.click({ act: 'end' });
  assert.notStrictEqual(savedOf(u).plans.master.until, 'count3', '3つ作ったら役割が終わる');
});

test('調べものの止める条件は「分かるまで」。作る数は出ない', () => {
  const u = boot();
  for (let i = 0; i < 2; i++) u.click({ act: 'end' });
  u.change({ act: 'action', w: 'master' }, 'research');
  const sel = u.app.innerHTML.match(/data-act="until" data-w="master">(.*?)<\/select>/)[1];
  assert.match(sel, /1つ分かるまで/);
  assert.doesNotMatch(sel, /作るまで/, '調べものに作る数は出ない');
  assert.match(u.app.innerHTML, /サイコロ/);
  u.click({ act: 'end' });
  assert.match(u.app.innerHTML, /調べている: /);
  assert.match(u.app.innerHTML, /<b>\d+%<\/b> 分かった\(\d\/\d\)/, '何割分かったかが出る');
  assert.match(u.app.innerHTML, /全部分かるまで\(分かったら休む\)/);
});

test('倉庫に「最近出ていった品」が出る', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'store' });
  assert.match(u.app.innerHTML, /最近出ていった品/);
  u.click({ act: 'end' });
  for (let i = 0; i < 3; i++) u.click({ act: 'mk-count', d: '1' });
  u.click({ act: 'make' }); // 低の鍋4つ
  for (let i = 0; i < 3; i++) { u.click({ act: 'end' }); if (/data-act="choose"/.test(u.app.innerHTML)) u.click({ act: 'choose', i: '0' }); }
  assert.match(u.app.innerHTML, / → /, '行き先が出る');
});

test('倉庫の品物の右に非売品のチェック。付けると売る欄から消える', () => {
  const u = boot();
  u.click({ act: 'end' });
  u.click({ act: 'make' });
  u.click({ act: 'tab', tab: 'store' });
  const m = u.app.innerHTML.match(/data-act="nfs" data-ids="([\d,]+)"/);
  assert.ok(m, '非売品のチェックがある');
  u.change({ act: 'nfs', ids: m[1] }, true);
  const ids = m[1].split(',').map(Number);
  assert.ok(savedOf(u).items.filter((x) => ids.includes(x.id)).every((x) => x.notForSale));
  u.click({ act: 'tab', tab: 'town' });
  ids.forEach((id) => assert.doesNotMatch(u.app.innerHTML, new RegExp('data-act="sell" data-id="' + id + '"'), '売るボタンが出ない'));
});

test('倉庫に素材の数が出る', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'store' });
  assert.match(u.app.innerHTML, /<h2>素材\(\d+\)<\/h2>/);
  assert.match(u.app.innerHTML, /鉄 <b>2<\/b>/);
});

test('チェックの欄を押しても、click で描き直さない(change で扱う)', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'store' });
  const before = u.app.innerHTML;
  u.clickInput({ act: 'nfs', ids: '1' }); // 本物では click が先に来る。ここで描き直すとチェックが戻る
  assert.strictEqual(u.app.innerHTML, before);
});

test('自動で進めている間は、止める・速さ・タブのほかは効かない', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'town' });
  u.click({ act: 'buy', m: 'iron', n: '1' }); // 保存を作る
  u.click({ act: 'play' });
  assert.match(u.app.innerHTML, /見るだけ/);
  u.click({ act: 'tab', tab: 'town' });
  assert.match(u.app.innerHTML, /class="tab on"[^>]*data-tab="town"/);
  const before = savedOf(u).materials.iron;
  u.click({ act: 'buy', m: 'iron', n: '1' });
  u.change({ act: 'action', w: 'master' }, 'rest');
  assert.strictEqual(savedOf(u).materials.iron, before, '買えない');
  assert.notStrictEqual(savedOf(u).plans.master.action, 'rest', '役割も変わらない');
  u.click({ act: 'pause' });
  u.click({ act: 'buy', m: 'iron', n: '1' });
  assert.strictEqual(savedOf(u).materials.iron, before + 1, '止めれば買える');
});

test('町の掲示板: 受ける依頼を選ぶ。鍵付きの依頼は受けられず、クロに任せるにもできる', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'town' });
  assert.match(u.app.innerHTML, /<h2>掲示板<\/h2>/);
  assert.match(u.app.innerHTML, /data-k="kuroPicks"/);
  assert.match(u.app.innerHTML, /ランクから/, '上のランクの依頼が鍵付きで見える');
  const id = u.app.innerHTML.match(/data-act="accept" data-r="([^"]+)"/)[1];
  u.click({ act: 'accept', r: id });
  assert.match(u.app.innerHTML, /受けた依頼\(1\/3\)/);
  assert.strictEqual(savedOf(u).requests[0].id, id);
  u.click({ act: 'end' });
  u.click({ act: 'tab', tab: 'town' });
  const btn = u.app.innerHTML.match(/<button data-act="make-req" data-r="([^"]+)"( disabled)?>/);
  if (btn && !btn[2]) { u.click({ act: 'make-req', r: btn[1] }); assert.ok(savedOf(u).stats.made > 0, '倉のポイントで作った'); }
  u.change({ act: 'setting', k: 'kuroPicks' }, true);
  assert.strictEqual(savedOf(u).settings.kuroPicks, true);
});

test('鍛冶のタブ: 計画と、倉のポイントでまとめて作る(素材も選べる)', () => {
  const u = boot();
  assert.doesNotMatch(u.app.innerHTML, /今季の鍛冶の計画/, '工房のタブには出さない');
  u.click({ act: 'tab', tab: 'smith' });
  assert.match(u.app.innerHTML, /今季の鍛冶の計画/);
  assert.match(u.app.innerHTML, /倉の鍛冶ポイント 10\/60/, '始めから10');
  assert.match(u.app.innerHTML, /鍋\(難しさ 低\)/);
  assert.match(u.app.innerHTML, /剣\(難しさ 普\)/);
  u.click({ act: 'plan-count', w: 'master', t: 'normal', d: '-1' });
  assert.deepStrictEqual(savedOf(u).smithPlan.master, { low: 3, normal: 1 });
  u.click({ act: 'plan-count', w: 'master', t: 'normal', d: '1' });
  u.click({ act: 'end' }); // 工房主4.5で普1と途中、クロ1.5で低1
  u.click({ act: 'tab', tab: 'smith' });
  assert.match(u.app.innerHTML, /倉の鍛冶ポイント 14\/60/);
  u.change({ act: 'mk-base' }, 'sword');
  assert.match(u.app.innerHTML, /<option value="normal" selected>普/, '剣を選ぶと普になる');
  u.click({ act: 'mk-count', d: '1' });
  assert.match(u.app.innerHTML, /使う: 普2/);
  u.change({ act: 'mk-mat', i: '0' }, 'stone');
  u.click({ act: 'make' });
  const swords = savedOf(u).items.filter((x) => x.base === 'sword' && x.quality === 'normal');
  assert.strictEqual(swords.length, 2);
  assert.ok(swords.every((x) => x.mats[0] === 'stone'), '選んだ素材で作った');
  assert.match(u.app.innerHTML, /倉の鍛冶ポイント 8\/60/);
  u.click({ act: 'tab', tab: 'store' });
  assert.match(u.app.innerHTML, /\[普通 \d+\]/, '品質の数が出る');
  u.click({ act: 'tab', tab: 'smith' });
  u.click({ act: 'end' });
  u.click({ act: 'end' });
  u.click({ act: 'tab', tab: 'smith' });
  u.click({ act: 'end' }); // 4ターン目
  u.click({ act: 'tab', tab: 'smith' });
  if (!/<b>見直せる<\/b>/.test(u.app.innerHTML)) {
    assert.match(u.app.innerHTML, /見直せるのは、季節が変わった時か腕が上がった時。次の季節は13ターン目/);
    assert.doesNotMatch(u.app.innerHTML, /data-act="plan-count"/);
  }
  u.click({ act: 'tab', tab: 'workshop' });
  u.change({ act: 'action', w: 'kuro' }, 'chores');
  assert.match(u.app.innerHTML, /部屋を片づけて/);
});

test('自動で進めて止まった時は、進め始めてからの知らせをまとめて出す', () => {
  const u = boot();
  u.click({ act: 'play' });
  for (let i = 0; i < 4 && u.timers.some(Boolean); i++) u.timers.filter(Boolean).forEach((f) => f());
  u.click({ act: 'pause' });
  assert.match(u.app.innerHTML, /ターン1〜\d+の知らせ\(止まるまで流した分\)/);
  u.click({ act: 'end' });
  assert.match(u.app.innerHTML, /<b>ターン\d+の結果<\/b>/, '1ターンずつ進めた時は、そのターンの結果');
});

test('鍛冶の計画: 順を選ぶボタンと、今の回りの進みが出る', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'smith' });
  assert.match(u.app.innerHTML, /data-act="plan-order" data-w="master" data-o="low"/);
  assert.match(u.app.innerHTML, /今の回り/);
  u.click({ act: 'plan-order', w: 'master', o: 'low' });
  assert.strictEqual(savedOf(u).smithOrder.master, 'low');
  for (let i = 0; i < 3; i++) u.click({ act: 'plan-count', w: 'master', t: 'normal', d: '1' });
  assert.match(u.app.innerHTML, /2週で1回り/);
});

test('鍛冶の計画: 打っている途中に変えると「次の回りから」と、今すぐ替えるボタンが出る', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'smith' });
  u.click({ act: 'plan-count', w: 'master', t: 'normal', d: '-1' }); // 6。2週で9打つので、回りの途中で3週目に入る
  u.click({ act: 'end' });
  if (/data-act="choose"/.test(u.app.innerHTML)) u.click({ act: 'choose', i: '1' });
  u.click({ act: 'end' });
  if (/data-act="choose"/.test(u.app.innerHTML)) u.click({ act: 'choose', i: '1' });
  u.click({ act: 'tab', tab: 'smith' });
  assert.strictEqual(savedOf(u).turn, 3, 'お題が来た週は計画を見直せる');
  assert.ok(savedOf(u).smithProg.master > 0, '打っている途中');
  u.click({ act: 'plan-count', w: 'master', t: 'low', d: '-1' });
  assert.match(u.app.innerHTML, /次の回りから/);
  assert.match(u.app.innerHTML, /data-act="plan-now" data-w="master"/);
  u.click({ act: 'plan-now', w: 'master' });
  assert.strictEqual(savedOf(u).smithNext.master, null);
  assert.strictEqual(savedOf(u).smithProg.master, 0);
  assert.deepStrictEqual(savedOf(u).smithPlan.master, { low: 2, normal: 1 });
});

test('休みの行き先を選べて、カードは絵の枠と文の枠で出る', () => {
  const u = boot();
  u.change({ act: 'action', w: 'kuro' }, 'rest');
  assert.match(u.app.innerHTML, /data-act="place" data-w="kuro"/);
  assert.match(u.app.innerHTML, /<option value="sea" disabled>旅行: 海\(40銀貨、2人分・1週\)\(夏だけ\)/, "春は選べない。旅行は全員分の費用");
  assert.match(u.app.innerHTML, /<option value="forest">森を探索/);
  const G = u.ctx.KoboGame;
  const s = savedOf(u);
  s.turn = 13;
  s.choice = 'card:sea-kuro-crowd';
  u.store['kobo-game-proto-v5'] = JSON.stringify(s);
  const v = boot(u.store);
  assert.match(v.app.innerHTML, /<h3>群れのクロの海<\/h3>/);
  // ねいろの絵が入った(start #304)。カードの image に名前を書くだけで差し替わる
  assert.match(v.app.innerHTML, /<img src="art\/sea-kuro-crowd.png" alt="群れのクロの海">/);
  assert.match(v.app.innerHTML, /貝殻をもらう/);
  // 絵が無いカードは、仮の絵で出る
  v.ctx.KoboData.EVENT_CARDS[0].art.image = null;
  v.click({ act: 'tab', tab: 'workshop' });
  assert.match(v.app.innerHTML, /絵の枠「sea-kuro-crowd」\(仮の絵\)/);
  assert.strictEqual((v.app.innerHTML.match(/class="fig kuro"/g) || []).length >= 7, true, '仮の絵はクロを7人並べる');
  v.ctx.KoboData.EVENT_CARDS[0].art.image = 'art/sea-kuro-crowd.png';
  assert.ok(G);
});

test('ねいろが来ると工房に出て、選べるのは家事・採取・休むだけ。鍛冶の計画の表には出ない', () => {
  const u = boot();
  for (let i = 0; i < 9; i++) { if (/data-act="choose"/.test(u.app.innerHTML)) u.click({ act: 'choose', i: '0' }); u.click({ act: 'end' }); }
  if (/data-act="choose"/.test(u.app.innerHTML)) u.click({ act: 'choose', i: '0' });
  u.click({ act: 'tab', tab: 'workshop' });
  assert.match(u.app.innerHTML, /<b>ねいろ<\/b>/);
  const sel = u.app.innerHTML.match(/<select data-act="action" data-w="neiro">([\s\S]*?)<\/select>/)[1];
  assert.doesNotMatch(sel, /value="smith"/);
  assert.match(sel, /value="chores"/);
  assert.match(sel, /value="gather"/);
  u.click({ act: 'tab', tab: 'smith' });
  assert.doesNotMatch(u.app.innerHTML, /data-w="neiro" data-t=/);
});

test('ねいろの画面の役割は、旅行などで中身が変わったらそれに合わせる(前は下書きが残って、画面と中身がずれた)', () => {
  const u = boot();
  for (let i = 0; i < 9; i++) { u.click({ act: 'end' }); if (/data-act="choose"/.test(u.app.innerHTML)) u.click({ act: 'choose', i: '0' }); }
  assert.match(u.app.innerHTML, /data-w="neiro"/);
  u.change({ act: 'action', w: 'neiro' }, 'chores');
  assert.strictEqual(savedOf(u).plans.neiro.action, 'chores');
  u.change({ act: 'action', w: 'master' }, 'rest');
  u.change({ act: 'place', w: 'master' }, 'spa');
  assert.strictEqual(savedOf(u).plans.neiro.place, 'spa');
  const sel = u.app.innerHTML.match(/<select data-act="action" data-w="neiro">[\s\S]*?<\/select>/)[0];
  assert.match(sel, /<option value="rest" selected>/, '画面も旅行(休む)になる');
  u.click({ act: 'end' });
  u.change({ act: 'action', w: 'neiro' }, 'gather');
  assert.strictEqual(savedOf(u).plans.neiro.action, 'gather', '選び直せば、そのとおりになる');
});

test('🐞 気づいたこと: 押すと書く欄が出て、残すと画面の文字とゲームの状態が端末に残る(12/31 遊んだ感想)', () => {
  const u = boot();
  u.app.innerText = '工房 鍛冶 倉の鍛冶ポイント';
  assert.match(u.app.innerHTML, /data-act="note-open"/);
  u.click({ act: 'note-open' });
  assert.match(u.app.innerHTML, /id="note-text"/);
  assert.match(u.app.innerHTML, /写真の道具が読めなかった/, '写真の道具が無い時は、文字と状態だけ');
  // 空では残さない
  u.click({ act: 'note-save' });
  assert.match(u.app.innerHTML, /何か書いてから/);
  u.click({ act: 'note-open' });
  u.app.querySelector = (sel) => (sel === '#note-text' ? { value: '高の計画が直せない' } : null);
  u.click({ act: 'note-save' });
  assert.doesNotMatch(u.app.innerHTML, /id="note-text"/, '残したら閉じる');
  const notes = JSON.parse(u.store['kobo-game-notes-v1']);
  assert.strictEqual(notes.length, 1);
  assert.strictEqual(notes[0].note, '高の計画が直せない');
  assert.match(notes[0].screen, /倉の鍛冶ポイント/);
  assert.strictEqual(notes[0].state.turn, 1);
  u.app.querySelector = () => null;
  u.click({ act: 'note-open' });
  assert.match(u.app.innerHTML, /残した記録 1件/);
  u.click({ act: 'note-clear' });
  assert.match(u.app.innerHTML, /もう一度「全部消す」/);
  u.click({ act: 'note-open' });
  u.click({ act: 'note-clear' });
  u.click({ act: 'note-clear' });
  assert.deepStrictEqual(JSON.parse(u.store['kobo-game-notes-v1']), []);
});

test('町: クロに任せても倉に残す分を、段階ごとに決められる', () => {
  const u = boot();
  u.click({ act: 'tab', tab: 'town' });
  assert.match(u.app.innerHTML, /クロに任せても倉に残す分/);
  u.click({ act: 'kuro-keep', t: 'normal', d: '1' });
  u.click({ act: 'kuro-keep', t: 'normal', d: '1' });
  assert.match(u.app.innerHTML, /普 <button class="mini" data-act="kuro-keep" data-t="normal" data-d="-1">−<\/button> <b>2<\/b>/);
});

test('🐞 気づいたこと: 写真の道具があれば、押した時の画面を写真にして、記録と一緒に残す(どこにも送らない)', async () => {
  const u = boot();
  let opts = null;
  u.ctx.document.body = {};
  u.ctx.html2canvas = (el, o) => { opts = o; return Promise.resolve({ toDataURL: (type) => 'data:' + type + ';base64,AAAA' }); };
  u.click({ act: 'note-open' });
  assert.match(u.app.innerHTML, /写真を撮っている/);
  await new Promise((r) => setImmediate(r));
  assert.match(u.app.innerHTML, /<img class="note-shot" src="data:image\/jpeg;base64,AAAA"/);
  assert.match(u.app.innerHTML, /写真をファイルに保存/);
  assert.ok(opts.ignoreElements({ classList: { contains: (c) => c === 'note' } }), '書く欄は写真に入れない');
  u.app.querySelector = (sel) => (sel === '#note-text' ? { value: '写真つき' } : null);
  u.click({ act: 'note-save' });
  const notes = JSON.parse(u.store['kobo-game-notes-v1']);
  assert.strictEqual(notes[0].image, 'data:image/jpeg;base64,AAAA');
  assert.strictEqual(notes[0].imaging, undefined);
});
