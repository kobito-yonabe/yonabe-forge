// 作られたファイル。手で直さない。元は data/items/*.csv、作り直しは node scripts/build-items.js
(function (root) {
  'use strict';
  const items = {
    "MATERIALS": {
      "iron": {
        "name": "鉄",
        "price": 20,
        "traits": [
          "heavy",
          "sturdy"
        ]
      },
      "stone": {
        "name": "石",
        "price": 8,
        "traits": [
          "fireproof",
          "heavy"
        ]
      },
      "wood": {
        "name": "木",
        "price": 6,
        "traits": [
          "light",
          "flammable"
        ]
      },
      "fur": {
        "name": "毛皮",
        "price": 15,
        "traits": [
          "warm",
          "light"
        ]
      },
      "straw": {
        "name": "藁",
        "price": 3,
        "traits": [
          "cheap",
          "flammable",
          "packed"
        ]
      }
    },
    "MAT_RANDOM": {
      "iron": [
        "fireproof",
        "light",
        "brittle",
        "hungry"
      ],
      "stone": [
        "sturdy",
        "warm",
        "brittle",
        "drafty"
      ],
      "wood": [
        "sturdy",
        "fireproof",
        "packed",
        "brittle"
      ],
      "fur": [
        "packed",
        "sturdy",
        "drafty",
        "hungry"
      ],
      "straw": [
        "warm",
        "light",
        "drafty",
        "brittle"
      ]
    },
    "TRAITS": {
      "sturdy": {
        "name": "丈夫",
        "te": "丈夫で",
        "adj": "丈夫な",
        "kind": "good",
        "value": {
          "home": 1,
          "carry": 1,
          "fight": 2
        }
      },
      "light": {
        "name": "軽い",
        "te": "軽くて",
        "adj": "軽い",
        "kind": "good",
        "value": {
          "home": 0,
          "carry": 2,
          "fight": 1
        }
      },
      "warm": {
        "name": "温かい",
        "te": "温かくて",
        "adj": "温かい",
        "kind": "good",
        "value": {
          "home": 2,
          "carry": 2,
          "fight": 0
        }
      },
      "fireproof": {
        "name": "火に強い",
        "te": "火に強くて",
        "adj": "火に強い",
        "kind": "good",
        "value": {
          "home": 2,
          "carry": 1,
          "fight": 1
        }
      },
      "flame": {
        "name": "焔",
        "te": "焔をまとって",
        "adj": "焔の",
        "kind": "good",
        "value": {
          "home": 1,
          "carry": 0,
          "fight": 3
        },
        "noun": true,
        "rarity": "rare"
      },
      "packed": {
        "name": "ぎっしり詰まった",
        "te": "ぎっしり詰まって",
        "adj": "ぎっしり詰まった",
        "kind": "mixed",
        "value": {
          "home": 2,
          "carry": -1,
          "fight": 1
        }
      },
      "heavy": {
        "name": "重い",
        "te": "重くて",
        "adj": "重い",
        "kind": "mixed",
        "value": {
          "home": 1,
          "carry": -2,
          "fight": 0
        }
      },
      "flammable": {
        "name": "よく燃える",
        "te": "よく燃えて",
        "adj": "よく燃える",
        "kind": "mixed",
        "value": {
          "home": -1,
          "carry": -1,
          "fight": 0
        }
      },
      "cheap": {
        "name": "安い",
        "te": "安くて",
        "adj": "安い",
        "kind": "mixed",
        "value": {
          "home": 0,
          "carry": 0,
          "fight": 0
        }
      },
      "brittle": {
        "name": "脆い",
        "te": "脆くて",
        "adj": "脆い",
        "kind": "bad",
        "value": {
          "home": -2,
          "carry": -2,
          "fight": -2
        }
      },
      "drafty": {
        "name": "隙間風が吹く",
        "te": "隙間風が吹いて",
        "adj": "隙間風が吹く",
        "kind": "bad",
        "value": {
          "home": -2,
          "carry": -1,
          "fight": 0
        }
      },
      "hungry": {
        "name": "お腹が空く",
        "te": "お腹が空いて",
        "adj": "お腹が空く",
        "kind": "bad",
        "value": {
          "home": -1,
          "carry": -1,
          "fight": -1
        }
      },
      "crest": {
        "name": "紋章入り",
        "te": "紋章入りで",
        "adj": "紋章入りの",
        "kind": "good",
        "value": {
          "home": 1,
          "carry": 1,
          "fight": 2
        },
        "noun": true,
        "rarity": "super"
      }
    },
    "RARITIES": {
      "normal": {
        "name": "並",
        "rank": 0,
        "casual": "ないよりまし"
      },
      "rare": {
        "name": "上物",
        "rank": 1,
        "casual": "わりといい"
      },
      "super": {
        "name": "逸品",
        "rank": 2,
        "casual": "これはすごい"
      },
      "treasure": {
        "name": "国宝級",
        "rank": 3,
        "casual": "はじめて見た",
        "nameOnly": true
      },
      "legend": {
        "name": "伝説級",
        "rank": 4,
        "casual": "見たけど信じられない",
        "nameOnly": true
      },
      "myth": {
        "name": "神話級",
        "rank": 5,
        "casual": "人類にははやすぎた",
        "nameOnly": true
      }
    },
    "BASES": {
      "sword": {
        "name": "剣",
        "scene": "fight",
        "price": 40,
        "level": "normal",
        "slots": [
          [
            "iron",
            "stone"
          ],
          [
            null,
            "wood",
            "fur",
            "straw"
          ]
        ]
      },
      "armor": {
        "name": "鎧",
        "scene": "fight",
        "price": 50,
        "level": "normal",
        "slots": [
          [
            "iron",
            "fur"
          ],
          [
            null,
            "fur",
            "wood",
            "straw"
          ]
        ]
      },
      "pot": {
        "name": "鍋",
        "scene": "home",
        "price": 20,
        "level": "low",
        "slots": [
          [
            "iron",
            "stone"
          ],
          [
            null,
            "wood",
            "straw"
          ]
        ],
        "override": {
          "flammable": -3
        }
      },
      "cloak": {
        "name": "外套",
        "scene": "carry",
        "price": 30,
        "level": "low",
        "slots": [
          [
            "fur",
            "straw"
          ],
          [
            null,
            "fur",
            "straw",
            "wood"
          ]
        ],
        "override": {
          "drafty": -3,
          "flammable": -2
        }
      },
      "brick": {
        "name": "煉瓦",
        "scene": "home",
        "price": 14,
        "level": "low",
        "slots": [
          [
            "stone"
          ],
          [
            null,
            "straw",
            "wood"
          ]
        ],
        "override": {
          "flammable": -3
        }
      },
      "furnace": {
        "name": "炉",
        "scene": "home",
        "price": 60,
        "level": "normal",
        "slots": [
          [
            "stone",
            "iron"
          ],
          [
            null,
            "stone",
            "iron",
            "wood"
          ]
        ],
        "override": {
          "flammable": 3
        }
      }
    },
    "MYTHIC": {
      "honyaku-cognac": {
        "name": "翻訳コニャック",
        "does": "飲むと神でも悪魔でも竜でも話が通じる(未成年飲酒だめ絶対)",
        "ending": "dragon"
      },
      "muteki-barrier": {
        "name": "無敵バリア",
        "does": "「バリア」の一言で何でも通さなくなる",
        "ending": "endure"
      },
      "muteki-sword": {
        "name": "無敵ソード",
        "does": "何でも切れる剣。地面に置くとどこまでも切り裂く。最下層で隠し部屋、火口に投げると溶岩が奥底まで沈む",
        "ending": "defeat"
      }
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = items;
  else root.KoboItems = items;
})(typeof window !== 'undefined' ? window : globalThis);
