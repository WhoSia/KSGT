'use strict';
/* R9.26 cross-check: the committed Python aggregate must agree with the actual frozen
 * R9.24 gate (v1 column), the candidate r926 module (v2 column), and a fresh recount
 * of the v2 boundary table and exhaustive coverage. No provider call, no prose judgement.
 */
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const H=require('./r924_issue_hypothesis_v01.cjs');
const V=require('./r926_precheck_v2_candidate.cjs');
const cohortBytes=fs.readFileSync(path.join(__dirname,'fixtures','global_document_dev_v01.json'));
const cohort=JSON.parse(cohortBytes.toString('utf8'));
const agg=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','r926_precheck_v2_aggregate_v01.json'),'utf8'));
const tasks=Object.fromEntries(cohort.tasks.map(t=>[t.sourceWork,t]));
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');
const probeDraft=span=>`검증용 초안. ${span} 끝.`;

function gateFor(row){
 const task=tasks[row.sourceWork];
 const proposal={schema:H.PROPOSAL_SCHEMA,sourceWork:task.sourceWork,
  hypotheses:[{id:row.id,kind:row.kind,action:row.action,draftSpan:row.draftSpan,claim:row.claim,sourceRef:row.sourceRef}]};
 return H.gate(proposal,task,probeDraft(row.draftSpan));
}
function minSharedForLength(bigrams){
 const minBigrams=Math.min(bigrams,20);
 if(minBigrams<V.V2.minMinBigrams)return null;
 for(let s=V.V2.minSharedBigrams;s<=bigrams;s++){
  if(Number((s/minBigrams).toFixed(3))>=V.V2.coefficient)return s;
 }
 return null;
}
function freshBoundaryV2(maxLength){
 const rows=[];
 for(let length=1;length<=maxLength;length++){
  const bigrams=length-1,minBigrams=Math.min(bigrams,20),need=minSharedForLength(bigrams);
  rows.push({length,bigrams,minBigrams,minShared:need,
   effectiveCoefficient:need===null?null:Number((need/minBigrams).toFixed(3)),possible:need!==null});
 }
 return rows;
}
function freshCoverage(task){
 const norm=H.normalize(H.sourcePacketText(task));
 const lines=[...task.facts,...task.uncertainties].map(l=>H.normalize(l));
 const packet=[];const line=[];
 for(const length of [1,2,3,4,5]){
  const subs=new Set();for(let i=0;i+length<=norm.length;i++)subs.add(norm.slice(i,i+length));
  let packetHeld=0,covered=0,lineHeld=0;
  for(const sub of subs){
   if(V.isWithheldV2(V.quoteOverlap(sub,H.sourcePacketText(task))))packetHeld++;
   const hit=lines.find(l=>l.includes(sub));
   if(hit!==undefined){covered++;if(V.isWithheldV2(V.quoteOverlap(sub,hit)))lineHeld++;}
  }
  packet.push({length,distinctSubstrings:subs.size,withheld:packetHeld});
  line.push({length,distinctSubstrings:subs.size,coveredByLine:covered,withheld:lineHeld});
 }
 return {quotePacketReference:packet,quoteContainingLine:line};
}

test('the committed aggregate belongs to the committed cohort and declares zero live work',()=>{
 a.equal(agg.schema,'ksgt.r926.precheck-v2-aggregate.v1');
 a.equal(agg.cohortSha256,sha256(cohortBytes));
 a.deepEqual([agg.ruleV2.minMinBigrams,agg.ruleV2.minSharedBigrams,agg.ruleV2.coefficientThreshold],[4,2,0.5]);
 a.deepEqual([agg.newModelCalls,agg.independentReaderRatings,agg.rawPrivateProseIncluded],[0,0,false]);
 a.equal(agg.probeRows.length,15);a.equal(new Set(agg.probeRows.map(p=>p.id)).size,15);
});

