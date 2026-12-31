// node --test で動く。画面には触らず、しくみだけ確かめる。
const test = require('node:test');
const assert = require('node:assert');
const D = require('../src/data.js');
const G = require('../src/game.js');

// 解放の条件を待たずに、全部できる状態にする(しくみだけ確かめる時)
function openAll(s) {
  s.unlocked = { bases: Object.keys(D.BASES), board: true, lord: true, mass: true, aim: true, deep: true, copy: true, library: true };
  s.unlockedIds = Object.keys(D.UNLOCKS);
  return quiet(s);
}
// 町の自動と最初の役割を止めて、しくみだけ見る
function quiet(s) {
  Object.keys(s.settings).forEach((k) => { s.settings[k] = false; });
  s.plans = { master: { action: 'rest', until: 'full' }, kuro: { action: 'rest', until: 'full' } };
  return s;
}
const pay = D.ECONOMY.salary - D.ECONOMY.snackCost;

test('試作の範囲の数(仕様書16章): 基本形6・素材5・特性13(紋章入りを足した)・28ターン(1ターン=1週)', () => {
  assert.deepStrictEqual(Object.keys(D.BASES).map((b) => D.BASES[b].name), ['剣', '鎧', '鍋', '外套', '煉瓦', '炉']);
  assert.strictEqual(Object.keys(D.MATERIALS).length, 5);
  assert.strictEqual(Object.keys(D.TRAITS).length, 13);
  assert.strictEqual(D.TOTAL_TURNS, 28);
  assert.strictEqual(D.SEASONS.reduce((a, s) => a + s.turns, 0), 28);
  assert.strictEqual(D.FOREST_FLOORS.length, 10);
});

test('素材の特性はすべて特性の表にある', () => {
  Object.values(D.MATERIALS).forEach((m) => m.traits.forEach((t) => assert.ok(D.TRAITS[t], t)));
});

test('名前の自動生成: 作者の例の形になる', () => {
  assert.strictEqual(G.itemName({ base: 'sword', mats: ['iron'], traits: ['heavy', 'hungry', 'flame'] }), '鉄でできた、重くてお腹が空く焔の剣');
  assert.strictEqual(G.itemName({ base: 'brick', mats: ['stone'], traits: ['fireproof', 'drafty'] }), '石でできた、火に強くて隙間風が吹く煉瓦');
  assert.strictEqual(G.itemName({ base: 'pot', mats: ['wood'], traits: ['flammable'] }), '木でできた、よく燃える鍋');
  assert.strictEqual(G.itemName({ base: 'sword', mats: ['iron', 'wood'], traits: [] }), '鉄と木でできた剣');
});

test('品質ごとに引き継げる数(低1・普通2・良質3)', () => {
  const mats = ['iron', 'wood'];
  const chosen = ['sturdy', 'light', 'heavy'];
  assert.strictEqual(G.inheritTraits('sword', mats, chosen, 1).length, 1);
  assert.deepStrictEqual(G.inheritTraits('sword', mats, chosen, 2), ['sturdy', 'light']);
  assert.strictEqual(G.inheritTraits('sword', mats, chosen, 3).length, 3);
  assert.strictEqual(G.qualityOf(10).id, 'low');
  assert.strictEqual(G.qualityOf(40).id, 'normal');
  assert.strictEqual(G.qualityOf(60).id, 'good');
  assert.strictEqual(G.qualityOf(90).id, 'best');
});

test('同じ特性でも物で良し悪しが変わる(よく燃える: 炉は良い、鍋は困る)', () => {
  assert.ok(G.traitScore('furnace', 'flammable') > 0);
  assert.ok(G.traitScore('pot', 'flammable') < 0);
  assert.ok(G.traitScore('cloak', 'heavy') < 0);
});

test('最高品質は据えた炉の癖が上乗せされる', () => {
  const s = G.newGame(1);
  s.furnace = { base: 'furnace', mats: ['stone', 'wood'], traits: ['flammable'], quality: 'normal' };
  s.rng = 7;
  const item = G.makeItem(s, 'sword', ['iron', 'wood'], ['sturdy'], 95);
  assert.ok(item.traits.includes('flame'), item.name);
});

test('計画: 量産はクロだけ、素材の枠に合わない物は使えない', () => {
  const s = openAll(G.newGame(1));
  assert.ok(G.setPlan(s, 'master', { action: 'mass', base: 'sword', mats: ['iron', null] }));
  assert.ok(G.setPlan(s, 'kuro', { action: 'craft', base: 'brick', mats: ['iron', null] }));
  assert.strictEqual(G.setPlan(s, 'kuro', { action: 'mass', base: 'brick', mats: ['stone', null] }), null);
  assert.deepStrictEqual(G.planCost(s.plans.kuro), { stone: 3 });
});

test('足りない素材は作る前に自動で買う。お金が足りなければ休む', () => {
  const s = openAll(G.newGame(1));
  s.materials.iron = 0;
  G.setPlan(s, 'master', { action: 'craft', base: 'sword', mats: ['iron', 'wood'] });
  const money = s.money;
  G.endTurn(s);
  assert.strictEqual(s.items.length, 1);
  assert.ok(s.log.some((l) => l.text.includes('買い足した')));
  assert.strictEqual(s.money, money - 20 + pay);

  const t = openAll(G.newGame(1));
  t.materials.iron = 0;
  t.money = 5;
  G.setPlan(t, 'master', { action: 'craft', base: 'sword', mats: ['iron', 'wood'] });
  G.endTurn(t);
  assert.strictEqual(t.items.length, 0);
  assert.ok(t.log.some((l) => l.text.includes('お金が足りなくて')));
});

test('狙い: 素材は狙いに合わせて決まる。安く作ると「安い」が付く', () => {
  assert.ok(G.planMats({ base: 'cloak', aim: 'warm' }).includes('fur'));
  assert.ok(G.planMats({ base: 'pot', aim: 'fireproof' }).includes('stone'));
  assert.deepStrictEqual(G.planMats({ base: 'sword', aim: 'cheap' }), ['stone', 'straw']);
  assert.ok(G.aimOptions('sword').includes('flame'));
  const s = openAll(G.newGame(2));
  G.setPlan(s, 'master', { action: 'craft', base: 'sword', aim: 'cheap' });
  G.endTurn(s);
  assert.ok(s.items[0].traits.includes('cheap'), s.items[0].name);
  assert.ok(G.setPlan(s, 'master', { action: 'craft', base: 'brick', aim: 'warm' }), '煉瓦で温かいは狙えない');
});

test('狙った特性は付きやすくなる(必ずではない)', () => {
  let hit = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = openAll(G.newGame(seed));
    s.workers[0].baseSkill = 1;
    G.setPlan(s, 'master', { action: 'craft', base: 'sword', aim: 'light' });
    s.money = 9999;
    G.endTurn(s);
    if (s.items[0].traits.includes('light')) hit++;
  }
  assert.ok(hit > 150 && hit < 200, '200回中' + hit + '回');
});

test('でたらめ製作: 工房にある素材だけで、クロが勝手に作る', () => {
  const s = openAll(G.newGame(4));
  const before = Object.values(s.materials).reduce((a, b) => a + b, 0);
  assert.ok(G.setPlan(s, 'master', { action: 'random' }), '工房主はできない');
  assert.strictEqual(G.setPlan(s, 'kuro', { action: 'random' }), null);
  const money = s.money;
  G.endTurn(s);
  assert.strictEqual(s.items.length, D.ECONOMY.randomCount);
  assert.ok(Object.values(s.materials).reduce((a, b) => a + b, 0) < before);
  assert.strictEqual(s.money, money + pay, '素材は買わない');
  const it = s.items[0];
  assert.ok(it.random);
  const normal = Object.assign({}, it, { random: false });
  assert.ok(G.sellPrice(s, it) < G.sellPrice(s, normal), 'でたらめ品は安くしか売れない');
  const t = openAll(G.newGame(4));
  Object.keys(t.materials).forEach((m) => { t.materials[m] = 0; });
  G.setPlan(t, 'kuro', { action: 'random' });
  G.endTurn(t);
  assert.strictEqual(t.items.length, 0);
  assert.ok(t.log.some((l) => l.text.includes('拾ってきた')));
});

test('売ると1割が納税され、同じ物を売るほど値が下がる', () => {
  const s = G.newGame(1);
  const mk = () => { const it = G.makeItem(s, 'pot', ['iron', null], [], 40); s.items.push(it); return it; };
  const a = mk();
  const b = mk();
  const p1 = G.sellPrice(s, a);
  const before = s.money;
  const r = G.sellItem(s, a.id);
  assert.strictEqual(r.tax, Math.round(p1 * 0.1));
  assert.strictEqual(s.money, before + p1 - r.tax);
  assert.ok(G.sellPrice(s, b) <= p1);
});

test('町の依頼: 条件に合う品だけ納品できる', () => {
  const s = G.newGame(1);
  s.requests = [{ id: 'inn-pot', due: 5 }];
  const bad = G.makeItem(s, 'pot', ['iron', null], ['sturdy'], 40);
  const good = G.makeItem(s, 'pot', ['stone', null], ['fireproof'], 40);
  good.traits = ['fireproof'];
  s.items.push(bad, good);
  assert.ok(G.deliverRequest(s, 'inn-pot', [bad.id]).error);
  const r = G.deliverRequest(s, 'inn-pot', [good.id]);
  assert.ok(r.reward >= G.rewardOf(G.requestDef('inn-pot')), '報酬は材料代と手間から決まる');
  assert.strictEqual(s.requests.length, 0);
});

test('領主の物納: 普通以上の剣と鎧で達成し、報奨と信頼が入る', () => {
  const s = openAll(G.newGame(1));
  const lordBefore = s.rep.lord;
  const items = [];
  for (let i = 0; i < 4; i++) items.push(G.makeItem(s, 'sword', ['iron', 'wood'], [], 40), G.makeItem(s, 'armor', ['iron', 'fur'], [], 40));
  const low = G.makeItem(s, 'sword', ['iron', null], [], 5);
  s.items.push(low, ...items);
  const money = s.money;
  const r = G.deliverLord(s, s.items.map((x) => x.id));
  assert.strictEqual(r.done, true);
  assert.strictEqual(r.count, 8);
  assert.ok(s.items.includes(low), '低品質は納めない');
  assert.strictEqual(s.money, money + D.LORD_ORDER.reward);
  assert.ok(s.rep.lord > lordBefore);
});

test('掲示板: 受けられると報告が出て、階の記録が付く', () => {
  const s = openAll(G.newGame(3));
  assert.strictEqual(G.postBoard(s, 'deep'), null);
  for (let i = 0; i < 10 && !s.log.some((l) => l.kind === 'report'); i++) G.endTurn(s);
  const rep = s.log.find((l) => l.kind === 'report');
  if (rep) {
    assert.match(rep.text, /南の森 外周/);
    assert.match(rep.text, /諦めたもの/);
    assert.ok(s.forest.reached >= 1);
    assert.ok(s.forest.floors[1].runs >= 1);
  } else {
    assert.ok(s.log.some((l) => l.text.includes('誰も受けなかった')));
  }
});

