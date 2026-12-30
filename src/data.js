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

  // 素材5種(仕様書5章の例から)。price は店の買い値
  const MATERIALS = {
    iron: { name: '鉄', price: 20, traits: ['heavy', 'sturdy'] },
    stone: { name: '石', price: 8, traits: ['fireproof', 'heavy'] },
    wood: { name: '木', price: 6, traits: ['light', 'flammable'] },
    fur: { name: '毛皮', price: 15, traits: ['warm', 'light'] },
    straw: { name: '藁', price: 3, traits: ['cheap', 'flammable', 'packed'] },
  };

  // 採取した素材に付くことがある、ランダムな個性(作者「アイテム固有の個性とランダムな個性」)。値は仮
  const MAT_RANDOM = {
    iron: ['fireproof', 'light', 'brittle', 'hungry'],
    stone: ['sturdy', 'warm', 'brittle', 'drafty'],
    wood: ['sturdy', 'fireproof', 'packed', 'brittle'],
    fur: ['packed', 'sturdy', 'drafty', 'hungry'],
    straw: ['warm', 'light', 'drafty', 'brittle'],
  };
  const COPY_COST = 15; // クロの素材の複製に使うお菓子代(銀貨、仮。1つにつき)。2週で1つ。やる気も使う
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
  const GATHER = {
    expPerLv: 6, // 採取の腕が1上がる経験(拾った数で増える)
    lotChanceUp: 0.05, // 腕1ごとに個性が付く割合が上がる(上限0.9)
    lv2Chance: 0.15, // 腕1ごとに、個性がLv2になる割合(上限0.6)
    lv3Chance: 0.05, // 腕1ごとに、個性がLv3になる割合(上限0.25)
    maxTraitLv: 3,
    traitLvScore: 3, // 個性Lv1つにつき、品質の数が上がる(困った個性は下がる)
    traitLvBonus: 0.05, // 個性Lv1つにつき、評価額が上がる割合
  };
  // イベント指示カード(src/events.js)。カードを足せば出来事が増える
  const EVENT_CARDS = ((typeof module !== 'undefined' && module.exports) ? require('./events.js') : (root.KoboEvents || { cards: [] })).cards;
  const COPY_SKILL = 2; // 複製が解放されるクロの腕(仮)。作者「複製はクロのスキルが上がってからかな」
  // 複製の場面。毎回どれか1つ(作者「アイテムを持ってるクロがポンって分裂して2人とも同じの持ってる」「とんかん叩いてたら同じものができてる」)
  const COPY_SCENES = [
    '{x}を抱えたクロが、ポンと2人に分かれた。……2人とも同じのを持ってる。少ししたら1人に戻った',
    'クロがとんかん叩いてたら、いつのまにか{x}がもう1つできてた',
    'クロが{x}をじっと見て、目をつぶった。……開けたら2つになってた',
    'お菓子をかじりながら{x}を撫でてたら、隣に同じのが転がってた',
    'クロが{x}を桶に入れて、ふたをして、3回振った。……2つ出てきた',
  ];
  const LOT_CHANCE = 0.6; // 採取した素材にランダムな個性が付く確率(仮)

  // 特性12個。te は続ける形、adj は名詞の前の形
  // kind: good=良い、mixed=物と場面で変わる、bad=困った
  // value は場面ごとの良し悪し(home=家・町、carry=持ち歩き、fight=戦う)
  const TRAITS = {
    sturdy: { name: '丈夫', te: '丈夫で', adj: '丈夫な', kind: 'good', value: { home: 1, carry: 1, fight: 2 } },
    light: { name: '軽い', te: '軽くて', adj: '軽い', kind: 'good', value: { home: 0, carry: 2, fight: 1 } },
    warm: { name: '温かい', te: '温かくて', adj: '温かい', kind: 'good', value: { home: 2, carry: 2, fight: 0 } },
    fireproof: { name: '火に強い', te: '火に強くて', adj: '火に強い', kind: 'good', value: { home: 2, carry: 1, fight: 1 } },
    flame: { name: '焔', te: '焔をまとって', adj: '焔の', kind: 'good', value: { home: 1, carry: 0, fight: 3 }, noun: true, rarity: 'rare' },
    packed: { name: 'ぎっしり詰まった', te: 'ぎっしり詰まって', adj: 'ぎっしり詰まった', kind: 'mixed', value: { home: 2, carry: -1, fight: 1 } },
    heavy: { name: '重い', te: '重くて', adj: '重い', kind: 'mixed', value: { home: 1, carry: -2, fight: 0 } },
    flammable: { name: 'よく燃える', te: 'よく燃えて', adj: 'よく燃える', kind: 'mixed', value: { home: -1, carry: -1, fight: 0 } },
    cheap: { name: '安い', te: '安くて', adj: '安い', kind: 'mixed', value: { home: 0, carry: 0, fight: 0 } },
    brittle: { name: '脆い', te: '脆くて', adj: '脆い', kind: 'bad', value: { home: -2, carry: -2, fight: -2 } },
    drafty: { name: '隙間風が吹く', te: '隙間風が吹いて', adj: '隙間風が吹く', kind: 'bad', value: { home: -2, carry: -1, fight: 0 } },
    hungry: { name: 'お腹が空く', te: 'お腹が空いて', adj: 'お腹が空く', kind: 'bad', value: { home: -1, carry: -1, fight: -1 } },
    // 逸品(スーパーレア): 領主の品(高のポイントで作った物納・お題の品)にだけ付く(作者「領主の依頼のアイテムのようなものスーパーレア」)
    crest: { name: '紋章入り', te: '紋章入りで', adj: '紋章入りの', kind: 'good', value: { home: 1, carry: 1, fight: 2 }, noun: true, rarity: 'super' },
  };
  // 個性のレア度(作者「丈夫とかのノーマルと、焔みたいなレア、領主の依頼のアイテムのようなものスーパーレア、国宝級のものレジェンダリー」)。
  // 名前は職人の目利きの言葉(12/30、作者「1で」): 並 → 上物 → 逸品 → 国宝級 → 伝説級。
  // rarity が無い個性は並。試作は逸品まで(国宝級・伝説級は名前だけ)
  const RARITIES = {
    normal: { name: '並', rank: 0 },
    rare: { name: '上物', rank: 1 },
    super: { name: '逸品', rank: 2 },
    treasure: { name: '国宝級', rank: 3 },
    legend: { name: '伝説級', rank: 4 },
  };
  const BAD_TRAITS = ['brittle', 'drafty', 'hungry'];

  // 基本形6つ(仕様書16章)。slots は素材の枠。null は「なし」を選べる
  // level は難しさ(作る画面で最初に選ぶ段階)。作者「鍋(難易度低)」「剣(普通)」。外套・炉は仮
  // override は、その物でだけ良し悪しが変わる特性
  const BASES = {
    sword: { name: '剣', scene: 'fight', price: 40, level: 'normal', slots: [['iron', 'stone'], [null, 'wood', 'fur', 'straw']] },
    armor: { name: '鎧', scene: 'fight', price: 50, level: 'normal', slots: [['iron', 'fur'], [null, 'fur', 'wood', 'straw']] },
    pot: { name: '鍋', scene: 'home', price: 20, level: 'low', slots: [['iron', 'stone'], [null, 'wood', 'straw']], override: { flammable: -3 } },
    cloak: { name: '外套', scene: 'carry', price: 30, level: 'low', slots: [['fur', 'straw'], [null, 'fur', 'straw', 'wood']], override: { drafty: -3, flammable: -2 } },
    brick: { name: '煉瓦', scene: 'home', price: 14, level: 'low', slots: [['stone'], [null, 'straw', 'wood']], override: { flammable: -3 } },
    furnace: { name: '炉', scene: 'home', price: 60, level: 'normal', slots: [['stone', 'iron'], [null, 'stone', 'iron', 'wood']], override: { flammable: 3 } },
  };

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
  const SMITH = {
    pointsPerSkill: 1.5, // 腕1 = 1週に1.5(半月で腕×3。作者「鍛治ポイントは腕✖3くらいが良さそう」は半月の時の値。「一月単位で見るとあまり変わらないつもり」)
    kuroCap: 5, // クロは一人だと半月で10が限度(作者)。1週で5
    tiredRate: 0.6, // 体力30未満の時に貯まる割合(仮)
    poolCap: 60, // 倉に貯めておけるポイントの上限(低1・普3…で数える。仮)。あふれた分は消える
    expPerPoint: 0.15, // 使った時に入る経験(1ポイントの重さあたり、仮)。貯めるだけでは入らない
    kuroShare: 0.25, // 工房主のポイントを使った時、クロにもこの割合の経験が入る(作者「クロは経験が共有されるから増えるとインフレ的に成長する」「クロの鍛治ポイントが少ないからなかなか腕が上がらない」。仮)
    extraBonus: 0.08, // 1個に足したポイント1つで上がる評価額の割合(仮)
    extraMax: 3, // 1個に足せるポイント(仮)
    skillBonus: 0.02, // 貯めた人の腕1つで上がる評価額の割合(仮)
    autoBuyRate: 1.25, // クロに任せた時、足りない素材を勝手に買ってくる割高(作者「多少高くつくので、利益は減る」、値は仮)
    startPool: { master: { low: 4, normal: 2 } }, // 始めから倉にある分(10)。作者「開始時点で鍛治ポイントは10くらい」
    startPlan: { master: { low: 3, normal: 2 }, kuro: { low: 3 } }, // 最初の季節の計画(腕×3に合わせた)
    recipeTier: 'good', // お題の品は高のポイントで作る
    recipeCost: 1,
  };
  // 家事(作者「高いと部屋が綺麗になって、美味しいもの食べれて体力消費が減る」)。値は仮
  const HOME = { start: 50, chores: 20, decay: 4, clean: 60, workSave: 0.5, restPlus: 5 }; // 週にして半分
  // クロのそわそわ(特別が近い・特別がある・倉があふれそう)
  const FIDGET = {
    near: ['……特別、もうすぐ貯まる。そわそわする', '……今日は、変なのができそうな気がする'],
    ready: ['……特別のポイント、使わないの？ 何か作りたい', '……特別、倉で光ってる。気になる'],
    full: ['……倉のポイント、そろそろあふれる', '……貯めすぎ。使おう'],
  };
  const SPECIAL_NOTES = ['……なんでできたか、分からない', '……どこの時代の物だろう', '……もう一回は、たぶん無理', '……叩いてたら、勝手にこうなった'];

  // 炉の特性から、最高品質の時に上乗せされる工具の特性
  const FURNACE_TOOL_TRAIT = { flammable: 'flame', fireproof: 'fireproof', sturdy: 'sturdy' };

  // 町の人の小さな依頼(仮)。traits は必須、noTraits は付いていたらだめ
  const TOWN_REQUESTS = [
    { id: 'inn-pot', who: '宿屋のおかみ', text: '焦げつかない鍋がほしいの。', base: 'pot', count: 1, traits: ['fireproof'], reward: 60 },
    { id: 'woodcutter', who: '木こり', text: '山で動きやすい外套がいる。', base: 'cloak', count: 1, traits: ['light'], reward: 70 },
    { id: 'gatekeeper', who: '門番', text: 'へこまない鎧を頼む。', base: 'armor', count: 1, traits: ['sturdy'], reward: 120 },
    { id: 'baker', who: 'パン屋', text: 'もっと火のまわりがいい炉にしたくて。', base: 'furnace', count: 1, traits: ['flammable'], reward: 140 },
    { id: 'carpenter', who: '大工', text: '火事に強い煉瓦を5個。', base: 'brick', count: 5, traits: ['fireproof'], reward: 100 },
    { id: 'rookie', who: '新米の冒険者', text: '振り回せる軽い剣がほしいです。', base: 'sword', count: 1, traits: ['light'], reward: 90 },
    { id: 'shepherd', who: '羊飼い', text: '夜番のときに温かい外套があると助かる。', base: 'cloak', count: 1, traits: ['warm'], reward: 80 },
    { id: 'kid', who: '近所の子ども', text: 'なんでもいいから、剣!', base: 'sword', count: 1, traits: [], reward: 30, town: 4 },
    { id: 'tavern', who: '酒場の主人', text: '安い鍋を3つ。客がすぐ落とすんだ。', base: 'pot', count: 3, traits: ['cheap'], reward: 60 },
    { id: 'nightwatch', who: '夜警', text: '温かくて軽い外套。贅沢は言わない……いや言ってるか。', base: 'cloak', count: 1, traits: ['warm', 'light'], reward: 130 },
    { id: 'old-couple', who: '老夫婦', text: '隙間風の入らない煉瓦を3つ。', base: 'brick', count: 3, traits: [], noTraits: ['drafty'], reward: 70, town: 3 },
    { id: 'smith-rival', who: '通りの鍛冶屋', text: 'うちじゃ作れない、焔の剣を見てみたい。', base: 'sword', count: 1, traits: ['flame'], reward: 200, rank: 'B' },
    { id: 'garrison', who: '詰所の隊長', text: '見回り用に、丈夫な鎧を3つ。', base: 'armor', count: 3, traits: ['sturdy'], tier: 'normal', rank: 'B' },
    { id: 'inn-big', who: '宿屋のおかみ', text: '新しい台所に、火に強い鍋を6つ。', base: 'pot', count: 6, traits: ['fireproof'], rank: 'B' },
    { id: 'merchant-guild', who: '商人組合', text: '外の町に見せる、しっかりした外套を2つ。', base: 'cloak', count: 2, traits: ['warm'], tier: 'normal', rank: 'A' },
    // ここから下は伏線。試作の14ターンでは、まず届かない
    { id: 'north-fort', who: '北の砦', text: '凍える夜でも火の消えない炉を。', base: 'furnace', count: 1, traits: ['warm', 'fireproof'], tier: 'best', rank: 'S' },
    { id: 'royal-knight', who: '王都の騎士団長', text: '竜の炎も通さない鎧を、1領だけ。', base: 'armor', count: 1, traits: ['fireproof', 'sturdy'], tier: 'best', rank: 'S' },
  ];
  const REQUEST_DEADLINE = 10; // 仮: 受けてから10週以内。急ぎでない依頼は待ってくれる(前の4ターン=8週より長め)
  // 依頼の掲示板(12/29 決定、仕様書18章)。作者「たくさんの中から選ぶ方式」「全部受けることは最初から無理な数」
  const REQUEST_BOARD = {
    size: 7, // 掲示板に並ぶ数(仮)
    stay: 6, // 受けなければ、この数の週で剥がれる(仮)
    perTurn: 1, // 1週に新しく貼られる数(仮)。すぐ作れるので、貼られる速さで依頼の数を抑える
    limit: 3, // 同時に受けられる数(仮)
    urgentChance: 0.2, // 緊急依頼になる割合(仮)
    urgentDeadline: 4, // 緊急は4週(1ヶ月)。作者「緊急以来みたいなかたちで１ヶ月で作ってくれ」
    urgentRate: 1.5, // 緊急の報酬の倍率(仮)
    margin: 1.3, // 品の値打ちに乗せる割合(仮)。市場で売るより得
    traitPrice: 15, // 欲しい特性1つの上乗せ(仮)
  };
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
  const NAME_TRAIT_LIMIT = 3;

  // 南の森の外周1〜10階(仕様書11章)。drop はその階から取れる素材
  const FOREST_FLOORS = [];
  for (let f = 1; f <= 10; f++) {
    const drop = ['wood', 'straw'];
    if (f >= 3) drop.push('fur');
    FOREST_FLOORS.push({ floor: f, drop, monsters: f < 4 ? ['狼', '大きな羽虫'] : f < 8 ? ['狼', '大猪'] : ['大猪', '木の精'] });
  }

  // 掲示板に出せる依頼(仮)
  const BOARD_JOBS = [
    { id: 'wood', text: '木を4つ集めてほしい', material: 'wood', count: 4, fee: 30 },
    { id: 'straw', text: '藁を5つ集めてほしい', material: 'straw', count: 5, fee: 20 },
    { id: 'fur', text: '毛皮を3つ集めてほしい(3階より奥)', material: 'fur', count: 3, fee: 50 },
    { id: 'deep', text: '外周の奥を探ってほしい', material: null, count: 0, fee: 60 },
  ];
  const BOARD_DEADLINE = 8; // 仮(週): 期日までに誰も受けないこともある
  const BOARD_ACCEPT_CHANCE = 0.3; // 仮(1週あたり)

  // 報告の小ネタ(仕様書11章の4種)。effect はゲームへの小さな効き目
  const TIDBITS = [
    { kind: '手がかり', text: 'ここの狼は寒さに強いようだ。毛皮もそうかもしれない。', effect: { fact: '南の森の狼の毛皮は温かい(確定)' } },
    { kind: '手がかり', text: '大猪は火を嫌って逃げていった。', effect: { fact: '大猪は焔に弱い。焔の品を持たせると奥まで行ける' } },
    { kind: '不穏', text: '盗賊が最近アイテムをちょろまかしている気がする。', effect: { thief: true } },
    { kind: '伝承', text: 'かつて立派な盾を持った旅人が、外周の10階で力尽きたらしい。', effect: { fact: '外周10階に古い宝があるらしい' } },
    { kind: '人間関係', text: '最近、僧侶と賢者の距離感が近い。', effect: {} },
    { kind: '人間関係', text: '戦士が工房の鍋を褒めていた。料理番らしい。', effect: {} },
    { kind: '手がかり', text: '木の精は乾いた藁を怖がる……らしい。', effect: { fact: '木の精は藁の品を嫌う(真偽不明)' } },
  ];

  // 「諦めたもの」と拾い物の名前(仮)
  const FOUND_JUNK = ['穴の空いた鍋', '古びた弁当箱', '石ころ(たぶん)', '鳥の羽', 'ほつれた手袋', '誰かの地図の切れ端'];
  const GIVEN_UP = ['錆びた立派そうな剣', '重すぎる宝箱の中身', '光る石(鑑定できず)', '古い兜', '大猪の牙ひと抱え'];

  // 工房の2人(仕様書4章: 序盤は工房主の方が上手)
  const WORKERS = [
    { id: 'master', name: '工房主', skill: 3 },
    { id: 'kuro', name: 'クロ', skill: 1 },
    // ねいろのお手伝い(作者「途中でねいろがお手伝いにくる。鍛冶はできないが家事と採取はできる」)。来る週は仮
    { id: 'neiro', name: 'ねいろ', skill: 1, joinTurn: 9, can: ['chores', 'gather', 'rest'] },
  ];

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
  const RESEARCH = {
    die: 6,
    flash: 3,
    levels: { easy: { name: 'やさしい', need: 6 }, normal: { name: 'ふつう', need: 12 }, hard: { name: 'むずかしい', need: 16 } }, // 1週に貯まる量は半月と同じなので、要る量を倍に
  };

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
  const RUMOR_COST = 20;
  const QUEST_ACCEPT_CHANCE = 0.45; // お題の素材集めは受けてもらいやすい(仮、1週あたり)
  const RUMOR_MISS = ['酒場の主人の飼い猫が、また太ったらしい', '新米の冒険者が、自分の剣に名前を付けたらしい', '向かいのパン屋が、新しい窯を欲しがっている'];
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

  const ECONOMY = {
    startMoney: 300,
    salary: 15, // 1週あたり(前の半月30を週にした、仮)
    sellLimit: 10, // 1週に市場で売れる数(仮)
    merchantRate: 1.5, // 夏の市で良質以上を売る時の倍率(仮)
    taxRate: 0.1, // 売り上げの1割(決定)
    snackCost: 5, // クロのお菓子代(1週、仮)
    massCount: 3, // クロの量産で1ターンに作る数(仮)
    improveChance: 0.35, // しれっと改善の確率(仮)
    aimChance: 0.85, // 狙った特性を先に引き継ぐ確率(仮)
    aimExtraChance: 0.25, // 素材に無い特性(焔など)を狙った時に付く確率(仮)
    randomCount: 1, // でたらめ製作で1週に作る数(仮)
    sellRate: 0.8, // 市場の売値(評価額に掛ける、仮)
    demandDrop: 0.04, // 1つ売るごとに下がる相場(仮)。鍛冶ポイントで数が出るので、前の0.1から下げた
    demandRecover: 0.08, // 1週で戻る相場(仮)
    randomSellRate: 0.15, // でたらめ製作の品の売値(普通の品より安い。決定は「安くしか売れない」、値は仮)
  };

  const data = {
    SEASONS, TOTAL_TURNS, MATERIALS, TRAITS, RARITIES, BAD_TRAITS, BASES, QUALITIES, FURNACE_TOOL_TRAIT,
    MAT_RANDOM, LOT_CHANCE, COPY_COST, COPY_SKILL, COPY_SCENES, VACATIONS, GATHER, EVENT_CARDS,
    UNLOCKS, START_BASES, CHOICES, QUEST, RESEARCH, RECIPES, QUEST_MATS, RUMOR_COST, QUEST_ACCEPT_CHANCE, RUMOR_MISS, SEASON_BASES, SHOP_FURNACE, NAME_TRAIT_LIMIT,
    TOWN_REQUESTS, REQUEST_DEADLINE, REQUEST_BOARD, RANKS, TIERS, SMITH, HOME, FIDGET, SPECIAL_NOTES, LORD_ORDER, FOREST_FLOORS, BOARD_JOBS, BOARD_DEADLINE,
    BOARD_ACCEPT_CHANCE, TIDBITS, FOUND_JUNK, GIVEN_UP, WORKERS, ECONOMY,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.KoboData = data;
})(typeof window !== 'undefined' ? window : globalThis);
