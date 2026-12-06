"use strict";
// A diagnostic for lost history in a finite authored semantic projection. Not an aesthetic scorer.
function project(prefix){return {known:[...new Set(prefix.atoms)].sort(),written:[...new Set(prefix.atoms)].sort(),focus:null,reading:null}}

function chars(s){return [...s.replace(/\s/gu,"")].length}

function match(events,rule){
  if(rule.type==="before"){const a=events.indexOf(rule.a),b=events.indexOf(rule.b);return a>=0&&b>=0&&a<b}
  if(rule.type==="separated-repeat"){const a=events.indexOf(rule.tag),b=events.lastIndexOf(rule.tag);return a>=0&&b-a>=rule.distance}
  if(rule.type==="last"){return events.at(-1)===rule.tag}
  throw new TypeError("unknown history rule");
}

function compareCase(f){
  const stateKeys=f.prefixes.map(x=>JSON.stringify(project(x)));
  const all=f.prefixes.map(x=>({id:x.id,text:x.text+" "+f.suffix.text,cost:chars(x.text)+chars(f.suffix.text),historyPass:f.rules.every(r=>match([...x.events,...f.suffix.events],r))}));
  const sort=(a,b)=>a.cost-b.cost||(a.id<b.id?-1:a.id>b.id?1:0);
  const baseline=all.slice().sort(sort)[0],eligible=all.filter(x=>x.historyPass).sort(sort),history=eligible[0]??null;
  return {collision:new Set(stateKeys).size===1,baseline,history,all};
}
module.exports={compareCase};