test('28ターンで終わる。同じ種なら同じ結果になる', () => {
  const play = (seed) => {
    const s = G.newGame(seed);
    G.setPlan(s, 'master', { action: 'gather' });
    G.setPlan(s, 'kuro', { action: 'mass', base: 'brick', mats: ['stone', null] });
    while (!s.over) G.endTurn(s);
    return s;
  };
  const a = play(5);
  const b = play(5);
  assert.strictEqual(a.turn, 28);
  assert.strictEqual(a.over, true);
  assert.deepStrictEqual(a.items.map((x) => x.name), b.items.map((x) => x.name));
  assert.strictEqual(a.money, b.money);
});

test('状態はJSONにしても壊れない(保存のため)', () => {
  const s = G.newGame(9);
  G.endTurn(s);
  const t = JSON.parse(JSON.stringify(s));
  G.endTurn(t);
  assert.strictEqual(t.turn, 3);
});

test('出来ることが増える: 14ターンのうちに解放が何度も来る', () => {
  const s = G.newGame(6);
  assert.deepStrictEqual(s.unlocked.bases, ['sword', 'pot', 'brick']);
  assert.ok(G.setPlan(s, 'kuro', { action: 'mass', base: 'brick' }), '量産は最初はできない');
  assert.ok(G.setPlan(s, 'master', { action: 'craft', base: 'cloak' }), '外套は最初は作れない');
  assert.ok(G.postBoard(s, 'wood'), '掲示板は最初はない');
  G.setPlan(s, 'master', { action: 'craft', base: 'pot' });
  G.setPlan(s, 'kuro', { action: 'craft', base: 'brick' });
  while (!s.over) G.endTurn(s);
  const n = s.log.filter((l) => l.kind === 'unlock').length;
  assert.ok(n >= 6, '解放は' + n + '回');
  ['board', 'armor', 'lord', 'cloak', 'mass', 'aim', 'furnace', 'merchant'].forEach((id) => assert.ok(G.isUnlocked(s, id), id));
});

test('選ぶ場面: 選んだ効果が入る。選ばずに進めると最後の選択肢になる', () => {
  const s = quiet(G.newGame(7));
  G.endTurn(s); G.endTurn(s);
  assert.strictEqual(s.choice, 'peddler');
  const money = s.money;
  assert.strictEqual(G.resolveChoice(s, 0), null);
  assert.strictEqual(s.money, money - 60);
  assert.strictEqual(s.choice, null);
  const t = quiet(G.newGame(7));
  G.endTurn(t); G.endTurn(t);
  const iron = t.materials.iron;
  G.endTurn(t);
  assert.strictEqual(t.materials.iron, iron, '断ったことになる');
  assert.ok(t.log.some((l) => l.text === '→ 断る'));
});

test('選ぶ場面: 品が足りない選択肢は選べない', () => {
  const s = G.newGame(1);
  s.choice = 'festival';
  assert.ok(G.resolveChoice(s, 0));
  assert.strictEqual(G.resolveChoice(s, 1), null);
});

test('市場で売れるのは1ターンに決まった数まで', () => {
  const s = G.newGame(1);
  for (let i = 0; i < D.ECONOMY.sellLimit + 1; i++) s.items.push(G.makeItem(s, 'pot', ['iron', null], [], 40));
  for (let i = 0; i < D.ECONOMY.sellLimit; i++) assert.ok(!G.sellItem(s, s.items[0].id).error);
  assert.ok(G.sellItem(s, s.items[0].id).error);
  G.endTurn(s);
  assert.ok(!G.sellItem(s, s.items[0].id).error, '次のターンはまた売れる');
});

test('名前に出す特性は3つまで。レア度が高い順、同じなら品質(Lv)が高い順。4つ目からは詳細で', () => {
  // 作者「名前は個性を全部出すよりレア度が高く、同じレア度の場合は品質が高いもの優先に３つまでつく、4つ目以降はアイテムの詳細見ないとわからない」
  const item = { base: 'sword', mats: ['iron'], traits: ['sturdy', 'light', 'heavy', 'flame', 'hungry'], traitLv: { heavy: 3, hungry: 2 } };
  assert.deepStrictEqual(G.nameTraits(item), ['heavy', 'flame', 'hungry'], '焔(上物)、重いLv3、お腹が空くLv2');
  assert.deepStrictEqual(G.hiddenTraits(item), ['sturdy', 'light']);
  assert.strictEqual(G.itemName(item), '鉄でできた、重くてお腹が空く焔の剣');
  const lord = { base: 'sword', mats: ['iron'], traits: ['sturdy', 'light', 'warm', 'crest'] };
  assert.strictEqual(G.traitRarity('crest').name, '逸品', '目利きの言葉: 並・上物・逸品・国宝級・伝説級');
  assert.strictEqual(G.traitRarity('flame').name, '上物');
  assert.strictEqual(G.traitRarity('sturdy').name, '並');
  assert.ok(G.nameTraits(lord).includes('crest'), '逸品は必ず名前に出る');
});

test('季節で依頼が変わる: 春は鍋・煉瓦・炉、夏は剣・鎧・外套が出やすい', () => {
  let spring = 0;
  let summer = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = openAll(G.newGame(seed));
    s.turn = 12; // 夏
    s.requests = [];
    s.offers = [];
    G.endTurn(s);
    s.offers.filter((x) => !G.offerLocked(s, G.requestDef(x.id))).forEach((x) => { const b = G.requestDef(x.id).base; if (['sword', 'armor', 'cloak'].includes(b)) summer++; else spring++; });
  }
  assert.ok(summer > spring, '夏: 剣・鎧・外套' + summer + ' その他' + spring);
});

test('最初の量産では必ずしれっと改善が起きる', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = openAll(G.newGame(seed));
    G.setPlan(s, 'kuro', { action: 'mass', base: 'brick', aim: 'fireproof' });
    G.endTurn(s);
    assert.ok(s.stats.improved >= 1, 'seed ' + seed);
  }
});

test('物納を果たすと、その場で給料が上がる', () => {
  const s = openAll(G.newGame(1));
  const before = G.salaryOf(s);
  for (let i = 0; i < 4; i++) s.items.push(G.makeItem(s, 'sword', ['iron', 'wood'], [], 40), G.makeItem(s, 'armor', ['iron', 'fur'], [], 40));
  G.deliverLord(s, s.items.map((x) => x.id));
  assert.strictEqual(G.salaryOf(s), before + D.LORD_ORDER.salaryUp);
});

test('店の良い炉: 炉が作れるようになってから、1台だけ買える', () => {
  const s = G.newGame(1);
  s.money = 1000;
  assert.ok(G.buyShopFurnace(s), 'まだ並んでいない');
  openAll(s);
  assert.strictEqual(G.buyShopFurnace(s), null);
  const f = s.items.find((x) => x.base === 'furnace');
  assert.strictEqual(f.quality, 'good');
  assert.strictEqual(s.money, 1000 - D.SHOP_FURNACE.price);
  assert.ok(G.buyShopFurnace(s), '売り切れ');
  assert.strictEqual(G.installFurnace(s, f.id), null);
  assert.ok(G.furnaceBonus(s) > 0);
});

test('お題: 3ターン目に届き、調べものでレシピ帳の分からない所が埋まる', () => {
  const s = G.newGame(3);
  assert.strictEqual(s.quest.active, false);
  G.endTurn(s);
  assert.strictEqual(s.quest.active, false);
  if (s.choice) G.resolveChoice(s, 1);
  G.endTurn(s);
  assert.strictEqual(s.quest.active, true);
  assert.strictEqual(G.setRoute(s, 'sneak'), null);
  assert.strictEqual(G.setPlan(s, 'master', { action: 'research' }), null);
  for (let i = 0; i < 4 && !s.quest.known.length; i++) G.endTurn(s);
  assert.ok(s.quest.known.length >= 1, 'サイコロをためて、いずれ分かる');
  assert.ok(G.questPieces('sneak').includes(s.quest.known[0]), '選んだ行き方の分から埋まる');
});

// 作者(12/28)「作ったものが倉庫に入っていない気がする」
test('進めている間は売らない。進め始めた時に売り、出ていった品は行き先つきで残る', () => {
  const s = quiet(G.newGame(51));
  s.settings.autoSell = true;
  s.requests = [];
  G.setPlan(s, 'master', { action: 'craft', base: 'sword', until: 'cycle' });
  G.endTurn(s);
  const made = s.items.filter((x) => x.made === s.turn - 1);
  assert.ok(made.length >= 1, '作った品は倉庫に残る');
  G.setPlan(s, 'master', { action: 'rest', until: 'full' });
  G.endTurn(s); G.endTurn(s);
  assert.ok(s.items.some((x) => x.id === made[0].id), '何ターン進めても、進めている間は売らない');
  s.unlocked.lord = false; s.requests = []; // 物納や依頼に取っておく分を無くして、売る所だけ見る
  assert.ok(G.sellSurplus(s).count >= 1);
  assert.ok(!s.items.some((x) => x.id === made[0].id), '進め始めた時に売れる');
  const o = s.outgoing.find((x) => x.name === made[0].name);
  assert.ok(o && /市場で\d+銀貨で売った/.test(o.to), JSON.stringify(s.outgoing));
  s.requests = [{ id: 'kid', due: 12 }];
  const sword = { id: 999, base: 'sword', mats: ['iron'], traits: [], quality: 'normal', made: 1, name: '試しの剣' };
  s.items.push(sword);
  assert.ok(!G.deliverRequest(s, 'kid', [999]).error);
  assert.strictEqual(s.outgoing[s.outgoing.length - 1].to, '近所の子どもの依頼に納めた');
});

test('非売品: 手でも自動でも売らない。依頼には納められる', () => {
  const s = quiet(G.newGame(52));
  s.settings.autoSell = true;
  s.requests = [];
  const a = G.makeItem(s, 'sword', ['iron', null], [], 40);
  const b = G.makeItem(s, 'pot', ['iron', null], [], 40);
  a.made = 0; b.made = 0;
  s.items.push(a, b);
  assert.strictEqual(G.setNotForSale(s, [a.id], true), null);
  assert.strictEqual(G.sellItem(s, a.id).error, '非売品は売らない');
  G.sellSurplus(s);
  assert.ok(s.items.some((x) => x.id === a.id), '自動でも売らない');
  assert.ok(!s.items.some((x) => x.id === b.id), 'チェックの無い鍋は売れた');
  s.requests = [{ id: 'kid', due: 12 }];
  assert.ok(!G.deliverRequest(s, 'kid', [a.id]).error, '依頼には納められる');
});

