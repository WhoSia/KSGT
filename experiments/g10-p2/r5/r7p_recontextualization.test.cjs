"use strict";
const {test}=require("node:test");
const {evaluate}=require("./r7p_recontextualization.cjs");
function C(key,value){return {key,value}}

function S(text,...claims){return {text,claims}}

function cases(){
 const chair={worlds:[{id:"owner",facts:{chair:true,purpose:"owner",ownerSat:false,postmanSat:true}},{id:"visitor",facts:{chair:true,purpose:"visitor",ownerSat:false,postmanSat:true}}],sourceIds:["visitor"],probe:"purpose",assumedGuess:"owner"};
 const opening=S("책방 주인은 문 앞에 의자를 내놓았다.",C("chair",true));
 const observation=S("정작 자신은 한 번도 거기에 앉지 않았다.",C("ownerSat",false));
 const use=S("오후가 되면 우편집배원이 그 의자에 앉아 쉬었다.",C("postmanSat",true));
 const reveal=S("주인은 그 사람을 위해 의자를 내놓은 것이었다.",C("purpose","visitor"));
 const direct=S("책방 주인은 우편집배원이 쉬어 갈 의자를 문 앞에 내놓았다.",C("chair",true),C("purpose","visitor"));
 const wrong=S("책방 주인은 자신이 쉬려고 문 앞에 의자를 내놓았다.",C("chair",true),C("purpose","owner"));
 const tech={worlds:[{id:"records",facts:{display:0,saved:7,sent:0,metric:"sent"}},{id:"other",facts:{display:0,saved:7,sent:0,metric:"saved"}},{id:"empty",facts:{display:0,saved:0,sent:0,metric:"saved"}}],sourceIds:["records"],probe:"metric",assumedGuess:"saved"};
 // "other" is intentionally inconsistent if display is assumed exactly equal to its metric.
 // Make the alternative a delayed display, explicitly stated in the finite world schema.
 tech.worlds[0].facts.delay=false;tech.worlds[1].facts.delay=true;tech.worlds[2].facts.delay=false;
 const count=S("화면에는 0건이 표시됐다.",C("display",0));
 const saved=S("파일에는 일곱 건이 저장돼 있었다.",C("saved",7));
 const metric=S("화면의 숫자는 저장 건수가 아니라 전송 완료 건수였다.",C("metric","sent"));
 const sent=S("전송된 기록은 아직 없었다.",C("sent",0));
 const front=S("화면에는 전송 완료 건수가 표시된다.",C("metric","sent"));
 const film={worlds:[{id:"loss",facts:{emptyFrame:true,drawing:true,reading:"loss"}},{id:"waiting",facts:{emptyFrame:true,drawing:true,reading:"waiting"}}],sourceIds:["loss","waiting"],probe:"reading"};
 const scene=S("영화가 시작되고 한참 동안 벽에는 빈 액자가 걸려 있다.",C("emptyFrame",true));
 const end=S("마지막 장면에서 아이가 액자에 그림을 끼운다.",C("drawing",true));
 const interpret=S("그 빈자리를 상실의 흔적이 아니라 기다림의 자리로도 읽을 수 있다.");
 const certainty=S("빈 액자는 오직 기다림만을 뜻한다.",C("reading","waiting"));
 const time={worlds:[{id:"change",facts:{"door@morning":"closed","door@noon":"open"}},{id:"still",facts:{"door@morning":"closed","door@noon":"closed"}}],sourceIds:["change"],probe:"door@noon"};
 const morning=S("아침에는 문이 닫혀 있었다.",C("door@morning","closed")),noon=S("정오가 되자 문이 열렸다.",C("door@noon","open")),rewrite=S("사실 아침에도 문은 열려 있었다.",C("door@morning","open"));
 const report={worlds:[{id:"mistaken",facts:{reported:"blue",actual:"green"}},{id:"accurate",facts:{reported:"blue",actual:"blue"}}],sourceIds:["mistaken"],probe:"actual",assumedGuess:"blue"};
 const attributed=S("담당자는 표시등이 파란색이라고 보고했다.",C("reported","blue")), correction=S("사진을 다시 확인하니 표시등은 초록색이었다.",C("actual","green")),unscoped=S("표시등은 파란색이었다.",C("actual","blue"));
 return [
 ["chair_direct",chair,[direct,observation,use],"ADMISSIBLE",0,0],
 ["chair_delayed",chair,[opening,observation,use,reveal],"ADMISSIBLE",3,3],
 ["chair_clue_only",chair,[opening,observation,use],"ADMISSIBLE",null,null],
 ["chair_false_then_reveal",chair,[wrong,observation,use,reveal],"REJECT_SOURCE",null,null],
 ["technical_direct",{...tech,requirements:[{...C("metric","sent"),after:0,mode:"asserted"}]},[front,count,saved,sent],"ADMISSIBLE",0,0],
 ["technical_delayed_misses_deadline",{...tech,requirements:[{...C("metric","sent"),after:0,mode:"asserted"}]},[count,saved,metric,sent],"REJECT_DEADLINE",2,2],
 ["technical_delayed_no_deadline",tech,[count,saved,metric,sent],"ADMISSIBLE",2,2],
 ["critical_open",film,[scene,end,interpret],"ADMISSIBLE",null,null],
 ["critical_forced",film,[scene,end,certainty],"REJECT_SOURCE",null,null],
 ["time_change",time,[morning,noon],"ADMISSIBLE",1,null],
 ["time_rewrite",time,[morning,rewrite,noon],"REJECT_SOURCE",null,null],
 ["reported_error_corrected",report,[attributed,correction],"ADMISSIBLE",1,1],
 ["unattributed_error",report,[unscoped,correction],"REJECT_SOURCE",null,null],
 ["explicit_vs_entailed",{...chair,requirements:[{...C("purpose","visitor"),after:2,mode:"entailed"}]},[opening,observation,use],"REJECT_DEADLINE",null,null]
 ];
}

