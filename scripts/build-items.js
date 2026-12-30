// アイテム系のデータ(data/items/*.csv)を、ゲームが読む src/items.js に変える。
// 正本は CSV(表計算で編集しやすい)。src/items.js は作られる側なので手で直さない。
//   node scripts/build-items.js          … src/items.js を作り直す
//   node scripts/build-items.js --check  … CSV と src/items.js がずれていたら失敗する
//   node scripts/build-items.js --release … 売る版の名前(release_name)があれば、それを表示名にする
// CSV の書き方: 1行目が列の名前。いくつも並べる所は | で区切る。空の枠は「なし」で、- と書く
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'items');
const OUT = path.join(ROOT, 'src', 'items.js');

// 表ごとの、必ず埋める列
const REQUIRED = {
  materials: ['id', 'name', 'price', 'traits', 'random_traits'],
  traits: ['id', 'name', 'te', 'adj', 'kind', 'home', 'carry', 'fight', 'rarity'],
  rarities: ['id', 'name', 'rank'],
  bases: ['id', 'name', 'scene', 'price', 'level', 'slot1', 'slot2'],
  mythic: ['id', 'name', 'does'],
};
const KINDS = ['good', 'mixed', 'bad'];
const SCENES = ['home', 'carry', 'fight'];
const LEVELS = ['low', 'normal'];
const ENDINGS = ['', 'seal', 'defeat', 'endure', 'money', 'dragon'];

// ダブルクォートで囲んだ枠(中の , と改行と "")に対応した、小さな CSV 読み
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const lines = rows.filter((r) => r.some((x) => x.trim() !== ''));
  if (!lines.length) return [];
  const head = lines[0].map((h) => h.trim());
  return lines.slice(1).map((r, n) => {
    const o = { _line: n + 2 };
    head.forEach((h, i) => { o[h] = (r[i] || '').trim(); });
    return o;
  });
}

function list(v) { return v ? v.split('|').map((x) => x.trim()).filter((x) => x !== '') : []; }
function num(v, where, errors) {
  const n = Number(v);
  if (v === '' || !Number.isFinite(n)) errors.push(where + ': 数字ではない「' + v + '」');
  return n;
}

function readTable(dir, name) {
  const file = path.join(dir, name + '.csv');
  if (!fs.existsSync(file)) return { rows: [], missing: true };
  return { rows: parseCsv(fs.readFileSync(file, 'utf8')) };
}

