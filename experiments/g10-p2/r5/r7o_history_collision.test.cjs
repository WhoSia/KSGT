"use strict";
const test=require("node:test");const assert=require("node:assert/strict");const {compareCase}=require("./r7o_history_collision.cjs");const {search}=require("./r7n_reading_world_search.cjs");
const fixtures=[
  {
    "id": "curiosity",
    "description": "same facts, answer timing differs; non-manipulative reader interest",
    "prefixes": [
      {
        "id": "a_early",
        "text": "종이가 접혀 센서가 가려졌다. 기계가 멈췄다. 전원에는 문제가 없었다.",
        "atoms": [
          "paper",
          "stopped",
          "power-ok"
        ],
        "events": [
          "answer",
          "problem",
          "exclude"
        ]
      },
      {
        "id": "b_late",
        "text": "기계가 멈췄다. 전원에는 문제가 없었다. 종이가 접혀 센서가 가려졌다.",
        "atoms": [
          "paper",
          "stopped",
          "power-ok"
        ],
        "events": [
          "problem",
          "exclude",
          "answer"
        ]
      }
    ],
    "suffix": {
      "text": "종이를 펴자 기계가 다시 움직였다.",
      "atoms": [
        "restart"
      ],
      "events": [
        "resolution"
      ]
    },
    "rules": [
      {
        "type": "before",
        "a": "problem",
        "b": "answer"
      }
    ],
    "expected": "b_late"
  },
  {
    "id": "criticism",
    "description": "imaginary film, observation before interpretation",
    "prefixes": [
      {
        "id": "a_claim",
        "text": "이 영화는 기다림을 다룬다. 빈 의자를 비춘다. 화면은 오래 움직이지 않는다.",
        "atoms": [
          "waiting-reading",
          "chair-shot",
          "long-still"
        ],
        "events": [
          "claim",
          "image",
          "duration"
        ]
      },
      {
        "id": "b_image",
        "text": "빈 의자를 비춘다. 화면은 오래 움직이지 않는다. 이 영화는 기다림을 다룬다.",
        "atoms": [
          "waiting-reading",
          "chair-shot",
          "long-still"
        ],
        "events": [
          "image",
          "duration",
          "claim"
        ]
      }
    ],
    "suffix": {
      "text": "그 정적이 끝내 기억에 남는다.",
      "atoms": [
        "critical-impression"
      ],
      "events": [
        "impression"
      ]
    },
    "rules": [
      {
        "type": "before",
        "a": "image",
        "b": "claim"
      }
    ],
    "expected": "b_image"
  },
  {
    "id": "refrain",
    "description": "an original motif with a later echo, not a copied poem",
    "prefixes": [
      {
        "id": "a_synonym",
        "text": "불이 켜져 있었다. 책상에는 아무도 없었다.",
        "atoms": [
          "light",
          "empty-desk"
        ],
        "events": [
          "light-synonym",
          "empty"
        ]
      },
      {
        "id": "b_repeat",
        "text": "불은 켜져 있었다. 책상에는 아무도 없었다.",
        "atoms": [
          "light",
          "empty-desk"
        ],
        "events": [
          "refrain",
          "empty"
        ]
      }
    ],
    "suffix": {
      "text": "밤이 깊었다. 불은 켜져 있었다.",
      "atoms": [
        "late",
        "light"
      ],
      "events": [
        "time",
        "refrain"
      ]
    },
    "rules": [
      {
        "type": "separated-repeat",
        "tag": "refrain",
        "distance": 2
      }
    ],
    "expected": "b_repeat"
  },
  {
    "id": "everyday",
    "description": "self-correction and conversational rhythm; no claim that all readers prefer it",
    "prefixes": [
      {
        "id": "a_clean",
        "text": "버스를 놓쳤다. 그래서 조금 늦는다.",
        "atoms": [
          "missed",
          "late"
        ],
        "events": [
          "cause",
          "result"
        ]
      },
      {
        "id": "b_repair",
        "text": "좀 늦는다. 아니, 버스를 놓쳤어.",
        "atoms": [
          "missed",
          "late"
        ],
        "events": [
          "result",
          "repair",
          "cause"
        ]
      }
    ],
    "suffix": {
      "text": "다음 차로 갈게.",
      "atoms": [
        "next-bus"
      ],
      "events": [
        "next"
      ]
    },
    "rules": [
      {
        "type": "before",
        "a": "result",
        "b": "repair"
      }
    ],
    "expected": "b_repair"
  },
  {
    "id": "technical_control",
    "description": "same candidate inventory as curiosity, no delayed-reveal mandate",
    "prefixes": [
      {
        "id": "a_early",
        "text": "종이가 접혀 센서가 가려졌다. 기계가 멈췄다. 전원에는 문제가 없었다.",
        "atoms": [
          "paper",
          "stopped",
          "power-ok"
        ],
        "events": [
          "answer",
          "problem",
          "exclude"
        ]
      },
      {
        "id": "b_late",
        "text": "기계가 멈췄다. 전원에는 문제가 없었다. 종이가 접혀 센서가 가려졌다.",
        "atoms": [
          "paper",
          "stopped",
          "power-ok"
        ],
        "events": [
          "problem",
          "exclude",
          "answer"
        ]
      }
    ],
    "suffix": {
      "text": "종이를 펴자 기계가 다시 움직였다.",
      "atoms": [
        "restart"
      ],
      "events": [
        "resolution"
      ]
    },
    "rules": [],
    "expected": "a_early"
  }
];
function run(fixtures){
 const results=fixtures.map(f=>{const v=compareCase(f);if(!v.collision||v.history?.id!==f.expected)throw Error(f.id+JSON.stringify(v));return {id:f.id,...v}});
 const base=fixtures[0], impossible={...base,rules:[{type:"before",a:"problem",b:"answer"},{type:"before",a:"answer",b:"problem"}]};
 if(compareCase(impossible).history!==null)throw Error("contradictory rule");
 const swapped={...base,prefixes:base.prefixes.slice().reverse()};
 if(compareCase(swapped).history.id!==base.expected)throw Error("candidate order");
 return results;
}
function toProblem(f){const reading=asserts=>({whenFocus:null,nextFocus:null,nextReading:null,requires:[],asserts});const all=[...new Set([...f.prefixes[0].atoms,...f.suffix.atoms])];return {allowed:all,entities:[],interpretations:[],mustDocument:all,entries:[{id:"whole",start:0,initial:[{focus:null,known:[],reading:null}],need:all,retain:[]}],slots:[{must:f.prefixes[0].atoms,roles:[],candidates:f.prefixes.map(x=>({id:x.id,text:x.text,functions:[],readings:[reading(x.atoms)]}))},{must:f.suffix.atoms,roles:[],candidates:[{id:"suffix",text:f.suffix.text,functions:[],readings:[reading(f.suffix.atoms)]}]}]};}
test("history collisions and contradictory constraints",()=>run(fixtures));
for(const f of fixtures)test("R7n actual projection collision "+f.id,()=>{const diag=compareCase(f),actual=search(toProblem(f));assert.equal(actual.status,"SELECTED");assert.equal(actual.path[0],diag.baseline.id);assert.equal(actual.cost,diag.baseline.cost);});
