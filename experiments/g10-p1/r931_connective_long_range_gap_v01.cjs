'use strict';
/* R9.31 Connective Long-Range Gap v0.1 — offline connective repeat distance for Korean prose.
 * Triage ticket L-03 / T-06. No model call, no network, no quality verdict.
 * The 18 connective patterns are the ones shared with slop_gate v1.1.0 (rules_kr_en.json).
 * slop_gate flat_connective_gap only looks at short gaps (count>=3, sentence gap<=1, or 3
 * paragraph openings); this module measures the long-range side: minimum sentence gap,
 * minimum paragraph gap, paragraph-initial count and transition diversity per connective.
 * Thresholds are fixed before scoring (see THRESHOLDS).
 */
const fs=require('node:fs'),crypto=require('node:crypto');
const SCHEMA='ksgt.g10.p1.connective-long-range-gap.v1';
const EVAL_SCHEMA='ksgt.r931.connective-long-range-gap-eval.v1';
const CONNECTIVES=Object.freeze([
 ['그러나',/^(?:그러나|하지만)/],['그런데',/^그런데/],['따라서',/^(?:따라서|그러므로)/],['또한',/^또한/],
 ['그리고',/^그리고/],['반면',/^반면(?:에|해서|하여)?/],['한편',/^한편/],['즉',/^즉(?=[\s,])/],
 ['특히',/^특히/],['결국',/^결국/],['나아가',/^(?:나아가|더욱이|게다가|아울러)/],['예컨대',/^예컨대/],
 ['이처럼',/^(?:이처럼|이와\s*같이)/],['그래서',/^그래서/],['먼저',/^(?:먼저|우선)/],
 ['다음으로',/^(?:다음으로|이어서)/],['무엇보다',/^무엇보다/],['마지막으로',/^마지막으로/],
]);
const THRESHOLDS=Object.freeze({
 longRangeMinCount:2,adjacentParagraphGap:1,openingRepeatMin:2,
 transitionDiversityWarn:0.50,transitionMinOpenings:3,overlapGapTolerance:1,
});
const SENTENCE_RE=/[^.!?。！？]+(?:[.!?。！？]+[”"’')\]]*|$)/g;
const sha256=text=>crypto.createHash('sha256').update(String(text)).digest('hex');
const round=(x,d=4)=>Number(x.toFixed(d));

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

function analyzeConnectiveGaps(text){
 if(typeof text!=='string'||!text.trim())throw Error('TEXT_REQUIRED');
 const paragraphs=splitParagraphs(maskNonProse(text.replace(/\r\n?/g,'\n'))).map(splitSentences).filter(xs=>xs.length);
 const items=[];
 let ordinal=0;
 paragraphs.forEach((xs,pi)=>xs.forEach((s,si)=>{items.push({ordinal,paragraph:pi,paragraphSentence:si,text:s});ordinal++;}));
 const perConnective={};
 CONNECTIVES.forEach(([key,pattern])=>{
  const occ=items.filter(it=>pattern.test(it.text)).map(it=>({sentence:it.ordinal,paragraph:it.paragraph,paragraphSentence:it.paragraphSentence}));
  const sentenceGaps=occ.slice(1).map((o,i)=>o.sentence-occ[i].sentence-1);
  const paragraphGaps=occ.slice(1).map((o,i)=>o.paragraph-occ[i].paragraph);
  perConnective[key]={count:occ.length,
   minSentenceGap:sentenceGaps.length?Math.min(...sentenceGaps):null,
   minParagraphGap:paragraphGaps.length?Math.min(...paragraphGaps):null,
   paragraphInitialCount:occ.filter(o=>o.paragraphSentence===0).length,occurrences:occ};
 });
 const openings=paragraphs.map((xs,pi)=>({pi,text:xs[0]})).filter(o=>CONNECTIVES.some(([,p])=>p.test(o.text)));
 const openingKeys=openings.map(o=>(CONNECTIVES.find(([,p])=>p.test(o.text))||[''])[0]);
 const distinctOpeningConnectives=new Set(openingKeys).size;
 const transitionDiversity=openings.length?round(distinctOpeningConnectives/openings.length):null;
 const warnings=[];const repeatedGaps=[];
 Object.entries(perConnective).forEach(([key,c])=>{
  if(c.count>=THRESHOLDS.longRangeMinCount&&c.minParagraphGap!==null&&c.minParagraphGap<=THRESHOLDS.adjacentParagraphGap){
   warnings.push({rule:'flat_connective_long_gap',key,count:c.count,minSentenceGap:c.minSentenceGap,minParagraphGap:c.minParagraphGap});
  }
  if(c.paragraphInitialCount>=THRESHOLDS.openingRepeatMin){
   warnings.push({rule:'flat_paragraph_opening_repeat',key,paragraphInitialCount:c.paragraphInitialCount});
  }
  if(c.count>=THRESHOLDS.longRangeMinCount&&c.minSentenceGap!==null)repeatedGaps.push(c.minSentenceGap);
 });
 if(tupleAtLeast(openings.length,THRESHOLDS.transitionMinOpenings)&&transitionDiversity!==null&&transitionDiversity<THRESHOLDS.transitionDiversityWarn){
  warnings.push({rule:'flat_transition_diversity_low',ratio:transitionDiversity,openings:openings.length});
 }
 const distinctConnectives=Object.values(perConnective).filter(c=>c.count>0).length;
 const used=Object.fromEntries(Object.entries(perConnective).filter(([,c])=>c.count>0));
 return {schema:SCHEMA,language:detectLanguage(maskNonProse(text)),sentenceCount:items.length,paragraphCount:paragraphs.length,
  thresholds:{...THRESHOLDS},perConnective,usedConnectives:used,distinctConnectives,
  repeatedMinSentenceGap:repeatedGaps.length?Math.min(...repeatedGaps):null,
  transitionDiversity:{openingParagraphsWithConnective:openings.length,distinctOpeningConnectives,
   ratio:transitionDiversity,openingKeys},
  warnings,warningCount:warnings.length,textSha256:sha256(text)};
}
function tupleAtLeast(a,b){return a>=b;}
function detectLanguage(text){
 const h=(text.match(/[가-힣]/g)||[]).length,l=(text.match(/[A-Za-z]/g)||[]).length;
 if(!h&&!l)return 'unknown';if(!h)return 'en';if(!l)return 'ko';
 return Math.min(h,l)/(h+l)>=0.20?(h>l?'ko':'en'):'mixed';
}

function evaluateDocs(docs){
 if(!Array.isArray(docs))throw Error('DOCS_REQUIRED');
 const rows=docs.map(d=>{
  const r=analyzeConnectiveGaps(d.text);
  return {id:d.id,r928Status:d.r928Status||null,sentenceCount:r.sentenceCount,distinctConnectives:r.distinctConnectives,
   usedConnectives:Object.fromEntries(Object.entries(r.usedConnectives).map(([k,c])=>[k,{count:c.count,minSentenceGap:c.minSentenceGap,
    minParagraphGap:c.minParagraphGap,paragraphInitialCount:c.paragraphInitialCount}])),
   repeatedMinSentenceGap:r.repeatedMinSentenceGap,transitionDiversity:r.transitionDiversity,warnings:r.warnings,
   warningCount:r.warningCount,textSha256:r.textSha256};
 });
 const warned=rows.filter(r=>r.warningCount>0);
 const withRepeat=rows.filter(r=>r.repeatedMinSentenceGap!==null);
 const fw=rows.filter(r=>r.r928Status==='FAIL'||r.r928Status==='WARN');
 const pass=rows.filter(r=>r.r928Status==='PASS');
 const meanGap=arr=>{const g=arr.filter(r=>r.repeatedMinSentenceGap!==null).map(r=>r.repeatedMinSentenceGap);
  return g.length?round(g.reduce((a,b)=>a+b,0)/g.length,3):null;};
 const fwGap=meanGap(fw),passGap=meanGap(pass);
 const warningsTotal=rows.reduce((n,r)=>n+r.warningCount,0);
 const overlapByNoWarnings=warningsTotal===0;
 const overlapByGap=pass.length>0&&fw.length>0&&fwGap!==null&&passGap!==null&&Math.abs(fwGap-passGap)<=THRESHOLDS.overlapGapTolerance;
 const falsified=overlapByNoWarnings||overlapByGap;
 const falsifiedBy=overlapByNoWarnings?'ZERO_WARNINGS':overlapByGap?'FAIL_WARN_PASS_GAP_OVERLAP':null;
 return {schema:EVAL_SCHEMA,newModelCalls:0,rawTextIncluded:false,thresholds:{...THRESHOLDS},connectiveCount:CONNECTIVES.length,
  docs:rows,docCount:rows.length,warnedDocCount:warned.length,warnedDocIds:warned.map(r=>r.id),warningsTotal,
  repeatedDocCount:withRepeat.length,fwGroupSize:fw.length,passGroupSize:pass.length,
  fwMeanRepeatedSentenceGap:fwGap,passMeanRepeatedSentenceGap:passGap,
  overlapByNoWarnings,overlapByGap,falsified,falsifiedBy,
  falsificationNote:pass.length===0?'NO_R928_PASS_DOC_IN_SAMPLE':null,
  verdict:falsified?'REJECTED':'NOT_REJECTED'};
}

function main(){
 const args=process.argv.slice(2),get=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null;};
 const inPath=get('--text'),docsPath=get('--docs'),outPath=get('--out');
 if(!inPath&&!docsPath){process.stderr.write('usage: node r931_connective_long_range_gap_v01.cjs --text FILE | --docs FILE [--out FILE]\n');process.exitCode=2;return;}
 let payload;
 if(docsPath){
  const docs=JSON.parse(fs.readFileSync(docsPath,'utf8')).docs;
  payload=JSON.stringify(evaluateDocs(docs),null,2)+'\n';
 }else{
  payload=JSON.stringify(analyzeConnectiveGaps(fs.readFileSync(inPath,'utf8')),null,2)+'\n';
 }
 if(outPath)fs.writeFileSync(outPath,payload);else process.stdout.write(payload);
}

module.exports={SCHEMA,EVAL_SCHEMA,CONNECTIVES,THRESHOLDS,sha256,splitSentences,splitParagraphs,maskNonProse,
 analyzeConnectiveGaps,evaluateDocs,detectLanguage};

if(require.main===module)main();
