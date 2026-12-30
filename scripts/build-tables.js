// ゲームの表(data/tables/*.csv)を、ゲームが読む src/tables.js に変える。
// 正本は CSV(表計算で編集しやすい)。src/tables.js は作られる側なので手で直さない。
//   node scripts/build-tables.js           … src/tables.js を作り直す
//   node scripts/build-tables.js --check   … CSV と src/tables.js がずれていたら失敗する
//   node scripts/build-tables.js --release … 売る版の名前(release_name)があれば、それを表示名にする
// CSV の書き方: 1行目が列の名前。いくつも並べる所は | で区切る。素材の枠の「なし」は -
// 表どうしは id でつなぐ。つながりが切れていたら(無い id を指していたら)止まる
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'tables');
const OUT = path.join(ROOT, 'src', 'tables.js');

// 表ごとの、必ず埋める列。key は id の代わりに重なりを見る列(無ければ id)
const TABLES = {
  heroes: { required: ['id', 'name', 'skill'] }, // 主人公
  adventurers: { required: ['id', 'name'] }, // 冒険者
  townsfolk: { required: ['id', 'name'] }, // 町の人
  organizations: { required: ['id', 'name'] }, // 有力組織
  materials: { required: ['id', 'name', 'price', 'traits', 'random_traits'] }, // 素材
  products: { required: ['id', 'kind', 'name'] }, // 成果物
  requests: { required: ['id', 'kind', 'text'] }, // 依頼
  traits: { required: ['id', 'name', 'te', 'adj', 'kind', 'home', 'carry', 'fight', 'rarity'] }, // 個性
  rarities: { required: ['id', 'name', 'rank'] }, // 個性のレア度
  events: { required: ['id', 'title', 'art_slot'] }, // イベント(長文)
  event_lines: { required: ['event', 'order', 'text'], key: ['event', 'order'] },
  event_choices: { required: ['event', 'order', 'label', 'result'], key: ['event', 'order'] },
  short_events: { required: ['id', 'group', 'text'] }, // 汎用イベント(短文)
  tuning: { required: ['group', 'value'], key: ['group', 'key'] }, // 数字の調整
};
const CAN = ['smith', 'research', 'gather', 'chores', 'rest'];
const TRAIT_KINDS = ['good', 'mixed', 'bad'];
const SCENES = ['home', 'carry', 'fight'];
const LEVELS = ['low', 'normal'];
const ENDINGS = ['seal', 'defeat', 'endure', 'money', 'dragon'];
const REPUTATIONS = ['lord', 'town', 'outer'];
const EFFECTS = ['money', 'kuroMood', 'masterMood', 'town', 'lord', 'outer', 'rareLot'];
const SHORT_GROUPS = ['tidbit', 'found-junk', 'given-up', 'rumor-miss', 'copy-scene', 'special-note', 'fidget-near', 'fidget-ready', 'fidget-full'];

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
function isNum(v) { return v !== '' && Number.isFinite(Number(v)); }
// 「名前:値 名前:値」の形(個性の上書き・選択肢の効き目)
function pairs(v) { return v ? v.split(/\s+/).filter(Boolean).map((p) => { const i = p.indexOf(':'); return [p.slice(0, i), p.slice(i + 1)]; }) : []; }

