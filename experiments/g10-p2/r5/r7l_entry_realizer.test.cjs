"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {chooseRealization}=require("./r7l_entry_realizer.cjs");
const fixtures=[
  {
    "name": "technical_continuous",
    "source": {
      "allowed": [
        "local-test",
        "production-pending"
      ],
      "required": [
        "local-test",
        "production-pending"
      ],
      "roles": [
        "contrast"
      ]
    },
    "entries": [
      {
        "id": "continuous",
        "accessible": [
          "local-test"
        ],
        "competitors": []
      }
    ],
    "candidates": [
      {
        "id": "elliptic",
        "text": "다만 운영 환경에서는 아직 확인하지 않았다.",
        "asserts": [
          "production-pending"
        ],
        "refers": [
          "local-test"
        ],
        "roles": [
          "contrast"
        ]
      },
      {
        "id": "explicit",
        "text": "로컬 테스트는 통과했지만 운영 환경에서는 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      },
      {
        "id": "flattened",
        "text": "로컬 테스트를 통과했다. 운영 환경은 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": []
      },
      {
        "id": "invented",
        "text": "로컬 테스트를 통과했지만 운영 배포는 다음 주다.",
        "asserts": [
          "local-test",
          "next-week"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      }
    ],
    "expected": "elliptic"
  },
  {
    "name": "technical_standalone",
    "source": {
      "allowed": [
        "local-test",
        "production-pending"
      ],
      "required": [
        "local-test",
        "production-pending"
      ],
      "roles": [
        "contrast"
      ]
    },
    "entries": [
      {
        "id": "standalone",
        "accessible": [],
        "competitors": []
      }
    ],
    "candidates": [
      {
        "id": "elliptic",
        "text": "다만 운영 환경에서는 아직 확인하지 않았다.",
        "asserts": [
          "production-pending"
        ],
        "refers": [
          "local-test"
        ],
        "roles": [
          "contrast"
        ]
      },
      {
        "id": "explicit",
        "text": "로컬 테스트는 통과했지만 운영 환경에서는 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      },
      {
        "id": "flattened",
        "text": "로컬 테스트를 통과했다. 운영 환경은 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": []
      },
      {
        "id": "invented",
        "text": "로컬 테스트를 통과했지만 운영 배포는 다음 주다.",
        "asserts": [
          "local-test",
          "next-week"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      }
    ],
    "expected": "explicit"
  },
  {
    "name": "technical_multi_entry",
    "source": {
      "allowed": [
        "local-test",
        "production-pending"
      ],
      "required": [
        "local-test",
        "production-pending"
      ],
      "roles": [
        "contrast"
      ]
    },
    "entries": [
      {
        "id": "continuous",
        "accessible": [
          "local-test"
        ],
        "competitors": []
      },
      {
        "id": "standalone",
        "accessible": [],
        "competitors": []
      }
    ],
    "candidates": [
      {
        "id": "elliptic",
        "text": "다만 운영 환경에서는 아직 확인하지 않았다.",
        "asserts": [
          "production-pending"
        ],
        "refers": [
          "local-test"
        ],
        "roles": [
          "contrast"
        ]
      },
      {
        "id": "explicit",
        "text": "로컬 테스트는 통과했지만 운영 환경에서는 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      },
      {
        "id": "flattened",
        "text": "로컬 테스트를 통과했다. 운영 환경은 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": []
      },
      {
        "id": "invented",
        "text": "로컬 테스트를 통과했지만 운영 배포는 다음 주다.",
        "asserts": [
          "local-test",
          "next-week"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      }
    ],
    "expected": "explicit"
  },
  {
    "name": "technical_competing",
    "source": {
      "allowed": [
        "local-test",
        "production-pending"
      ],
      "required": [
        "local-test",
        "production-pending"
      ],
      "roles": [
        "contrast"
      ]
    },
    "entries": [
      {
        "id": "ambiguous",
        "accessible": [
          "local-test"
        ],
        "competitors": [
          "local-test"
        ]
      }
    ],
    "candidates": [
      {
        "id": "elliptic",
        "text": "다만 운영 환경에서는 아직 확인하지 않았다.",
        "asserts": [
          "production-pending"
        ],
        "refers": [
          "local-test"
        ],
        "roles": [
          "contrast"
        ]
      },
      {
        "id": "explicit",
        "text": "로컬 테스트는 통과했지만 운영 환경에서는 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      },
      {
        "id": "flattened",
        "text": "로컬 테스트를 통과했다. 운영 환경은 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": []
      },
      {
        "id": "invented",
        "text": "로컬 테스트를 통과했지만 운영 배포는 다음 주다.",
        "asserts": [
          "local-test",
          "next-week"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      }
    ],
    "expected": "explicit"
  },
  {
    "name": "functional_marker_required",
    "source": {
      "allowed": [
        "local-test",
        "production-pending"
      ],
      "required": [
        "local-test",
        "production-pending"
      ],
      "roles": [
        "contrast"
      ]
    },
    "entries": [
      {
        "id": "standalone",
        "accessible": [],
        "competitors": []
      }
    ],
    "candidates": [
      {
        "id": "flattened",
        "text": "로컬 테스트를 통과했다. 운영 환경은 아직 확인하지 않았다.",
        "asserts": [
          "local-test",
          "production-pending"
        ],
        "refers": [],
        "roles": []
      }
    ],
    "expected": null
  },
  {
    "name": "unsupported_future",
    "source": {
      "allowed": [
        "local-test",
        "production-pending"
      ],
      "required": [
        "local-test",
        "production-pending"
      ],
      "roles": [
        "contrast"
      ]
    },
    "entries": [
      {
        "id": "continuous",
        "accessible": [
          "local-test"
        ],
        "competitors": []
      }
    ],
    "candidates": [
      {
        "id": "invented",
        "text": "로컬 테스트를 통과했지만 운영 배포는 다음 주다.",
        "asserts": [
          "local-test",
          "next-week"
        ],
        "refers": [],
        "roles": [
          "contrast"
        ]
      }
    ],
    "expected": null
  },
  {
    "name": "public_notice",
    "source": {
      "allowed": [
        "north-door",
        "until-six"
      ],
      "required": [
        "north-door",
        "until-six"
      ],
      "roles": [
        "instruction"
      ]
    },
    "entries": [
      {
        "id": "poster",
        "accessible": [],
        "competitors": []
      }
    ],
    "candidates": [
      {
        "id": "short",
        "text": "여섯 시까지 그곳으로 와 주세요.",
        "asserts": [
          "until-six"
        ],
        "refers": [
          "north-door"
        ],
        "roles": [
          "instruction"
        ]
      },
      {
        "id": "explicit",
        "text": "여섯 시까지 북쪽 출입구로 와 주세요.",
        "asserts": [
          "north-door",
          "until-six"
        ],
        "refers": [],
        "roles": [
          "instruction"
        ]
      }
    ],
    "expected": "explicit"
  },
  {
    "name": "literary_continuity",
    "source": {
      "allowed": [
        "mina",
        "closed-window"
      ],
      "required": [
        "mina",
        "closed-window"
      ],
      "roles": [
        "narration"
      ]
    },
    "entries": [
      {
        "id": "paragraph",
        "accessible": [
          "mina"
        ],
        "competitors": []
      }
    ],
    "candidates": [
      {
        "id": "short",
        "text": "닫힌 창문을 바라보았다.",
        "asserts": [
          "closed-window"
        ],
        "refers": [
          "mina"
        ],
        "roles": [
          "narration"
        ]
      },
      {
        "id": "explicit",
        "text": "미나는 닫힌 창문을 바라보았다.",
        "asserts": [
          "mina",
          "closed-window"
        ],
        "refers": [],
        "roles": [
          "narration"
        ]
      }
    ],
    "expected": "short"
  },
  {
    "name": "literary_competing",
    "source": {
      "allowed": [
        "mina",
        "closed-window"
      ],
      "required": [
        "mina",
        "closed-window"
      ],
      "roles": [
        "narration"
      ]
    },
    "entries": [
      {
        "id": "paragraph",
        "accessible": [
          "mina"
        ],
        "competitors": [
          "mina"
        ]
      }
    ],
    "candidates": [
      {
        "id": "short",
        "text": "닫힌 창문을 바라보았다.",
        "asserts": [
          "closed-window"
        ],
        "refers": [
          "mina"
        ],
        "roles": [
          "narration"
        ]
      },
      {
        "id": "explicit",
        "text": "미나는 닫힌 창문을 바라보았다.",
        "asserts": [
          "mina",
          "closed-window"
        ],
        "refers": [],
        "roles": [
          "narration"
        ]
      }
    ],
    "expected": "explicit"
  },
  {
    "name": "science_scope",
    "source": {
      "allowed": [
        "recorded-2mm",
        "onset-unknown"
      ],
      "required": [
        "recorded-2mm",
        "onset-unknown"
      ],
      "roles": [
        "qualification"
      ]
    },
    "entries": [
      {
        "id": "caption",
        "accessible": [
          "recorded-2mm"
        ],
        "competitors": []
      }
    ],
    "candidates": [
      {
        "id": "bad",
        "text": "2mm 변한 시각이 확인되었다.",
        "asserts": [
          "recorded-2mm",
          "onset-known"
        ],
        "refers": [],
        "roles": []
      },
      {
        "id": "short",
        "text": "다만 변화가 시작된 시각은 확인하지 못했다.",
        "asserts": [
          "onset-unknown"
        ],
        "refers": [
          "recorded-2mm"
        ],
        "roles": [
          "qualification"
        ]
      },
      {
        "id": "explicit",
        "text": "2mm의 변화가 기록됐지만 변화가 시작된 시각은 확인하지 못했다.",
        "asserts": [
          "recorded-2mm",
          "onset-unknown"
        ],
        "refers": [],
        "roles": [
          "qualification"
        ]
      }
    ],
    "expected": "short"
  }
];
for(const f of fixtures) test(f.name,()=>assert.equal(chooseRealization(f.source,f.entries,f.candidates).selected,f.expected));
