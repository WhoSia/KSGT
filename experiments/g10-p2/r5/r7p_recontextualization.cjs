"use strict";
// Finite source-world/reader-evidence diagnostic; manually supplied semantics, not actual reader behavior.
function evaluate(problem,passage){
  const bad=m=>{throw new TypeError(m)};
  const plain=o=>o&&typeof o==="object"&&!Array.isArray(o);
  const scalar=v=>typeof v==="string"||typeof v==="boolean"||Number.isSafeInteger(v);
  const {worlds,sourceIds,probe}=problem;
  if(!Array.isArray(worlds)||!worlds.length||!Array.isArray(sourceIds)||!sourceIds.length||!Array.isArray(passage)||!passage.length||typeof probe!=="string")bad("invalid problem");
  const keys=Object.keys(worlds[0].facts??{}).sort();
  if(!keys.includes(probe))bad("unknown probe");
  if(worlds.some(w=>typeof w.id!=="string"||!w.id||!plain(w.facts)||JSON.stringify(Object.keys(w.facts).sort())!==JSON.stringify(keys)||Object.values(w.facts).some(v=>!scalar(v))))bad("invalid world");
  if(new Set(worlds.map(w=>w.id)).size!==worlds.length||new Set(sourceIds).size!==sourceIds.length||sourceIds.some(id=>!worlds.some(w=>w.id===id)))bad("invalid source IDs");
  const source=worlds.filter(w=>sourceIds.includes(w.id));
  const claimOK=c=>plain(c)&&keys.includes(c.key)&&scalar(c.value);
  const requirements=problem.requirements??[];
  if(!Array.isArray(requirements)||requirements.some(r=>!claimOK(r)||!Number.isInteger(r.after)||r.after<0||r.after>=passage.length||!["asserted","entailed"].includes(r.mode)||!source.every(w=>w.facts[r.key]===r.value)))bad("invalid requirement");
  const guess=problem.assumedGuess;
  if(guess!==undefined&&(!scalar(guess)||!worlds.some(w=>w.facts[probe]===guess)))bad("invalid hypothetical guess");
  const values=ws=>[...new Set(ws.map(w=>w.facts[probe]))];
  let support=worlds.slice(),written=[];
  const trace=[],violations=[];
  for(let i=0;i<passage.length;i++){
    const s=passage[i];
    if(!plain(s)||typeof s.text!=="string"||!s.text.trim()||!Array.isArray(s.claims)||!s.claims.every(claimOK))bad("invalid sentence");
    const unsupported=s.claims.filter(c=>!source.every(w=>w.facts[c.key]===c.value));
    if(unsupported.length){
      violations.push({type:"SOURCE_UNLICENSED",at:i,claims:unsupported});
      return {status:"REJECT_SOURCE",trace,violations,text:passage.map(s=>s.text).join(" ")};
    }
    support=support.filter(w=>s.claims.every(c=>w.facts[c.key]===c.value));
    if(!support.length)throw new Error("invariant: valid source worlds cannot vanish");
    written.push(...s.claims);
    const alternatives=values(support);
    trace.push({at:i,alternatives,worldIds:support.map(w=>w.id),assumedGuessCompatible:guess===undefined?null:alternatives.includes(guess)});
    for(const r of requirements.filter(r=>r.after===i)){
      const ok=r.mode==="asserted"?written.some(c=>c.key===r.key&&c.value===r.value):support.every(w=>w.facts[r.key]===r.value);
      if(!ok)violations.push({type:"DEADLINE_MISSED",at:i,key:r.key,mode:r.mode});
    }
  }
  const initial=values(worlds),final=values(support);
  const firstResolved=trace.find(t=>t.alternatives.length===1)?.at??null;
  const excludedAt=guess===undefined?null:trace.find(t=>!t.assumedGuessCompatible)?.at??null;
  return {status:violations.length?"REJECT_DEADLINE":"ADMISSIBLE",trace,violations,firstResolved,excludedAt,initial,final,text:passage.map(s=>s.text).join(" ")};
}
module.exports={evaluate};
