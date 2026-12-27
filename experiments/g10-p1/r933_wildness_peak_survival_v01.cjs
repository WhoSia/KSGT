'use strict';
/* R9.33 WILDNESS Peak Survival v0.1 — offline peak density and survival for Korean prose.
 * Triage ticket L-05 / T-04. No model call, no network, no quality verdict.
 * Peak families: paragraph top-20% length, document-once content word (hapax), and
 * inversion/fragment sentences (no finite predicate ending). Density is per 1000 tokens (어절).
 * survival_rate reuses the R9.29 matching rule (content-word containment >= 0.60).
 * Thresholds are fixed before scoring (see THRESHOLDS).
 */
const fs=require('node:fs'),crypto=require('node:crypto');
const SCHEMA='ksgt.g10.p1.wildness-peak-survival.v1';
const EVAL_SCHEMA='ksgt.r933.wildness-peak-survival-eval.v1';
const FAMILIES=Object.freeze(['length_top20','hapax_content','inversion_fragment']);
const THRESHOLDS=Object.freeze({
 lengthTopFraction:0.20,matchMinContainment:0.60,
 falsifyAllAtLeast:0.85,kappaMin:0.60,
});
const STOPWORDS=new Set(['그리고','그러나','하지만','따라서','그러므로','또한','그런데','반면','한편','특히','결국','이것','그것','저것','여기','거기','우리','우리들','자신','자신들','모두','각각','대부분','위한','대한','통해','따라','경우','때문','것들','등등','있다','없다','한다','된다','이다','아니다','같다','보다','위해','대해','관해','및','또는','등','이','그','저','것','수','때','곳','점','바','데','줄','듯','채','뿐','만큼','동안','사이','앞','뒤','위','아래','안','밖','어디','누구','무엇','어떤','무슨','어느','있고','하고','하는','되는','이는','그런','이러한','있습니다','없습니다','합니다','됩니다','입니다','이었다','있었다','했다','이지만','그래서','이런','저런','그렇다','그때','어느새','아직','이제','다시','한번','서로','모든','어떻게','왜냐하면','같은','있는','없는','되는지','이후','이전','때문에','그래야','오히려','다만','비록','만약','그러면','그렇지만','그럼','그러니까','the','and','that','with','this','from','have','were','which','their','there','would','could','about','into','than','then','when','what','also','only','more','been','being','such','each','other','some','very','much','many','most','these','those','they','them','your','our','its','has','was','are','for','but','not','you','all','can','will','one','two','three','four','five']);
const PARTICLE_RE=/(?:에서도|에서|에게|으로|에는|에도|까지|부터|보다|처럼|하고|이나|라도|은|는|이|가|을|를|에|로|와|과|도|만|의)$/;
const TOKEN_RE=/[A-Za-z0-9가-힣]+(?:['’\-][A-Za-z0-9가-힣]+)*/g;
const SENTENCE_RE=/[^.!?。！？]+(?:[.!?。！？]+[”"’')\]]*|$)/g;
const FINITE_END_RE=/(?:다|요|까|죠|네|지|냐|니|라|야|어라|아라|자|습니다|입니다|하시|합시다|읍시다|세요|시오|하자)\s*[.!?。！？"”’')\]]*$/;
const sha256=text=>crypto.createHash('sha256').update(String(text)).digest('hex');
const round=(x,d=4)=>Number(x.toFixed(d));

function tokensOf(text){return String(text).match(TOKEN_RE)||[];}
function splitSentences(text){
 const protectedText=String(text).replace(/(\d)\.(?=[\dA-Za-z])/g,'$1\u0000');
 return (protectedText.match(SENTENCE_RE)||[]).map(x=>x.replace(/\u0000/g,'.').trim()).filter(Boolean);
}
function splitParagraphs(text){return String(text).replace(/\r\n?/g,'\n').trim().split(/\n\s*\n+/).map(x=>x.trim()).filter(Boolean);}
function isNonProseLine(line){
 const s=line.trim();
 if(!s)return false;
 return /^#{1,6}\s/.test(s)||/^\|.*\|$/.test(s)||/^\|\s*:?-{2,}/.test(s)||/^>/.test(s)||/^\$\$/.test(s)||
  /^(?:---|\*\*\*|___)\s*$/.test(s)||/^\s*[-*+]\s+/.test(line)||/^\s*\d+[.)]\s+/.test(line);
}
function maskNonProse(text){
 const stripped=String(text).replace(/\r\n?/g,'\n').replace(/<[^>]+>/g,' ').replace(/```[\s\S]*?```/g,m=>m.replace(/[^\n]/g,' '));
 return stripped.split('\n').map(line=>isNonProseLine(line)?'':line).join('\n');
}
function contentWord(token){
 const w=String(token).toLowerCase();
 if(/^[가-힣]+$/.test(w)){
  const stem=w.length>2?w.replace(PARTICLE_RE,''):w;
  const s=stem.length>=2?stem:w;
  return s.length>=2&&!STOPWORDS.has(s)?s:null;
 }
 if(/^[a-z]+$/.test(w))return w.length>=4&&!STOPWORDS.has(w)?w:null;
 return null;
}
function contentWords(sentence){return new Set(tokensOf(sentence).map(contentWord).filter(Boolean));}

function inversionFragment(sentence){
 const s=String(sentence).trim();
 const fragment=!FINITE_END_RE.test(s);
 const inversion=/(?:을|를|이|가|은|는|에|에서|로|으로|와|과|의|도|만)\s*[.!?。！？"”’')\]]*$/.test(s)&&fragment;
 return {fragment,inversion,peak:fragment||inversion,ellipsis:/…\s*[”"’')\]]*$/.test(s)};
}

function wildnessProfile(text){
 if(typeof text!=='string'||!text.trim())throw Error('TEXT_REQUIRED');
 const raw=text.replace(/\r\n?/g,'\n').trim(),masked=maskNonProse(raw);
 const paragraphs=splitParagraphs(masked).map(splitSentences).filter(xs=>xs.length);
 const totalTokens=tokensOf(masked).length;
 const sentences=[];
 paragraphs.forEach((xs,pi)=>{
  const lengths=xs.map(s=>tokensOf(s).length);
  const k=Math.max(1,Math.ceil(lengths.length*THRESHOLDS.lengthTopFraction));
  const cut=[...lengths].sort((a,b)=>b-a)[k-1];
  xs.forEach((s,si)=>{
   const index=sentences.length;
   sentences.push({index,paragraph:pi,paragraphSentence:si,tokens:lengths[si],families:[],
    isPeak:false,contentWords:[...contentWords(s)],lengthPeak:lengths[si]>=cut});
  });
 });
 const df=new Map();
 sentences.forEach(s=>{for(const w of new Set(s.contentWords))df.set(w,(df.get(w)||0)+1);});
 const allSentences=paragraphs.flat();
 sentences.forEach(s=>{
  if(s.lengthPeak)s.families.push('length_top20');
  if(s.contentWords.some(w=>df.get(w)===1))s.families.push('hapax_content');
  if(inversionFragment(allSentences[s.index]).peak)s.families.push('inversion_fragment');
  s.isPeak=s.families.length>0;
 });
 const familyCounts={},familyDensity={};
 FAMILIES.forEach(f=>{
  const n=sentences.filter(s=>s.families.includes(f)).length;
  familyCounts[f]=n;familyDensity[f]=totalTokens?round(n*1000/totalTokens,2):null;
 });
 const peaks=sentences.filter(s=>s.isPeak).map(s=>s.index);
 const hapaxFlagged=sentences.filter(s=>s.families.includes('hapax_content')).length;
 return {schema:SCHEMA,sentenceCount:sentences.length,paragraphCount:paragraphs.length,totalTokens,
  thresholds:{...THRESHOLDS},sentences,peaks,peakCount:peaks.length,familyCounts,familyDensity,
  densityPer1000:totalTokens?round(peaks.length*1000/totalTokens,2):null,
  hapaxSentenceShare:sentences.length?round(hapaxFlagged/sentences.length):0};
}

function containment(a,b){if(!a.size)return 0;let hit=0;for(const w of a)if(b.has(w))hit++;return hit/a.size;}

function survivalOf(draftLabels,afterText){
 const afterSets=splitParagraphs(maskNonProse(String(afterText).replace(/\r\n?/g,'\n'))).map(splitSentences).filter(xs=>xs.length).flat().map(contentWords);
 const draftPeaks=draftLabels.sentences.filter(s=>s.isPeak);
 const outcome=draftPeaks.map(s=>{
  const P=new Set(s.contentWords);
  const best=afterSets.reduce((m,q)=>Math.max(m,containment(P,q)),0);
  return {index:s.index,families:s.families,bestContainment:round(best,3),survived:best>=THRESHOLDS.matchMinContainment};
 });
 const perFamily={};
 FAMILIES.forEach(f=>{
  const rel=outcome.filter(o=>o.families.includes(f));
  perFamily[f]={total:rel.length,survived:rel.filter(o=>o.survived).length,
   rate:rel.length?round(rel.filter(o=>o.survived).length/rel.length):null};
 });
 const noHapax=draftPeaks.filter(s=>!s.families.includes('hapax_content'));
 const noHapaxRate=noHapax.length?round(noHapax.filter(s=>{const P=new Set(s.contentWords);
  return afterSets.reduce((m,q)=>Math.max(m,containment(P,q)),0)>=THRESHOLDS.matchMinContainment;}).length/noHapax.length):null;
 return {draftPeakCount:draftPeaks.length,survivedCount:outcome.filter(o=>o.survived).length,
  survivalRate:draftPeaks.length?round(outcome.filter(o=>o.survived).length/draftPeaks.length):null,
  perFamily,noHapaxSensitivity:{draftPeakCount:noHapax.length,rate:noHapaxRate}};
}
function pairSurvival(beforeText,afterText){
 if(typeof beforeText!=='string'||!beforeText.trim())throw Error('BEFORE_TEXT_REQUIRED');
 if(typeof afterText!=='string'||!afterText.trim())throw Error('AFTER_TEXT_REQUIRED');
 return survivalOf(wildnessProfile(beforeText),afterText);
}

function cohenKappa(ruleBits,manualBits){
 if(!Array.isArray(ruleBits)||!Array.isArray(manualBits)||ruleBits.length!==manualBits.length)throw Error('LABEL_ARRAYS_REQUIRED');
 const n=ruleBits.length;
 if(!n)throw Error('LABEL_ARRAYS_EMPTY');
 let n11=0,n10=0,n01=0,n00=0;
 ruleBits.forEach((r,i)=>{const m=manualBits[i];
  if(r&&m)n11++;else if(r&&!m)n10++;else if(!r&&m)n01++;else n00++;});
 const po=(n11+n00)/n;
 const pe=((n11+n10)/n)*((n11+n01)/n)+((n01+n00)/n)*((n10+n00)/n);
 if(Math.abs(1-pe)<1e-12)return {kappa:null,degenerate:true,agreement:round(po,4),n,n11,n10,n01,n00};
 return {kappa:round((po-pe)/(1-pe),4),degenerate:false,agreement:round(po,4),n,n11,n10,n01,n00};
}

function summarizePairs(pairs){
 const failPairs=pairs.filter(p=>p.r928Status==='FAIL'),warnPairs=pairs.filter(p=>p.r928Status==='WARN');
 const mean=arr=>arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;
 const failMean=failPairs.length?mean(failPairs.map(p=>p.survivalRate)):null;
 const warnMean=warnPairs.length?mean(warnPairs.map(p=>p.survivalRate)):null;
 const difference=(failMean!==null&&warnMean!==null)?round(failMean-warnMean,4):null;
 const allAtLeast=pairs.length>0&&pairs.every(p=>p.survivalRate!==null&&p.survivalRate>=THRESHOLDS.falsifyAllAtLeast);
 const zeroDifference=difference!==null&&Math.abs(difference)<1e-9;
 const falsified=allAtLeast||zeroDifference;
 return {failMean:failMean===null?null:round(failMean,4),warnMean:warnMean===null?null:round(warnMean,4),
  difference,allAtLeast,zeroDifference,falsified,
  falsifiedBy:allAtLeast?'ALL_PAIRS_AT_LEAST_0_85':zeroDifference?'FAIL_WARN_DIFFERENCE_ZERO':null};
}

function evaluateR923(complete,aggregate,manualLabels){
 if(!complete||complete.schema!=='ksgt.r923.real-groq-pipeline.v1'||!Array.isArray(complete.records))throw Error('R923_COMPLETE_REQUIRED');
 if(!aggregate||!Array.isArray(aggregate.documents))throw Error('R928_AGGREGATE_REQUIRED');
 const key=(w,s)=>`${w}::${s}`;
 const stageLabel=s=>s==='generic'?'generic_revision':s==='contextual'?'contextual_revision':s;
 const statusByKey=new Map(aggregate.documents.map(d=>[key(d.sourceWork,d.stage),d.flattening&&d.flattening.status]));
 const pairs=[],profiles={},densityRows=[];
 complete.records.forEach(rec=>{
  const draft=rec.draft&&rec.draft.text;
  if(typeof draft!=='string'||!draft.trim())return;
  const draftLabels=wildnessProfile(draft);
  profiles[key(rec.sourceWork,'draft')]=draftLabels;
  densityRows.push({sourceWork:rec.sourceWork,stage:'draft',totalTokens:draftLabels.totalTokens,peakCount:draftLabels.peakCount,
   densityPer1000:draftLabels.densityPer1000,familyDensity:draftLabels.familyDensity,hapaxSentenceShare:draftLabels.hapaxSentenceShare});
  ['generic','contextual'].forEach(stage=>{
   const after=rec[stage]&&rec[stage].text;
   if(typeof after!=='string'||!after.trim())return;
   const labels=wildnessProfile(after);
   profiles[key(rec.sourceWork,stage)]=labels;
   densityRows.push({sourceWork:rec.sourceWork,stage:stageLabel(stage),totalTokens:labels.totalTokens,peakCount:labels.peakCount,
    densityPer1000:labels.densityPer1000,familyDensity:labels.familyDensity,hapaxSentenceShare:labels.hapaxSentenceShare});
   const s=survivalOf(draftLabels,after);
   pairs.push({sourceWork:rec.sourceWork,stage:stageLabel(stage),r928Status:statusByKey.get(key(rec.sourceWork,stageLabel(stage)))||null,
    draftPeakCount:s.draftPeakCount,survivedCount:s.survivedCount,survivalRate:s.survivalRate,perFamily:s.perFamily,
    noHapaxSensitivity:s.noHapaxSensitivity,draftTextSha256:sha256(draft),afterTextSha256:sha256(after)});
  });
 });
 const summary=summarizePairs(pairs);
 let manual=null;
 if(manualLabels&&Array.isArray(manualLabels.docs)){
  const ruleBits=[],manualBits=[];const rows=[];
  manualLabels.docs.forEach(doc=>{
   const p=profiles[key(doc.sourceWork,doc.stage)];
   if(!p)return;
   const manualSet=new Set(doc.peakIndices||[]),ruleSet=new Set(p.peaks);
   let same=0;
   for(let i=0;i<p.sentenceCount;i++){const r=ruleSet.has(i)?1:0,m=manualSet.has(i)?1:0;ruleBits.push(r);manualBits.push(m);if(r===m)same++;}
   rows.push({key:key(doc.sourceWork,doc.stage),n:p.sentenceCount,agreement:round(same/p.sentenceCount,4),
    manualPeaks:manualSet.size,rulePeaks:ruleSet.size});
  });
  const k=cohenKappa(ruleBits,manualBits);
  manual={...k,threshold:THRESHOLDS.kappaMin,rows,valid:k.kappa===null?null:k.kappa>=THRESHOLDS.kappaMin};
 }
 const valid=manual?manual.valid:null;
 const verdict=valid===false?'INVALID_LABEL_KAPPA':summary.falsified?'REJECTED':'NOT_REJECTED';
 return {schema:EVAL_SCHEMA,sourceSchema:complete.schema,newModelCalls:0,rawTextIncluded:false,thresholds:{...THRESHOLDS},
  peakFamilies:[...FAMILIES],pairs,...summary,densityRows,manualKappa:manual,valid,verdict};
}

function main(){
 const args=process.argv.slice(2),get=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null;};
 const inPath=get('--r923'),aggPath=get('--aggregate'),manualPath=get('--manual'),outPath=get('--out');
 if(!inPath||!aggPath){process.stderr.write('usage: node r933_wildness_peak_survival_v01.cjs --r923 FILE --aggregate FILE [--manual FILE] [--out FILE]\n');process.exitCode=2;return;}
 const complete=JSON.parse(fs.readFileSync(inPath,'utf8'));
 const aggregate=JSON.parse(fs.readFileSync(aggPath,'utf8'));
 const manualLabels=manualPath?JSON.parse(fs.readFileSync(manualPath,'utf8')):undefined;
 const payload=JSON.stringify(evaluateR923(complete,aggregate,manualLabels),null,2)+'\n';
 if(outPath)fs.writeFileSync(outPath,payload);else process.stdout.write(payload);
}

module.exports={SCHEMA,EVAL_SCHEMA,FAMILIES,THRESHOLDS,sha256,tokensOf,splitSentences,splitParagraphs,maskNonProse,
 contentWord,contentWords,inversionFragment,wildnessProfile,containment,survivalOf,pairSurvival,cohenKappa,
 summarizePairs,evaluateR923};

if(require.main===module)main();
