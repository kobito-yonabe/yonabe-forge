// 作られたファイル。手で直さない。元は data/tables/*.csv、作り直しは node scripts/build-tables.js
(function (root) {
  'use strict';
  const tables = {
    "TUNING": {
      "ECONOMY": {
        "startMoney": 300,
        "salary": 15,
        "sellLimit": 10,
        "merchantRate": 1.5,
        "taxRate": 0.1,
        "snackCost": 5,
        "massCount": 3,
        "improveChance": 0.35,
        "aimChance": 0.85,
        "aimExtraChance": 0.25,
        "randomCount": 1,
        "sellRate": 0.8,
        "demandDrop": 0.04,
        "demandRecover": 0.08,
        "randomSellRate": 0.15
      },
      "SMITH": {
        "pointsPerSkill": 1.5,
        "kuroCap": 5,
        "tiredRate": 0.6,
        "poolCap": 60,
        "expPerPoint": 0.15,
        "lordLeftover": "normal",
        "kuroShare": 0.25,
        "extraBonus": 0.08,
        "extraMax": 3,
        "skillBonus": 0.02,
        "autoBuyRate": 1.25,
        "startPool": {
          "master": {
            "low": 4,
            "normal": 2
          }
        },
        "startPlan": {
          "master": {
            "low": 3,
            "normal": 2
          },
          "kuro": {
            "low": 3
          }
        },
        "recipeTier": "good",
        "recipeCost": 1
      },
      "GATHER": {
        "expPerLv": 6,
        "lotChanceUp": 0.05,
        "lv2Chance": 0.15,
        "lv3Chance": 0.05,
        "maxTraitLv": 3,
        "traitLvScore": 3,
        "traitLvBonus": 0.05
      },
      "HOME": {
        "start": 50,
        "chores": 20,
        "decay": 4,
        "clean": 60,
        "workSave": 0.5,
        "restPlus": 5
      },
      "REQUEST_BOARD": {
        "size": 7,
        "stay": 6,
        "perTurn": 1,
        "limit": 3,
        "urgentChance": 0.2,
        "urgentDeadline": 4,
        "urgentRate": 1.5,
        "margin": 1.3,
        "traitPrice": 15
      },
      "RESEARCH": {
        "die": 6,
        "flash": 3,
        "levels": {
          "easy": {
            "name": "やさしい",
            "need": 6
          },
          "normal": {
            "name": "ふつう",
            "need": 12
          },
          "hard": {
            "name": "むずかしい",
            "need": 16
          }
        }
      },
      "COPY_COST": 15,
      "COPY_SKILL": 2,
      "LOT_CHANCE": 0.6,
      "REQUEST_DEADLINE": 10,
      "BOARD_DEADLINE": 8,
      "BOARD_ACCEPT_CHANCE": 0.3,
      "RUMOR_COST": 20,
      "QUEST_ACCEPT_CHANCE": 0.45,
      "NAME_TRAIT_LIMIT": 3,
      "QUEST_STUDY": {
        "naturalRate": 0.05,
        "guildFee": 60,
        "guildWeeks": 1
      }
    },
    "WORKERS": [
      {
        "id": "master",
        "name": "工房主",
        "skill": 3
      },
      {
        "id": "kuro",
        "name": "クロ",
        "skill": 1
      },
      {
        "id": "neiro",
        "name": "ねいろ",
        "skill": 1,
        "joinTurn": 9,
        "can": [
          "chores",
          "gather",
          "rest"
        ]
      }
    ],
    "ADVENTURERS": [
      {
        "id": "rookie",
        "name": "新米の冒険者"
      },
      {
        "id": "finder",
        "name": "冒険者"
      }
    ],
    "TOWNSFOLK": [
      {
        "id": "innkeeper",
        "name": "宿屋のおかみ"
      },
      {
        "id": "woodcutter",
        "name": "木こり"
      },
      {
        "id": "gatekeeper",
        "name": "門番"
      },
      {
        "id": "baker",
        "name": "パン屋"
      },
      {
        "id": "carpenter",
        "name": "大工"
      },
      {
        "id": "shepherd",
        "name": "羊飼い"
      },
      {
        "id": "kid",
        "name": "近所の子ども"
      },
      {
        "id": "tavern-master",
        "name": "酒場の主人"
      },
      {
        "id": "nightwatch",
        "name": "夜警"
      },
      {
        "id": "old-couple",
        "name": "老夫婦"
      },
      {
        "id": "street-smith",
        "name": "通りの鍛冶屋"
      },
      {
        "id": "garrison-captain",
        "name": "詰所の隊長"
      },
      {
        "id": "old-master",
        "name": "引退した親方"
      },
      {
        "id": "peddler",
        "name": "行商人"
      },
      {
        "id": "town-steward",
        "name": "町の世話役"
      }
    ],
    "ORGANIZATIONS": [
      {
        "id": "lord",
        "name": "領主",
        "reputation": "lord"
      },
      {
        "id": "merchant-guild",
        "name": "商人組合",
        "reputation": "outer"
      },
      {
        "id": "north-fort",
        "name": "北の砦",
        "reputation": "lord"
      },
      {
        "id": "royal-knights",
        "name": "王都の騎士団",
        "reputation": "outer"
      },
      {
        "id": "knights-post",
        "name": "騎士団の詰所",
        "reputation": "lord"
      },
      {
        "id": "guild",
        "name": "冒険者ギルド",
        "reputation": "outer"
      },
      {
        "id": "market",
        "name": "市場",
        "reputation": "town"
      },
      {
        "id": "shops",
        "name": "町の店",
        "reputation": "town"
      },
      {
        "id": "travel",
        "name": "旅先",
        "reputation": "outer"
      }
    ],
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
    },
    "TOWN_REQUESTS": [
      {
        "id": "inn-pot",
        "who": "宿屋のおかみ",
        "text": "焦げつかない鍋がほしいの。",
        "base": "pot",
        "count": 1,
        "traits": [
          "fireproof"
        ],
        "client": "innkeeper",
        "reward": 60
      },
      {
        "id": "woodcutter",
        "who": "木こり",
        "text": "山で動きやすい外套がいる。",
        "base": "cloak",
        "count": 1,
        "traits": [
          "light"
        ],
        "client": "woodcutter",
        "reward": 70
      },
      {
        "id": "gatekeeper",
        "who": "門番",
        "text": "へこまない鎧を頼む。",
        "base": "armor",
        "count": 1,
        "traits": [
          "sturdy"
        ],
        "client": "gatekeeper",
        "reward": 120
      },
      {
        "id": "baker",
        "who": "パン屋",
        "text": "もっと火のまわりがいい炉にしたくて。",
        "base": "furnace",
        "count": 1,
        "traits": [
          "flammable"
        ],
        "client": "baker",
        "reward": 140
      },
      {
        "id": "carpenter",
        "who": "大工",
        "text": "火事に強い煉瓦を5個。",
        "base": "brick",
        "count": 5,
        "traits": [
          "fireproof"
        ],
        "client": "carpenter",
        "reward": 100
      },
      {
        "id": "rookie",
        "who": "新米の冒険者",
        "text": "振り回せる軽い剣がほしいです。",
        "base": "sword",
        "count": 1,
        "traits": [
          "light"
        ],
        "client": "rookie",
        "reward": 90
      },
      {
        "id": "shepherd",
        "who": "羊飼い",
        "text": "夜番のときに温かい外套があると助かる。",
        "base": "cloak",
        "count": 1,
        "traits": [
          "warm"
        ],
        "client": "shepherd",
        "reward": 80
      },
      {
        "id": "kid",
        "who": "近所の子ども",
        "text": "なんでもいいから、剣!",
        "base": "sword",
        "count": 1,
        "traits": [],
        "client": "kid",
        "reward": 30,
        "town": 4
      },
      {
        "id": "tavern",
        "who": "酒場の主人",
        "text": "安い鍋を3つ。客がすぐ落とすんだ。",
        "base": "pot",
        "count": 3,
        "traits": [
          "cheap"
        ],
        "client": "tavern-master",
        "reward": 60
      },
      {
        "id": "nightwatch",
        "who": "夜警",
        "text": "温かくて軽い外套。贅沢は言わない……いや言ってるか。",
        "base": "cloak",
        "count": 1,
        "traits": [
          "warm",
          "light"
        ],
        "client": "nightwatch",
        "reward": 130
      },
      {
        "id": "old-couple",
        "who": "老夫婦",
        "text": "隙間風の入らない煉瓦を3つ。",
        "base": "brick",
        "count": 3,
        "traits": [],
        "client": "old-couple",
        "noTraits": [
          "drafty"
        ],
        "reward": 70,
        "town": 3
      },
      {
        "id": "smith-rival",
        "who": "通りの鍛冶屋",
        "text": "うちじゃ作れない、焔の剣を見てみたい。",
        "base": "sword",
        "count": 1,
        "traits": [
          "flame"
        ],
        "client": "street-smith",
        "reward": 200,
        "rank": "B"
      },
      {
        "id": "garrison",
        "who": "詰所の隊長",
        "text": "見回り用に、丈夫な鎧を3つ。",
        "base": "armor",
        "count": 3,
        "traits": [
          "sturdy"
        ],
        "client": "garrison-captain",
        "tier": "normal",
        "rank": "B"
      },
      {
        "id": "inn-big",
        "who": "宿屋のおかみ",
        "text": "新しい台所に、火に強い鍋を6つ。",
        "base": "pot",
        "count": 6,
        "traits": [
          "fireproof"
        ],
        "client": "innkeeper",
        "rank": "B"
      },
      {
        "id": "merchant-guild",
        "who": "商人組合",
        "text": "外の町に見せる、しっかりした外套を2つ。",
        "base": "cloak",
        "count": 2,
        "traits": [
          "warm"
        ],
        "client": "merchant-guild",
        "tier": "normal",
        "rank": "A"
      },
      {
        "id": "north-fort",
        "who": "北の砦",
        "text": "凍える夜でも火の消えない炉を。",
        "base": "furnace",
        "count": 1,
        "traits": [
          "warm",
          "fireproof"
        ],
        "client": "north-fort",
        "tier": "best",
        "rank": "S"
      },
      {
        "id": "royal-knight",
        "who": "王都の騎士団長",
        "text": "竜の炎も通さない鎧を、1領だけ。",
        "base": "armor",
        "count": 1,
        "traits": [
          "fireproof",
          "sturdy"
        ],
        "client": "royal-knights",
        "tier": "best",
        "rank": "S"
      }
    ],
    "BOARD_JOBS": [
      {
        "id": "wood",
        "text": "木を4つ集めてほしい",
        "material": "wood",
        "count": 4,
        "fee": 30
      },
      {
        "id": "straw",
        "text": "藁を5つ集めてほしい",
        "material": "straw",
        "count": 5,
        "fee": 20
      },
      {
        "id": "fur",
        "text": "毛皮を3つ集めてほしい(3階より奥)",
        "material": "fur",
        "count": 3,
        "fee": 50
      },
      {
        "id": "deep",
        "text": "外周の奥を探ってほしい",
        "material": null,
        "count": 0,
        "fee": 60
      }
    ],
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
    "EVENT_CARDS": [
      {
        "id": "sea-kuro-crowd",
        "title": "群れのクロの海",
        "when": {
          "place": "sea",
          "who": "kuro",
          "season": "夏",
          "once": true
        },
        "art": {
          "slot": "sea-kuro-crowd",
          "note": "浜に並ぶたくさんのクロ。水着はクロごとに違う(作者「クロキャラごとに👙異なると」)。砂のお城、浮き輪",
          "image": "art/sea-kuro-crowd.png",
          "placeholder": {
            "kuro": 7
          }
        },
        "lines": [
          "夏の海。波打ち際には、水着もばらばらなクロたちがずらり。数えて7人。たぶん、7人。",
          "砂のお城づくりは大真面目。設計係、門番、そしてなぜかもう住みはじめているクロ。",
          "そのころ浮き輪のクロが1人、沖へすいーっと流されていた。本人はすやすや寝ている。",
          "点呼をしたら1人足りない。城も放って全員で大あわて。その時、海のほうから――",
          "ずぼっ。潜水服のクロが貝殻を抱えて上がってきた。足りなかった1人だ。「海底人に会った」と言う。……でも数え直したら8人いる。1人、多い。"
        ],
        "choices": [
          {
            "label": "貝殻をもらう",
            "result": "貝殻を受け取った。耳を当てると潮の音。そっと開けたら、珍しい素材が1つ転がり出てきた。海底人へのお礼は、いつか必ず。",
            "effect": {
              "rareLot": 1,
              "kuroMood": 10
            }
          },
          {
            "label": "海に返す",
            "result": "貝殻を波へ返した。沖で何かがきらりと光って、小さく手を振った気がする。浜辺の評判が上がった。",
            "effect": {
              "outer": 3
            }
          }
        ]
      },
      {
        "id": "forest-acorn-hut",
        "title": "森のどんぐり小屋",
        "when": {
          "place": "forest",
          "who": "kuro",
          "chance": 0.35
        },
        "art": {
          "slot": "forest-acorn-hut",
          "note": "森の奥の、どんぐりでできた小さな小屋。中にクロがいる",
          "image": null,
          "placeholder": {
            "kuro": 2
          }
        },
        "lines": [
          "……森の奥に、どんぐりでできた小屋があった。",
          "中で、もう1人のクロがお茶を飲んでいる。……誰。",
          "「……どうぞ」と、木の実の皿を出された。"
        ],
        "choices": [
          {
            "label": "お茶をもらう",
            "result": "……おいしかった。体力が戻った",
            "effect": {
              "kuroMood": 15
            }
          },
          {
            "label": "木の実を少し分けてもらう",
            "result": "帰りの袋に、つやつやの素材が入っていた",
            "effect": {
              "rareLot": 1
            }
          }
        ]
      },
      {
        "id": "town-street-rumor",
        "title": "屋台の立ち話",
        "when": {
          "place": "town",
          "chance": 0.35
        },
        "art": {
          "slot": "town-street-rumor",
          "note": "夕方の屋台通り。焼き菓子の湯気",
          "image": null,
          "placeholder": {
            "kuro": 1
          }
        },
        "lines": [
          "屋台で焼き菓子を買ったら、店のおじさんが話しかけてきた。",
          "「あんた、あの工房の人かい。北の方の話、聞いたかい」"
        ],
        "choices": [
          {
            "label": "話を聞く",
            "result": "遠くの町の噂を聞いた。工房の名前が少し広まったらしい",
            "effect": {
              "outer": 2
            }
          },
          {
            "label": "焼き菓子をもう1つ買う",
            "result": "……クロが喜んだ(5銀貨)",
            "effect": {
              "money": -5,
              "kuroMood": 10
            }
          }
        ]
      }
    ],
    "SHORT": {
      "tidbit": [
        {
          "kind": "手がかり",
          "text": "ここの狼は寒さに強いようだ。毛皮もそうかもしれない。",
          "effect": {
            "fact": "南の森の狼の毛皮は温かい(確定)"
          }
        },
        {
          "kind": "手がかり",
          "text": "大猪は火を嫌って逃げていった。",
          "effect": {
            "fact": "大猪は焔に弱い。焔の品を持たせると奥まで行ける"
          }
        },
        {
          "kind": "不穏",
          "text": "盗賊が最近アイテムをちょろまかしている気がする。",
          "effect": {
            "thief": true
          }
        },
        {
          "kind": "伝承",
          "text": "かつて立派な盾を持った旅人が、外周の10階で力尽きたらしい。",
          "effect": {
            "fact": "外周10階に古い宝があるらしい"
          }
        },
        {
          "kind": "人間関係",
          "text": "最近、僧侶と賢者の距離感が近い。",
          "effect": {}
        },
        {
          "kind": "人間関係",
          "text": "戦士が工房の鍋を褒めていた。料理番らしい。",
          "effect": {}
        },
        {
          "kind": "手がかり",
          "text": "木の精は乾いた藁を怖がる……らしい。",
          "effect": {
            "fact": "木の精は藁の品を嫌う(真偽不明)"
          }
        }
      ],
      "found-junk": [
        "穴の空いた鍋",
        "古びた弁当箱",
        "石ころ(たぶん)",
        "鳥の羽",
        "ほつれた手袋",
        "誰かの地図の切れ端"
      ],
      "given-up": [
        "錆びた立派そうな剣",
        "重すぎる宝箱の中身",
        "光る石(鑑定できず)",
        "古い兜",
        "大猪の牙ひと抱え"
      ],
      "rumor-miss": [
        "酒場の主人の飼い猫が、また太ったらしい",
        "新米の冒険者が、自分の剣に名前を付けたらしい",
        "向かいのパン屋が、新しい窯を欲しがっている"
      ],
      "copy-scene": [
        "{x}を抱えたクロが、ポンと2人に分かれた。……2人とも同じのを持ってる。少ししたら1人に戻った",
        "クロがとんかん叩いてたら、いつのまにか{x}がもう1つできてた",
        "クロが{x}をじっと見て、目をつぶった。……開けたら2つになってた",
        "お菓子をかじりながら{x}を撫でてたら、隣に同じのが転がってた",
        "クロが{x}を桶に入れて、ふたをして、3回振った。……2つ出てきた"
      ],
      "special-note": [
        "……なんでできたか、分からない",
        "……どこの時代の物だろう",
        "……もう一回は、たぶん無理",
        "……叩いてたら、勝手にこうなった"
      ],
      "fidget-near": [
        "……特別、もうすぐ貯まる。そわそわする",
        "……今日は、変なのができそうな気がする"
      ],
      "fidget-ready": [
        "……特別のポイント、使わないの？ 何か作りたい",
        "……特別、倉で光ってる。気になる"
      ],
      "fidget-full": [
        "……倉のポイント、そろそろあふれる",
        "……貯めすぎ。使おう"
      ]
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = tables;
  else root.KoboTables = tables;
})(typeof window !== 'undefined' ? window : globalThis);