function runChecks(){
 const results=cases().map(([id,p,s,status,resolved,excluded])=>{
  const out=evaluate(p,s);
  if(out.status!==status||(out.firstResolved??null)!==resolved||(out.excludedAt??null)!==excluded)throw Error(id+JSON.stringify(out));
  return {id,...out};
 });
 const worlds=[0,1,2,3].map(i=>({id:String(i),facts:{a:Boolean(i&1),b:Boolean(i&2)}}));
 const literals=[C("a",false),C("a",true),C("b",false),C("b",true)];
 let finite=0;
 for(let mask=1;mask<16;mask++)for(const a of literals)for(const b of literals){
  const sourceIds=worlds.filter((_,i)=>mask&(1<<i)).map(w=>w.id);
  const oracle=worlds.filter(w=>sourceIds.includes(w.id)).every(w=>[a,b].every(c=>w.facts[c.key]===c.value));
  const out=evaluate({worlds,sourceIds,probe:"a"},[S("첫 문장.",a),S("둘째 문장.",b)]);
  if((out.status==="ADMISSIBLE")!==oracle)throw Error("finite source oracle mismatch");
  if(oracle){const support=worlds.filter(w=>[a,b].every(c=>w.facts[c.key]===c.value)).map(w=>w.id);if(JSON.stringify(support)!==JSON.stringify(out.trace.at(-1).worldIds))throw Error("finite support oracle mismatch")}
  finite++;
 }
 let malformed=0;const [,p,s]=cases()[0];for(const mutate of [q=>q.sourceIds=["absent"],q=>q.probe="absent",q=>q.worlds[0].facts.extra=1,q=>q.requirements=[{key:"purpose",value:"owner",after:0,mode:"asserted"}]]){
  const q=JSON.parse(JSON.stringify(p));mutate(q);try{evaluate(q,s)}catch(e){if(e instanceof TypeError)malformed++}
 }
 if(malformed!==4)throw Error("invalid inputs");
 return {results,finite,malformed};
}
test("source invariants, warranted recontextualization and finite oracle",()=>runChecks());
