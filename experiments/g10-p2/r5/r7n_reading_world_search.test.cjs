"use strict";
const {test}=require("node:test");
const {search}=require("./r7n_reading_world_search.cjs");
function r(asserts=[],whenFocus=null,nextFocus="KEEP",nextReading="KEEP",requires=[]){return {asserts,whenFocus,nextFocus,nextReading,requires}}

function c(id,text,readings,functions=[]){return {id,text,readings,functions}}

function world(focus=null,known=[],reading=null){return {focus,known,reading}}

function slot(candidates,must=[],roles=[]){return {candidates,must,roles}}

function copy(x){return JSON.parse(JSON.stringify(x))}

function fixtures(){
  const a="minseo",b="jiwoo";
  const base={allowed:["arrival","open-minseo","read-minseo"],entities:[a,b],interpretations:[],mustDocument:["arrival","open-minseo","read-minseo"],entries:[{id:"whole",start:0,initial:[world()],need:["arrival","open-minseo","read-minseo"],retain:[]}],slots:[
    slot([c("shared","민서와 지우가 기록실로 들어왔다.",[r(["arrival"],null,a),r(["arrival"],null,b)]),c("anchored","지우가 기록실로 들어왔다. 민서도 그 뒤를 따라 들어왔다.",[r(["arrival"],null,a),r(["arrival"],null,b)])],["arrival"]),
    slot([c("zero","서류를 펼쳤다.",[r(["open-minseo"],a,a),r(["open-jiwoo"],b,b)]),c("explicit","민서가 서류를 펼쳤다.",[r(["open-minseo"],null,a)])],["open-minseo"]),
    slot([c("zero","첫 줄을 읽었다.",[r(["read-minseo"],a,a),r(["read-jiwoo"],b,b)]),c("explicit","민서가 첫 줄을 읽었다.",[r(["read-minseo"],null,a)])],["read-minseo"])
  ]};
  const tests=[["robust_reference",base,q=>q.path.join(",")==="shared,explicit,zero"]];
  const optimistic=copy(base);optimistic.slots[0].candidates[0].readings.splice(1,1);tests.push(["single_focus_assumption",optimistic,q=>q.path.join(",")==="shared,zero,zero"]);
  const authorized=copy(base);authorized.allowed.push("open-jiwoo");authorized.slots[1].must=[];tests.push(["licensed_alternative_not_required_fact",authorized,q=>q.path[1]==="explicit"]);
  const dead=copy(base);dead.slots[1].candidates.pop();tests.push(["cannot_silently_prune_wrong_reader",dead,q=>q.status==="ABSTAIN"]);
  const late=copy(base);late.entries.push({id:"excerpt",start:2,initial:[world()],need:["read-minseo"],retain:[]});tests.push(["late_entry_no_focus_leak",late,q=>q.path[2]==="explicit"]);
  const literary={allowed:["rain","letter","window"],entities:["narrator"],interpretations:["hope","regret"],mustDocument:["rain","letter","window"],entries:[{id:"whole",start:0,initial:[world()],need:["rain","letter","window"],retain:["hope","regret"]}],slots:[
    slot([c("scene","빗소리가 잦아들었다. 나는 편지를 접었다.",[r(["rain","letter"],null,"narrator")])],["rain","letter"]),
    slot([c("closed","기대를 품고 창문을 바라보았다.",[r(["window"],"narrator","narrator","hope")]),c("open","창문을 바라보았다.",[r(["window"],"narrator","narrator","hope"),r(["window"],"narrator","narrator","regret")])],["window"])
  ]};
  tests.push(["licensed_literary_latitude",literary,q=>q.path[1]==="open"&&q.cohorts[0].length===2]);
  const noLatitude=copy(literary);noLatitude.entries[0].retain=[];noLatitude.slots[1].candidates=[c("closed","창문을 보았다.",[r(["window"],"narrator","narrator","hope")]),literary.slots[1].candidates[1]];tests.push(["no_forced_ambiguity",noLatitude,q=>q.path[1]==="closed"]);
  const resolved=copy(literary);resolved.slots.push(slot([c("resolve","이제는 기다리기로 했다.",[r([],null,"narrator","hope")]),c("retain","편지를 내려놓았다.",[r([],null,"narrator","KEEP")])]));
  // Only the existing declared facts are tested here; these two surfaces contain unannotated actions. Use a source-licensed replacement instead.
  resolved.allowed.push("decision","put-letter-down");
  resolved.slots[2].candidates[0].readings[0].asserts=["decision"];
  resolved.slots[2].candidates[1].readings[0].asserts=["put-letter-down"];
  // Both optional endings are licensed, but only one preserves the declared final readings.
  tests.push(["later_resolution_changes_final_readings",resolved,q=>q.path[2]==="retain"]);
  const anchor={allowed:["test-passed","prod-unverified"],entities:[],interpretations:[],mustDocument:["test-passed","prod-unverified"],entries:[{id:"whole",start:0,initial:[world()],need:["test-passed","prod-unverified"],retain:[]}],slots:[
    slot([c("test","로컬 테스트를 통과했다.",[r(["test-passed"])])],["test-passed"]),
    slot([c("contrast","다만 운영 환경에서는 검증하지 않았다.",[r(["prod-unverified"],null,"KEEP","KEEP",["test-passed"])],["contrast"]),c("full","로컬 테스트는 통과했지만 운영 환경에서는 검증하지 않았다.",[r(["test-passed","prod-unverified"])],["contrast"])],["prod-unverified"],["contrast"])
  ]};
  tests.push(["relation_anchor",anchor,q=>q.path[1]==="contrast"]);
  const missing=copy(anchor);missing.entries.push({id:"late",start:1,initial:[world()],need:["prod-unverified"],retain:[]});tests.push(["late_entry_contrast",missing,q=>q.path[1]==="full"]);
  const wrong=copy(base);wrong.slots[1].candidates=[c("wrong","지우가 서류를 펼쳤다.",[r(["open-minseo"],null,a)])];tests.push(["known_annotation_failure",wrong,q=>q.status==="SELECTED"&&q.path[1]==="wrong"]);
  return tests;
}