// 作者(12/29)「作って依頼品として渡そうと思ったらなくなってた」→ 物納が先に持っていっていた
test('依頼に任せて作った品は取り置き。物納・ほかの依頼・選ぶ場面・売るでは動かさない', () => {
  const s = openAll(G.newGame(53));
  s.money = 9999;
  s.settings.autoLord = true; s.settings.autoDeliver = true;
  s.requests = [{ id: 'kid', due: 12 }];
  s.pool = [{ owner: 'master', tier: 'normal', n: 3, turn: 1 }];
  G.makeItems(s, { base: 'sword', tier: 'normal', count: 3, forRequest: 'kid' }); // 取り置きのまま残る品を作るため、依頼の数より多く作る
  G.endTurn(s);
  const sw = s.items.filter((x) => x.forRequest === 'kid');
  assert.strictEqual(s.lord.delivered.sword, 0, '物納には取り置きの剣を出さない');
  assert.ok(!s.requests.some((r) => r.id === 'kid'), '子どもの依頼には取り置きから納めた');
  assert.ok(s.outgoing.some((o) => o.to === '近所の子どもの依頼に納めた'));
  // 依頼が済んだら取り置きは外れる
  assert.ok(sw.every((x) => !G.reservedFor(s, x)));
  // 非売品は物納と選ぶ場面にも出さない
  const t = G.makeItem(s, 'sword', ['iron', null], [], 50); t.notForSale = true; s.items.push(t);
  G.endTurn(s);
  assert.ok(s.items.some((x) => x.id === t.id), '非売品の剣は物納に出ない');
  assert.strictEqual(G.canChoose(s, { effect: { give: { sword: 99 } } }), '剣が足りない(非売品と取り置きは渡さない)');
});

// 作者(12/28)「難易度設定して、サイコロ振って少しずつ蓄積する」
test('調べもの: 難しさは3段階。サイコロをためて届いたら分かり、余りは次へ持ち越す', () => {
  assert.strictEqual(G.pieceLevel('where:flower'), 'easy');
  assert.strictEqual(G.pieceLevel('how:pouch'), 'normal');
  assert.strictEqual(G.pieceLevel('how:fireSword'), 'hard', '良い炉の要る作り方はむずかしい');
  const s = openAll(G.newGame(41));
  s.quest.active = true;
  G.setRoute(s, 'force');
  G.setPlan(s, 'master', { action: 'research', until: 'cycle' });
  s.quest.study = { piece: 'how:fireSword', pts: 0 };
  G.endTurn(s);
  const st = G.studyInfo(s);
  assert.ok(st.pts >= 2 && st.pts <= 10, 'サイコロ1〜6＋腕1(＋ひらめき3)がたまる: ' + st.pts);
  assert.ok(s.log.some((l) => /調べもの\(サイコロ\d/.test(l.text)), '日誌にサイコロの目');
  // 噂などで先に分かったら、たまった分を持って次の所へ
  const pts = st.pts;
  s.quest.known.push('how:fireSword');
  s.quest.study.pts = 13;
  G.endTurn(s);
  assert.ok(!s.quest.study.piece || s.quest.study.piece !== 'how:fireSword');
  assert.ok(s.quest.known.length >= 2, '持ち越した13点で次の所が分かる(ふつうは12)');
  assert.ok(pts > 0);
});

// 作者(12/29)「今何割わかっているかとか、すべて解明したら休むとかほしい」
test('調べもの: 何割分かったかが出て、行き方の分が全部分かったら休む', () => {
  const s = openAll(G.newGame(43));
  s.quest.active = true;
  G.setRoute(s, 'force');
  let p = G.studyProgress(s);
  assert.deepStrictEqual([p.known, p.total, p.pct, p.done, p.route], [0, 3, 0, false, 'ちからわざ']);
  G.setPlan(s, 'master', { action: 'research', until: 'cycle' });
  let last = 0;
  for (let i = 0; i < 12 && s.plans.master.action === 'research'; i++) {
    G.endTurn(s);
    p = G.studyProgress(s);
    assert.ok(p.pct >= last, '割合は減らない');
    last = p.pct;
  }
  assert.strictEqual(p.pct, 100);
  assert.ok(p.done);
  assert.strictEqual(s.plans.master.action, 'rest', '全部分かったら休む');
  assert.ok(s.roleEnded.some((r) => r.worker === 'master' && /全部分かった/.test(r.text)));
  assert.ok(!G.questPieces('sneak').some((x) => !G.questPieces('force').includes(x) && s.quest.known.includes(x) && s.log.some((l) => /調べもの/.test(l.text) && l.text.includes(G.pieceName(x)))), '選んだ行き方の外は調べない');
  assert.strictEqual(G.setPlan(s, 'master', { action: 'research' }), 'もう全部分かっている');
});

test('調べもの: 「1つ分かるまで」は1つ分かると止まる', () => {
  const s = openAll(G.newGame(42));
  s.quest.active = true;
  G.setRoute(s, 'sneak');
  G.setPlan(s, 'master', { action: 'research', until: 'count1' });
  for (let i = 0; i < 6 && s.plans.master.action === 'research'; i++) G.endTurn(s);
  assert.strictEqual(s.plans.master.action, 'rest');
  assert.ok(s.quest.known.length >= 1);
  assert.ok(s.roleEnded.some((r) => r.worker === 'master' && /1つ/.test(r.text)), '止まった理由: ' + JSON.stringify(s.roleEnded));
});

test('お題: 作り方・素材・炉がそろうとレシピで作れて、行き方の品が全部そろうと納められる', () => {
  const s = openAll(G.newGame(4));
  s.quest.active = true;
  s.pool = [{ owner: 'master', tier: 'good', n: 1, turn: 1 }, { owner: 'kuro', tier: 'good', n: 1, turn: 1 }];
  assert.ok(G.makeRecipe(s, 'pouch'), '作り方が分からないうちは作れない');
  s.quest.known.push('how:pouch', 'how:stealthCloak');
  assert.deepStrictEqual(G.recipeMissing(s, 'pouch'), ['森の泉の花が足りない', '炉が普通以上でない']);
  s.quest.mats.flower = 2;
  s.quest.mats.feather = 2;
  s.furnace = { base: 'furnace', mats: ['stone'], traits: [], quality: 'normal' };
  assert.deepStrictEqual(G.recipeMissing(s, 'pouch'), []);
  s.money = 9999;
  assert.strictEqual(G.makeRecipe(s, 'pouch'), null, 'お題の品は高のポイントで作る');
  assert.strictEqual(G.makeRecipe(s, 'stealthCloak'), null);
  assert.match(G.makeRecipe(s, 'fireSword'), /分からない|足りない|炉/);
  assert.strictEqual(G.poolCount(s, 'good'), 0);
  assert.ok(s.quest.made.pouch && s.quest.made.stealthCloak);
  assert.strictEqual(s.quest.mats.flower, 0);
  const money = s.money;
  assert.strictEqual(G.deliverQuest(s).route, 'sneak');
  assert.strictEqual(s.money, money + D.QUEST.reward);
});

test('お題: 森で決まった階まで行くと素材のありかが分かり、掲示板で頼める', () => {
  const s = openAll(G.newGame(5));
  s.quest.active = true;
  assert.ok(!G.boardJobs(s).some((j) => j.questMat));
  s.forest.reached = 4;
  for (let i = 0; i < 8 && !G.knows(s, 'where:flower'); i++) {
    if (!s.board.some((b) => b.status === 'posted')) G.postBoard(s, 'deep');
    G.endTurn(s);
  }
  assert.ok(G.knows(s, 'where:flower'));
  assert.ok(G.boardJobs(s).some((j) => j.id === 'q:flower'));
});

test('お題: 期日(14ターン目の開始)までに納めないと果たせない', () => {
  const s = G.newGame(8);
  while (!s.over) G.endTurn(s);
  assert.strictEqual(s.quest.failed, true);
  assert.ok(s.log.some((l) => l.text.includes('お題は果たせなかった') && l.turn === D.QUEST.deadline));
});

test('前の保存(お題なし)も読める', () => {
  const s = G.newGame(1);
  delete s.quest;
  G.migrate(s);
  G.endTurn(s); G.endTurn(s);
  assert.strictEqual(s.quest.active, true);
});

test('素材の個性: 採取した素材にランダムな個性が付き、作った品に引き継がれる', () => {
  const s = openAll(G.newGame(11));
  G.setPlan(s, 'master', { action: 'gather' });
  for (let i = 0; i < 3; i++) G.endTurn(s);
  assert.ok(s.lots.length > 0, '個性のある素材ができる');
  s.lots.forEach((l) => assert.ok(!D.MATERIALS[l.mat].traits.includes(l.extra[0]), '素材が元々持つ個性とは別'));
  const t = openAll(G.newGame(12));
  t.materials.stone = 0;
  G.addLot(t, 'stone', ['warm']);
  assert.match(G.lotName(t.lots[0]), /温かい石/);
  const extra = G.takeMaterial(t, 'stone', 'brick');
  assert.deepStrictEqual(extra, ['warm']);
  const item = G.makeItem(t, 'brick', ['stone', null], ['warm'], 60, extra);
  assert.ok(item.traits.includes('warm'), item.name);
});

test('素材の個性: その物に良い個性の素材から使い、困る個性の素材は後に回す', () => {
  const s = openAll(G.newGame(13));
  s.materials.iron = 0;
  G.addLot(s, 'iron', ['brittle']);
  G.addLot(s, 'iron', ['fireproof']);
  s.materials.iron += 1; // 個性なし
  assert.deepStrictEqual(G.takeMaterial(s, 'iron', 'sword'), ['fireproof']);
  assert.deepStrictEqual(G.takeMaterial(s, 'iron', 'sword'), [], '次は個性なし');
  assert.deepStrictEqual(G.takeMaterial(s, 'iron', 'sword'), ['brittle'], '困る個性は最後');
  assert.strictEqual(s.materials.iron, 0);
});

test('クロの素材の複製: 2週で同じ個性の素材がもう1つ増え、お菓子代がかかる', () => {
  const s = openAll(G.newGame(14));
  const lot = G.addLot(s, 'fur', ['packed']);
  assert.ok(G.setPlan(s, 'master', { action: 'copy', lotId: lot.id }), '工房主はできない');
  assert.strictEqual(G.setPlan(s, 'kuro', { action: 'copy', lotId: lot.id }), null);
  const money = s.money;
  const furs = s.materials.fur;
  G.endTurn(s);
  assert.strictEqual(s.lots.filter((l) => l.mat === 'fur' && l.extra[0] === 'packed').length, 1, '1週目は途中');
  assert.ok(s.log.some((l) => l.text.includes('複製の途中(1/2)')));
  G.endTurn(s);
  assert.strictEqual(s.lots.filter((l) => l.mat === 'fur' && l.extra[0] === 'packed').length, 2);
  assert.strictEqual(s.materials.fur, furs + 1);
  assert.strictEqual(s.money, money - D.COPY_COST + pay * 2);
});

test('役割: 疲れたら休んで、元気が戻ると同じ役割に戻る', () => {
  const s = openAll(G.newGame(15));
  s.money = 9999;
  G.setPlan(s, 'master', { action: 'craft', base: 'pot', until: 'cycle' });
  let rested = false;
  let back = false;
  for (let i = 0; i < 26; i++) {
    G.endTurn(s);
    if (s.plans.master.resting) rested = true;
    if (rested && !s.plans.master.resting) back = true;
  }
  assert.ok(rested && back);
  assert.strictEqual(s.plans.master.action, 'craft', '役割は終わらない');
});

test('役割: 止める条件で終わると休むに変わり、そのターンに知らせる', () => {
  const s = openAll(G.newGame(16));
  s.money = 9999;
  G.setPlan(s, 'kuro', { action: 'craft', base: 'brick', until: 'count3' });
  for (let i = 0; i < 2; i++) G.endTurn(s);
  assert.strictEqual(s.plans.kuro.action, 'craft');
  G.endTurn(s);
  assert.strictEqual(s.plans.kuro.action, 'rest');
  assert.ok(s.roleEnded.some((r) => r.worker === 'kuro'));
  G.setPlan(s, 'master', { action: 'craft', base: 'pot', until: 'tired' });
  s.workers[0].mood = 25;
  G.endTurn(s);
  assert.ok(s.roleEnded.some((r) => r.worker === 'master'));
});

test('町の自動: 合う品は納品し、残りは売る(物納と依頼に使える物は残す)', () => {
  const s = openAll(G.newGame(17));
  s.settings = { autoDeliver: true, autoLord: true, autoSell: true, autoQuest: true };
  s.unlocked.lord = false;
  s.requests = [{ id: 'kid', due: 9 }];
  s.items.push(G.makeItem(s, 'sword', ['iron', null], [], 40), G.makeItem(s, 'pot', ['iron', null], [], 40), G.makeItem(s, 'pot', ['iron', null], [], 40));
  const money = s.money;
  G.endTurn(s);
  assert.strictEqual(s.requests.filter((r) => r.id === 'kid').length, 0, '子どもの剣は納めた');
  assert.strictEqual(s.items.length, 2, '鍋は進めている間は売らない');
  G.sellSurplus(s);
  assert.strictEqual(s.items.length, 0, '進め始めた時に残りを売った');
  assert.ok(s.money > money);
  assert.ok(s.log.some((l) => l.kind === 'town'));
});

test('倉庫: お気に入りの素材は先に使われ、タグとおすすめに出る', () => {
  const s = openAll(G.newGame(18));
  s.materials.iron = 0;
  const a = G.addLot(s, 'iron', ['light']);
  G.addLot(s, 'iron', ['fireproof']);
  assert.ok(G.lotTags(s, a).includes('剣に良い'));
  assert.ok(G.toggleFavorite(s, G.lotKey(a)));
  assert.ok(G.lotTags(s, a).includes('★お気に入り'));
  const rec = G.recommendLots(s, 'sword', ['fireproof']);
  assert.strictEqual(rec[0].name, '火に強い鉄', '欲しい特性を持つ素材が一番上');
  assert.deepStrictEqual(G.previewMaterials(s, ['iron'], 'sword'), ['軽い鉄'], 'お気に入りを先に使う見込み');
  assert.strictEqual(s.lots.length, 2, '見込みでは減らない');
  assert.deepStrictEqual(G.takeMaterial(s, 'iron', 'sword'), ['light']);
});

test('次の仕事の予約: 3つ作るの役割が終わると、止まらずに予約した仕事に入る', () => {
  const s = openAll(G.newGame(21));
  s.money = 9999;
  G.setPlan(s, 'kuro', { action: 'craft', base: 'brick', until: 'count3' });
  assert.strictEqual(G.setNext(s, 'kuro', { action: 'craft', base: 'pot' }), null);
  for (let i = 0; i < 3; i++) G.endTurn(s);
  assert.strictEqual(s.plans.kuro.action, 'craft');
  assert.strictEqual(s.plans.kuro.base, 'pot');
  assert.strictEqual(s.plans.kuro.until, 'cycle');
  assert.strictEqual(s.nextPlans.kuro, null, '予約は使ったら消える');
  assert.ok(!s.roleEnded.some((r) => r.worker === 'kuro'), '自動は止めない');
  assert.ok(s.log.some((l) => l.text.includes('予約していた「鍋を作る」に入る')));
});

test('次の仕事の予約: 疲れたら休んで続ける役割なら、今の仕事を片づけた所で切り替わる', () => {
  const s = openAll(G.newGame(22));
  s.money = 9999;
  G.setPlan(s, 'master', { action: 'craft', base: 'sword', until: 'cycle' });
  G.setNext(s, 'master', { action: 'gather' });
  G.endTurn(s);
  assert.strictEqual(s.plans.master.action, 'gather');
  assert.ok(s.items.some((x) => x.base === 'sword'), '剣は作り終えてから');
});

test('次の仕事の予約: 休憩中なら、元気が戻ってから切り替わる', () => {
  const s = openAll(G.newGame(23));
  s.money = 9999;
  G.setPlan(s, 'master', { action: 'craft', base: 'sword', until: 'cycle' });
  s.plans.master.resting = true;
  s.workers[0].mood = 30;
  G.setNext(s, 'master', { action: 'gather' });
  G.endTurn(s);
  assert.strictEqual(s.plans.master.action, 'craft', 'まだ休んでいる');
  s.workers[0].mood = 90;
  G.endTurn(s);
  assert.strictEqual(s.plans.master.action, 'gather');
});

test('次の仕事の予約: できない仕事は予約できず、取り消せる', () => {
  const s = G.newGame(24);
  assert.ok(G.setNext(s, 'master', { action: 'random' }), 'でたらめ製作はクロだけ');
  assert.ok(G.setNext(s, 'master', { action: 'craft', base: 'cloak' }), '外套はまだ作れない');
  G.setNext(s, 'master', { action: 'gather' });
  assert.strictEqual(G.planLabel(s.nextPlans.master), '採取');
  G.setNext(s, 'master', null);
  assert.strictEqual(s.nextPlans.master, null);
  const old = G.migrate(Object.assign({}, s, { nextPlans: undefined }));
  assert.deepStrictEqual(old.nextPlans, { master: null, kuro: null }, '前の保存にも足す');
});

test('お題: 期日のターン(13ターン目)に作り終えた品も、自動で納められる', () => {
  const s = openAll(G.newGame(31));
  s.turn = D.QUEST.deadline;
  s.choice = null;
  s.quest.active = true;
  s.quest.made.pouch = true;
  s.quest.known.push('how:stealthCloak');
  s.quest.mats.feather = 2;
  s.settings.autoQuest = true;
  s.money = 9999;
  s.pool = [{ owner: 'kuro', tier: 'good', n: 1, turn: 1 }];
  assert.strictEqual(G.makeRecipe(s, 'stealthCloak'), null);
  G.endTurn(s);
  assert.ok(s.quest.made.stealthCloak);
  assert.strictEqual(s.quest.done, true);
  assert.ok(!s.quest.failed);
});

test('町の自動: 次のターンの選ぶ場面で渡す物(祭りの鍋)は売らずに残す', () => {
  const s = openAll(G.newGame(32));
  const festival = D.CHOICES.find((c) => c.id === 'festival');
  s.turn = festival.turn - 1;
  s.choice = null;
  s.settings.autoSell = true;
  s.requests = [];
  for (let i = 0; i < 3; i++) s.items.push(G.makeItem(s, 'pot', ['iron', null], [], 40));
  G.endTurn(s);
  assert.strictEqual(s.choice, 'festival');
  assert.strictEqual(G.canChoose(s, festival.options[0]), null, '鍋が2つ残っている');
});

test('解放: 素材の複製はクロの腕が上がってから、資料室は最初の設計書(鎧の型紙)が手に入ってから', () => {
  const s = quiet(G.newGame(41));
  const lot = G.addLot(s, 'iron', ['light']);
  assert.ok(G.setPlan(s, 'kuro', { action: 'copy', lotId: lot.id }), '最初は複製できない');
  assert.strictEqual(s.unlocked.library, false);
  G.endTurn(s);
  assert.strictEqual(s.unlocked.library, false, '1ターン目の終わりではまだ');
  while (!s.unlocked.bases.includes('armor')) G.endTurn(s);
  assert.strictEqual(s.unlocked.library, true, '鎧の型紙と同じ時に資料室ができる');
  G.getWorker(s, 'kuro').exp = 5 * (D.COPY_SKILL - 1);
  G.endTurn(s);
  assert.strictEqual(s.unlocked.copy, true);
  assert.strictEqual(G.setPlan(s, 'kuro', { action: 'copy', lotId: lot.id }), null);
});

test('素材の複製: 場面の文はいくつかの中からどれか1つ', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const s = openAll(G.newGame(seed));
    s.money = 9999;
    const lot = G.addLot(s, 'iron', ['light']);
    G.setPlan(s, 'kuro', { action: 'copy', lotId: lot.id });
    G.endTurn(s); G.endTurn(s);
    const log = s.log.find((l) => l.kind === 'copy');
    assert.ok(log, '複製の場面が出る');
    seen.add(D.COPY_SCENES.findIndex((t) => log.text.startsWith(t.replace('{x}', G.lotName(lot)))));
  }
  assert.ok(seen.size >= 3, '30回で3種類以上出る(出たのは' + seen.size + '種類)');
  assert.ok(!seen.has(-1));
});

