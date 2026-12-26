'use strict';
/* R9.26 candidate precheck v2: cited-quote lexical echo hold.
 * Separate candidate module; the frozen R9.24 gate is imported for normalization,
 * KINDS and sourceRef validation. It judges lexical structure only, never meaning.
 */
const H=require('./r924_issue_hypothesis_v01.cjs');
const CANDIDATE_SCHEMA='ksgt.r926.precheck-v2-candidate.v1';
const SOURCE_REQUIRED_KINDS=new Set(['UNSUPPORTED_ADDITION','MISSING_CONDITION','WRONG_QUALIFIER']);
const V2={minMinBigrams:4,minSharedBigrams:2,coefficient:0.50};
const V2_CODE='SOURCE_QUOTE_LEXICAL_ECHO_REVIEW_REQUIRED';
const OUTCOMES=['NOT_APPLICABLE','REJECTED','ACCEPTED','WITHHELD'];

function quoteOverlap(span,quote){
 if(typeof span!=='string'||typeof quote!=='string')throw Error('SPAN_AND_QUOTE_REQUIRED');
 const a=H.bigramSet(span),b=H.bigramSet(quote);
 let shared=0;
 for(const g of a)if(b.has(g))shared++;
 const minBigrams=Math.min(a.size,b.size);
 return {spanBigrams:a.size,quoteBigrams:b.size,minBigrams,shared,
  coefficient:minBigrams?Number((shared/minBigrams).toFixed(3)):0,
  ratio:a.size?Number((shared/a.size).toFixed(3)):0};
}
function isWithheldV2(overlap){
 return overlap.minBigrams>=V2.minMinBigrams&&overlap.shared>=V2.minSharedBigrams&&overlap.coefficient>=V2.coefficient;
}
function v2Decision(h,task){
 if(!h||typeof h!=='object')throw Error('HYPOTHESIS_REQUIRED');
 if(!task||typeof task.sourceWork!=='string'||!Array.isArray(task.facts)||!Array.isArray(task.uncertainties))throw Error('SOURCE_TASK_REQUIRED');
 if(!H.KINDS.includes(h.kind))throw Error('UNKNOWN_KIND');
 if(!SOURCE_REQUIRED_KINDS.has(h.kind)||h.authorConfirmed===true){
  return {schema:CANDIDATE_SCHEMA,kind:h.kind,applies:false,outcome:'NOT_APPLICABLE',code:null,overlap:null};
 }
 const v=H.validateSourceRef(h.sourceRef,task);
 if(!v.ok)return {schema:CANDIDATE_SCHEMA,kind:h.kind,applies:true,outcome:'REJECTED',code:v.code,overlap:null};
 const overlap=quoteOverlap(String(h.draftSpan||''),v.sourceRef.quote);
 const withheld=isWithheldV2(overlap);
 return {schema:CANDIDATE_SCHEMA,kind:h.kind,applies:true,outcome:withheld?'WITHHELD':'ACCEPTED',
  code:withheld?V2_CODE:null,overlap,sourceRef:v.sourceRef};
}
module.exports={CANDIDATE_SCHEMA,SOURCE_REQUIRED_KINDS,V2,V2_CODE,OUTCOMES,quoteOverlap,isWithheldV2,v2Decision};
