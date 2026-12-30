// イベント指示カード(作者「イベントごとに、絵や文書を指定するイベント指示カード的なものは作っても良いね」)。
// 1枚が1つの出来事。ゲームはカードを読んで動かすだけなので、カードを足せば出来事が増える。
// 絵と文は外から差し替える前提(絵は絵の係が描いて差し込む。文は誰が書いてもいい)。
// 全年齢の目安は作者「日本の子供向けアニメで許されるくらい」。ここの文と絵の枠は仮(コメディ寄り)。
//
// カードの書き方
//   id      : カードの名前(英数字)
//   title   : 出来事の名前
//   when    : いつ起きるか。place=休みの行き先、who=休みに行った人(master/kuro)、season=季節、once=1回だけ、chance=その週に起きる割合
//   art     : 絵の枠。slot=差し込む絵の名前、note=絵の係への頼み、image=描いた絵のファイル(無ければ仮の絵)
//   lines   : 文の枠。上から順に出す
//   choices : 選択肢。label=押す所、result=選んだ後の文、effect=何が動くか
//             effect に使えるもの: money, kuroMood, masterMood, town, lord, outer, rareLot(珍しい素材の数)
(function (root) {
  'use strict';
  const cards = [
    {
      id: 'sea-kuro-crowd',
      title: '群れのクロの海',
      when: { place: 'sea', who: 'kuro', season: '夏', once: true },
      art: {
        slot: 'sea-kuro-crowd',
        note: '浜に並ぶたくさんのクロ。水着はクロごとに違う(作者「クロキャラごとに👙異なると」)。砂のお城、浮き輪',
        image: null,
        placeholder: { kuro: 7 },
      },
      lines: [
        '……浜に、クロが並んでいる。数えると7人。',
        '砂でお城を作った。塔が3本。……1本はたぶん鍋。',
        '1人、浮き輪で沖へ流されていく。手を振っている。',
        '帰る前に数えたら、6人。……1人、足りない。',
        '……気づいたら、8人に増えて戻ってきた。1人だけ、貝殻を持っている。',
      ],
      choices: [
        { label: '貝殻をもらう', result: '貝殻の中から、見たことのない素材が出てきた', effect: { rareLot: 1, kuroMood: 10 } },
        { label: '海に返す', result: '貝殻を波に返した。港の方で、ちょっとした噂になったらしい', effect: { outer: 3 } },
      ],
    },
    {
      id: 'forest-acorn-hut',
      title: '森のどんぐり小屋',
      when: { place: 'forest', who: 'kuro', chance: 0.35 },
      art: { slot: 'forest-acorn-hut', note: '森の奥の、どんぐりでできた小さな小屋。中にクロがいる', image: null, placeholder: { kuro: 2 } },
      lines: [
        '……森の奥に、どんぐりでできた小屋があった。',
        '中で、もう1人のクロがお茶を飲んでいる。……誰。',
        '「……どうぞ」と、木の実の皿を出された。',
      ],
      choices: [
        { label: 'お茶をもらう', result: '……おいしかった。体力が戻った', effect: { kuroMood: 15 } },
        { label: '木の実を少し分けてもらう', result: '帰りの袋に、つやつやの素材が入っていた', effect: { rareLot: 1 } },
      ],
    },
    {
      id: 'town-street-rumor',
      title: '屋台の立ち話',
      when: { place: 'town', chance: 0.35 },
      art: { slot: 'town-street-rumor', note: '夕方の屋台通り。焼き菓子の湯気', image: null, placeholder: { kuro: 1 } },
      lines: [
        '屋台で焼き菓子を買ったら、店のおじさんが話しかけてきた。',
        '「あんた、あの工房の人かい。北の方の話、聞いたかい」',
      ],
      choices: [
        { label: '話を聞く', result: '遠くの町の噂を聞いた。工房の名前が少し広まったらしい', effect: { outer: 2 } },
        { label: '焼き菓子をもう1つ買う', result: '……クロが喜んだ(5銀貨)', effect: { money: -5, kuroMood: 10 } },
      ],
    },
  ];
  const api = { cards };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KoboEvents = api;
})(typeof window !== 'undefined' ? window : globalThis);
