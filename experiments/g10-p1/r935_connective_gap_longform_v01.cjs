'use strict';
/* R9.35 Connective Gap & Fragment Long-Form Re-measurement v0.1 (Dispatch DSP-075).
 * Re-runs r931 analyzeConnectiveGaps and the r933 inversion_fragment family, unchanged, on
 * documents with >= 5 prose paragraphs. No model call, no network, no quality verdict.
 * Thresholds and falsifiers are the ones pre-registered in
 * paper/R9_35_CONNECTIVE_GAP_LONGFORM_20261231.md (commit before any measurement).
 * Output is aggregate-only: paths, SHA-256 and numbers, never document prose.
 */
const fs=require('node:fs'),path=require('node:path');
const r931=require('./r931_connective_long_range_gap_v01.cjs');
const r933=require('./r933_wildness_peak_survival_v01.cjs');
const SCHEMA='ksgt.r935.connective-gap-longform-eval.v1';
const THRESHOLDS=Object.freeze({
 minProseParagraphs:5,minHangulPerParagraph:40,
 silentWarnedShare:0,saturatedWarnedShare:0.90,lengthProxyAbsR:0.90,
 fragmentSaturatedMedianShare:0.50,fragmentDuplicateMedianJaccard:0.90,
 auditSampleSize:30,auditSeed:935,auditMinPrecision:0.60,
});
const SELF_REPORT='R9_35_CONNECTIVE_GAP_LONGFORM_20261231.md';
const OPEN_QUOTE_RE=/^[“"「『‘']/;
const round=(x,d=4)=>Number(x.toFixed(d));
const hangulCount=s=>(String(s).match(/[가-힣]/g)||[]).length;

function proseParagraphs(text){
 const masked=r931.maskNonProse(String(text).replace(/\r\n?/g,'\n'));
 return r931.splitParagraphs(masked).filter(p=>r931.splitSentences(p).length>0&&hangulCount(p)>=THRESHOLDS.minHangulPerParagraph);
}
function eligibility(text){
 if(typeof text!=='string'||!text.trim())return {eligible:false,reason:'EMPTY',proseParagraphs:0,language:'unknown'};
 const n=proseParagraphs(text).length,language=r931.detectLanguage(r931.maskNonProse(text));
 if(language!=='ko')return {eligible:false,reason:'NOT_KO',proseParagraphs:n,language};
 if(n<THRESHOLDS.minProseParagraphs)return {eligible:false,reason:'TOO_FEW_PARAGRAPHS',proseParagraphs:n,language};
 return {eligible:true,reason:null,proseParagraphs:n,language};
}

// slop_gate flat_connective_gap as restated in the r931 header, recomputed on r931 counts.
function shortRuleWarns(perConnective){
 return Object.values(perConnective).some(c=>(c.count>=3&&c.minSentenceGap!==null&&c.minSentenceGap<=1)||c.paragraphInitialCount>=3);
}
function r933Sentences(text){
 const raw=String(text).replace(/\r\n?/g,'\n').trim();
 return r933.splitParagraphs(r933.maskNonProse(raw)).map(r933.splitSentences).filter(xs=>xs.length).flat();
}
function jaccard(a,b){
 if(!a.size&&!b.size)return null;
 let inter=0;for(const x of a)if(b.has(x))inter++;
 return inter/(a.size+b.size-inter);
}

function measureDoc(id,text){
 const g=r931.analyzeConnectiveGaps(text);
 const w=r933.wildnessProfile(text);
 const sents=r933Sentences(text);
 if(sents.length!==w.sentenceCount)throw Error('SENTENCE_ALIGNMENT');
 const frag=new Set(),len=new Set();
 let fragmentInQuote=0,inversionCount=0;
 w.sentences.forEach(s=>{
  if(s.families.includes('length_top20'))len.add(s.index);
  if(s.families.includes('inversion_fragment')){
   frag.add(s.index);
   if(OPEN_QUOTE_RE.test(sents[s.index]))fragmentInQuote++;
   if(r933.inversionFragment(sents[s.index]).inversion)inversionCount++;
  }
 });
 const jac=jaccard(frag,len);
 return {id,textSha256:g.textSha256,paragraphCount:g.paragraphCount,proseParagraphs:proseParagraphs(text).length,
  sentenceCount:g.sentenceCount,totalTokens:w.totalTokens,
  connective:{distinctConnectives:g.distinctConnectives,warningCount:g.warningCount,
   warnings:g.warnings.map(x=>({rule:x.rule,key:x.key||null})),
   warnedR931:g.warningCount>0,warnedShortRule:shortRuleWarns(g.perConnective),
   repeatedMinSentenceGap:g.repeatedMinSentenceGap,transitionDiversity:g.transitionDiversity.ratio,
   warningsPer100Sentences:g.sentenceCount?round(g.warningCount*100/g.sentenceCount,3):null},
  fragment:{count:frag.size,share:w.sentenceCount?round(frag.size/w.sentenceCount):null,
   inversionCount,inQuote:fragmentInQuote,outsideQuote:frag.size-fragmentInQuote,
   densityPer1000:w.familyDensity.inversion_fragment,
   jaccardWithLengthTop20:jac===null?null:round(jac),
   hapaxSentenceShare:w.hapaxSentenceShare,indices:[...frag]}};
}

function pearson(xs,ys){
 const n=xs.length;if(n<3)return null;
 const mx=xs.reduce((a,b)=>a+b,0)/n,my=ys.reduce((a,b)=>a+b,0)/n;
 let sxy=0,sxx=0,syy=0;
 for(let i=0;i<n;i++){const dx=xs[i]-mx,dy=ys[i]-my;sxy+=dx*dy;sxx+=dx*dx;syy+=dy*dy;}
 if(!sxx||!syy)return null;
 return round(sxy/Math.sqrt(sxx*syy));
}
function median(xs){
 const v=xs.filter(x=>x!==null&&Number.isFinite(x)).sort((a,b)=>a-b);
 if(!v.length)return null;const m=v.length>>1;
 return v.length%2?v[m]:round((v[m-1]+v[m])/2);
}
function mulberry32(seed){
 let a=seed>>>0;
 return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