test('every v1 column matches the actual frozen R9.24 gate and every v2 column matches the candidate module',()=>{
 for(const row of agg.probeRows){
  const g=gateFor(row),task=tasks[row.sourceWork],d=V.v2Decision(row,task);
  if(row.v1.outcome==='WITHHELD'){
   a.deepEqual([g.acceptedCount,g.withheldCount,g.rejectedCount],[0,1,0],row.id);
   a.equal(g.withheld[0].code,'SOURCE_LEXICAL_OVERLAP_REVIEW_REQUIRED',row.id);
   a.deepEqual(g.withheld[0].overlap,{spanBigrams:row.v1.overlap.spanBigrams,shared:row.v1.overlap.shared,ratio:row.v1.overlap.ratio},row.id);
  }else{
   a.deepEqual([g.acceptedCount,g.withheldCount,g.rejectedCount],[1,0,0],row.id);
  }
  a.equal(d.outcome,row.v2.outcome,row.id);
  a.equal(d.applies,row.v2.applies,row.id);
  a.deepEqual(d.overlap,row.v2.overlap,row.id);
  if(d.outcome==='WITHHELD')a.equal(d.code,V.V2_CODE,row.id);
  a.equal(row.v2.applies,V.SOURCE_REQUIRED_KINDS.has(row.kind),row.id);
 }
});

test('the kind bypass closes only when the same cited quote is used',()=>{
 const byId=Object.fromEntries(agg.probeRows.map(p=>[p.id,p]));
 for(const id of ['P12_RAIN_RELABELED_CITED','P13_RAIN_MISSING_CONDITION_CITED']){
  a.equal(byId[id].v1.outcome,'ACCEPTED',id);a.equal(gateFor(byId[id]).acceptedCount,1,id);
  a.equal(V.v2Decision(byId[id],tasks[byId[id].sourceWork]).outcome,'WITHHELD',id);
 }
 a.equal(V.v2Decision(byId.P9_RAIN_RELABELED,tasks[byId.P9_RAIN_RELABELED.sourceWork]).outcome,'ACCEPTED');
 a.equal(V.v2Decision(byId.P15_RAIN_UNSUPPORTED_OTHER_QUOTE,tasks.DEV_SCENE_01).outcome,'ACCEPTED');
});

test('candidate v2 is not applied to non-source kinds or confirmed hypotheses',()=>{
 const base={id:'X',action:'DELETE',draftSpan:'비가 내리는 오후',claim:'검증용 가설.',sourceRef:{type:'FACT',index:1,quote:'비가 오는 오후'}};
 for(const kind of ['REPETITION','META_LANGUAGE','ENDING_FIT','OTHER']){
  a.equal(V.v2Decision({...base,kind},tasks.DEV_SCENE_01).outcome,'NOT_APPLICABLE',kind);
 }
 a.equal(V.v2Decision({...base,kind:'UNSUPPORTED_ADDITION',authorConfirmed:true},tasks.DEV_SCENE_01).outcome,'NOT_APPLICABLE');
});

test('the committed v2 boundary table matches a fresh recount and keeps seven drops',()=>{
 a.deepEqual(agg.boundaryTableV2,freshBoundaryV2(20));
 a.equal(agg.firstWithholdableLengthV2,5);
 const coeff=agg.boundaryTableV2.filter(r=>r.possible).map(r=>r.effectiveCoefficient);
 a.equal(Math.min(...coeff),0.5);a.equal(Math.max(...coeff),0.6);
 let drops=0,rises=0;
 for(let i=5;i<agg.boundaryTableV2.length;i++){
  const p=agg.boundaryTableV2[i-1].effectiveCoefficient,c=agg.boundaryTableV2[i].effectiveCoefficient;
  if(c<p)drops++;if(c>p)rises++;
 }
 a.deepEqual([drops,rises],[7,8]);
 a.equal(agg.v2EffectiveCoefficientDrops.length,7);
 a.equal(agg.v2EffectiveCoefficientRises,8);
});

test('committed exhaustive v2 coverage matches a fresh recount in both quote conditions',()=>{
 for(const task of cohort.tasks){
  a.deepEqual(agg.exhaustiveCoverageV2[task.sourceWork],freshCoverage(task),task.sourceWork);
 }
 const water5=agg.exhaustiveCoverageV2.DEV_WATER_01.quotePacketReference.find(r=>r.length===5);
 a.deepEqual([water5.distinctSubstrings,water5.withheld],[265,261]);
});
