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
// EXPLORATORY (post-hoc, not the pre-registered rule): r931 detectLanguage returns 'mixed'
// when the minority script is under 20% of letters, so mostly-Korean reports with a few Latin
// identifiers fall out. 'hangul-majority' labels a text 'ko' when Hangul is >= 50% of letters.
function languageOf(text,rule='r931'){
 const masked=r931.maskNonProse(text);
 if(rule==='r931')return r931.detectLanguage(masked);
 if(rule!=='hangul-majority')throw Error('LANG_RULE');
 const h=hangulCount(masked),l=(masked.match(/[A-Za-z]/g)||[]).length;
 return h+l===0?'unknown':h/(h+l)>=0.5?'ko':'en';
}
// EXPLORATORY: replace markdown inline code spans with a Hangul noun so file names such as
// `a.json` do not split sentences. The r931/r933 measures themselves stay unchanged.
function maskInlineCode(text){return String(text).replace(/`[^`\n]+`/g,'코드');}
function eligibility(text,opts={}){
 if(typeof text!=='string'||!text.trim())return {eligible:false,reason:'EMPTY',proseParagraphs:0,language:'unknown'};
 const n=proseParagraphs(text).length,language=languageOf(text,opts.langRule||'r931');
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
// Partial Fisher-Yates over a stable key order; same seed and keys -> same sample.
function auditSample(keys,k=THRESHOLDS.auditSampleSize,seed=THRESHOLDS.auditSeed){
 const arr=[...keys].sort(),rnd=mulberry32(seed),m=Math.min(k,arr.length);
 for(let i=0;i<m;i++){const j=i+Math.floor(rnd()*(arr.length-i));[arr[i],arr[j]]=[arr[j],arr[i]];}
 return arr.slice(0,m);
}

function evaluate(rows,auditLabels=null){
 if(!Array.isArray(rows))throw Error('ROWS_REQUIRED');
 const n=rows.length;
 const warned=rows.filter(r=>r.connective.warnedR931),shortWarned=rows.filter(r=>r.connective.warnedShortRule);
 const warnedShare=n?round(warned.length/n):null;
 const rLen=pearson(rows.map(r=>r.connective.warningCount),rows.map(r=>r.sentenceCount));
 const addedByR931=warned.filter(r=>!r.connective.warnedShortRule).map(r=>r.id);
 const F1=n>0&&warned.length===0,F2=warnedShare!==null&&warnedShare>=THRESHOLDS.saturatedWarnedShare;
 const F3=rLen!==null&&Math.abs(rLen)>THRESHOLDS.lengthProxyAbsR;
 const F4=shortWarned.length>0&&warned.length>0&&addedByR931.length===0;
 const fragTotal=rows.reduce((s,r)=>s+r.fragment.count,0);
 const medShare=median(rows.map(r=>r.fragment.share)),medJac=median(rows.map(r=>r.fragment.jaccardWithLengthTop20));
 const G1=n>0&&fragTotal===0,G2=medShare!==null&&medShare>=THRESHOLDS.fragmentSaturatedMedianShare;
 const G3=medJac!==null&&medJac>=THRESHOLDS.fragmentDuplicateMedianJaccard;
 let V1=null;
 if(auditLabels){
  const vals=Object.values(auditLabels);
  if(!vals.every(v=>v==='FRAGMENT'||v==='ARTIFACT'))throw Error('AUDIT_LABEL_VALUES');
  const ok=vals.filter(v=>v==='FRAGMENT').length;
  V1={labeled:vals.length,fragment:ok,artifact:vals.length-ok,precision:vals.length?round(ok/vals.length):null,
   invalid:vals.length?ok/vals.length<THRESHOLDS.auditMinPrecision:null,rater:'AUTHOR_SINGLE_UNBLINDED'};
 }
 const connectiveVerdict=n===0?'NO_ELIGIBLE_DOCS':F1?'REJECTED_SILENT':F2?'REJECTED_SATURATED':F3?'REJECTED_LENGTH_PROXY':F4?'REJECTED_SHORT_RULE_DUPLICATE':'NOT_REJECTED';
 const fragmentVerdict=n===0?'NO_ELIGIBLE_DOCS':V1&&V1.invalid?'INVALID':G1?'REJECTED_SILENT':G2?'REJECTED_SATURATED':G3?'REJECTED_DUPLICATE':V1?'NOT_REJECTED':'PENDING_AUDIT';
 return {schema:SCHEMA,newModelCalls:0,rawTextIncluded:false,thresholds:{...THRESHOLDS},docCount:n,
  totalSentences:rows.reduce((s,r)=>s+r.sentenceCount,0),
  connective:{warnedDocCount:warned.length,warnedShare,shortRuleWarnedDocCount:shortWarned.length,
   addedByR931Count:addedByR931.length,pearsonWarningsVsSentences:rLen,
   meanWarningsPer100Sentences:n?round(rows.reduce((s,r)=>s+r.connective.warningsPer100Sentences,0)/n,3):null,
   F1_silent:F1,F2_saturated:F2,F3_lengthProxy:F3,F4_shortRuleDuplicate:F4,verdict:connectiveVerdict},
  fragment:{totalFragments:fragTotal,docsWithFragment:rows.filter(r=>r.fragment.count>0).length,
   medianShare:medShare,medianJaccardWithLengthTop20:medJac,
   inQuoteTotal:rows.reduce((s,r)=>s+r.fragment.inQuote,0),inversionTotal:rows.reduce((s,r)=>s+r.fragment.inversionCount,0),
   G1_silent:G1,G2_saturated:G2,G3_duplicate:G3,V1_audit:V1,verdict:fragmentVerdict},
  docs:rows.map(r=>({...r,fragment:{...r.fragment,indices:undefined}}))};
}

function listMarkdown(root,rel='experiments'){
 const out=[];const dir=path.join(root,rel);
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const p=path.join(rel,e.name);
  if(e.isDirectory())out.push(...listMarkdown(root,p));
  else if(e.isFile()&&e.name.endsWith('.md')&&e.name!==SELF_REPORT)out.push(p);
 }
 return out.sort();
}
function runCorpus(root,files,opts={}){
 const rows=[],skipped={NOT_KO:0,TOO_FEW_PARAGRAPHS:0,EMPTY:0},fragmentKeys=[],texts={};
 for(const f of files){
  const rawText=fs.readFileSync(path.join(root,f),'utf8');
  const text=opts.maskInlineCode?maskInlineCode(rawText):rawText;
  const el=eligibility(text,opts);
  if(!el.eligible){skipped[el.reason]++;continue;}
  const row=measureDoc(f,text);rows.push(row);texts[f]=text;
  row.fragment.indices.forEach(i=>fragmentKeys.push(`${f}#${String(i).padStart(5,'0')}`));
 }
 return {rows,skipped,fragmentKeys,texts};
}