// CSV を読んで、ゲームの形にする。問題は errors に全部集める(最初の1つで止めない)
function buildItems(dir, opts) {
  const o = opts || {};
  const errors = [];
  const t = {};
  Object.keys(REQUIRED).forEach((name) => {
    const r = readTable(dir || DIR, name);
    if (r.missing) errors.push(name + '.csv が無い');
    t[name] = r.rows;
    const seen = {};
    r.rows.forEach((row) => {
      const at = name + '.csv ' + row._line + '行目';
      REQUIRED[name].forEach((col) => { if (!row[col]) errors.push(at + ': ' + col + ' が空'); });
      if (row.id && !/^[a-z][a-z0-9-]*$/.test(row.id)) errors.push(at + ': id は英小文字・数字・- で「' + row.id + '」');
      if (row.id && seen[row.id]) errors.push(at + ': id「' + row.id + '」が' + seen[row.id] + '行目と重なっている');
      if (row.id) seen[row.id] = row._line;
    });
  });
  const display = (row) => (o.release && row.release_name ? row.release_name : row.name);

  const RARITIES = {};
  t.rarities.forEach((r) => {
    RARITIES[r.id] = { name: display(r), rank: num(r.rank, 'rarities.csv ' + r._line + '行目 rank', errors) };
    if (r.casual) RARITIES[r.id].casual = r.casual;
    if (r.in_proto !== 'yes') RARITIES[r.id].nameOnly = true;
  });

  const TRAITS = {};
  t.traits.forEach((r) => {
    const at = 'traits.csv ' + r._line + '行目';
    if (r.kind && !KINDS.includes(r.kind)) errors.push(at + ': kind は ' + KINDS.join('/') + '「' + r.kind + '」');
    if (r.rarity && !RARITIES[r.rarity]) errors.push(at + ': rarity「' + r.rarity + '」が rarities.csv に無い');
    const v = { name: display(r), te: r.te, adj: r.adj, kind: r.kind, value: { home: num(r.home, at + ' home', errors), carry: num(r.carry, at + ' carry', errors), fight: num(r.fight, at + ' fight', errors) } };
    if (r.noun === 'yes') v.noun = true;
    if (r.rarity && r.rarity !== 'normal') v.rarity = r.rarity;
    TRAITS[r.id] = v;
  });
  const hasTrait = (id, at) => { if (!TRAITS[id]) errors.push(at + ': 個性「' + id + '」が traits.csv に無い'); };

  const MATERIALS = {};
  const MAT_RANDOM = {};
  t.materials.forEach((r) => {
    const at = 'materials.csv ' + r._line + '行目';
    const traits = list(r.traits);
    const random = list(r.random_traits);
    traits.concat(random).forEach((x) => hasTrait(x, at));
    MATERIALS[r.id] = { name: display(r), price: num(r.price, at + ' price', errors), traits };
    MAT_RANDOM[r.id] = random;
  });

  const BASES = {};
  t.bases.forEach((r) => {
    const at = 'bases.csv ' + r._line + '行目';
    if (r.scene && !SCENES.includes(r.scene)) errors.push(at + ': scene は ' + SCENES.join('/') + '「' + r.scene + '」');
    if (r.level && !LEVELS.includes(r.level)) errors.push(at + ': level は ' + LEVELS.join('/') + '「' + r.level + '」');
    const slots = [r.slot1, r.slot2].map((s) => list(s).map((m) => {
      if (m === '-') return null;
      if (!MATERIALS[m]) errors.push(at + ': 素材「' + m + '」が materials.csv に無い');
      return m;
    }));
    if (slots[0].includes(null)) errors.push(at + ': slot1 に「なし(-)」は置けない');
    const b = { name: display(r), scene: r.scene, price: num(r.price, at + ' price', errors), level: r.level, slots };
    if (r.override) {
      b.override = {};
      r.override.split(/\s+/).filter(Boolean).forEach((p) => {
        const [k, v] = p.split(':');
        hasTrait(k, at + ' override');
        b.override[k] = num(v, at + ' override ' + k, errors);
      });
    }
    BASES[r.id] = b;
  });

  const MYTHIC = {};
  t.mythic.forEach((r) => {
    const at = 'mythic.csv ' + r._line + '行目';
    if (!ENDINGS.includes(r.ending || '')) errors.push(at + ': ending は ' + ENDINGS.filter(Boolean).join('/') + ' か空「' + r.ending + '」');
    MYTHIC[r.id] = { name: display(r), does: r.does };
    if (r.ending) MYTHIC[r.id].ending = r.ending;
  });

  return { items: { MATERIALS, MAT_RANDOM, TRAITS, RARITIES, BASES, MYTHIC }, errors };
}

function render(items) {
  return '// 作られたファイル。手で直さない。元は data/items/*.csv、作り直しは node scripts/build-items.js\n'
    + '(function (root) {\n'
    + '  \'use strict\';\n'
    + '  const items = ' + JSON.stringify(items, null, 2).replace(/\n/g, '\n  ') + ';\n'
    + '  if (typeof module !== \'undefined\' && module.exports) module.exports = items;\n'
    + '  else root.KoboItems = items;\n'
    + '})(typeof window !== \'undefined\' ? window : globalThis);\n';
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const { items, errors } = buildItems(DIR, { release: args.includes('--release') });
  if (errors.length) {
    console.error('アイテムのデータに問題が ' + errors.length + ' 件:\n- ' + errors.join('\n- '));
    process.exit(1);
  }
  const text = render(items);
  if (args.includes('--check')) {
    const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (now !== text) {
      console.error('src/items.js が CSV とずれている。node scripts/build-items.js で作り直して');
      process.exit(1);
    }
    console.log('src/items.js は CSV と同じ');
  } else {
    fs.writeFileSync(OUT, text);
    console.log('src/items.js を作った(素材' + Object.keys(items.MATERIALS).length + '・個性' + Object.keys(items.TRAITS).length + '・基本形' + Object.keys(items.BASES).length + '・レア度' + Object.keys(items.RARITIES).length + '・神話級' + Object.keys(items.MYTHIC).length + ')');
  }
}

module.exports = { parseCsv, buildItems, render, DIR, OUT };