// 作者(12/28)「依頼対応中の看板」「工房優先でよい？って聞く」
test('掲示板: 受けきれない数が並ぶ。受けなかった依頼は減点なしで剥がれ、上のランクの依頼は鍵付き', () => {
  const s = openAll(G.newGame(64));
  s.offers = []; s.requests = [];
  G.refreshOffers(s);
  assert.ok(s.offers.length >= 6, '6件以上並ぶ(並んだのは' + s.offers.length + '件)');
  assert.ok(s.offers.length > D.REQUEST_BOARD.limit, '受けられる数より多い');
  const locked = s.offers.filter((o) => G.offerLocked(s, G.requestDef(o.id)));
  assert.ok(locked.length >= 1 && locked.length <= 2, '鍵付きの依頼が1〜2件');
  assert.match(G.acceptRequest(s, locked[0].id), /ランクにならないと受けられない/);
  const town = s.rep.town;
  for (let i = 0; i < 4; i++) G.endTurn(quiet(s));
  assert.strictEqual(s.rep.town, town, '受けなかった依頼では町の声は下がらない');
});

test('掲示板: 受けられるのは3件まで。期日は受けてから数え、緊急は4週(1ヶ月)', () => {
  const s = openAll(G.newGame(65));
  s.requests = [];
  s.offers = [
    { id: 'kid', urgent: false, until: 9, reward: 50 },
    { id: 'inn-pot', urgent: true, until: 9, reward: 60 },
    { id: 'carpenter', urgent: false, until: 9, reward: 100 },
    { id: 'rookie', urgent: false, until: 9, reward: 70 },
  ];
  s.turn = 3;
  assert.strictEqual(G.acceptRequest(s, 'kid'), null);
  assert.strictEqual(s.requests[0].due, 3 + D.REQUEST_DEADLINE - 1);
  assert.strictEqual(G.acceptRequest(s, 'inn-pot'), null);
  assert.strictEqual(s.requests[1].due, 3 + 3, '緊急は4週(3〜6ターン目)');
  assert.strictEqual(G.acceptRequest(s, 'carpenter'), null);
  assert.match(G.acceptRequest(s, 'rookie'), /3件まで/);
});

