"use strict";
const {test}=require("node:test");
const {optimize}=require("./r7m_paragraph_search.cjs");
function c(id,text,asserts=[],requires=[],refers=[],focus=null,functions=[]){return {id,text,asserts,requires,refers,focus,functions}}

function makeFixtures(){
  const base={
    allowed:["mina","jiwoo","entered","opened","read","checked","next-week"],mustDocument:["entered","opened","read"],
    entries:[{id:"whole",start:0,known:[],focus:[],need:["entered","opened","read"]}],
    slots:[
      {mustAssert:["entered"],roles:[],candidates:[
        c("joint","김민서 연구원과 지우가 들어왔다.",["mina","jiwoo","entered"],[],[],["mina","jiwoo"]),
        c("shift","지우가 들어왔고 김민서 연구원도 들어왔다.",["mina","jiwoo","entered"],[],[],["mina"])]},
      {mustAssert:["opened"],roles:[],candidates:[
        c("zero","서류를 펼쳤다.",["opened"],[],["mina"],["mina"]),
        c("named","김민서 연구원은 서류를 펼쳤다.",["mina","opened"],[],[],["mina"])]},
      {mustAssert:["read"],roles:[],candidates:[
        c("zero","첫 줄을 읽었다.",["read"],[],["mina"],["mina"]),
        c("named","김민서 연구원은 첫 줄을 읽었다.",["mina","read"],[],[],["mina"])]}
    ]
  };
  const clone=x=>JSON.parse(JSON.stringify(x));
  const tests=[];
  tests.push(["greedy_counterexample",base,r=>r.dp.status==="SELECTED"&&r.dp.path[0]==="shift"&&r.greedy.path[0]==="joint"&&r.dp.cost<r.greedy.cost]);
  const mid=clone(base);mid.entries.push({id:"section",start:1,known:[],focus:[],need:["opened","read"]});
  tests.push(["section_reader_requires_explicit",mid,r=>r.dp.path[1]==="named"]);
  const dead=clone(base);dead.slots[1].candidates=dead.slots[1].candidates.slice(0,1);
  tests.push(["greedy_dead_end_dp_recovers",dead,r=>r.greedy.status==="ABSTAIN"&&r.dp.status==="SELECTED"]);
  const leak=clone(mid);leak.slots[1].candidates=leak.slots[1].candidates.slice(0,1);
  tests.push(["no_prefix_leak",leak,r=>r.dp.status==="ABSTAIN"]);
  const obligation={allowed:["a","b"],mustDocument:["a"],entries:[{id:"whole",start:0,known:["a"],focus:[],need:["a"]}],slots:[{mustAssert:[],roles:[],candidates:[c("omit","확인했다.",["b"]),c("explicit","원래 조건을 명시했다.",["a"])]}]};
  tests.push(["known_not_document_asserted",obligation,r=>r.dp.path[0]==="explicit"]);
  const role={allowed:["a","b"],mustDocument:["b"],entries:[{id:"whole",start:0,known:[],focus:[],need:["b"]}],slots:[{mustAssert:["b"],roles:["contrast"],candidates:[c("unanchored","그러나 확인되지 않았다.",["b"],["a"],[],null,["contrast"])]}]};
  tests.push(["relation_anchor_must_precede",role,r=>r.dp.status==="ABSTAIN"]);
  const unknown=clone(base);unknown.slots[2].candidates=[c("bad","다음 주에 읽었다.",["read","unlicensed"])];
  tests.push(["unlicensed_assertion",unknown,r=>r.dp.status==="ABSTAIN"]);
  const focus=clone(base);focus.slots[0].candidates=[c("invalid","회의가 시작됐다.",["entered"],[],[],["mina"])];
  tests.push(["focus_cannot_create_knowledge",focus,r=>r.dp.status==="ABSTAIN"]);
  const falseAnnotation=clone(base); falseAnnotation.slots[1].candidates=[c("mislabeled","지우가 서류를 펼쳤다.",["opened"],[],["mina"],["mina"])];
  tests.push(["known_limitation_false_surface_annotation",falseAnnotation,r=>r.dp.status==="SELECTED"&&r.dp.path[1]==="mislabeled"]);
  const mandatory=clone(base);mandatory.slots[2].roles=["qualification"];
  tests.push(["function_required",mandatory,r=>r.dp.status==="ABSTAIN"]);
  const boundary=clone(base);boundary.slots[0].candidates.reverse();
  tests.push(["candidate_order_invariance",boundary,r=>r.dp.path[0]==="shift"]);
  return tests;
}

function runChecks(){
  const out=[];for(const [name,p,check] of makeFixtures()){
    const dp=optimize(p),greedy=optimize(p,{mode:"greedy"}),enumerate=optimize(p,{mode:"enumerate"});
    if(dp.status!==enumerate.status||dp.cost!==enumerate.cost||JSON.stringify(dp.path)!==JSON.stringify(enumerate.path)||!check({dp,greedy,enumerate}))throw Error(name+JSON.stringify({dp,greedy,enumerate}));
    out.push({name,dp,greedy});
  }
  const p=makeFixtures()[0][1];
  if(optimize(p,{limit:1}).status!=="HOLD_LIMIT")throw Error("limit");
  let malformed=0;for(const change of [q=>q.entries[0].start=9,q=>q.slots[0].candidates[0].text="",q=>q.slots[0].candidates[1].id=q.slots[0].candidates[0].id,q=>q.entries[0].known=["bogus"]]){
    const q=JSON.parse(JSON.stringify(p));change(q);try{optimize(q)}catch(e){if(e instanceof TypeError)malformed++}
  }
  if(malformed!==4)throw Error("malformed");
  let exhaustive=0;
  for(let mask=0;mask<64;mask++){
    const q=JSON.parse(JSON.stringify(p));
    for(let i=0;i<3;i++)q.slots[i].candidates=q.slots[i].candidates.filter((_,j)=>mask&(1<<(2*i+j)));
    if(q.slots.some(s=>!s.candidates.length))continue;
    const a=optimize(q),b=optimize(q,{mode:"enumerate"});
    if(a.status!==b.status||a.cost!==b.cost||JSON.stringify(a.path)!==JSON.stringify(b.path))throw Error("subset "+mask);
    exhaustive++;
  }
  return {fixtures:out,malformed,limit:1,subsetComparisons:exhaustive};
}
test("bounded paragraph search and exhaustive oracle",()=>{runChecks();});
