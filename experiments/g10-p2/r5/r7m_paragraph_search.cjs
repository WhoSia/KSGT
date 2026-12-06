"use strict";
// Finite author-annotated candidate graph, not a language model or semantic parser.
function compileProblem(p) {
  const fail=m=>{throw new TypeError(m)};
  const ids=(v,n)=>{if(!Array.isArray(v)||v.some(x=>typeof x!=="string"||!x.trim())||new Set(v).size!==v.length)fail("invalid "+n);return v.slice().sort()};
  const allowed=ids(p.allowed,"allowed"),mustDocument=ids(p.mustDocument,"mustDocument");
  const subset=(xs,ys)=>xs.every(x=>ys.includes(x));
  if(!subset(mustDocument,allowed)||!Array.isArray(p.slots)||!p.slots.length||!Array.isArray(p.entries)||!p.entries.length)fail("invalid problem");
  const es=p.entries.map(e=>{
    if(typeof e.id!=="string"||!e.id.trim()||!Number.isInteger(e.start)||e.start<0||e.start>=p.slots.length)fail("invalid entry");
    const known=ids(e.known,"entry known"),focus=ids(e.focus,"entry focus"),need=ids(e.need,"entry need");
    if(!subset(known,allowed)||!subset(focus,known)||!subset(need,allowed))fail("unlicensed entry state");
    return {...e,known,focus,need};
  });
  ids(es.map(e=>e.id),"entry ids");
  if(!es.some(e=>e.start===0))fail("missing whole-document entry");
  const slots=p.slots.map((s,i)=>{
    const mustAssert=ids(s.mustAssert,"slot assertion"),roles=ids(s.roles,"slot roles");
    if(!subset(mustAssert,allowed)||!Array.isArray(s.candidates)||!s.candidates.length)fail("invalid slot "+i);
    const cs=s.candidates.map(c=>{
      if(typeof c.id!=="string"||!c.id.trim()||typeof c.text!=="string"||!c.text.trim())fail("invalid candidate");
      const asserts=ids(c.asserts,"asserts"),requires=ids(c.requires,"requires"),refers=ids(c.refers,"refers"),functions=ids(c.functions,"functions");
      const focus=c.focus===null?null:ids(c.focus,"focus");
      return {...c,asserts,requires,refers,functions,focus,cost:[...c.text.replace(/\s/gu,"")].length,
        licensed:subset([...asserts,...requires,...refers,...(focus??[])],allowed)&&subset(mustAssert,asserts)&&subset(roles,functions)};
    });
    ids(cs.map(c=>c.id),"candidate ids");
    return {mustAssert,roles,candidates:cs};
  });
  return {allowed,mustDocument,entries:es,slots};
}

function startState(p){return {readers:p.entries.map(()=>null),written:[],path:[],cost:0}}

function step(p,state,i,c){
  if(!c.licensed)return null;
  const merge=(a,b)=>[...new Set([...a,...b])].sort();
  const readers=[];
  for(let j=0;j<p.entries.length;j++){
    const e=p.entries[j];
    if(e.start>i){readers.push(null);continue}
    const r=e.start===i?{known:e.known,focus:e.focus}:state.readers[j];
    if(!r||!c.requires.every(x=>r.known.includes(x)))return null;
    if(c.refers.length&&(r.focus.length!==1||c.refers.length!==1||c.refers[0]!==r.focus[0]))return null;
    const known=merge(r.known,c.asserts);
    const focus=c.focus===null?r.focus:c.focus;
    if(!focus.every(x=>known.includes(x)))return null;
    readers.push({known,focus});
  }
  return {readers,written:merge(state.written,c.asserts),path:[...state.path,c.id],cost:state.cost+c.cost};
}

function complete(p,s){return p.mustDocument.every(x=>s.written.includes(x))&&p.entries.every((e,i)=>e.need.every(x=>s.readers[i]?.known.includes(x)))}

function key(s){return JSON.stringify([s.readers,s.written])}

function better(a,b){return !b||a.cost<b.cost||(a.cost===b.cost&&JSON.stringify(a.path)<JSON.stringify(b.path))}

function finish(p,s){return s?{status:"SELECTED",path:s.path,cost:s.cost,text:s.path.map((id,i)=>p.slots[i].candidates.find(c=>c.id===id).text).join(" ")}:{status:"ABSTAIN",path:[],cost:null,text:null}}

function optimize(problem,{limit=10000,mode="dp"}={}){
  if(!Number.isSafeInteger(limit)||limit<1||!["dp","greedy","enumerate"].includes(mode))throw new TypeError("invalid search config");
  const p=compileProblem(problem);
  let frontier=[startState(p)],transitions=0,peak=1;
  for(let i=0;i<p.slots.length;i++){
    const next=new Map(),all=[];
    let greedy=null;
    for(const s of frontier)for(const c of p.slots[i].candidates){
      transitions++;
      const q=step(p,s,i,c);if(!q)continue;
      if(mode==="greedy"){if(better(q,greedy))greedy=q;}
      else if(mode==="enumerate"){all.push(q);if(all.length>limit)return {status:"HOLD_LIMIT",transitions,peak};}
      else {const k=key(q);if(better(q,next.get(k)))next.set(k,q);if(next.size>limit)return {status:"HOLD_LIMIT",transitions,peak};}
    }
    frontier=mode==="greedy"?(greedy?[greedy]:[]):mode==="enumerate"?all:[...next.values()];
    peak=Math.max(peak,frontier.length);
    if(!frontier.length)return {...finish(p,null),transitions,peak};
  }
  let best=null;for(const s of frontier)if(complete(p,s)&&better(s,best))best=s;
  return {...finish(p,best),transitions,peak};
}
module.exports={optimize};
