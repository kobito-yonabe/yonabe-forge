// イベント指示カード(作者「イベントごとに、絵や文書を指定するイベント指示カード的なものは作っても良いね」)。
// 1枚が1つの出来事。ゲームはカードを読んで動かすだけなので、カードを足せば出来事が増える。
// カードの中身は data/tables/events.csv(カード)・event_lines.csv(文)・event_choices.csv(選択肢) にある。
// 絵と文は外から差し替える前提。全年齢の目安は作者「日本の子供向けアニメで許されるくらい」。
(function (root) {
  'use strict';
  const T = (typeof module !== 'undefined' && module.exports) ? require('./tables.js') : root.KoboTables;
  const api = { cards: T.EVENT_CARDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KoboEvents = api;
})(typeof window !== 'undefined' ? window : globalThis);
