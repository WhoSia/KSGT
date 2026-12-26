'use strict';
/* R9.25 cross-check: the committed Python boundary aggregate must agree with the
 * actual R9.24 gate on every pre-declared probe and with a fresh exhaustive
 * substring recount. No provider call and no prose quality judgement.
 */
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const H=require('./r924_issue_hypothesis_v01.cjs');
const cohortBytes=fs.readFileSync(path.join(__dirname,'fixtures','global_document_dev_v01.json'));
const cohort=JSON.parse(cohortBytes.toString('utf8'));
const agg=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','r925_overlap_boundary_aggregate_v01.json'),'utf8'));
const tasks=Object.fromEntries(cohort.tasks.map(t=>[t.sourceWork,t]));
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');
const probeDraft=span=>`검증용 초안. ${span} 끝.`;

function gateFor(p){
 const task=tasks[p.sourceWork];
 const proposal={schema:H.PROPOSAL_SCHEMA,sourceWork:task.sourceWork,
  hypotheses:[{id:p.id,kind:p.kind,action:p.action,draftSpan:p.draftSpan,claim:p.claim,sourceRef:p.sourceRef}]};
 return H.gate(proposal,task,probeDraft(p.draftSpan));
}
function freshCoverage(task){
 const norm=H.normalize(H.sourcePacketText(task)),out=[];
 for(const length of [1,2,3,4,5]){
  const subs=new Set();for(let i=0;i+length<=norm.length;i++)subs.add(norm.slice(i,i+length));
  let withheld=0;
  for(const s of subs){const o=H.lexicalOverlap(s,H.sourcePacketText(task));if(o.shared>=H.OVERLAP.minSharedBigrams&&o.ratio>=H.OVERLAP.ratio)withheld++;}
  out.push({length,distinctSubstrings:subs.size,withheld});
 }
 return out;
}

test('the committed aggregate belongs to the committed cohort and declares zero live work',()=>{
 a.equal(agg.schema,'ksgt.r925.overlap-boundary-audit.v1');
 a.equal(agg.cohortSha256,sha256(cohortBytes));
 a.deepEqual([agg.rule.minSharedBigrams,agg.rule.ratioThreshold],[H.OVERLAP.minSharedBigrams,H.OVERLAP.ratio]);
 a.deepEqual([agg.newModelCalls,agg.independentReaderRatings,agg.rawPrivateProseIncluded],[0,0,false]);
 a.equal(agg.probes.length,11);a.equal(new Set(agg.probes.map(p=>p.id)).size,11);
});

test('every Python probe prediction matches the actual R9.24 gate outcome and overlap',()=>{
 for(const p of agg.probes){
  const g=gateFor(p),task=tasks[p.sourceWork],live=H.lexicalOverlap(p.draftSpan,H.sourcePacketText(task));
  a.deepEqual({spanBigrams:live.spanBigrams,shared:live.shared,ratio:live.ratio},{spanBigrams:p.overlap.spanBigrams,shared:p.overlap.shared,ratio:p.overlap.ratio},p.id);
  if(p.predictedOutcome==='WITHHELD'){
   a.deepEqual([g.acceptedCount,g.withheldCount,g.rejectedCount],[0,1,0],p.id);
   a.equal(g.withheld[0].code,'SOURCE_LEXICAL_OVERLAP_REVIEW_REQUIRED',p.id);
   a.deepEqual(g.withheld[0].overlap,{spanBigrams:p.overlap.spanBigrams,shared:p.overlap.shared,ratio:p.overlap.ratio},p.id);
  }else{
   a.deepEqual([g.acceptedCount,g.withheldCount,g.rejectedCount],[1,0,0],p.id);
  }
  a.equal(p.overlapCheckApplies,p.kind==='UNSUPPORTED_ADDITION',p.id);
 }
});

