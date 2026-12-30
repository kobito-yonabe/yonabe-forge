// 素朴な遊び手を14ターン動かして、数字の釣り合いを見る(調整用)。
// 使い方: node scripts/sim.js [回数] [遊び方]
// 遊び方(12/29 貯めて後で作る形): 'self' = 掲示板から自分で選ぶ、'kuro' = クロに任せる、'sell' = 依頼を受けずに作って売るだけ、'rest' = 休むだけ
// どの遊び方も(休むだけ以外は)、季節の計画は最初のまま(工房主 低9・普2、クロ 低3)。物納の剣と鎧は普で作り、余ったポイントは毎ターン使い切って売る
const D = require('../src/data.js');
const G = require('../src/game.js');

const style = process.argv[3] || 'self';

function spendForLord(s) {
  if (!s.unlocked.lord || s.lord.done || s.lord.failed) return;
  Object.keys(D.LORD_ORDER.needs).forEach((b) => {
    if (!s.unlocked.bases.includes(b)) return;
    const have = s.items.filter((x) => x.base === b && G.lordEligible(x) && G.autoUsable(s, x, 'lord')).length;
    const need = D.LORD_ORDER.needs[b] - s.lord.delivered[b] - have;
    const n = Math.min(need, G.poolCount(s, 'normal'));
    if (n > 0) G.makeItems(s, { base: b, tier: 'normal', count: n });
  });
}
function spendRest(s) {
  // 残りは使い切る(貯めても経験にならず、あふれるので)。普は剣、低は鍋
  const nn = G.poolCount(s, 'normal');
  if (nn > 0) G.makeItems(s, { base: 'sword', tier: 'normal', count: nn });
  const nl = G.poolCount(s, 'low');
  if (nl > 0) G.makeItems(s, { base: 'pot', tier: 'low', count: nl });
}

function playOnce(seed) {
  const s = G.newGame(seed);
  if (style === 'kuro') s.settings.kuroPicks = true;
  if (style === 'rest') { G.setPlan(s, 'master', { action: 'rest' }); G.setPlan(s, 'kuro', { action: 'rest' }); s.settings.autoSell = false; }
  while (!s.over) {
    if (s.choice) G.resolveChoice(s, 0) && G.resolveChoice(s, 1);
    if (style === 'self') {
      // 倉のポイントで作れる依頼を、報酬の良い順に受けて作る
      s.offers.slice().sort((a, b) => b.reward - a.reward).forEach((o) => {
        const def = G.requestDef(o.id);
        if (s.requests.length >= D.REQUEST_BOARD.limit || G.offerLocked(s, def)) return;
        if (G.pointsAvail(s, def.tier || 'low', false) < def.count) return;
        if (!G.acceptRequest(s, o.id)) G.makeForRequest(s, o.id);
      });
      s.requests.slice().forEach((r) => { if (!G.makeOrderCheck(s, G.requestOrder(s, r.id)).error) G.makeForRequest(s, r.id); });
    }
    if (style !== 'rest') {
      spendForLord(s);
      if (style !== 'kuro') spendRest(s);
      if (s.settings.autoSell) G.sellSurplus(s);
      if (!s.board.some((b) => b.status === 'posted') && s.money > 200) G.postBoard(s, s.turn % 2 ? 'fur' : 'deep');
    }
    G.endTurn(s);
    if (style === 'kuro' && !s.over) { spendForLord(s); }
    if (style === 'kuro' && !s.over && G.poolValue(s) > D.SMITH.poolCap * 0.6) spendRest(s); // クロに任せる時は、あふれそうな時だけ売り物にする
  }
  return s;
}

const n = Number(process.argv[2] || 20);
const rows = [];
for (let i = 1; i <= n; i++) rows.push(playOnce(i));
const avg = (f) => Math.round(rows.reduce((a, s) => a + f(s), 0) / rows.length);
console.log('回数', n, ' 遊び方', style);
console.log('こなした依頼(平均)', avg((s) => s.stats.requestsDone), ' 最大', Math.max(...rows.map((s) => s.stats.requestsDone)), ' ランク', rows.map((s) => G.rankOf(s)).join(''));
console.log('最後の銀貨(平均)', avg((s) => s.money), ' 最小', Math.min(...rows.map((s) => s.money)), ' 最大', Math.max(...rows.map((s) => s.money)));
console.log('売り上げ(平均)', avg((s) => s.stats.sales), ' 納税', avg((s) => s.stats.taxed));
console.log('作った数', avg((s) => s.stats.made), ' 改善', avg((s) => s.stats.improved), ' 納品', avg((s) => s.stats.delivered));
console.log('物納達成', rows.filter((s) => s.lord.done).length + '/' + n, ' お題達成', rows.filter((s) => s.quest.done).length + '/' + n, ' お題で分かった数(平均)', avg((s) => s.quest.known.length));
console.log('あふれたターン(平均)', avg((s) => s.log.filter((l) => l.text.includes('あふれて')).length));
console.log('評判(平均) 領主', avg((s) => s.rep.lord), ' 町', avg((s) => s.rep.town), ' 外', avg((s) => s.rep.outer));
console.log('クロの腕(最後、平均)', avg((s) => G.skillOf(s.workers[1])), ' 工房主', avg((s) => G.skillOf(s.workers[0])));