// CSV を読んで、ゲームの形にする。問題は errors に全部集める(最初の1つで止めない)
function buildTables(dir, opts) {
  const o = opts || {};
  const errors = [];
  const t = {};
  Object.keys(TABLES).forEach((name) => {
    const file = path.join(dir || DIR, name + '.csv');
    if (!fs.existsSync(file)) { errors.push(name + '.csv が無い'); t[name] = []; return; }
    const rows = parseCsv(fs.readFileSync(file, 'utf8'));
    t[name] = rows;
    const keyCols = TABLES[name].key || ['id'];
    const seen = {};
    rows.forEach((row) => {
      const at = name + '.csv ' + row._line + '行目';
      TABLES[name].required.forEach((col) => { if (!row[col]) errors.push(at + ': ' + col + ' が空'); });
      if (row.id && !/^[a-z][a-z0-9-]*$/.test(row.id)) errors.push(at + ': id は英小文字・数字・- で「' + row.id + '」');
      const key = keyCols.map((c) => row[c]).join('/');
      if (seen[key]) errors.push(at + ': ' + keyCols.join('/') + '「' + key + '」が' + seen[key] + '行目と重なっている');
      seen[key] = row._line;
    });
  });
  const at = (name, row) => name + '.csv ' + row._line + '行目';
  const num = (name, row, col) => {
    if (!isNum(row[col])) { errors.push(at(name, row) + ': ' + col + ' が数字ではない「' + row[col] + '」'); return 0; }
    return Number(row[col]);
  };
  const optNum = (name, row, col) => (row[col] === '' || row[col] === undefined ? undefined : num(name, row, col));
  const oneOf = (name, row, col, allowed) => { if (row[col] && !allowed.includes(row[col])) errors.push(at(name, row) + ': ' + col + ' は ' + allowed.join('/') + ' のどれか「' + row[col] + '」'); };
  const ids = (name) => new Set(t[name].map((r) => r.id));
  const link = (name, row, col, target, value) => {
    const v = value === undefined ? row[col] : value;
    const targets = [].concat(target);
    if (v && !targets.some((tg) => ids(tg).has(v))) errors.push(at(name, row) + ': ' + col + '「' + v + '」が ' + targets.map((x) => x + '.csv').join('・') + ' に無い');
  };
  const display = (row) => (o.release && row.release_name ? row.release_name : row.name);

  // 個性のレア度・個性
  const RARITIES = {};
  t.rarities.forEach((r) => {
    RARITIES[r.id] = { name: display(r), rank: num('rarities', r, 'rank') };
    if (r.casual) RARITIES[r.id].casual = r.casual;
    if (r.in_proto !== 'yes') RARITIES[r.id].nameOnly = true;
  });
  const TRAITS = {};
  t.traits.forEach((r) => {
    oneOf('traits', r, 'kind', TRAIT_KINDS);
    link('traits', r, 'rarity', 'rarities');
    const v = { name: display(r), te: r.te, adj: r.adj, kind: r.kind, value: { home: num('traits', r, 'home'), carry: num('traits', r, 'carry'), fight: num('traits', r, 'fight') } };
    if (r.noun === 'yes') v.noun = true;
    if (r.rarity && r.rarity !== 'normal') v.rarity = r.rarity;
    TRAITS[r.id] = v;
  });

  // 素材
  const MATERIALS = {};
  const MAT_RANDOM = {};
  t.materials.forEach((r) => {
    list(r.traits).concat(list(r.random_traits)).forEach((x) => link('materials', r, 'traits', 'traits', x));
    MATERIALS[r.id] = { name: display(r), price: num('materials', r, 'price'), traits: list(r.traits) };
    MAT_RANDOM[r.id] = list(r.random_traits);
  });

  // 成果物: base=基本形(作れる物)、mythic=神話級(案、試作ではまだ使わない)
  const BASES = {};
  const MYTHIC = {};
  t.products.forEach((r) => {
    oneOf('products', r, 'kind', ['base', 'mythic']);
    if (r.kind === 'base') {
      ['scene', 'price', 'level', 'slot1', 'slot2'].forEach((c) => { if (!r[c]) errors.push(at('products', r) + ': 基本形の ' + c + ' が空'); });
      oneOf('products', r, 'scene', SCENES);
      oneOf('products', r, 'level', LEVELS);
      const slots = [r.slot1, r.slot2].map((s) => list(s).map((m) => {
        if (m === '-') return null;
        link('products', r, 'slot', 'materials', m);
        return m;
      }));
      if (slots[0].includes(null)) errors.push(at('products', r) + ': slot1 に「なし(-)」は置けない');
      const b = { name: display(r), scene: r.scene, price: num('products', r, 'price'), level: r.level, slots };
      if (r.override) {
        b.override = {};
        pairs(r.override).forEach(([k, v]) => {
          link('products', r, 'override', 'traits', k);
          if (!isNum(v)) errors.push(at('products', r) + ': override の ' + k + ' が数字ではない');
          b.override[k] = Number(v);
        });
      }
      BASES[r.id] = b;
    } else if (r.kind === 'mythic') {
      if (!r.does) errors.push(at('products', r) + ': 神話級の does が空');
      oneOf('products', r, 'ending', ENDINGS);
      MYTHIC[r.id] = { name: display(r), does: r.does };
      if (r.ending) MYTHIC[r.id].ending = r.ending;
    }
  });

  // 主人公・冒険者・町の人・有力組織
  const WORKERS = t.heroes.map((r) => {
    const w = { id: r.id, name: display(r), skill: num('heroes', r, 'skill') };
    const j = optNum('heroes', r, 'join_turn');
    if (j !== undefined) w.joinTurn = j;
    if (r.can) { w.can = list(r.can); w.can.forEach((c) => { if (!CAN.includes(c)) errors.push(at('heroes', r) + ': can は ' + CAN.join('/') + '「' + c + '」'); }); }
    return w;
  });
  const people = (name) => t[name].map((r) => { const p = { id: r.id, name: display(r) }; if (r.job) p.job = r.job; if (r.reputation) p.reputation = r.reputation; return p; });
  t.organizations.forEach((r) => oneOf('organizations', r, 'reputation', REPUTATIONS));
  const ADVENTURERS = people('adventurers');
  const TOWNSFOLK = people('townsfolk');
  const ORGANIZATIONS = people('organizations');

  // 依頼: town=町の依頼(工房が受ける)、gather=ギルドの掲示板に出す素材集め(工房が頼む)
  const TOWN_REQUESTS = [];
  const BOARD_JOBS = [];
  t.requests.forEach((r) => {
    oneOf('requests', r, 'kind', ['town', 'gather']);
    if (r.kind === 'town') {
      ['who', 'base', 'count'].forEach((c) => { if (!r[c]) errors.push(at('requests', r) + ': 町の依頼の ' + c + ' が空'); });
      link('requests', r, 'client', ['townsfolk', 'organizations', 'adventurers']);
      if (r.base && !BASES[r.base]) errors.push(at('requests', r) + ': base「' + r.base + '」が products.csv の基本形に無い');
      list(r.traits).concat(list(r.no_traits)).forEach((x) => link('requests', r, 'traits', 'traits', x));
      const q = { id: r.id, who: r.who, text: r.text, base: r.base, count: num('requests', r, 'count'), traits: list(r.traits) };
      if (r.client) q.client = r.client;
      if (r.no_traits) q.noTraits = list(r.no_traits);
      ['reward', 'town'].forEach((c) => { const v = optNum('requests', r, c); if (v !== undefined) q[c] = v; });
      if (r.tier) q.tier = r.tier;
      if (r.rank) q.rank = r.rank;
      TOWN_REQUESTS.push(q);
    } else if (r.kind === 'gather') {
      if (!r.material) errors.push(at('requests', r) + ': 素材集めの material が空(探るだけなら -)');
      if (r.material !== '-') link('requests', r, 'material', 'materials');
      BOARD_JOBS.push({ id: r.id, text: r.text, material: r.material === '-' ? null : r.material, count: num('requests', r, 'count'), fee: num('requests', r, 'fee') });
    }
  });

  // イベント(長文): 1行が1枚のカード。文は event_lines、選択肢は event_choices に、カードの id でつなぐ
  const byOrder = (a, b) => Number(a.order) - Number(b.order);
  const EVENT_CARDS = t.events.map((r) => {
    const when = {};
    if (r.place) when.place = r.place;
    if (r.who) { oneOf('events', r, 'who', ['master', 'kuro']); when.who = r.who; }
    if (r.season) when.season = r.season;
    if (r.once === 'yes') when.once = true;
    const c = optNum('events', r, 'chance');
    if (c !== undefined) when.chance = c;
    const art = { slot: r.art_slot, note: r.art_note, image: r.art_image || null };
    const k = optNum('events', r, 'placeholder_kuro');
    if (k !== undefined) art.placeholder = { kuro: k };
    const lines = t.event_lines.filter((l) => l.event === r.id).sort(byOrder).map((l) => l.text);
    const choices = t.event_choices.filter((x) => x.event === r.id).sort(byOrder).map((x) => {
      const effect = {};
      pairs(x.effect).forEach(([key, v]) => {
        if (!EFFECTS.includes(key)) errors.push(at('event_choices', x) + ': effect は ' + EFFECTS.join('/') + '「' + key + '」');
        if (!isNum(v)) errors.push(at('event_choices', x) + ': effect の ' + key + ' が数字ではない');
        effect[key] = Number(v);
      });
      return { label: x.label, result: x.result, effect };
    });
    if (!lines.length) errors.push(at('events', r) + ': 文(event_lines)が1行も無い');
    if (!choices.length) errors.push(at('events', r) + ': 選択肢(event_choices)が無い');
    return { id: r.id, title: r.title, when, art, lines, choices };
  });
  t.event_lines.forEach((l) => link('event_lines', l, 'event', 'events'));
  t.event_choices.forEach((l) => link('event_choices', l, 'event', 'events'));
  t.event_lines.concat(t.event_choices).forEach((l) => { if (l.order && !isNum(l.order)) errors.push('order が数字ではない「' + l.order + '」'); });

  // 汎用イベント(短文): group ごとに並べる
  const SHORT = {};
  SHORT_GROUPS.forEach((g) => { SHORT[g] = []; });
  t.short_events.forEach((r) => {
    oneOf('short_events', r, 'group', SHORT_GROUPS);
    if (!SHORT[r.group]) return;
    if (r.group === 'tidbit') {
      const effect = {};
      if (r.fact) effect.fact = r.fact;
      if (r.flag === 'thief') effect.thief = true;
      SHORT.tidbit.push({ kind: r.kind, text: r.text, effect });
    } else SHORT[r.group].push(r.text);
  });

  // 数字の調整: group と key で1つの値。key が空なら group そのものが1つの値。key の . は入れ子
  const TUNING = {};
  t.tuning.forEach((r) => {
    const v = isNum(r.value) ? Number(r.value) : r.value;
    if (!r.key) { TUNING[r.group] = v; return; }
    if (TUNING[r.group] === undefined) TUNING[r.group] = {};
    let node = TUNING[r.group];
    const keys = r.key.split('.');
    keys.slice(0, -1).forEach((k) => { if (node[k] === undefined) node[k] = {}; node = node[k]; });
    node[keys[keys.length - 1]] = v;
  });

  const tables = {
    TUNING, WORKERS, ADVENTURERS, TOWNSFOLK, ORGANIZATIONS, MATERIALS, MAT_RANDOM, BASES, MYTHIC, TOWN_REQUESTS, BOARD_JOBS,
    TRAITS, RARITIES, EVENT_CARDS, SHORT,
  };
  return { tables, errors };
}