function main(){
 const args=process.argv.slice(2),get=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null;};
 const root=get('--root'),outPath=get('--out'),auditOut=get('--audit-out'),labelsPath=get('--audit-labels'),listPath=get('--files');
 const opts={langRule:get('--lang-rule')||'r931',maskInlineCode:args.includes('--mask-inline-code')};
 if(!root){process.stderr.write('usage: node r935_connective_gap_longform_v01.cjs --root REPO [--files LIST] [--lang-rule r931|hangul-majority] [--mask-inline-code] [--out FILE] [--audit-out FILE] [--audit-labels FILE]\n');process.exitCode=2;return;}
 const files=listPath?fs.readFileSync(listPath,'utf8').split('\n').map(s=>s.trim()).filter(Boolean):listMarkdown(root);
 const {rows,skipped,fragmentKeys,texts}=runCorpus(root,files,opts);
 const sample=auditSample(fragmentKeys);
 if(auditOut){ // local review file only; holds sentence text, never committed
  const lines=sample.map(k=>{const [f,i]=k.split('#');return `${k}\t${r933Sentences(texts[f])[Number(i)]}`;});
  fs.writeFileSync(auditOut,lines.join('\n')+'\n');
 }
 const labels=labelsPath?JSON.parse(fs.readFileSync(labelsPath,'utf8')):null;
 if(labels&&!sample.every(k=>k in labels))throw Error('AUDIT_LABELS_DO_NOT_MATCH_SAMPLE');
 const result=evaluate(rows,labels?Object.fromEntries(sample.map(k=>[k,labels[k]])):null);
 result.options={...opts,exploratory:opts.langRule!=='r931'||opts.maskInlineCode};result.candidateFiles=files.length;result.skipped=skipped;result.auditSampleKeys=sample;
 const payload=JSON.stringify(result,null,1)+'\n';
 if(outPath)fs.writeFileSync(outPath,payload);else process.stdout.write(payload);
}

module.exports={SCHEMA,THRESHOLDS,proseParagraphs,languageOf,maskInlineCode,eligibility,shortRuleWarns,jaccard,measureDoc,pearson,median,
 mulberry32,auditSample,evaluate,listMarkdown,runCorpus};

if(require.main===module)main();