function runChecks(){
  const out=[];
  for(const [name,p,check] of fixtures()){
    const dp=search(p),brute=search(p,{mode:"enumerate"});
    if(dp.status!==brute.status||dp.cost!==brute.cost||JSON.stringify(dp.path)!==JSON.stringify(brute.path)||!check(dp))throw Error(name+JSON.stringify(dp));
    out.push({name,status:dp.status,path:dp.path,cost:dp.cost,text:dp.text,worlds:dp.cohorts?.map(x=>x.length)});
  }
  const base=fixtures()[0][1];let subsetCount=0;
  for(let mask=0;mask<64;mask++){
    const p=copy(base);for(let i=0;i<3;i++)p.slots[i].candidates=p.slots[i].candidates.filter((_,j)=>mask&(1<<(2*i+j)));
    if(p.slots.some(s=>!s.candidates.length))continue;
    const a=search(p),b=search(p,{mode:"enumerate"});if(a.status!==b.status||a.cost!==b.cost||JSON.stringify(a.path)!==JSON.stringify(b.path))throw Error("subset "+mask);subsetCount++;
  }
  if(search(base,{worldLimit:1}).status!=="HOLD_LIMIT")throw Error("world limit");
  if(search(base,{stateLimit:1}).status!=="SELECTED")throw Error("merged state expected");
  let invalid=0;for(const mutate of [p=>p.entries[0].start=8,p=>p.slots[0].candidates[0].readings=[],p=>p.slots[0].candidates[0].readings[0].nextFocus="unknown",p=>p.entries[0].retain=["fake"]]){
    const p=copy(base);mutate(p);try{search(p)}catch(e){if(e instanceof TypeError)invalid++}
  }
  if(invalid!==4)throw Error("malformed");
  return {out,subsetCount,invalid,limitChecks:2};
}
test("robust finite reading worlds and explicit counterexamples",()=>runChecks());
