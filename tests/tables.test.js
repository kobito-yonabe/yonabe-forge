// ゲームの表(data/tables/*.csv)の確かめ。抜け・ID重複・表どうしのつながりを見る
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const B = require('../scripts/build-tables.js');
const D = require('../src/data.js');

test('CSV に問題が無く、src/tables.js は CSV から作ったものと同じ', () => {
  const { tables, errors } = B.buildTables(B.DIR);
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(fs.readFileSync(B.OUT, 'utf8'), B.render(tables), 'node scripts/build-tables.js で作り直して');
});

test('CSV 読み: 囲んだ枠の , と "" と改行、先頭の BOM', () => {
  const rows = B.parseCsv('\uFEFFid,name,note\r\na,"鉄,石","言う""こと""\n2行目"\n\n');
  assert.deepStrictEqual(rows, [{ _line: 2, id: 'a', name: '鉄,石', note: '言う"こと"\n2行目' }]);
});

function brokenDir(edit) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tables-'));
  fs.readdirSync(B.DIR).forEach((f) => fs.copyFileSync(path.join(B.DIR, f), path.join(dir, f)));
  edit(dir);
  return dir;
}
const add = (d, f, line) => fs.appendFileSync(path.join(d, f + '.csv'), line + '\n');

test('ID の重なり・空の列・つながりの切れを見つける', () => {
  const dir = brokenDir((d) => {
    add(d, 'materials', 'iron,鉄2,5,heavy|nosuch,sturdy,');
    add(d, 'products', 'axe,base,,,fight,10,normal,gold,-,,,,');
    add(d, 'requests', 'ghost,town,幽霊,nobody,何か,spear,1,,,10,,,,,,');
    add(d, 'event_lines', 'no-card,1,だれもいない');
    add(d, 'event_choices', 'sea-kuro-crowd,9,泳ぐ,泳いだ,swim:3');
    add(d, 'short_events', 'x-1,nosuch-group,,何か,,,');
  });
  const { errors } = B.buildTables(dir);
  const has = (s) => assert.ok(errors.some((e) => e.includes(s)), s + '\n' + errors.join('\n'));
  has('「iron」が2行目と重なっている');
  has('traits「nosuch」が traits.csv に無い');
  has('products.csv 11行目: name が空');
  has('slot「gold」が materials.csv に無い');
  has('client「nobody」が townsfolk.csv・organizations.csv・adventurers.csv に無い');
  has('base「spear」が products.csv の基本形に無い');
  has('event「no-card」が events.csv に無い');
  has('effect は');
  has('group は');
});

test('売る版の名前(release_name)は --release の時だけ表示名になる', () => {
  const dir = brokenDir((d) => {
    const f = path.join(d, 'products.csv');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('honyaku-cognac,mythic,翻訳コニャック,,', 'honyaku-cognac,mythic,翻訳コニャック,通訳の酒,'));
  });
  assert.strictEqual(B.buildTables(dir).tables.MYTHIC['honyaku-cognac'].name, '翻訳コニャック');
  assert.strictEqual(B.buildTables(dir, { release: true }).tables.MYTHIC['honyaku-cognac'].name, '通訳の酒');
});

test('レア度は並から神話級まで6段、試作は逸品まで', () => {
  const R = D.RARITIES;
  assert.deepStrictEqual(Object.values(R).map((r) => r.name), ['並', '上物', '逸品', '国宝級', '伝説級', '神話級']);
  assert.deepStrictEqual(Object.keys(R).filter((k) => !R[k].nameOnly), ['normal', 'rare', 'super']);
});

test('表の中身がコードの決まりと合う(段階・ランク・休みの行き先・数字の調整)', () => {
  const tiers = D.TIERS.map((x) => x.id);
  const ranks = D.RANKS.map((x) => x.id);
  D.TOWN_REQUESTS.forEach((r) => {
    if (r.tier) assert.ok(tiers.includes(r.tier), r.id + ' の tier');
    if (r.rank) assert.ok(ranks.includes(r.rank), r.id + ' の rank');
  });
  D.EVENT_CARDS.forEach((c) => { if (c.when.place) assert.ok(D.VACATIONS[c.when.place], c.id + ' の place'); });
  assert.ok(tiers.includes(D.SMITH.recipeTier));
  ['ECONOMY', 'SMITH', 'GATHER', 'HOME', 'REQUEST_BOARD', 'RESEARCH'].forEach((g) => assert.strictEqual(typeof D[g], 'object', g));
  assert.deepStrictEqual(D.BAD_TRAITS, ['brittle', 'drafty', 'hungry']);
});

test('index.html の js と css は、同じ ?v= で読む(古い js と新しい js が混ざらないように)', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const vs = [...html.matchAll(/(?:src|href)="[\w./]+\.(?:js|css)\?v=([\w-]+)"/g)].map((m) => m[1]);
  assert.strictEqual(vs.length, 8, 'js 7つ(写真の道具を含む)と css 1つ');
  assert.strictEqual(new Set(vs).size, 1);
});