test('the rain claim is withheld as UNSUPPORTED_ADDITION and accepted unchanged as WRONG_QUALIFIER',()=>{
 const byId=Object.fromEntries(agg.probes.map(p=>[p.id,p]));
 const rain=byId.P1_RAIN_UNSUPPORTED,relabel=byId.P9_RAIN_RELABELED;
 a.deepEqual([rain.draftSpan,rain.overlap.shared,rain.overlap.spanBigrams,rain.overlap.ratio,rain.predictedOutcome],['비가 내리는 오후',4,6,0.667,'WITHHELD']);
 a.deepEqual([relabel.draftSpan,relabel.overlap.ratio,relabel.predictedOutcome],['비가 내리는 오후',0.667,'ACCEPTED']);
 a.equal(gateFor(rain).withheldCount,1);a.equal(gateFor(relabel).acceptedCount,1);
});

test('two-character source spans escape the shared>=2 floor while three-character spans are withheld',()=>{
 const byId=Object.fromEntries(agg.probes.map(p=>[p.id,p]));
 a.deepEqual([byId.P4_TWO_CHAR_VERBATIM.overlap.shared,byId.P4_TWO_CHAR_VERBATIM.overlap.ratio,byId.P4_TWO_CHAR_VERBATIM.predictedOutcome],[1,1,'ACCEPTED']);
 a.deepEqual([byId.P5_THREE_CHAR_VERBATIM.overlap.shared,byId.P5_THREE_CHAR_VERBATIM.overlap.ratio,byId.P5_THREE_CHAR_VERBATIM.predictedOutcome],[2,1,'WITHHELD']);
 a.equal(gateFor(byId.P4_TWO_CHAR_VERBATIM).acceptedCount,1);a.equal(gateFor(byId.P5_THREE_CHAR_VERBATIM).withheldCount,1);
});

test('the 6-to-7-character boundary witnesses share two bigrams but flip withheld to accepted',()=>{
 const byId=Object.fromEntries(agg.probes.map(p=>[p.id,p]));
 const six=byId.P10_BOUNDARY_FLIP_6,seven=byId.P11_BOUNDARY_FLIP_7;
 a.deepEqual([six.overlap.length,seven.overlap.length],[6,7]);
 a.deepEqual([six.overlap.shared,seven.overlap.shared],[2,2]);
 a.deepEqual([six.overlap.ratio,seven.overlap.ratio],[0.4,0.333]);
 a.deepEqual([six.predictedOutcome,seven.predictedOutcome],['WITHHELD','ACCEPTED']);
 a.equal(gateFor(six).withheldCount,1);a.equal(gateFor(seven).acceptedCount,1);
});

test('boundary table is a non-monotonic staircase over span length with first withholdable length 3',()=>{
 const t=agg.boundaryTable;
 a.equal(t.length,20);a.equal(agg.firstWithholdableLength,3);
 for(const r of t){
  if(r.length<=2){a.deepEqual([r.minShared,r.possible],[null,false],`L${r.length}`);continue;}
  let need=null;for(let s=0;s<=r.bigrams;s++){if(s>=2&&Number((s/r.bigrams).toFixed(3))>=0.40){need=s;break;}}
  a.equal(r.minShared,need,`L${r.length}`);
  a.equal(r.effectiveRatio,Number((need/r.bigrams).toFixed(3)),`L${r.length}`);
  a.ok(r.effectiveRatio>=0.40,`L${r.length}`);
 }
 a.ok(agg.effectiveRatioDrops.some(d=>d.fromLength===5&&d.toLength===6&&d.ratioBefore===0.5&&d.ratioAfter===0.4));
 a.ok(t.find(r=>r.length===6).effectiveRatio<t.find(r=>r.length===7).effectiveRatio);
});

test('committed exhaustive substring coverage matches a fresh recount with the actual gate rule',()=>{
 for(const task of cohort.tasks){
  const committed=agg.exhaustiveSubstringCoverage[task.sourceWork],fresh=freshCoverage(task);
  a.deepEqual(committed,fresh,task.sourceWork);
  for(const row of fresh){
   if(row.length<=2)a.equal(row.withheld,0);
   else a.equal(row.withheld,row.distinctSubstrings);
  }
 }
});