function render(tables) {
  return '// 作られたファイル。手で直さない。元は data/tables/*.csv、作り直しは node scripts/build-tables.js\n'
    + '(function (root) {\n'
    + '  \'use strict\';\n'
    + '  const tables = ' + JSON.stringify(tables, null, 2).replace(/\n/g, '\n  ') + ';\n'
    + '  if (typeof module !== \'undefined\' && module.exports) module.exports = tables;\n'
    + '  else root.KoboTables = tables;\n'
    + '})(typeof window !== \'undefined\' ? window : globalThis);\n';
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const { tables, errors } = buildTables(DIR, { release: args.includes('--release') });
  if (errors.length) {
    console.error('表に問題が ' + errors.length + ' 件:\n- ' + errors.join('\n- '));
    process.exit(1);
  }
  const text = render(tables);
  if (args.includes('--check')) {
    const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (now !== text) {
      console.error('src/tables.js が CSV とずれている。node scripts/build-tables.js で作り直して');
      process.exit(1);
    }
    console.log('src/tables.js は CSV と同じ');
  } else {
    fs.writeFileSync(OUT, text);
    console.log('src/tables.js を作った(表' + Object.keys(TABLES).length + '個)');
  }
}

module.exports = { parseCsv, buildTables, render, DIR, OUT, TABLES };
