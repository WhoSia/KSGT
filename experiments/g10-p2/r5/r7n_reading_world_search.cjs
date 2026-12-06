"use strict";
// Finite authored interpretation hypotheses; not a Korean parser or model of actual human reading.
function compile(p){
  const bad=m=>{throw new TypeError(m)};
  const strings=(a,n)=>{if(!Array.isArray(a)||a.some(x=>typeof x!=="string"||!x.trim())||new Set(a).size!==a.length)bad("invalid "+n);return a.slice().sort()};
  const subset=(a,b)=>a.every(x=>b.includes(x));
  const allowed=strings(p.allowed,"allowed"),entities=strings(p.entities,"entities"),interpretations=strings(p.interpretations,"interpretations"),mustDocument=strings(p.mustDocument,"mustDocument");
  if(entities.includes("KEEP")||interpretations.includes("KEEP")||!subset(mustDocument,allowed)||!Array.isArray(p.entries)||!p.entries.length||!Array.isArray(p.slots)||!p.slots.length)bad("invalid problem");
  const es=p.entries.map(e=>{
    if(typeof e.id!=="string"||!e.id.trim()||!Number.isInteger(e.start)||e.start<0||e.start>=p.slots.length||!Array.isArray(e.initial)||!e.initial.length)bad("invalid entry");
    const need=strings(e.need,"need"),retain=strings(e.retain,"retain");
    if(!subset(need,allowed)||!subset(retain,interpretations))bad("invalid entry obligation");
    const initial=e.initial.map(s=>{
      const known=strings(s.known,"known");
      if(!subset(known,allowed)||!(s.focus===null||entities.includes(s.focus))||!(s.reading===null||interpretations.includes(s.reading)))bad("invalid initial state");
      return {known,written:[],focus:s.focus,reading:s.reading};
    });
    return {...e,need,retain,initial};
  });
  strings(es.map(e=>e.id),"entry IDs");
  if(!es.some(e=>e.start===0))bad("no whole document entry");
  const slots=p.slots.map(s=>{
    const must=strings(s.must,"slot must"),roles=strings(s.roles,"roles");
    if(!subset(must,allowed)||!Array.isArray(s.candidates)||!s.candidates.length)bad("invalid slot");
    const candidates=s.candidates.map(c=>{
      if(typeof c.id!=="string"||!c.id.trim()||typeof c.text!=="string"||!c.text.trim()||!Array.isArray(c.readings)||!c.readings.length)bad("invalid candidate");
      const functions=strings(c.functions,"functions");
      const readings=c.readings.map(r=>{
        if(!(r.whenFocus===null||entities.includes(r.whenFocus))||!(r.nextFocus===null||r.nextFocus==="KEEP"||entities.includes(r.nextFocus))||!(r.nextReading===null||r.nextReading==="KEEP"||interpretations.includes(r.nextReading)))bad("invalid reading");
        return {...r,requires:strings(r.requires,"requires"),asserts:strings(r.asserts,"asserts")};
      });
      return {...c,functions,readings,cost:[...c.text.replace(/\s/gu,"")].length,licensed:subset(roles,functions),must};
    });
    strings(candidates.map(c=>c.id),"candidate IDs");return {candidates};
  });
  return {allowed,entities,interpretations,mustDocument,entries:es,slots};
}

function stableSet(xs){return [...new Set(xs)].sort()}

function canonicalWorlds(xs){const m=new Map(xs.map(x=>[JSON.stringify(x),x]));return [...m.keys()].sort().map(k=>m.get(k))}

function advance(p,state,c,i,worldLimit){
  if(!c.licensed)return null;
  const cohorts=[];
  for(let j=0;j<p.entries.length;j++){
    const e=p.entries[j];if(e.start>i){cohorts.push(null);continue}
    const prior=e.start===i?e.initial:state.cohorts[j];
    const worlds=[];
    for(const w of prior){
      const applicable=c.readings.filter(r=>r.whenFocus===null||r.whenFocus===w.focus);
      if(!applicable.length)return null;
      for(const r of applicable){
        // Incompatible focus is a guard; unsupported assertions are a failure, not a guard.
        if(!r.requires.every(x=>w.known.includes(x))||!r.asserts.every(x=>p.allowed.includes(x))||!c.must.every(x=>r.asserts.includes(x)))return null;
        worlds.push({known:stableSet([...w.known,...r.asserts]),written:stableSet([...w.written,...r.asserts]),focus:r.nextFocus==="KEEP"?w.focus:r.nextFocus,reading:r.nextReading==="KEEP"?w.reading:r.nextReading});
        if(worlds.length>worldLimit)return "HOLD_LIMIT";
      }
    }
    cohorts.push(canonicalWorlds(worlds));
  }
  return {cohorts,path:[...state.path,c.id],cost:state.cost+c.cost};
}

function satisfied(p,s){
  return p.entries.every((e,i)=>{
    const ws=s.cohorts[i];
    return ws.every(w=>e.need.every(x=>w.known.includes(x))&&(e.start!==0||p.mustDocument.every(x=>w.written.includes(x))))&&e.retain.every(tag=>ws.some(w=>w.reading===tag));
  });
}

function better(a,b){return !b||a.cost<b.cost||(a.cost===b.cost&&JSON.stringify(a.path)<JSON.stringify(b.path))}

function search(p0,{mode="dp",stateLimit=10000,worldLimit=1000}={}){
  if(!["dp","enumerate"].includes(mode)||![stateLimit,worldLimit].every(x=>Number.isSafeInteger(x)&&x>0))throw new TypeError("invalid config");
  const p=compile(p0);let frontier=[{cohorts:p.entries.map(()=>null),path:[],cost:0}],transitions=0,peak=1;
  const hold=()=>({status:"HOLD_LIMIT",transitions,peak});
  for(let i=0;i<p.slots.length;i++){
    const next=new Map();let n=0;
    for(const s of frontier)for(const c of p.slots[i].candidates){
      transitions++;const q=advance(p,s,c,i,worldLimit);if(q==="HOLD_LIMIT")return hold();if(!q)continue;
      const k=mode==="dp"?JSON.stringify(q.cohorts):String(n++);
      if(better(q,next.get(k)))next.set(k,q);
      if(next.size>stateLimit)return hold();
    }
    frontier=[...next.values()];peak=Math.max(peak,frontier.length);
    if(!frontier.length)break;
  }
  let best=null;for(const s of frontier)if(satisfied(p,s)&&better(s,best))best=s;
  if(!best)return {status:"ABSTAIN",path:[],cost:null,text:null,transitions,peak};
  return {status:"SELECTED",path:best.path,cost:best.cost,text:best.path.map((id,i)=>p.slots[i].candidates.find(c=>c.id===id).text).join(" "),cohorts:best.cohorts,transitions,peak};
}
module.exports={search};
