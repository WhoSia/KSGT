"use strict";
// Closed, author-annotated fixture selection only. Not a Korean parser or naturalness model.
function chooseRealization(source, entries, candidates) {
  const allowed=new Set(source.allowed), required=new Set(source.required), roles=new Set(source.roles);
  if (!entries.length || !candidates.length || [...required].some(x=>!allowed.has(x))) throw new Error("invalid closed fixture");
  const audit=candidates.map(c=>{
    const issues=[];
    if([...c.asserts,...c.refers].some(x=>!allowed.has(x))) issues.push("UNLICENSED_CONTENT");
    for(const role of roles) if(!c.roles.includes(role)) issues.push("MISSING_FUNCTION:"+role);
    for(const e of entries){
      for(const r of c.refers) if(!e.accessible.includes(r)) issues.push("UNRESOLVED_REFERENCE:"+e.id+":"+r);
      for(const r of required) if(!c.asserts.includes(r)&&!e.accessible.includes(r)) issues.push("MISSING_OBLIGATION:"+e.id+":"+r);
      for(const r of c.refers) if(e.competitors.includes(r)) issues.push("COMPETING_REFERENCE:"+e.id+":"+r);
    }
    return {id:c.id,characters:[...c.text.replace(/\s/gu,"")].length,issues,text:c.text};
  });
  const eligible=audit.filter(x=>x.issues.length===0).sort((a,b)=>a.characters-b.characters||a.id.localeCompare(b.id));
  return {selected:eligible[0]?.id??null,text:eligible[0]?.text??null,audit};
}
module.exports={chooseRealization};
