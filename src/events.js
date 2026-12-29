// イベント指示カード(作者「イベントごとに、絵や文書を指定するイベント指示カード的なものは作っても良いね」)。
// 1枚が1つの出来事。ゲームはカードを読んで動かすだけなので、カードを足せば出来事が増える。
// 絵と文は外から差し替える前提(絵は絵の係が描いて差し込む。文は誰が書いてもいい)。
// 全年齢の目安は作者「日本の子供向けアニメで許されるくらい」。ここの文と絵の枠は仮(コメディ寄り)。
//
// カードの書き方
//   id      : カードの名前(英数字)
//   title   : 出来事の名前
//   when    : いつ起きるか。place=休みの行き先、who=休みに行った人(master/kuro)、season=季節、once=1回だけ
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
  ];
  const api = { cards };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KoboEvents = api;
})(typeof window !== 'undefined' ? window : globalThis);