test('報酬は品の値打ちから決まる。緊急は1.5倍', () => {
  const brick = G.requestDef('carpenter');
  const r = G.rewardOf(brick);
  assert.ok(r >= 80 && r <= 130, '煉瓦5個は' + r + '銀貨');
  assert.ok(G.rewardOf(brick, true) >= r * 1.4);
  assert.ok(G.rewardOf(G.requestDef('royal-knight')) > G.rewardOf(G.requestDef('kid')) * 5, 'Sランクの依頼は大きい');
});

test('選ぶ場面: 依頼の品が無くて断っても、信頼は下がらない', () => {
  const s = quiet(G.newGame(67));
  s.choice = 'training';
  const lord = s.rep.lord;
  assert.strictEqual(G.resolveChoice(s, 1), null);
  assert.strictEqual(s.rep.lord, lord);
});

// ---- 12/29 作り直し: 季節の計画で貯めて、倉のポイントで好きな時にまとめて作る ----
function pool(s, lots) { s.pool = lots.map((l) => Object.assign({ turn: 1 }, l)); return s; }

test('鍛冶の計画: 季節の初めに段階ごとの枠を決め、鍛冶の役割で毎ターン倉に貯まる(作りはしない)', () => {
  const s = quiet(G.newGame(61));
  const master = G.getWorker(s, 'master');
  assert.strictEqual(G.smithCap(s, master), 4.5, '1週に腕×1.5(半月で腕×3。作者「腕✖3くらい」「一月単位で見るとあまり変わらない」)');
  assert.deepStrictEqual(s.smithPlan.master, { low: 3, normal: 2 });
  assert.deepStrictEqual(s.smithPlan.kuro, { low: 3 });
  assert.strictEqual(G.poolValue(s), 10, '始めから倉に10(作者「開始時点で鍛治ポイントは10くらい」)');
  assert.match(G.setSmithPlan(s, 'master', { normal: 4 }), /9ポイントまで\(2週で打てる分\)/, '1回りの上限は2週で打てる分=腕×3(作者「腕の上限を超えて設定できてしまう」)');
  assert.strictEqual(G.setSmithPlan(s, 'master', { low: 3, normal: 2 }), null);
  s.plans.master = { action: 'smith', until: 'cycle' };
  s.plans.kuro = { action: 'smith', until: 'cycle' };
  const items = s.items.length;
  G.endTurn(s);
  assert.strictEqual(s.items.length, items, '鍛冶では作らない');
  assert.strictEqual(G.poolCount(s, 'normal'), 2 + 1, '始めの普2に、高い方から普1(3)。残り1.5は次の普の途中');
  assert.strictEqual(G.poolCount(s, 'low'), 4 + 1, '始めの低4に、クロの1.5で低1');
  assert.strictEqual(s.smithProg.master, 4.5);
  G.endTurn(s);
  assert.strictEqual(G.poolCount(s, 'normal'), 2 + 2, '2週で計画1回り(普2・低3)');
  assert.strictEqual(G.poolCount(s, 'low'), 4 + 3 + 3, '工房主の低3とクロの低3');
  assert.ok(s.pool.some((l) => l.owner === 'kuro'), '誰が貯めたか残る');
  assert.strictEqual(s.turn, 3);
  s.turn = 2;
  s.planOpen = false;
  assert.strictEqual(G.planEditable(s), false, '見直しの印が無い時');
  assert.match(G.setSmithPlan(s, 'master', { low: 15 }), /季節が変わった時か腕が上がった時\(次の季節は13ターン目\)/, '印が無い時は変えられない');
  master.mood = 20;
  assert.strictEqual(G.smithPoints(s, master), 2, '疲れていると貯まる分が減る(4.5の6割)');
});

test('倉: 上限を超えた分はあふれて消え、クロが言う', () => {
  const s = quiet(G.newGame(70));
  pool(s, [{ owner: 'master', tier: 'normal', n: 20 }]); // 60
  s.plans.master = { action: 'smith', until: 'cycle' };
  G.endTurn(s);
  assert.ok(G.poolValue(s) <= D.SMITH.poolCap);
  assert.ok(s.log.some((l) => l.text.includes('あふれて')));
  assert.ok(s.log.some((l) => l.text.startsWith('クロ: ') && /あふれる|貯めすぎ/.test(l.text)));
});

test('まとめて作る: 品1個にその段階1。古いものから使い、使った時に貯めた人へ経験。上の段階は格下げで使える', () => {
  const s = openAll(G.newGame(62));
  s.money = 9999;
  pool(s, [{ owner: 'master', tier: 'low', n: 2, turn: 1 }, { owner: 'kuro', tier: 'low', n: 3, turn: 2 }, { owner: 'master', tier: 'normal', n: 2, turn: 1 }]);
  const mExp = G.getWorker(s, 'master').exp;
  const r = G.makeItems(s, { base: 'pot', tier: 'low', count: 4 });
  assert.strictEqual(r.items.length, 4);
  assert.ok(r.items.every((x) => x.quality === 'low'));
  assert.deepStrictEqual(s.pool.filter((l) => l.tier === 'low').map((l) => [l.owner, l.n]), [['kuro', 1]], '工房主の古い分から使った');
  assert.ok(G.getWorker(s, 'master').exp > mExp, '使った時に経験が入る');
  const chk = G.makeOrderCheck(s, { base: 'pot', tier: 'low', count: 3 });
  assert.deepStrictEqual(chk.down, { normal: 2 }, '足りない分は普を格下げ');
  assert.match(G.makeOrderCheck(s, { base: 'pot', tier: 'normal', count: 3 }).error, /足りない/, '下の段階で上の品は作れない');
  G.makeItems(s, { base: 'sword', tier: 'normal', count: 1 });
  assert.ok(s.items.some((x) => x.base === 'sword' && x.quality === 'normal'), '剣(普)は普1');
  assert.ok(s.items.length >= 5, 'ターンは使わない');
});

test('段階: 最初は低と普。高は領主の品(物納の剣・鎧、お題)だけ。最高と特別は腕が上がってから', () => {
  const s = openAll(G.newGame(63));
  s.unlocked.lord = false; s.quest.active = false;
  assert.ok(!G.tierOpen(s, G.tierDef('good'), 'master'), '領主の話がない間は高は使えない');
  assert.ok(!G.tierOpen(s, G.tierDef('best'), 'master'));
  assert.ok(!G.tierOpen(s, G.tierDef('special')));
  s.unlocked.lord = true;
  assert.strictEqual(G.setSmithPlan(s, 'master', { good: 1, low: 4 }), null);
  s.money = 9999;
  pool(s, [{ owner: 'master', tier: 'good', n: 2 }]);
  assert.match(G.makeOrderCheck(s, { base: 'pot', tier: 'good', count: 1 }).error, /領主の品/);
  assert.match(G.makeOrderCheck(s, { base: 'pot', tier: 'low', count: 1 }).error, /足りない/, '高は格下げで町の品にも使わない');
  const r = G.makeItems(s, { base: 'sword', tier: 'good', count: 1 });
  assert.strictEqual(r.items[0].quality, 'good');
  assert.ok(r.items[0].forLord, '領主の品は売らない');
  assert.match(G.setSmithPlan(s, 'kuro', { best: 1 }), /まだ使えない/);
});

test('特別: クロの腕が上がると開き、二人がかりで専念すると貯まる。近づくとクロがそわそわ', () => {
  const s = quiet(G.newGame(64));
  s.money = 9999;
  assert.match(G.setJoint(s, true), /まだ作れない/);
  G.getWorker(s, 'kuro').exp = 15; // 腕4
  G.getWorker(s, 'master').exp = 8; // 腕4 = 1週に6
  assert.strictEqual(G.smithCap(s, G.getWorker(s, 'kuro')), 5, 'クロは一人だと半月で10が限度(1週で5)');
  assert.strictEqual(G.setJoint(s, true), null);
  s.plans.master = { action: 'smith', until: 'cycle' };
  s.plans.kuro = { action: 'rest', until: 'full' };
  G.endTurn(s);
  assert.strictEqual(G.poolCount(s, 'special'), 0, '一人では特別は貯まらない');
  s.turn = 7; // 夏の初め
  s.plans.kuro = { action: 'smith', until: 'cycle' };
  G.endTurn(s); // 工房主6 + クロ5 = 11
  assert.strictEqual(G.poolCount(s, 'special'), 0);
  G.getWorker(s, 'master').mood = 100; G.getWorker(s, 'kuro').mood = 100;
  G.endTurn(s); // 22 → 特別1、残り2
  assert.strictEqual(G.poolCount(s, 'special'), 1);
  assert.ok(s.pool.some((l) => l.tier === 'special' && l.owner === 'both'));
  assert.ok(s.fidget && s.log.some((l) => l.text.startsWith('クロ: ') && l.text.includes('特別')), 'クロがそわそわ');
  const r = G.makeItems(s, { base: 'pot', tier: 'special', count: 1 });
  assert.strictEqual(r.items[0].quality, 'special');
  assert.ok(r.items[0].traits.length >= 3, '素材に無い特性も付く');
  assert.ok(G.itemValue(r.items[0]) > G.itemValue(G.makeItem(s, 'pot', ['stone', null], [], 85)), '最高品質より値が付く');
});

test('質を足す: 1個にポイントを足すと評価額が少し上がる', () => {
  const s = openAll(G.newGame(65));
  s.money = 9999;
  pool(s, [{ owner: 'master', tier: 'normal', n: 4 }]);
  assert.strictEqual(G.makeOrderCheck(s, { base: 'sword', tier: 'normal', count: 1, extra: 2 }).need, 3);
  const a = G.makeItems(s, { base: 'sword', tier: 'normal', count: 1, extra: 2 }).items[0];
  assert.ok(a.bonus > 0.15);
  const base = { id: 1, base: 'sword', mats: ['iron'], traits: ['sturdy'], quality: 'normal' };
  assert.ok(G.itemValue(Object.assign({}, base, { bonus: 0.24 })) > G.itemValue(base));
});

test('依頼: 倉のポイントで作って納める。倉庫に合う品があれば、その分は作らない', () => {
  const s = openAll(G.newGame(66));
  s.money = 9999;
  s.requests = [{ id: 'tavern', due: 9, reward: 60 }];
  pool(s, [{ owner: 'master', tier: 'low', n: 5 }]);
  const t = G.makeItem(s, 'pot', ['stone', 'straw'], ['cheap'], 10); s.items.push(t);
  assert.strictEqual(G.requestOrder(s, 'tavern').count, 2, '安い鍋3つのうち1つは倉庫にある');
  const r = G.makeForRequest(s, 'tavern');
  assert.ok(r.delivered && !r.delivered.error, '作って納めた');
  assert.strictEqual(G.poolCount(s, 'low'), 3);
  assert.ok(!s.requests.length);
});

