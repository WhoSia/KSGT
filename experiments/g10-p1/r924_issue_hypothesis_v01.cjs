'use strict';
/* R9.24 compact source-linked issue-hypothesis gate.
 * Deterministic validation and compression of model-proposed editing issues.
 * Exact quotes and lexical overlap are checked; prose quality is never judged.
 */
const crypto=require('node:crypto');
const sha=x=>crypto.createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const PROPOSAL_SCHEMA='ksgt.r924.issue-hypothesis-proposal.v1';
const GATE_SCHEMA='ksgt.r924.issue-hypothesis-gate.v1';
const KINDS=['UNSUPPORTED_ADDITION','MISSING_CONDITION','WRONG_QUALIFIER','REPETITION','META_LANGUAGE','ENDING_FIT','OTHER'];
const ACTIONS=['DELETE','QUALIFY','ADD_CONDITION','LINK_SOURCE','REWRITE','KEEP_DRAFT'];
const SOURCE_REQUIRED=new Set(['UNSUPPORTED_ADDITION','MISSING_CONDITION','WRONG_QUALIFIER']);
const CAPS={maxHypotheses:5,maxDraftSpanChars:80,maxClaimChars:140,maxCondensedChars:600};
const OVERLAP={minSharedBigrams:2,ratio:0.40};
const HINT_HEADER='UNVERIFIED model-proposed editing hypotheses; apply only what the exact source and draft support, and keep wording unchanged otherwise:';
const NO_APPLICABLE_HINT='NO_APPLICABLE_HYPOTHESIS: return the exact shared draft unchanged.';
const SEMANTICS='LEXICAL_STRUCTURE_ONLY_NOT_SEMANTIC_ADJUDICATION';
function normalize(s){return String(s).normalize('NFC').replace(/[\s\p{P}\p{S}]/gu,'');}
function bigramSet(s){const n=normalize(s),out=new Set();for(let i=0;i+1<n.length;i++)out.add(n.slice(i,i+2));return out;}
function sourcePacketText(task){return [task.genre,task.audience,task.purpose,...task.facts,...task.uncertainties].join('\n');}
function sourceSha256(task){return sha([task.sourceWork,task.genre,task.audience,task.purpose,task.facts,task.uncertainties]);}
function lexicalOverlap(span,sourceText){
 const a=bigramSet(span),b=bigramSet(sourceText);let shared=0;
 for(const g of a)if(b.has(g))shared++;
 return {spanBigrams:a.size,shared,ratio:a.size?Number((shared/a.size).toFixed(3)):0};
}
function validateSourceRef(ref,task){
 if(!ref||typeof ref!=='object')return {ok:false,code:'MISSING_SOURCE_REF'};
 if(!['FACT','UNCERTAINTY'].includes(ref.type))return {ok:false,code:'UNKNOWN_SOURCE_REF_TYPE'};
 const list=ref.type==='FACT'?task.facts:task.uncertainties;
 if(!Number.isInteger(ref.index)||ref.index<1||ref.index>list.length)return {ok:false,code:'SOURCE_INDEX_OUT_OF_RANGE'};
 if(typeof ref.quote!=='string'||!ref.quote.trim()||!list[ref.index-1].includes(ref.quote))return {ok:false,code:'SOURCE_QUOTE_NOT_FOUND'};
 return {ok:true,sourceRef:{type:ref.type,index:ref.index,quote:ref.quote}};
}
function shortQuote(q){const t=String(q).replace(/\s+/g,' ').trim();return t.length<=36?t:t.slice(0,35)+'…';}
function condenseLine(n,h){
 const src=h.sourceRef?`[src ${h.sourceRef.type}#${h.sourceRef.index} "${shortQuote(h.sourceRef.quote)}"]`:'[src NONE]';
 return `H${n} ${h.kind}/${h.action} span="${h.draftSpan}" -> ${h.claim} ${src}`;
}
function gate(proposal,task,draft,{caps=CAPS,overlap=OVERLAP}={}){
 if(!task||typeof task.sourceWork!=='string'||!Array.isArray(task.facts)||!Array.isArray(task.uncertainties))throw Error('SOURCE_TASK_REQUIRED');
 if(typeof draft!=='string'||!draft.trim())throw Error('DRAFT_REQUIRED');
 const base={schema:GATE_SCHEMA,sourceWork:task.sourceWork,sourceSha256:sourceSha256(task),draftSha256:sha(draft)};
 const rejected=[],withheld=[],accepted=[];let received=0,proposalValid=true;
 if(!proposal||typeof proposal!=='object'||proposal.schema!==PROPOSAL_SCHEMA||
   proposal.sourceWork!==task.sourceWork||!Array.isArray(proposal.hypotheses)){
  proposalValid=false;rejected.push({index:null,id:null,code:'PROPOSAL_SHAPE_INVALID'});
 }else{
  received=proposal.hypotheses.length;
  const seenId=new Set(),seenKey=new Set(),corpus=sourcePacketText(task);
  for(let i=0;i<proposal.hypotheses.length;i++){
   const h=proposal.hypotheses[i],rej=code=>rejected.push({index:i,id:h&&h.id!==undefined?String(h.id):null,code});
   if(!h||typeof h!=='object'){rej('INVALID_HYPOTHESIS');continue;}
   if(!((typeof h.id==='string'&&h.id.trim())||Number.isInteger(h.id))){rej('INVALID_ID');continue;}
   if(seenId.has(String(h.id))){rej('DUPLICATE_ID');continue;}
   if(!KINDS.includes(h.kind)){rej('UNKNOWN_KIND');continue;}
   if(!ACTIONS.includes(h.action)){rej('UNKNOWN_ACTION');continue;}
   if(typeof h.draftSpan!=='string'||!h.draftSpan.trim()||h.draftSpan.length>caps.maxDraftSpanChars){rej('INVALID_DRAFT_SPAN');continue;}
   const at=draft.indexOf(h.draftSpan);
   if(at<0){rej('DRAFT_SPAN_NOT_FOUND');continue;}
   if(h.start!==undefined&&(!Number.isInteger(h.start)||h.start<0||draft.slice(h.start,h.start+h.draftSpan.length)!==h.draftSpan)){rej('DRAFT_START_MISMATCH');continue;}
   if(typeof h.claim!=='string'||!h.claim.trim()||h.claim.length>caps.maxClaimChars||/[\r\n]/u.test(h.claim)){rej('INVALID_CLAIM');continue;}
   let sourceRef=null;
   if(SOURCE_REQUIRED.has(h.kind)||(h.sourceRef!==undefined&&h.sourceRef!==null)){
    const v=validateSourceRef(h.sourceRef,task);
    if(!v.ok){rej(v.code);continue;}
    sourceRef=v.sourceRef;
   }
   const key=`${h.kind}|${h.draftSpan}|${h.action}`;
   if(seenKey.has(key)){rej('DUPLICATE_HYPOTHESIS');continue;}
   seenId.add(String(h.id));
   const item={id:String(h.id),kind:h.kind,action:h.action,draftSpan:h.draftSpan,draftStart:at,claim:h.claim.trim(),sourceRef,
    ...(h.authorConfirmed===true?{authorConfirmed:true}:{})};
   if(h.kind==='UNSUPPORTED_ADDITION'&&!item.authorConfirmed){
    const ov=lexicalOverlap(item.draftSpan,corpus);
    if(ov.shared>=overlap.minSharedBigrams&&ov.ratio>=overlap.ratio){
     withheld.push({index:i,id:item.id,code:'SOURCE_LEXICAL_OVERLAP_REVIEW_REQUIRED',overlap:ov});continue;
    }
   }
   if(accepted.length>=caps.maxHypotheses){rej('CAP_EXCEEDED');continue;}
   const candidate=[...accepted,item];
   const text=candidate.map((x,j)=>condenseLine(j+1,x)).join('\n');
   if(text.length>caps.maxCondensedChars){rej('CAP_CONDENSED_CHARS_EXCEEDED');continue;}
   seenKey.add(key);accepted.push(item);
  }
 }
 const condensedText=accepted.map((x,j)=>condenseLine(j+1,x)).join('\n');
 return {...base,proposalValid,received,accepted,rejected,withheld,
  acceptedCount:accepted.length,rejectedCount:rejected.length,withheldCount:withheld.length,
  condensedText,condensedChars:condensedText.length,noAccepted:accepted.length===0,
  caps,semantics:SEMANTICS};
}
function parseDiagnosis(text,task){
 if(typeof text!=='string')return {ok:false,code:'DIAGNOSIS_NOT_TEXT'};
 let s=text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
 const a=s.indexOf('{'),b=s.lastIndexOf('}');
 if(a<0||b<=a)return {ok:false,code:'DIAGNOSIS_JSON_INVALID'};
 let p;try{p=JSON.parse(s.slice(a,b+1));}catch{return {ok:false,code:'DIAGNOSIS_JSON_INVALID'};}
 if(!p||typeof p!=='object'||p.schema!==PROPOSAL_SCHEMA||p.sourceWork!==task.sourceWork||!Array.isArray(p.hypotheses))
  return {ok:false,code:'DIAGNOSIS_SHAPE_INVALID'};
 return {ok:true,proposal:p};
}
function editorHint(g){return g.noAccepted?NO_APPLICABLE_HINT:`${HINT_HEADER}\n${g.condensedText}`;}
function safeSummary(g){
 return {schema:'ksgt.r924.issue-gate-safe-summary.v1',sourceWork:g.sourceWork,sourceSha256:g.sourceSha256,draftSha256:g.draftSha256,
  proposalValid:g.proposalValid,received:g.received,acceptedCount:g.acceptedCount,rejectedCount:g.rejectedCount,
  withheldCount:g.withheldCount,condensedChars:g.condensedChars,noAccepted:g.noAccepted,
  accepted:g.accepted.map(h=>({id:h.id,kind:h.kind,action:h.action,draftSpanSha256:sha(h.draftSpan),claimSha256:sha(h.claim),
   draftStart:h.draftStart,sourceRef:h.sourceRef?{type:h.sourceRef.type,index:h.sourceRef.index,quoteSha256:sha(h.sourceRef.quote)}:null,
   authorConfirmed:!!h.authorConfirmed})),
  rejected:g.rejected.map(r=>({index:r.index,code:r.code})),withheld:g.withheld.map(r=>({index:r.index,code:r.code})),
  rawTextIncluded:false,semantics:g.semantics};
}
module.exports={PROPOSAL_SCHEMA,GATE_SCHEMA,KINDS,ACTIONS,CAPS,OVERLAP,HINT_HEADER,NO_APPLICABLE_HINT,SEMANTICS,
 normalize,bigramSet,sourcePacketText,sourceSha256,lexicalOverlap,validateSourceRef,condenseLine,gate,parseDiagnosis,
 editorHint,safeSummary,sha};
