// アイテム系のデータ(data/items/*.csv)の確かめ。抜け・ID重複・表どうしのつながりを見る
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const B = require('../scripts/build-items.js');

test('CSV に問題が無く、src/items.js は CSV から作ったものと同じ', () => {
  const { items, errors } = B.buildItems(B.DIR);
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(fs.readFileSync(B.OUT, 'utf8'), B.render(items), 'node scripts/build-items.js で作り直して');
});

test('CSV 読み: 囲んだ枠の , と "" と改行、先頭の BOM', () => {
  const rows = B.parseCsv('\uFEFFid,name,note\r\na,"鉄,石","言う""こと""\n2行目"\n\n');
  assert.deepStrictEqual(rows, [{ _line: 2, id: 'a', name: '鉄,石', note: '言う"こと"\n2行目' }]);
});

function brokenDir(edit) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'items-'));
  fs.readdirSync(B.DIR).forEach((f) => fs.copyFileSync(path.join(B.DIR, f), path.join(dir, f)));
  edit(dir);
  return dir;
}

test('ID の重なり・空の列・無い個性や素材を見つける', () => {
  const dir = brokenDir((d) => {
    fs.appendFileSync(path.join(d, 'materials.csv'), 'iron,鉄2,5,heavy|nosuch,sturdy,\n');
    fs.appendFileSync(path.join(d, 'bases.csv'), 'axe,,fight,10,normal,gold,-,,\n');
  });
  const { errors } = B.buildItems(dir);
  assert.ok(errors.some((e) => e.includes('「iron」が2行目と重なっている')), errors.join('\n'));
  assert.ok(errors.some((e) => e.includes('個性「nosuch」')), errors.join('\n'));
  assert.ok(errors.some((e) => e.includes('bases.csv') && e.includes('name が空')), errors.join('\n'));
  assert.ok(errors.some((e) => e.includes('素材「gold」')), errors.join('\n'));
});

test('売る版の名前(release_name)は --release の時だけ表示名になる', () => {
  const dir = brokenDir((d) => {
    const f = path.join(d, 'mythic.csv');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('honyaku-cognac,翻訳コニャック,,', 'honyaku-cognac,翻訳コニャック,通訳の酒,'));
  });
  assert.strictEqual(B.buildItems(dir).items.MYTHIC['honyaku-cognac'].name, '翻訳コニャック');
  assert.strictEqual(B.buildItems(dir, { release: true }).items.MYTHIC['honyaku-cognac'].name, '通訳の酒');
});

test('レア度は並から神話級まで6段、試作は逸品まで', () => {
  const R = B.buildItems(B.DIR).items.RARITIES;
  assert.deepStrictEqual(Object.values(R).map((r) => r.name), ['並', '上物', '逸品', '国宝級', '伝説級', '神話級']);
  assert.deepStrictEqual(Object.keys(R).filter((k) => !R[k].nameOnly), ['normal', 'rare', 'super']);
});