test('クロに任せる: 倉のポイントで作れる依頼を受けて作って納める。勝手に買う素材は割高', () => {
  const s = openAll(G.newGame(67));
  s.requests = [];
  s.offers = [{ id: 'carpenter', urgent: false, until: 9, reward: 105 }];
  s.settings.kuroPicks = true;
  s.settings.autoDeliver = true;
  s.materials.stone = 0;
  s.lots = s.lots.filter((l) => l.mat !== 'stone');
  pool(s, [{ owner: 'kuro', tier: 'low', n: 5 }]);
  const money = s.money;
  G.endTurn(s);
  assert.ok(s.log.some((l) => l.text.includes('受けといた')));
  assert.ok(s.log.some((l) => l.kind === 'trade' && l.text.includes('クロが素材を買い足した') && l.text.includes('割高')), '石を割高で買ってきた');
  assert.ok(s.log.some((l) => l.text.includes('大工に納品')), '作って納めた');
  assert.ok(s.money > money, 'それでも利益は出る');
  const s2 = openAll(G.newGame(68));
  s2.requests = []; s2.settings.kuroPicks = true;
  s2.offers = [{ id: 'carpenter', urgent: false, until: 9, reward: 105 }];
  G.endTurn(s2);
  assert.strictEqual(s2.requests.length, 0, 'ポイントが無ければ受けない');
});

test('家事: 部屋がきれいだと、体力の減りが少なくなる', () => {
  const s = quiet(G.newGame(69));
  s.home = 0;
  s.plans.master = { action: 'chores', until: 'cycle' };
  s.plans.kuro = { action: 'gather', until: 'cycle' };
  G.endTurn(s);
  assert.strictEqual(s.home, D.HOME.chores - D.HOME.decay);
  const k = G.getWorker(s, 'kuro');
  s.home = 100;
  const before = k.mood;
  G.endTurn(s);
  assert.strictEqual(before - k.mood, 2, '採取の-5が半分(-2.5を丸めて-2)');
});

test('腕が低い時にしか起きない出来事: 工房主の腕が上がっていると来ない', () => {
  const a = quiet(G.newGame(71));
  a.turn = 6; a.choice = null;
  G.endTurn(a);
  assert.strictEqual(a.choice, 'apprentice');
  G.resolveChoice(a, 0);
  assert.ok(G.getWorker(a, 'master').exp >= 2);
  const b = quiet(G.newGame(71));
  b.turn = 6; b.choice = null;
  G.getWorker(b, 'master').exp = 40;
  G.endTurn(b);
  assert.strictEqual(b.choice, null);
});

test('領主の品(高で作った剣と鎧)は売らないが、物納には納める', () => {
  const s = openAll(G.newGame(72));
  s.money = 9999;
  s.settings.autoLord = true; s.settings.autoSell = true;
  s.pool = [{ owner: 'master', tier: 'good', n: 2, turn: 1 }];
  const r = G.makeItems(s, { base: 'sword', tier: 'good', count: 2 });
  assert.ok(r.items.every((x) => x.forLord && x.quality === 'good'));
  assert.match(G.sellItem(s, r.items[0].id).error, /領主の品/);
  assert.strictEqual(G.sellSurplus(s).count, 0);
  G.endTurn(s);
  assert.strictEqual(s.lord.delivered.sword, 2, '良質の剣は物納に入る');
});

test('品質の数: 鍛冶の品は段階の中で、腕と足したポイントと炉で上がる。炉の足しは据える前に分かる', () => {
  const s = openAll(G.newGame(73));
  s.money = 9999;
  s.pool = [{ owner: 'master', tier: 'normal', n: 8, turn: 1 }];
  const a = G.makeItems(s, { base: 'sword', tier: 'normal', count: 1 }).items[0];
  assert.ok(a.score >= 30 && a.score <= 54, '普通は30〜54(' + a.score + ')');
  const f = { base: 'furnace', mats: ['stone'], traits: ['flammable'], quality: 'good' };
  assert.strictEqual(G.furnaceBonusOf(f), 4 + 2 * 4 + 4);
  s.furnace = f;
  const b = G.makeItems(s, { base: 'sword', tier: 'normal', count: 1, extra: 3 }).items[0];
  assert.ok(b.score > a.score, '炉と足したポイントで上がる');
  assert.ok(b.score <= 54, '段階は超えない');
  const c = G.makeItem(s, 'pot', ['stone', null], [], 42);
  assert.strictEqual(c.score, 42);
});

test('腕が上がると見直しの印が立ち、計画を変えるまで残る。変えたらそのターンの終わりに倒れる', () => {
  const s = quiet(G.newGame(74));
  s.planOpen = false;
  s.turn = 4;
  G.getWorker(s, 'master').exp = 8; // 腕4へ
  G.endTurn(s);
  assert.strictEqual(s.turn, 5);
  assert.strictEqual(G.planEditable(s), true);
  assert.ok(s.log.some((l) => l.text.includes('工房主の腕が4に上がった')));
  G.endTurn(s);
  G.endTurn(s);
  assert.strictEqual(G.planEditable(s), true, '変えないうちは、何ターンたっても残る(作者「タイミング逃すと変えるタイミングがない」)');
  assert.strictEqual(G.setSmithPlan(s, 'master', { normal: 4 }), null, '腕4なら12まで');
  assert.strictEqual(G.setSmithPlan(s, 'master', { normal: 3, low: 3 }), null, '同じターンなら何度でも変えられる');
  G.endTurn(s);
  assert.strictEqual(G.planEditable(s), false);
});

test('季節が変わると見直しの印が立つ', () => {
  const s = quiet(G.newGame(75));
  s.planOpen = false;
  s.turn = D.SEASONS[0].turns;
  G.endTurn(s);
  assert.strictEqual(G.seasonOf(s.turn).name, '夏');
  assert.strictEqual(G.planEditable(s), true);
  assert.match(s.planWhy, /夏になった/);
});

test('役割が無くて休んでいる人は、体力が満ちても毎ターン止めない', () => {
  const s = quiet(G.newGame(76));
  const w = G.getWorker(s, 'kuro');
  w.mood = 100;
  s.plans.kuro = { action: 'smith', until: 'count1', progress: 0 };
  G.endTurn(s);
  assert.strictEqual(s.roleEnded.length + s.log.filter((l) => l.text.includes('クロの役割が終わった')).length > 0, true);
  const ended = () => s.log.filter((l) => l.text.includes('クロの役割が終わった')).length;
  const before = ended();
  for (let i = 0; i < 4; i++) G.endTurn(s);
  assert.strictEqual(ended(), before, '体力が満ちたで、何度も終わらない');
});

test('旅行は全員で行き、費用は1人ずつ。帰ったら前の仕事に戻る', () => {
  const s = quiet(G.newGame(77));
  s.turn = 10;
  G.checkJoins(s);
  s.plans.kuro = { action: 'smith', until: 'cycle', progress: 0 };
  s.plans.neiro = { action: 'gather', until: 'cycle', progress: 0 };
  s.workers.forEach((w) => { w.mood = 60; });
  const money = s.money;
  assert.strictEqual(G.setPlan(s, 'master', { action: 'rest', place: 'spa' }), null);
  assert.ok(['kuro', 'neiro'].every((id) => s.plans[id].place === 'spa'));
  G.endTurn(s);
  const spent = -(s.history[s.history.length - 1].flow.rest || 0);
  assert.strictEqual(spent, D.VACATIONS.spa.cost * 3, '3人分');
  // 旅行は1回(1週)で帰る(作者 12/31「旅行は一回で止まるべき」)。体力が満ちていなくても帰る
  assert.strictEqual(s.plans.neiro.action, 'gather', 'ねいろは採取に戻る');
  assert.strictEqual(s.plans.kuro.action, 'smith', 'クロは鍛冶に戻る');
  assert.ok(s.money < money);
});

test('素材を選んで作れる', () => {
  const s = openAll(G.newGame(75));
  s.money = 9999;
  s.pool = [{ owner: 'master', tier: 'low', n: 2, turn: 1 }];
  const r = G.makeItems(s, { base: 'pot', tier: 'low', count: 1, mats: ['iron', 'wood'] });
  assert.deepStrictEqual(r.items[0].mats, ['iron', 'wood']);
});

test('鍛冶の計画: 腕を超える計画は何週かで1回り。順を選べ、ほかの役割の間も進みは残り、余った腕は次の回りへ', () => {
  const s = quiet(G.newGame(83));
  s.pool = [];
  const master = G.getWorker(s, 'master');
  master.exp = 24; // 腕6で1週に9
  master.mood = 100;
  // 作者「高いものから作る、低い方から作るを選べて、前半やって、調べ物しばらくやって、その後後半やる」
  assert.strictEqual(G.setSmithPlan(s, 'master', { low: 3, normal: 4 }), null, '15は腕の9を超えてもよい');
  assert.strictEqual(G.setSmithOrder(s, 'master', 'low'), null);
  assert.deepStrictEqual(G.planSeq(s, 'master'), ['low', 'low', 'low', 'normal', 'normal', 'normal', 'normal']);
  s.plans.master = { action: 'smith', until: 'cycle' };
  s.plans.kuro = { action: 'rest', until: 'cycle' };
  G.endTurn(s);
  assert.strictEqual(G.poolCount(s, 'low'), 3, '低い方から: 1週目に低3と');
  assert.strictEqual(G.poolCount(s, 'normal'), 2, '普2(9まで)');
  assert.strictEqual(s.smithProg.master, 9);
  s.plans.master = { action: 'research', until: 'cycle' };
  G.endTurn(s);
  assert.strictEqual(s.smithProg.master, 9, '調べものの間も進みは残る');
  s.plans.master = { action: 'smith', until: 'cycle' };
  master.mood = 100;
  G.endTurn(s);
  assert.strictEqual(G.poolCount(s, 'normal'), 4, '戻ると続きから: 残りの普2');
  assert.strictEqual(G.poolCount(s, 'low'), 6, '余った腕3は次の回りの頭(低3)へ(作者「ゲーマーのストレスになりそう」)');
  assert.strictEqual(s.smithProg.master, 3);
});

test('鍛冶の計画: 打っている途中に変えると次の回りから。今すぐにすると作り途中は捨てる', () => {
  const s = quiet(G.newGame(85));
  s.pool = [];
  const master = G.getWorker(s, 'master');
  master.exp = 24; // 腕6で1週に9
  master.mood = 100;
  assert.strictEqual(G.setSmithPlan(s, 'master', { low: 3, normal: 4 }), null);
  s.smithProg.master = 6;
  s.turn = 13; // 夏の初め
  // 作者「計画を変更する場合は次の作業から採用すると、作り途中は破棄して今すぐ新しい計画に取り掛かるが選べる方が良い」
  assert.strictEqual(G.setSmithPlan(s, 'master', { low: 6, normal: 3 }), null);
  assert.deepStrictEqual(s.smithPlan.master, { low: 3, normal: 4 }, '今の回りはそのまま');
  assert.deepStrictEqual(s.smithNext.master.alloc, { low: 6, normal: 3 }, '次の回りから');
  assert.strictEqual(s.smithProg.master, 6);
  assert.strictEqual(G.setSmithOrder(s, 'master', 'low'), null);
  assert.strictEqual(s.smithNext.master.order, 'low', '順も次の回りから');
  s.plans.master = { action: 'smith', until: 'cycle' };
  s.plans.kuro = { action: 'rest', until: 'cycle' };
  G.endTurn(s);
  assert.deepStrictEqual(s.smithPlan.master, { low: 6, normal: 3 }, '回りの切れ目で入れ替わる');
  assert.strictEqual(s.smithNext.master, null);
  assert.strictEqual(s.smithProg.master, 0 + 9 - 9, '残り9で前の回りを打ち終え、新しい計画は頭から');
  s.turn = 13;
  s.smithProg.master = 5;
  assert.strictEqual(G.setSmithPlan(s, 'master', { normal: 2 }), null);
  assert.strictEqual(G.applyNextNow(s, 'master'), null);
  assert.deepStrictEqual(s.smithPlan.master, { normal: 2 });
  assert.strictEqual(s.smithProg.master, 0, '今すぐ替えると作り途中は捨てる');
  assert.match(G.applyNextNow(s, 'master'), /ない/);
  assert.strictEqual(G.setSmithPlan(s, 'master', { normal: 2 }), null);
  assert.strictEqual(s.smithNext.master, null, '同じ計画なら何も変わらない');
});

