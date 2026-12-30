// 工房のゲーム 試作のデータ。数値は仮(遊んで直す)。
// ブラウザでは window.KoboData、Node では require で読む。
(function (root) {
  'use strict';

  // 1ターン = 1週(12/30、作者「週単位で試す」。前は半月)。眺めながら進める時間を増やし、出来事の数はそのまま
  // 季節: 1年目は春12週・夏16週(前の春6・夏8ターンを週にした)。試作は28ターンだけ
  const SEASONS = [
    { name: '春', turns: 12 },
    { name: '夏', turns: 16 },
  ];
  const TOTAL_TURNS = 28;

  // 表にできる物(主人公・冒険者・町の人・有力組織・素材・成果物・依頼・個性・イベント・短い文・数字の調整)は data/tables/*.csv が正本。
  // src/tables.js はそこから作る(12/30、作者「アイテム系はDB作って管理しときたい」「システムと切り離せないものは中に」)
  const T = (typeof module !== 'undefined' && module.exports) ? require('./tables.js') : root.KoboTables;
  const N = T.TUNING; // 数字の調整(data/tables/tuning.csv)
  // 素材5種(仕様書5章の例から)。price は店の買い値
  const MATERIALS = T.MATERIALS;

  // 採取した素材に付くことがある、ランダムな個性(作者「アイテム固有の個性とランダムな個性」)。値は仮
  const MAT_RANDOM = T.MAT_RANDOM;
  const COPY_COST = N.COPY_COST; // クロの素材の複製に使うお菓子代(銀貨、仮。1つにつき)。2週で1つ。やる気も使う
  // 選ぶ休み(作者「休むは自宅で休む(へとへとの場合はこれ)、工房占めて旅行(全員)、森を探索、町を探索みたいにして、休みながらなにかイベント起こせるとよい」)。
  // 体力が尽きた時の休みは、いつも自宅。trip は工房を閉めて全員で行く。費用と体力は仮
  const VACATIONS = {
    home: { name: '自宅で休む', seasons: null, cost: 0, moodPlus: 0 },
    sea: { name: '旅行: 海', trip: true, seasons: ['夏'], cost: 20, moodPlus: 10 },
    spa: { name: '旅行: 温泉', trip: true, seasons: null, cost: 30, moodPlus: 15 },
    forest: { name: '森を探索', seasons: null, cost: 0, moodPlus: -8 },
    town: { name: '町を探索', seasons: null, cost: 5, moodPlus: -5 },
  };
  // 採取の腕(作者「採取は採取レベル作りましょうか」「採取の量と質が変わる。素材の個性にもLvをつける 丈夫Lv1とか それが上がりやすくなる」)。仮
  const GATHER = N.GATHER;
  // イベント指示カード(data/tables/events.csv ほか)。カードを足せば出来事が増える
  const EVENT_CARDS = T.EVENT_CARDS;
  const COPY_SKILL = N.COPY_SKILL; // 複製が解放されるクロの腕(仮)。作者「複製はクロのスキルが上がってからかな」
  // 複製の場面。毎回どれか1つ(作者「アイテムを持ってるクロがポンって分裂して2人とも同じの持ってる」「とんかん叩いてたら同じものができてる」)
  const COPY_SCENES = T.SHORT['copy-scene'];
  const LOT_CHANCE = N.LOT_CHANCE; // 採取した素材にランダムな個性が付く確率(仮)

  // 個性(特性)。te は続ける形、adj は名詞の前の形。kind: good=良い、mixed=物と場面で変わる、bad=困った
  // value は場面ごとの良し悪し(home=家・町、carry=持ち歩き、fight=戦う)。紋章入り(逸品)は領主の品にだけ付く
  const TRAITS = T.TRAITS;
  // 個性のレア度。名前は職人の目利きの言葉(12/30、作者「1で」): 並 → 上物 → 逸品 → 国宝級 → 伝説級(→ 隠しの神話級、案)。
  // rarity が無い個性は並。試作は逸品まで(nameOnly は名前だけ)。casual はゆるい表示(クロのひとこと、案)
  const RARITIES = T.RARITIES;
  // 神話級の品(案、試作ではまだ使わない)
  const MYTHIC = T.MYTHIC;
  const BAD_TRAITS = Object.keys(T.TRAITS).filter((t) => T.TRAITS[t].kind === 'bad'); // 困った個性(traits.csv の kind が bad)

  // 基本形6つ(仕様書16章)。slots は素材の枠。null は「なし」を選べる。level は難しさ。override は、その物でだけ良し悪しが変わる特性
  const BASES = T.BASES;

  // 品質4段階と引き継げる特性の数(仕様書5章、決定)。mult は評価額の倍率(仮)。12/29 鍛冶ポイントの段階に合わせて、上の段階ほど1ポイントあたりが少し得になるようにした
  const QUALITIES = [
    { id: 'low', name: '低品質', min: 0, keep: 1, mult: 0.8, badChance: 0.6 },
    { id: 'normal', name: '普通', min: 30, keep: 2, mult: 1.6, badChance: 0.3 },
    { id: 'good', name: '良質', min: 55, keep: 3, mult: 2.6, badChance: 0.1 },
    { id: 'best', name: '最高品質', min: 80, keep: 3, mult: 5.0, badChance: 0.05 },
    // 特別はクロだけ。オーバーパーツのような物が、たまたまできてしまう(12/29、作者)
    { id: 'special', name: '特別', min: 9999, keep: 3, mult: 8.0, badChance: 0.5 },
  ];

  // 鍛冶ポイント(12/29 決定、仕様書18章)。季節の初めに段階ごとの枠を決めて、鍛冶の役割で毎ターン貯める。
  // 作る時は、品1個にその段階のポイント1(作者「鍋(難易度低)を5個…低5」「剣(普通)を1個…普1」)
  // cost は1ポイントを貯めるのに使う腕の分。最初は低と普だけ(作者)
  const TIERS = [
    { id: 'low', name: '低', cost: 1, quality: 'low' },
    { id: 'normal', name: '普', cost: 3, quality: 'normal' },
    { id: 'good', name: '高', cost: 5, quality: 'good', lordOnly: true }, // 領主の品(物納・お題)にだけ使う
    { id: 'best', name: '最高', cost: 10, quality: 'best', only: 'master', needSkill: 6 }, // 工房主だけ。腕6から(仮)
    { id: 'special', name: '特別', cost: 20, quality: 'special', joint: true, needSkill: 4 }, // 二人がかりで専念。クロの腕4から(仮)
  ];
  const SMITH = N.SMITH;
  // 家事(作者「高いと部屋が綺麗になって、美味しいもの食べれて体力消費が減る」)。値は仮
  const HOME = N.HOME; // 週にして半分
  // クロのそわそわ(特別が近い・特別がある・倉があふれそう)
  const FIDGET = { near: T.SHORT['fidget-near'], ready: T.SHORT['fidget-ready'], full: T.SHORT['fidget-full'] };
  const SPECIAL_NOTES = T.SHORT['special-note'];

  // 炉の特性から、最高品質の時に上乗せされる工具の特性
  const FURNACE_TOOL_TRAIT = { flammable: 'flame', fireproof: 'fireproof', sturdy: 'sturdy' };

  // 町の人の小さな依頼(仮)。traits は必須、noTraits は付いていたらだめ
  const TOWN_REQUESTS = T.TOWN_REQUESTS;
  const REQUEST_DEADLINE = N.REQUEST_DEADLINE; // 仮: 受けてから10週以内。急ぎでない依頼は待ってくれる(前の4ターン=8週より長め)
  // 依頼の掲示板(12/29 決定、仕様書18章)。作者「たくさんの中から選ぶ方式」「全部受けることは最初から無理な数」
  const REQUEST_BOARD = N.REQUEST_BOARD;
  // 工房のランク。依頼をこなした数で上がる(仮)。上のランクの依頼は鍵付きで見える(作者「Sランクにならないと受けられない」)
  const RANKS = [
    { id: 'C', done: 0 },
    { id: 'B', done: 6 },
    { id: 'A', done: 16 },
    { id: 'S', done: 40 }, // 試作の14ターンでは、まず届かない
  ];

  // 領主の物納(1件)。仕様書7章の「年内に武器と防具を50人分」を試作の長さに縮めた
  const LORD_ORDER = {
    text: '夏の終わりまでに、騎士団へ剣4本と鎧4着を納めよ。品質は普通以上。',
    needs: { sword: 4, armor: 4 },
    minQuality: 'normal',
    deadline: TOTAL_TURNS,
    reward: 200,
    salaryUp: 10, // 果たすとその場で給料が上がる(ねいろの案、値は仮)
  };

  // 季節で出やすくなる依頼(ねいろの案)
  const SEASON_BASES = { 春: ['pot', 'brick', 'furnace'], 夏: ['sword', 'armor', 'cloak'] };

  // 店で売る良い炉(ねいろの案、値は仮)
  const SHOP_FURNACE = { price: 250, quality: 'good', mats: ['stone', 'iron'], traits: ['flammable', 'sturdy', 'fireproof'] };

  // 名前に出す特性の数(ねいろの案)
  const NAME_TRAIT_LIMIT = N.NAME_TRAIT_LIMIT;

  // 南の森の外周1〜10階(仕様書11章)。drop はその階から取れる素材
  const FOREST_FLOORS = [];
  for (let f = 1; f <= 10; f++) {
    const drop = ['wood', 'straw'];
    if (f >= 3) drop.push('fur');
    FOREST_FLOORS.push({ floor: f, drop, monsters: f < 4 ? ['狼', '大きな羽虫'] : f < 8 ? ['狼', '大猪'] : ['大猪', '木の精'] });
  }

  // 掲示板に出せる依頼(仮)
  const BOARD_JOBS = T.BOARD_JOBS;
  const BOARD_DEADLINE = N.BOARD_DEADLINE; // 仮(週): 期日までに誰も受けないこともある
  const BOARD_ACCEPT_CHANCE = N.BOARD_ACCEPT_CHANCE; // 仮(1週あたり)

  // 報告の小ネタ(仕様書11章の4種)。effect はゲームへの小さな効き目
  const TIDBITS = T.SHORT.tidbit;

  // 「諦めたもの」と拾い物の名前(仮)
  const FOUND_JUNK = T.SHORT['found-junk'];
  const GIVEN_UP = T.SHORT['given-up'];

  // 工房の2人(仕様書4章: 序盤は工房主の方が上手)
  const WORKERS = T.WORKERS;

  // 出来ることが増える(仮)。条件は game.js の UNLOCK_RULES
  const UNLOCKS = {
    board: { text: 'ギルドに掲示板が立った。冒険者に森の素材集めを頼める', tab: 'guild' },
    armor: { text: '領主の使いが騎士団の鎧の型紙を置いていった。鎧が作れる', tab: 'workshop' },
    lord: { text: '領主の館から物納の依頼が届いた', tab: 'manor' },
    cloak: { text: '仕立て屋と仲良くなった。外套が作れる', tab: 'workshop' },
    mass: { text: 'クロ: ……コツ、つかんだ。まとめて作ると、たまにしれっと直しとく', tab: 'workshop' },
    aim: { text: '作るのに慣れてきた。特性を狙って作れる', tab: 'workshop' },
    furnace: { text: '通りの鍛冶屋の親方が引退して、炉の作り方を教えてくれた。炉が作れる', tab: 'workshop' },
    deep: { text: 'ギルドが森の外周6階より奥への立ち入りを許した', tab: 'guild' },
    merchant: { text: '夏の市が立った。外の商人が良い品を高く買う(3ターン)', tab: 'town' },
    quest: { text: '領主からお題が届いた。分かったことは設計書にまとめていこう', tab: 'manor' },
    library: { text: '最初の設計書が手に入った。工房の奥に資料室を作った。設計書・お題のレシピ帳・集めた情報を置く', tab: 'recipes' },
    copy: { text: 'クロ: ……同じもの、もう1つ作れる気がする。素材の複製ができる', tab: 'workshop' },
  };

  // お題(小目標)。作者(12/28)「北の山にたどり着くために、魔物除けの匂い袋と、隠密性に長けた外套が欲しいとか。(こっそり) 火に強い剣と鎧が欲しい(ちからわざ)」
  // 進み方は「情報を集める、設計する、素材を集める、加工する、納める」。数値は仮
  const QUEST = {
    title: '北の大地へ行く道具',
    who: '領主',
    text: '北の山の様子を見に、騎士と冒険者を出す。道中を越える道具を用意せよ',
    arrive: 3,
    deadline: 26, // 27週目が始まる前に納める(夏の終わり)
    deadlineText: '夏の終わり(27週目の開始まで)',
    reward: 300,
    routes: {
      sneak: { name: 'こっそり', text: '魔物に見つからずに抜ける', recipes: ['pouch', 'stealthCloak'] },
      force: { name: 'ちからわざ', text: '炎の魔物を押し切る', recipes: ['fireSword', 'fireArmor'] },
    },
  };

  // 調べもの(作者「難易度設定して、サイコロ振って少しずつ蓄積する」)。
  // 毎ターン サイコロ1つ＋腕の半分(切り捨て)を足し、難しさに届いたら1つ分かる。6はひらめきでさらに+3。余りは次へ持ち越す(仮の値)
  const RESEARCH = N.RESEARCH;

  // レシピ。tool は据えた炉に要る品質(null は要らない)
  const RECIPES = {
    pouch: { name: '魔物除けの匂い袋', purpose: '北の大地の魔物除け', how: '泉の花を乾かし、藁で包んで香りを閉じ込める', mats: { flower: 2, straw: 1 }, tool: 'normal' },
    stealthCloak: { name: '隠密の外套', purpose: '魔物に見つからずに進む', how: '夜鳥の羽を毛皮の裏に縫い込み、音と匂いを消す', mats: { feather: 2, fur: 1 }, tool: null },
    fireSword: { name: '火に強い剣', purpose: '北の山の炎の魔物と斬り結ぶ', how: '火の精霊の石を鉄に溶かし込む。炉の火力が要る', mats: { firestone: 1, iron: 1 }, tool: 'good' },
    fireArmor: { name: '火に強い鎧', purpose: '炎を浴びても進む', how: '火の精霊の石を砕いて鉄の板に練り込む', mats: { firestone: 1, iron: 2 }, tool: 'normal' },
  };

  // お題の素材(森で取れる)。floor の階まで行くと場所が分かる
  const QUEST_MATS = {
    flower: { name: '森の泉の花', floor: 5, where: '南の森の外周5階、魔物が近寄らない泉のほとり', fee: 50 },
    feather: { name: '夜鳥の羽', floor: 7, where: '南の森の外周7階、古木の洞', fee: 60 },
    firestone: { name: '火の精霊の石', floor: 10, where: '南の森の外周10階、煮えたつ泉の底', fee: 80 },
  };

  // 噂(ギルドで聞ける。外れもある)
  const RUMOR_COST = N.RUMOR_COST;
  const QUEST_STUDY = N.QUEST_STUDY; // お題の情報: 自然に分かる割合・ギルドに頼む代金と週(tuning.csv)
  const QUEST_ACCEPT_CHANCE = N.QUEST_ACCEPT_CHANCE; // お題の素材集めは受けてもらいやすい(仮、1週あたり)
  const RUMOR_MISS = T.SHORT['rumor-miss'];
  const START_BASES = ['sword', 'pot', 'brick'];

  // 選ぶ場面(仮)。turn に出て、そのターンのうちに選ぶ。選ばなければ最後の選択肢になる
  const CHOICES = [
    // maxSkill: 工房主の腕がこれ以下の時にしか起きない(作者「低レベルの時にしか起きないイベント」)
    { id: 'apprentice', turn: 7, maxSkill: 3, who: '近所の子ども', text: '工房主さん、まだ見習いみたいな顔してる。いっしょに泥のかまど作ろうよ', options: [
      { label: 'いっしょに作る(工房主の体力-10、町の声+5、工房主の経験+2)', effect: { masterMood: -10, town: 5, masterExp: 2 } },
      { label: '断る', effect: {} } ] },
    { id: 'oldmaster', turn: 11, maxSkill: 4, who: '引退した親方', text: 'まだ手が硬いな。若いうちにしか教えられんことがある。一晩付き合え', options: [
      { label: '教わる(30銀貨、工房主とクロの経験+3)', effect: { money: -30, masterExp: 3, kuroExp: 3 } },
      { label: '断る', effect: {} } ] },
    { id: 'peddler', turn: 3, who: '行商人', text: '鉄を5つ、60銀貨でどうだい。店より安いよ', options: [
      { label: '買う(60銀貨)', effect: { money: -60, mats: { iron: 5 } } },
      { label: '断る', effect: {} } ] },
    { id: 'snack', turn: 9, who: 'クロ', text: '……新しいお菓子の店、できた', options: [
      { label: '買ってあげる(30銀貨、クロのやる気+40)', effect: { money: -30, kuroMood: 40 } },
      { label: '今度にする(クロのやる気-10)', effect: { kuroMood: -10 } } ] },
    { id: 'stone', turn: 13, who: '冒険者', text: '森で拾った変な石があるんだ。40銀貨で買わない?', options: [
      { label: '買う(40銀貨)', effect: { money: -40, gamble: true } },
      { label: '断る', effect: {} } ] },
    { id: 'festival', turn: 17, who: '町の世話役', text: '祭りの屋台に、鍋を2つ貸してくれないか', options: [
      { label: '鍋を2つ渡す(町の声+6)', effect: { give: { pot: 2 }, town: 6 } },
      { label: '断る', effect: {} } ] },
    { id: 'training', turn: 21, who: '騎士団の詰所', text: '訓練用に、出来は問わないから剣を2本ほしい', options: [
      { label: '剣を2本渡す(60銀貨、領主の信頼+5)', effect: { give: { sword: 2 }, money: 60, lord: 5 } },
      { label: '断る', effect: {} } ] },
  ];

  const ECONOMY = N.ECONOMY;

  const data = {
    SEASONS, TOTAL_TURNS, MATERIALS, TRAITS, RARITIES, MYTHIC, BAD_TRAITS, BASES, QUALITIES, FURNACE_TOOL_TRAIT,
    MAT_RANDOM, LOT_CHANCE, COPY_COST, COPY_SKILL, COPY_SCENES, VACATIONS, GATHER, EVENT_CARDS,
    UNLOCKS, START_BASES, CHOICES, QUEST, QUEST_STUDY, RESEARCH, RECIPES, QUEST_MATS, RUMOR_COST, QUEST_ACCEPT_CHANCE, RUMOR_MISS, SEASON_BASES, SHOP_FURNACE, NAME_TRAIT_LIMIT,
    TOWN_REQUESTS, REQUEST_DEADLINE, REQUEST_BOARD, RANKS, TIERS, SMITH, HOME, FIDGET, SPECIAL_NOTES, LORD_ORDER, FOREST_FLOORS, BOARD_JOBS, BOARD_DEADLINE,
    BOARD_ACCEPT_CHANCE, TIDBITS, FOUND_JUNK, GIVEN_UP, WORKERS, ECONOMY,
    ADVENTURERS: T.ADVENTURERS, TOWNSFOLK: T.TOWNSFOLK, ORGANIZATIONS: T.ORGANIZATIONS,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.KoboData = data;
})(typeof window !== 'undefined' ? window : globalThis);
