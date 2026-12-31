// 工房の様子(仮の絵と動き)。作者(12/28)「絵がつかないとまだ楽しく無い」「動くような数字もない」→ 仮の姿と動く数字を入れる。
// 本物の絵は Muse・ComfyUI に頼む。差し替えは figure() の中身を <img> に変えるだけで済むようにしてある。
(function (root) {
  'use strict';

  // 試作で遊ぶための絵(クロが描いた。本番の絵は ねいろ・ComfyUI に頼む)。
  // クロの見た目は クロの設定: 銀白の髪、尖った耳、透けた羽、丸眼鏡、青緑のベスト、赤茶のエプロン、歯車のペンダント、腰の工具入れ、金槌。
  // 小人なので、工房主より小さく描く。動く所には class を付けて、CSS で動かす(arm=金槌の腕、wing=羽、eye=まばたき、snack=お菓子)。
  function figure(kind) {
    // ねいろは絵が来るまで、名前の札だけ(キャラクターの絵はねいろ・絵の係)
    if (kind === 'neiro') {
      return '<svg class="fig neiro" viewBox="0 0 80 100" aria-hidden="true"><rect x="14" y="30" width="52" height="56" rx="10" fill="#efe6f5" stroke="#a48cb8" stroke-dasharray="4 3"/>' +
        '<text x="40" y="62" text-anchor="middle" font-size="13" fill="#6a5580">ねいろ</text><text x="40" y="78" text-anchor="middle" font-size="9" fill="#8a7a9a">絵は後で</text></svg>';
    }
    if (kind === 'master') {
      return '<svg class="fig master" viewBox="0 0 80 100" aria-hidden="true">' +
        // 足と靴
        '<rect x="30" y="80" width="8" height="15" fill="#4a3626"/><rect x="42" y="80" width="8" height="15" fill="#4a3626"/>' +
        '<rect x="28" y="92" width="11" height="6" rx="2" fill="#2b2018"/><rect x="41" y="92" width="11" height="6" rx="2" fill="#2b2018"/>' +
        // 左の腕(腰に手)
        '<rect x="16" y="46" width="9" height="22" rx="4.5" fill="#d9c7a8"/><circle cx="20.5" cy="69" r="3.6" fill="#e9c9a0"/>' +
        // 体(麻のシャツ)と革の前掛け
        '<rect x="23" y="43" width="34" height="41" rx="9" fill="#d9c7a8"/>' +
        '<path d="M26 55 h28 v27 q-14 5 -28 0 z" fill="#6b4a2a"/>' +
        '<line x1="28" y1="55" x2="31" y2="44" stroke="#6b4a2a" stroke-width="2"/><line x1="52" y1="55" x2="49" y2="44" stroke="#6b4a2a" stroke-width="2"/>' +
        '<rect x="34" y="62" width="12" height="8" rx="1.5" fill="#5a3c22"/>' +
        // 頭
        '<circle cx="40" cy="28" r="14" fill="#e9c9a0"/>' +
        '<path d="M26 28 q0 -17 14 -17 q14 0 14 17 q-4 -8 -14 -8 q-10 0 -14 8 z" fill="#5a3a22"/>' +
        '<rect x="26" y="20" width="28" height="4.5" rx="2.2" fill="#a3361b"/>' +
        '<g class="eye"><circle cx="35" cy="30" r="1.8" fill="#2b2620"/><circle cx="45" cy="30" r="1.8" fill="#2b2620"/></g>' +
        '<path d="M33 26.5 h4 M43 26.5 h4" stroke="#5a3a22" stroke-width="1.2"/>' +
        '<path d="M37 35.5 q3 1.6 6 0" stroke="#7a4b3a" stroke-width="1.3" fill="none"/>' +
        // 右の腕と金槌
        '<g class="arm"><rect x="55" y="46" width="9" height="19" rx="4.5" fill="#d9c7a8"/><circle cx="59.5" cy="66" r="3.6" fill="#e9c9a0"/>' +
        '<rect x="58" y="63" width="3" height="17" rx="1" fill="#8b5a2b"/><rect x="52.5" y="78" width="14" height="7" rx="2" fill="#6b6f75"/></g>' +
        '</svg>';
    }
    return '<svg class="fig kuro" viewBox="0 0 80 100" aria-hidden="true">' +
      // 透けた羽(後ろ)
      '<g class="wing left"><ellipse cx="22" cy="54" rx="10" ry="19" transform="rotate(-28 22 54)" fill="#cfeefa" fill-opacity=".55" stroke="#9fd3e6"/></g>' +
      '<g class="wing right"><ellipse cx="58" cy="54" rx="10" ry="19" transform="rotate(28 58 54)" fill="#cfeefa" fill-opacity=".55" stroke="#9fd3e6"/></g>' +
      // 足と靴
      '<rect x="32" y="82" width="6" height="11" fill="#4a3626"/><rect x="42" y="82" width="6" height="11" fill="#4a3626"/>' +
      '<rect x="30" y="90" width="9" height="6" rx="2.5" fill="#2b2018"/><rect x="41" y="90" width="9" height="6" rx="2.5" fill="#2b2018"/>' +
      // 左の腕(お菓子を持つ方)
      '<g class="hand-l"><rect x="20" y="58" width="7" height="15" rx="3.5" fill="#f3efe6"/><circle cx="23.5" cy="74" r="3" fill="#f6dcc4"/></g>' +
      // シャツ・青緑のベスト・赤茶のエプロン
      '<rect x="26" y="55" width="28" height="31" rx="8" fill="#f3efe6"/>' +
      '<rect x="26" y="55" width="11" height="24" rx="5" fill="#2e8b85"/><rect x="43" y="55" width="11" height="24" rx="5" fill="#2e8b85"/>' +
      '<path d="M29 69 h22 v16 q-11 4 -22 0 z" fill="#8b3a2a"/>' +
      // 歯車のペンダントと腰の工具入れ
      '<line x1="36" y1="56" x2="40" y2="61" stroke="#8b6a1f" stroke-width=".8"/><line x1="44" y1="56" x2="40" y2="61" stroke="#8b6a1f" stroke-width=".8"/>' +
      '<circle cx="40" cy="63.5" r="3.6" fill="none" stroke="#d4a640" stroke-width="2" stroke-dasharray="1.4 1.2"/><circle cx="40" cy="63.5" r="2.4" fill="#d4a640"/><circle cx="40" cy="63.5" r=".9" fill="#8b6a1f"/>' +
      '<rect x="50" y="72" width="8" height="9" rx="1.6" fill="#6b4a2a"/><rect x="52" y="69" width="1.6" height="4" fill="#9aa0a6"/><rect x="55" y="68" width="1.6" height="5" fill="#8b5a2b"/>' +
      // 尖った耳と頭
      '<polygon points="25,35 11,28 25,43" fill="#f6dcc4" stroke="#e0bfa2"/><polygon points="55,35 69,28 55,43" fill="#f6dcc4" stroke="#e0bfa2"/>' +
      '<circle cx="40" cy="36" r="17" fill="#f6dcc4"/>' +
      // 銀白の髪
      '<path d="M22 37 q-1 -23 18 -23 q19 0 18 23 q-4 -9 -9 -10 q-3 5 -9 4 q-6 3 -10 -2 q-5 2 -8 8 z" fill="#e9eef2" stroke="#bcc6cd"/>' +
      '<path d="M39 14 q2 -7 8 -5 q-5 1 -6 6 z" fill="#e9eef2" stroke="#bcc6cd"/>' +
      // 丸眼鏡と目
      '<g class="eye"><circle cx="33" cy="39" r="1.7" fill="#2b2620"/><circle cx="47" cy="39" r="1.7" fill="#2b2620"/></g>' +
      '<circle cx="33" cy="39" r="5" fill="#ffffff" fill-opacity=".25" stroke="#4a3b2a" stroke-width="1.4"/><circle cx="47" cy="39" r="5" fill="#ffffff" fill-opacity=".25" stroke="#4a3b2a" stroke-width="1.4"/>' +
      '<path d="M38 38.5 q2 -1.2 4 0" stroke="#4a3b2a" stroke-width="1.2" fill="none"/>' +
      '<ellipse cx="28.5" cy="46" rx="2.5" ry="1.4" fill="#f2a9a0" fill-opacity=".6"/><ellipse cx="51.5" cy="46" rx="2.5" ry="1.4" fill="#f2a9a0" fill-opacity=".6"/>' +
      '<path d="M37.5 48 q2.5 1.8 5 0" stroke="#7a4b3a" stroke-width="1.2" fill="none"/>' +
      // お菓子(休んでいる時だけ見える)
      '<g class="snack"><circle cx="31" cy="53" r="4.6" fill="#d9a35b" stroke="#b07a35"/><circle cx="29.5" cy="52" r=".9" fill="#6b3f1f"/><circle cx="32.5" cy="54.5" r=".9" fill="#6b3f1f"/><path d="M34.5 50 l1.5 -1.5 l.5 2 z" fill="#fffdf8"/></g>' +
      // 右の腕と金槌
      '<g class="arm"><rect x="53" y="58" width="7" height="14" rx="3.5" fill="#f3efe6"/><circle cx="56.5" cy="73" r="3" fill="#f6dcc4"/>' +
      '<rect x="55.4" y="70" width="2.4" height="13" rx="1" fill="#8b5a2b"/><rect x="51" y="81.5" width="11" height="6" rx="1.5" fill="#7a7f86"/></g>' +
      '</svg>';
  }

  // 金床(とんかん叩く時だけ足元に置く)
  const ANVIL = '<svg class="anvil" viewBox="0 0 40 22" aria-hidden="true"><path d="M4 2 h30 q-2 6 -9 6 v6 h5 v6 h-22 v-6 h5 v-6 q-7 0 -9 -6 z" fill="#5b6066"/><rect x="4" y="2" width="30" height="2" fill="#7a7f86"/></svg>';

  const DOING = {
    smith: () => '鍛冶ポイントを貯めている',
    chores: () => '家事をしている',
    craft: (p, D) => D.BASES[p.base] ? D.BASES[p.base].name + 'を作っている' : '作っている',
    mass: (p, D) => D.BASES[p.base] ? D.BASES[p.base].name + 'をまとめて作っている' : 'まとめて作っている',
    recipe: (p, D) => D.RECIPES[p.recipe] ? D.RECIPES[p.recipe].name + 'を作っている' : 'レシピの品を作っている',
    random: () => 'でたらめに作っている',
    copy: () => '素材を複製している',
    gather: () => '町はずれで採取している',
    research: () => '古い本を読んでいる',
    rest: (p, D) => (p.place && p.place !== 'home' && D.VACATIONS && D.VACATIONS[p.place] ? D.VACATIONS[p.place].name.replace('旅行: ', '旅行中(') + (p.place === 'sea' || p.place === 'spa' ? ')' : '') : '休んでいる'),
  };
  // 動きの種類: hammer=とんかん、split=ポンと分裂、sparkle=きらっと増える、walk=出かける、read=本、sleep=休む、wobble=でたらめ
  function motionOf(plan, copyScene, kind) {
    if (plan && !plan.resting && plan.action === 'rest' && (plan.place === 'forest' || plan.place === 'town')) return 'walk'; // 探索は出かける
    if (!plan || plan.resting || plan.action === 'rest') return kind === 'kuro' ? 'snacking' : 'sleep'; // 作者「お菓子食べてるクロ可愛い」
    if (plan.action === 'copy') return copyScene === 0 ? 'split' : copyScene === 1 ? 'hammer' : 'sparkle';
    return { smith: 'hammer', chores: 'walk', craft: 'hammer', mass: 'hammer fast', recipe: 'hammer', random: 'wobble', gather: 'walk', research: 'read' }[plan.action] || 'sleep';
  }
  const SOUND = { snacking: 'もぐ', hammer: 'カン', 'hammer fast': 'カンカン', split: 'ポン', sparkle: 'きらっ', wobble: '?', walk: '', read: '……', sleep: 'zz' };

  // opts: { auto: 自動で進めているか, ms: 1ターンの長さ, copyScene: 直前の複製の場面 }
  function stageHtml(state, D, opts) {
    let h = '<section class="stage" aria-label="工房の様子">';
    state.workers.forEach((w) => {
      const plan = state.plans[w.id];
      const motion = motionOf(plan, w.id === 'kuro' ? opts.copyScene : null, w.id);
      const doing = plan && plan.resting ? '休んでいる' : (DOING[plan && plan.action] || DOING.rest)(plan || {}, D);
      // 進み具合: 自動の間は1ターンかけて満ちる。止めている時は役割の進み(◯つ作るまで)
      let bar = '';
      const n = plan && /^count\d+$/.test(plan.until || '') ? Number(plan.until.slice(5)) : 0;
      if (opts.auto && motion !== 'sleep' && motion !== 'snacking') bar = '<span class="work"><span class="fill" style="animation-duration:' + opts.ms + 'ms"></span></span>';
      else if (plan && plan.action === 'research' && opts.study) bar = '<span class="work"><span style="width:' + opts.study.pct + '%"></span></span><span class="muted">' + opts.study.pct + '%分かった</span>';
      else if (n) bar = '<span class="work"><span style="width:' + Math.min(100, Math.round(100 * (plan.progress || 0) / n)) + '%"></span></span><span class="muted">' + (plan.progress || 0) + '/' + n + '</span>';
      h += '<div class="actor ' + motion + '">' +
        '<div class="figs">' + (/hammer/.test(motion) ? ANVIL : '') + figure(w.id) + (motion === 'split' ? '<span class="clone">' + figure(w.id) + '</span>' : '') +
        (SOUND[motion] ? '<span class="sound">' + SOUND[motion] + '</span>' : '') + '</div>' +
        '<div class="who"><b>' + w.name + '</b> <span class="muted">' + doing + '</span></div>' +
        (w.id === 'kuro' && state.fidget ? '<div class="fidget">' + state.fidget + '</div>' : '') +
        '<div class="row">' + bar + '</div></div>';
    });
    return h + '</section>';
  }

  root.KoboStage = { stageHtml, motionOf, figure };
})(typeof window !== 'undefined' ? window : globalThis);