test('鍛冶の計画: 最高(10)は1週で打ちきれなくても、続きを次の週に打てる', () => {
  const s = quiet(G.newGame(84));
  s.pool = [];
  const master = G.getWorker(s, 'master');
  master.exp = 24; // 腕6で最高が開く。1週に9
  assert.strictEqual(G.smithCap(s, master), 9);
  s.plans.master = { action: 'smith', until: 'cycle' };
  s.plans.kuro = { action: 'rest', until: 'cycle' };
  assert.strictEqual(G.setSmithPlan(s, 'master', { low: 5, best: 1 }), null);
  assert.strictEqual(G.setSmithOrder(s, 'master', 'low'), null);
  master.mood = 100;
  G.endTurn(s);
  assert.strictEqual(G.poolCount(s, 'low'), 5);
  assert.strictEqual(G.poolCount(s, 'best'), 0, '最高はまだ途中');
  const pr = G.smithProgress(s, 'master');
  assert.deepStrictEqual([pr.tier, pr.part, pr.cost], ['best', 4, 10]);
  assert.ok(s.log.some((l) => /最高は 4\/10/.test(l.text)));
  master.mood = 100;
  G.endTurn(s);
  assert.strictEqual(G.poolCount(s, 'best'), 1, '次の週に続きを打って最高1');
  assert.strictEqual(G.poolCount(s, 'low'), 8, '余った3は次の回りの低3へ');
});

test('選ぶ休み: 自宅・旅行(全員)・森・町。夏にクロが海へ旅行すると「群れのクロの海」が1回だけ起きる', () => {
  // 作者「休むは自宅で休む(へとへとの場合はこれ)、工房占めて旅行(全員)、森を探索、町を探索みたいにして、休みながらなにかイベント起こせるとよい」
  const s = quiet(G.newGame(86));
  s.money = 500;
  assert.strictEqual(G.placeOpen(s, 'sea'), false, '春は海に行けない');
  assert.strictEqual(G.placeOpen(s, 'spa'), true);
  assert.match(G.setPlan(s, 'kuro', { action: 'rest', place: 'moon' }), /知らない行き先/);
  assert.strictEqual(G.setPlan(s, 'kuro', { action: 'rest', place: 'sea', until: 'full' }), null);
  assert.strictEqual(s.plans.master.place, 'sea', '旅行は全員で行く');
  G.getWorker(s, 'kuro').mood = 10;
  G.endTurn(s);
  assert.ok(s.log.some((l) => l.text.includes('旅行: 海は今の季節は行けない。自宅で休んだ')));
  assert.strictEqual(s.choice, null);
  s.turn = 13; // 夏の初め
  s.choice = null;
  G.setPlan(s, 'kuro', { action: 'rest', place: 'sea', until: 'full' });
  G.getWorker(s, 'kuro').mood = 10;
  G.getWorker(s, 'master').mood = 10;
  const money = s.money;
  G.endTurn(s);
  assert.ok(s.log.some((l) => l.text.startsWith('クロ: 旅行: 海(工房は閉めた)(' + D.VACATIONS.sea.cost + '銀貨)')));
  assert.ok(s.log.some((l) => l.text.startsWith('工房主: 旅行: 海')));
  assert.strictEqual(s.choice, 'card:sea-kuro-crowd', 'カードは選ぶ場面として出る(自動はここで止まる)');
  const c = G.choiceDef(s.choice);
  assert.strictEqual(c.card.art.slot, 'sea-kuro-crowd');
  const lots = s.lots.length;
  assert.strictEqual(G.resolveChoice(s, 0), null);
  assert.strictEqual(s.lots.length, lots + 1, '貝殻から珍しい素材');
  assert.ok(s.money < money + 50);
  G.setPlan(s, 'kuro', { action: 'rest', place: 'sea', until: 'full' });
  G.getWorker(s, 'kuro').mood = 10;
  G.endTurn(s);
  assert.notStrictEqual(s.choice, 'card:sea-kuro-crowd', '1回だけ');
});

test('選ぶ休み: 森と町の探索は、休みは少なめで、たまに出来事が起きる。へとへとの休みは自宅', () => {
  let forest = 0;
  let town = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = quiet(G.newGame(seed));
    s.money = 500;
    G.setPlan(s, 'kuro', { action: 'rest', place: 'forest', until: 'full' });
    G.setPlan(s, 'master', { action: 'rest', place: 'town', until: 'full' });
    G.getWorker(s, 'kuro').mood = 10;
    G.getWorker(s, 'master').mood = 10;
    G.endTurn(s);
    if (s.choice === 'card:forest-acorn-hut') forest++;
    if (s.choice === 'card:town-street-rumor') town++;
    if (seed === 1) assert.ok(G.getWorker(s, 'kuro').mood < 10 + 18, '探索は自宅より戻りが少ない');
  }
  assert.ok(forest > 0 && forest < 20, '森の出来事はたまに: ' + forest);
  assert.ok(town > 0, '町の出来事も起きる: ' + town);
  const t = quiet(G.newGame(90));
  t.plans.kuro = { action: 'smith', until: 'cycle', resting: true };
  G.endTurn(t);
  assert.ok(t.log.some((l) => l.text.startsWith('クロ: 疲れたので、休んだ')), 'へとへとの時は自宅');
});

test('採取の腕: 拾った数で上がり、量と個性のLvが上がりやすくなる。個性のLvは品質の数に効く', () => {
  // 作者「採取は採取レベル作りましょうか」「採取の量と質が変わる。素材の個性にもLvをつける 丈夫Lv1とか それが上がりやすくなる」
  const w = { gatherExp: 0 };
  assert.strictEqual(G.gatherLv(w), 1);
  w.gatherExp = D.GATHER.expPerLv * 3;
  assert.strictEqual(G.gatherLv(w), 4);
  const s = openAll(G.newGame(91));
  let lv2 = 0;
  for (let i = 0; i < 200; i++) { const lot = G.gatherOne(s, 'iron', 6); if (lot && lot.lv >= 2) lv2++; }
  let lv2low = 0;
  for (let i = 0; i < 200; i++) { const lot = G.gatherOne(s, 'iron', 1); if (lot && lot.lv >= 2) lv2low++; }
  assert.strictEqual(lv2low, 0, '腕1ではLv1だけ');
  assert.ok(lv2 > 20, '腕6ならLv2以上がよく出る: ' + lv2);
  const lot = G.addLot(s, 'stone', ['sturdy'], 3);
  assert.match(G.lotName(lot), /\(Lv3\)/);
  // 個性Lv3の良い個性で作ると、品質の数が上がる
  const make = (lv) => {
    const t = openAll(G.newGame(92));
    t.money = 9999;
    t.pool = [{ owner: 'master', tier: 'normal', n: 1, turn: 1 }];
    t.materials.stone = 0; t.lots = [];
    G.addLot(t, 'stone', ['warm'], lv);
    return G.makeItems(t, { base: 'brick', tier: 'normal', count: 1, mats: ['stone', null], aim: 'warm' }).items[0];
  };
  assert.ok(make(3).score > make(1).score, 'Lv3の方が品質の数が高い');
  const g = quiet(G.newGame(93));
  G.setPlan(g, 'master', { action: 'gather', until: 'cycle' });
  for (let i = 0; i < 6; i++) { G.getWorker(g, 'master').mood = 100; G.endTurn(g); }
  assert.ok(G.getWorker(g, 'master').gatherExp > 0, '拾うと採取の経験が入る');
});

test('イベント指示カード: カードの形がそろっている(足したカードもここで確かめる)', () => {
  D.EVENT_CARDS.forEach((c) => {
    assert.ok(c.id && c.title, '名前');
    assert.ok(c.when && (!c.when.place || D.VACATIONS[c.when.place]), c.id + ': 行き先がある');
    assert.ok(c.art && c.art.slot, c.id + ': 絵の枠');
    assert.ok(Array.isArray(c.lines) && c.lines.length, c.id + ': 文の枠');
    assert.ok(c.choices.length >= 1 && c.choices.every((o) => o.label && o.effect), c.id + ': 選択肢');
  });
});

test('難しさより下の段階では作れない: 剣は普以上。依頼も普以上で作る', () => {
  // 作者「普通の品質のものも、低の鍛治ポイントで作れてしまい依頼はこなせる」
  const s = openAll(G.newGame(87));
  s.money = 9999;
  s.pool = [{ owner: 'master', tier: 'low', n: 20, turn: 1 }];
  assert.match(G.makeItems(s, { base: 'sword', tier: 'low', count: 1 }).error, /剣は普以上のポイントで作る/);
  assert.strictEqual(G.makeItems(s, { base: 'pot', tier: 'low', count: 1 }).error, undefined, '鍋は低で作れる');
  assert.strictEqual(G.minTierFor('sword', 'low'), 'normal');
  assert.strictEqual(G.minTierFor('sword', 'good'), 'good');
  assert.strictEqual(G.minTierFor('pot', undefined), 'low');
});

test('クロは経験を共有する: 工房主のポイントを使うと、クロにも経験が少し入る', () => {
  const s = openAll(G.newGame(88));
  s.money = 9999;
  s.pool = [{ owner: 'master', tier: 'normal', n: 4, turn: 1 }];
  const k = G.getWorker(s, 'kuro');
  const before = k.exp;
  G.makeItems(s, { base: 'sword', tier: 'normal', count: 4 });
  assert.ok(Math.abs(k.exp - before - 4 * 3 * D.SMITH.expPerPoint * D.SMITH.kuroShare) < 1e-9);
});

test('領主の品(高のポイント)には、逸品の個性「紋章入り」が付く', () => {
  const s = openAll(G.newGame(94));
  s.money = 9999;
  s.pool = [{ owner: 'master', tier: 'good', n: 2, turn: 1 }];
  const r = G.makeItems(s, { base: 'sword', tier: 'good', count: 1 });
  assert.strictEqual(r.error, undefined);
  assert.ok(r.items[0].traits.includes('crest'));
  assert.match(r.items[0].name, /紋章入り/);
});

test('素材の個性のLvは品物に残る', () => {
  const s = openAll(G.newGame(95));
  s.money = 9999;
  s.pool = [{ owner: 'master', tier: 'normal', n: 1, turn: 1 }];
  s.materials.stone = 0; s.lots = [];
  G.addLot(s, 'stone', ['warm'], 2);
  const it = G.makeItems(s, { base: 'brick', tier: 'normal', count: 1, mats: ['stone', null], aim: 'warm' }).items[0];
  assert.ok(it.traits.includes('warm'), it.name);
  assert.strictEqual(G.traitLvOf(it, 'warm'), 2);
});

test('ねいろのお手伝い: 途中から来て、家事と採取ができる。鍛冶はできない', () => {
  // 作者「途中でねいろがお手伝いにくる。鍛冶はできないが家事と採取はできる」
  const s = quiet(G.newGame(96));
  assert.strictEqual(G.getWorker(s, 'neiro'), undefined, '最初はいない');
  const join = D.WORKERS.find((w) => w.id === 'neiro').joinTurn;
  while (s.turn < join) { if (s.choice) G.resolveChoice(s, 0); G.endTurn(s); }
  assert.ok(G.getWorker(s, 'neiro'), join + 'ターン目に来る');
  assert.ok(s.log.some((l) => l.text.startsWith('ねいろがお手伝いに来た')));
  assert.match(G.setPlan(s, 'neiro', { action: 'smith' }), /鍛冶はできない/);
  assert.strictEqual(G.setPlan(s, 'neiro', { action: 'chores', until: 'cycle' }), null);
  const home = s.home;
  if (s.choice) G.resolveChoice(s, 0);
  G.endTurn(s);
  assert.ok(s.log.some((l) => l.text.startsWith('ねいろ: 家事をした')));
  assert.ok(s.home >= home - D.HOME.decay);
});

test('週ごとの記録: 1週1行、お金の出入りの合計が所持金と合う、CSVで書き出せる', () => {
  const s = G.newGame(11);
  for (let i = 0; i < D.TOTAL_TURNS; i++) {
    if (s.choice) G.resolveChoice(s, 0);
    G.endTurn(s);
  }
  assert.strictEqual(s.history.length, D.TOTAL_TURNS);
  assert.deepStrictEqual(s.history.map((h) => h.turn), Array.from({ length: D.TOTAL_TURNS }, (_, i) => i + 1));
  const r = G.report(s);
  assert.strictEqual(r.startMoney + r.income - r.spend, s.money, '帳面の出入りと所持金が合わない');
  assert.strictEqual(s.history[s.history.length - 1].money, s.money);
  const csv = G.historyCsv(s).trim().split('\n');
  assert.strictEqual(csv.length, D.TOTAL_TURNS + 1);
  assert.match(csv[0], /^週,季節,所持金,入り,出,市場の売上/);
  // ねいろが来た週は節目に残る。来たばかりの腕は「上がった」に数えない
  const join = D.WORKERS.find((w) => w.id === 'neiro').joinTurn;
  const marks = r.steps.filter((x) => x.turn === join).map((x) => x.text);
  assert.ok(marks.includes('ねいろがお手伝いに来た'), marks.join(' / '));
  assert.ok(!r.steps.some((x) => x.text.startsWith('ねいろの腕が')));
});

test('記録: いちばん高く売れた品が残る', () => {
  const s = openAll(G.newGame(5));
  const a = G.makeItem(s, 'pot', ['iron', 'wood'], [], 40);
  const b = G.makeItem(s, 'sword', ['iron', 'wood'], [], 60);
  s.items.push(a, b);
  const ra = G.sellItem(s, a.id);
  const rb = G.sellItem(s, b.id);
  const best = Math.max(ra.price, rb.price);
  assert.strictEqual(s.records.bestSale.amount, best);
  assert.strictEqual(s.week.flow.sell, ra.price + rb.price);
  assert.strictEqual(s.week.flow.tax, -(ra.tax + rb.tax));
});

test('相手ごとのお金: 給料と税は領主、売上は市場、素材は町の店。合計は帳面と合う', () => {
  const s = openAll(G.newGame(12));
  const a = G.makeItem(s, 'sword', ['iron', 'wood'], [], 60);
  s.items.push(a);
  const sold = G.sellItem(s, a.id);
  G.buyMaterial(s, 'iron', 2);
  G.endTurn(s);
  const r = G.report(s);
  const by = Object.fromEntries(r.parties.map((p) => [p.id, p]));
  assert.strictEqual(by.market.got, sold.price);
  assert.strictEqual(by.lord.got, G.salaryOf ? s.history[0].flow.salary : by.lord.got);
  assert.strictEqual(by.lord.paid, sold.tax);
  assert.strictEqual(by.shops.paid, D.MATERIALS.iron.price * 2 + D.ECONOMY.snackCost);
  const got = r.parties.reduce((x, p) => x + p.got, 0);
  const paid = r.parties.reduce((x, p) => x + p.paid, 0);
  assert.strictEqual(D.ECONOMY.startMoney + got - paid, s.money);
  assert.strictEqual(G.partyName('market'), '市場');
  assert.strictEqual(G.partyOf('行商人'), 'peddler');
});

test('お題の情報: 何もしなくても週に5%ずつ分かる。調べた分は先に進んだまま', () => {
  const s = quiet(G.newGame(31));
  s.quest.active = true;
  const all = G.questPieces(null).length;
  for (let i = 0; i < 6; i++) G.naturalStudy(s);
  assert.strictEqual(s.quest.known.length, Math.floor(6 * D.QUEST_STUDY.naturalRate * all + 1e-9), '6週で3割');
  s.quest.known = G.questPieces(null).slice(0, 4); // 調べて4つ分かっていれば
  G.naturalStudy(s);
  assert.strictEqual(s.quest.known.length, 4, '自然の分が追いつくまでは増えない');
  for (let i = 0; i < 20; i++) G.naturalStudy(s);
  assert.strictEqual(s.quest.known.length, all, '20週でぜんぶ(直前には分かる)');
});

test('お題の情報: ギルドに頼むと、1依頼で1つ必ず分かる', () => {
  const s = openAll(G.newGame(32));
  s.quest.active = true;
  s.workers.forEach((w) => { w.mood = 100; });
  const money = s.money;
  assert.ok(G.askGuildStudy(s).ok);
  assert.ok(G.askGuildStudy(s).ok);
  assert.strictEqual(s.money, money - D.QUEST_STUDY.guildFee * 2);
  const before = s.quest.known.length;
  const nat = Math.floor((D.QUEST_STUDY.naturalRate) * G.questPieces(null).length + 1e-9);
  G.endTurn(s);
  assert.strictEqual(s.quest.known.length >= before + 2, true, '2つ頼んで2つ');
  assert.ok(s.log.some((l) => l.text.includes('ギルドの調べ')));
  assert.ok(nat >= 0);
  assert.strictEqual(G.report(s).parties.find((p) => p.id === 'guild').paid, D.QUEST_STUDY.guildFee * 2);
});

test('領主の品が終わると、計画から高が外れて見直せる。倉の高は普として使える(12/31 遊んだ感想)', () => {
  const s = openAll(G.newGame(91));
  s.turn = 6;
  s.smithPlan.master = { normal: 1, good: 2 };
  s.pool = [{ owner: 'master', tier: 'good', n: 2, turn: 5 }];
  s.planOpen = false; s.planWhy = null;
  s.lord.done = true;
  // 前の作り: 高が残ったままだと、計画の見直しがぜんぶ「高はまだ使えない」で止まっていた
  assert.ok(G.closeLordTiers(s));
  assert.deepStrictEqual(s.smithPlan.master, { normal: 1 });
  assert.strictEqual(G.poolCount(s, 'good'), 0);
  assert.strictEqual(G.poolCount(s, 'normal'), 2);
  assert.strictEqual(G.planEditable(s), true, '計画を見直せる印が立つ');
  assert.strictEqual(G.setSmithPlan(s, 'master', { normal: 2 }), null);
  assert.match(G.setSmithPlan(s, 'master', { normal: 2, good: 1 }), /高はまだ使えない/, '閉じた段階を増やすのは止める');
});

test('閉じた段階が計画に残っていても、ほかの段階は直せる', () => {
  const s = openAll(G.newGame(92));
  s.smithPlan.master = { low: 1, good: 1 };
  s.lord.failed = true; // 閉じたが、まだ外していない
  s.planOpen = true;
  assert.strictEqual(G.setSmithPlan(s, 'master', { low: 2, good: 1 }), null);
  assert.deepStrictEqual(s.smithPlan.master, { low: 2 });
});

test('物納を果たすと、その場で高を外す', () => {
  const s = openAll(G.newGame(93));
  s.smithPlan.master = { good: 1 };
  for (let i = 0; i < 4; i++) s.items.push(G.makeItem(s, 'sword', ['iron', 'wood'], [], 40), G.makeItem(s, 'armor', ['iron', 'fur'], [], 40));
  assert.strictEqual(G.deliverLord(s, s.items.map((x) => x.id)).done, true);
  assert.deepStrictEqual(s.smithPlan.master, {});
  assert.ok(s.log.some((l) => l.text.includes('計画から高を外した')));
});

test('クロに任せても、倉に残す分には手を付けない(12/31 遊んだ感想)', () => {
  const s = openAll(G.newGame(94));
  s.money = 9999;
  s.pool = [{ owner: 'master', tier: 'normal', n: 4, turn: 1 }];
  s.offers = []; s.requests = [];
  const def = D.TOWN_REQUESTS.find((r) => !r.tier || r.tier === 'normal');
  s.requests.push({ id: def.id, due: s.turn + 5 });
  const o = G.requestOrder(s, def.id);
  assert.ok(o.count > 0 && o.count <= 4);
  // 普を全部残すように言うと、作らない
  assert.strictEqual(G.setKuroKeep(s, 'normal', 4), null);
  s.pool = [{ owner: 'master', tier: o.tier, n: 4, turn: 1 }];
  G.setKuroKeep(s, o.tier, 4);
  G.kuroPick(s);
  assert.strictEqual(G.poolCount(s, o.tier), 4, '残す分はそのまま');
  // 残す分を0にすると、作る
  G.setKuroKeep(s, o.tier, 0);
  G.kuroPick(s);
  assert.ok(G.poolCount(s, o.tier) < 4, '残す分が無ければ使う');
});

test('倉があふれそうな週の前に、クロが一言言う(1回だけ)', () => {
  const s = quiet(G.newGame(95));
  const master = G.getWorker(s, 'master');
  s.smithPlan.master = { low: 10 };
  s.plans.master = { action: 'smith', until: 'cycle', progress: 0 };
  master.mood = 90;
  s.pool = [{ owner: 'master', tier: 'low', n: D.SMITH.poolCap - 1, turn: 1 }];
  G.endTurn(s);
  const warns = () => s.log.filter((l) => l.text.includes('倉、来週あふれる')).length;
  assert.strictEqual(warns(), 1);
  assert.strictEqual(s.poolWarnAt, s.turn);
  G.endTurn(s);
  assert.strictEqual(warns(), 1, 'あふれそうなままなら、言い直さない');
});
