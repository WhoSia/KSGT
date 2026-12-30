'use strict';
/* R9.30 Revision Dependency Cone v0.1 — offline recheck span for Korean prose revisions.
 * Triage ticket L-02 / T-05. No model call, no network, no quality verdict.
 * A changed sentence opens a cone: its own paragraph, adjacent paragraphs, and sentences that
 * share a term with it. R9.34 splits that cone in two: the structural cone (own + adjacent
 * paragraph, kept for comparison) and the dependency cone (the changed sentence, sentences that
 * share a content word with it, a following sentence that opens with a connective, and later
 * sentences in the same or next paragraph whose demonstrative head or pronoun reaches back to
 * it). Paragraph adjacency alone no longer puts a sentence in the dependency cone.
 * cone_size counts sentences to recheck; recheck_not_rewrite_ratio is the
 * share of the cone that was not itself rewritten; broken_reference_count counts anaphora whose
 * antecedent is absent from the preceding context. Thresholds are fixed before scoring.
 */
const fs=require('node:fs'),crypto=require('node:crypto');
const SCHEMA='ksgt.g10.p1.revision-dependency-cone.v1';
const EVAL_SCHEMA='ksgt.r930.revision-dependency-cone-eval.v1';
const THRESHOLDS=Object.freeze({
 unchangedMinContainment:0.90,
 cleanFalsePositiveMax:1,
 syntheticRequiredHits:3,
});
const STOPWORDS=new Set(['그리고','그러나','하지만','따라서','그러므로','또한','그런데','반면','한편','특히','결국','이것','그것','저것','여기','거기','우리','우리들','자신','자신들','모두','각각','대부분','위한','대한','통해','따라','경우','때문','것들','등등','있다','없다','한다','된다','이다','아니다','같다','보다','위해','대해','관해','및','또는','등','이','그','저','것','수','때','곳','점','바','데','줄','듯','채','뿐','만큼','동안','사이','앞','뒤','위','아래','안','밖','어디','누구','무엇','어떤','무슨','어느','있고','하고','하는','되는','이는','그런','이러한','있습니다','없습니다','합니다','됩니다','입니다','이었다','있었다','했다','이지만','그래서','이런','저런','그렇다','그때','어느새','아직','이제','다시','한번','서로','모든','어떻게','왜냐하면','같은','있는','없는','되는지','이후','이전','때문에','그래야','오히려','다만','비록','만약','그러면','그렇지만','그럼','그러니까']);
const PARTICLE_RE=/(?:에서도|에서|에게|으로|에는|에도|까지|부터|보다|처럼|하고|이나|라도|은|는|이|가|을|를|에|로|와|과|도|만|의)$/;
const TOKEN_RE=/[A-Za-z0-9가-힣]+(?:['’\-][A-Za-z0-9가-힣]+)*/g;
const SENTENCE_RE=/[^.!?。！？]+(?:[.!?。！？]+[”"’')\]]*|$)/g;
const CONNECTIVES=new Set(['그러나','하지만','따라서','그러므로','그래서','그런데','반면','반면에','한편','또한','게다가','결국','즉','오히려','그럼에도','그렇지만','그러니까','그러면','다만','더구나','이에','이처럼','이렇게','그렇게','그리하여']);
const DEMONSTRATIVES=new Set(['이','그','저','이런','그런','이러한','그러한','해당','이와']);
const ADN_MODIFIERS=new Set(['같은','작은','모든','어떤','여러','새','다른','첫','한','두','세','네']);
const DEICTIC_HEADS=new Set(['순간','때','날','주','해','달','경우','점','것','일','번','쪽','곳','방향','부분','정도','다음','처음','마지막','가운데','사이','동안','이후','이전','당시','지금','오늘','내일','어제','이번','그날']);
const PRONOUNS=new Set(['그','그녀','그들','그는','그를','그가','그들의','그들이','그들은','그것','이것','저것','자신']);
const PREDICATE_END_RE=/(?:다|요|까|죠|네|지|냐|니|라|야|습니다|니다|지요|하시|한다|된다|이다|아니다|있다|없다|같다|않다)$/;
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
function stemOf(token){
 const w=String(token).toLowerCase();
 if(/^[가-힣]+$/.test(w)){
  const s=w.replace(PARTICLE_RE,'');
  return s.length>=1?s:w;
 }
 return w;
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
function containment(a,b){if(!a.size)return 0;let hit=0;for(const w of a)if(b.has(w))hit++;return hit/a.size;}

function parseDoc(text){
 if(typeof text!=='string'||!text.trim())throw Error('TEXT_REQUIRED');
 const masked=maskNonProse(text.replace(/\r\n?/g,'\n'));
 const paragraphs=splitParagraphs(masked).map(splitSentences).filter(xs=>xs.length);
 const flat=[];
 paragraphs.forEach((xs,pi)=>xs.forEach((s,si)=>flat.push({index:flat.length,paragraph:pi,paragraphSentence:si,text:s})));
 return {paragraphs,flat};
}

function refCandidates(doc){
 const df=new Map();
 doc.flat.forEach(s=>{for(const w of new Set([...contentWords(s.text)].map(x=>x)))df.set(w,(df.get(w)||0)+1);});
 const out=[];
 doc.flat.forEach(sent=>{
  const ts=tokensOf(sent.text);
  const prevTexts=[];
  for(let pj=Math.max(0,sent.paragraph-1);pj<=sent.paragraph;pj++){
   doc.paragraphs[pj].forEach((ws,sj)=>{if(pj<sent.paragraph||sj<sent.paragraphSentence)prevTexts.push(ws);});
  }
  const prevToks=prevTexts.flatMap(tokensOf);
  const winTokens=new Set(prevToks.flatMap(t=>[t,stemOf(t),t.toLowerCase()]));
  const hasEntity=prevToks.some(t=>lenOk(t)&&/(?:은|는|이|가)$/.test(t)&&!STOPWORDS.has(stemOf(t)))||prevToks.some(t=>stemOf(t)==='사람');
  ts.forEach((tk,i)=>{
   const lower=tk.toLowerCase();
   if(DEMONSTRATIVES.has(lower)){
    let j=i+1;
    while(j<ts.length&&(ADN_MODIFIERS.has(ts[j])||ts[j].length<=1))j++;
    if(j<ts.length&&ts[j].length>=2&&!STOPWORDS.has(stemOf(ts[j]))&&!PREDICATE_END_RE.test(ts[j])){
     const head=stemOf(ts[j]);
     if(DEICTIC_HEADS.has(ts[j])||DEICTIC_HEADS.has(head))return;
     if((df.get(head)||0)<2)return;
     const earlier=ts.slice(0,i).some(x=>stemOf(x)===head);
     const resolved=winTokens.has(ts[j])||winTokens.has(head)||earlier;
     if(!resolved)out.push({type:'DEM_N',paragraph:sent.paragraph,sentence:sent.index,marker:tk,head});
    }
    return;
   }
   if(PRONOUNS.has(lower)){
    if(!hasEntity)out.push({type:'PRONOUN',paragraph:sent.paragraph,sentence:sent.index,marker:tk,head:null});
   }
  });
 });
 return out;
}
function lenOk(t){return stemOf(t).length>=2;}

function brokenReferences(text){return refCandidates(parseDoc(text));}

function alignAfter(before,after){
 const beforeSets=before.flat.map(s=>contentWords(s.text));
 return after.flat.map(s=>{
  const P=contentWords(s.text);
  const best=beforeSets.reduce((m,q)=>Math.max(m,containment(P,q)),0);
  return {index:s.index,paragraph:s.paragraph,bestContainment:round(best,3),changed:best<THRESHOLDS.unchangedMinContainment,contentWords:[...P]};
 });
}

function startsWithConnective(text){const t=tokensOf(text);return t.length>0&&CONNECTIVES.has(t[0]);}
function anaphorReachesBack(sentenceText,triggerStems){
 const ts=tokensOf(sentenceText);
 for(let i=0;i<ts.length;i++){
  const lower=ts[i].toLowerCase();
  if(DEMONSTRATIVES.has(lower)){
   let j=i+1;
   while(j<ts.length&&(ADN_MODIFIERS.has(ts[j])||ts[j].length<=1))j++;
   if(j<ts.length&&(triggerStems.has(ts[j])||triggerStems.has(stemOf(ts[j]))))return true;
  }
 }
 return false;
}
function hasLeadingPronoun(sentenceText){
 const t=tokensOf(sentenceText).slice(0,3).map(x=>x.toLowerCase());
 // bare 그 is usually a determiner (그 신청서); that case belongs to anaphorReachesBack.
 return t.some(x=>x!=='그'&&PRONOUNS.has(x));
}
function dependencyMembers(rows,afterDoc,ci){
 const trigger=rows[ci];
 const triggerText=afterDoc.flat[ci].text;
 const triggerStems=new Set(tokensOf(triggerText).flatMap(t=>[t,stemOf(t)]));
 const members=new Map([[ci,'TRIGGER']]);
 rows.forEach(r=>{
  if(r.index===ci)return;
  if(r.contentWords.some(w=>trigger.contentWords.includes(w))){members.set(r.index,'LEXICAL');return;}
  const text=afterDoc.flat[r.index].text;
  if(r.index===ci+1&&r.paragraph-trigger.paragraph<=1&&startsWithConnective(text)){members.set(r.index,'CONNECTIVE');return;}
  if(r.index>ci&&r.paragraph-trigger.paragraph<=1){
   if(anaphorReachesBack(text,triggerStems)){members.set(r.index,'ANAPHOR');return;}
   if(r.index===ci+1&&hasLeadingPronoun(text)){members.set(r.index,'ANAPHOR');}
  }
 });
 return members;
}
function structuralMembers(rows,ci){
 const trigger=rows[ci];
 return rows.filter(r=>r.paragraph===trigger.paragraph||Math.abs(r.paragraph-trigger.paragraph)===1||
  r.contentWords.some(w=>trigger.contentWords.includes(w))).map(r=>r.index);
}

function revisionDependencyCone(beforeText,afterText){
 if(typeof beforeText!=='string'||!beforeText.trim())throw Error('BEFORE_TEXT_REQUIRED');
 if(typeof afterText!=='string'||!afterText.trim())throw Error('AFTER_TEXT_REQUIRED');
 const before=parseDoc(beforeText),after=parseDoc(afterText);
 const rows=alignAfter(before,after);
 const changedIdx=rows.filter(r=>r.changed).map(r=>r.index);
 const union=new Set(),depUnion=new Map();
 const conePerChanged=[],dependencyConePerChanged=[];
 changedIdx.forEach(ci=>{
  const st=structuralMembers(rows,ci);
  st.forEach(i=>union.add(i));
  conePerChanged.push(st.length);
  const dep=dependencyMembers(rows,after,ci);
  dep.forEach((why,i)=>{if(!depUnion.has(i))depUnion.set(i,rows[i].changed?'TRIGGER':why);});
  dependencyConePerChanged.push(dep.size);
 });
 const coneSize=union.size;
 const changedInCone=[...union].filter(i=>rows[i].changed).length;
 const recheckOnly=coneSize-changedInCone;
 const dependencyConeSize=depUnion.size;
 const depRecheckOnly=dependencyConeSize-[...depUnion.keys()].filter(i=>rows[i].changed).length;
 const reasons={LEXICAL:0,CONNECTIVE:0,ANAPHOR:0};
 depUnion.forEach(why=>{if(why in reasons)reasons[why]++;});
 const broken=brokenReferences(afterText);
 const n=rows.length;
 return {changedCount:changedIdx.length,changedIndices:changedIdx,coneSize,changedInCone,recheckOnly,
  recheckNotRewriteRatio:coneSize?round(recheckOnly/coneSize):null,conePerChanged,
  structuralConeSize:coneSize,structuralSaturation:n?round(coneSize/n):null,
  dependencyConeSize,dependencyRecheckOnly:depRecheckOnly,
  dependencyRecheckNotRewriteRatio:dependencyConeSize?round(depRecheckOnly/dependencyConeSize):null,
  dependencySaturation:n?round(dependencyConeSize/n):null,
  dependencyConePerChanged,dependencyReasons:reasons,
  adjacencyOnlyCount:[...union].filter(i=>!depUnion.has(i)).length,
  brokenReferenceCount:broken.length,brokenReferences:broken,
  afterSentenceCount:n,unchangedCount:n-changedIdx.length,
  afterTextSha256:sha256(afterText),beforeTextSha256:sha256(beforeText)};
}

function evaluateSynth(cases){
 if(!Array.isArray(cases))throw Error('SYNTH_CASES_REQUIRED');
 const rows=cases.map(c=>{
  const broken=brokenReferences(c.afterText);
  return {id:c.id,caught:broken.length>0,brokenReferenceCount:broken.length,broken};
 });
 return {hits:rows.filter(r=>r.caught).length,total:rows.length,required:THRESHOLDS.syntheticRequiredHits,rows};
}

function evaluateR923(complete,syntheticCases){
 if(!complete||complete.schema!=='ksgt.r923.real-groq-pipeline.v1'||!Array.isArray(complete.records))throw Error('R923_COMPLETE_REQUIRED');
 const pairs=[],cleanDocs=[];
 complete.records.forEach(rec=>{
  const draft=rec.draft&&rec.draft.text;
  if(typeof draft!=='string'||!draft.trim())return;
  cleanDocs.push({sourceWork:rec.sourceWork,stage:'draft',brokenReferenceCount:brokenReferences(draft).length});
  ['generic','contextual'].forEach(stage=>{
   const after=rec[stage]&&rec[stage].text;
   if(typeof after!=='string'||!after.trim())return;
   const c=revisionDependencyCone(draft,after);
   pairs.push({sourceWork:rec.sourceWork,stage:stage==='generic'?'generic_revision':'contextual_revision',
    changedCount:c.changedCount,coneSize:c.coneSize,recheckOnly:c.recheckOnly,recheckNotRewriteRatio:c.recheckNotRewriteRatio,
    conePerChanged:c.conePerChanged,dependencyConeSize:c.dependencyConeSize,
    dependencyRecheckNotRewriteRatio:c.dependencyRecheckNotRewriteRatio,structuralSaturation:c.structuralSaturation,
    dependencySaturation:c.dependencySaturation,adjacencyOnlyCount:c.adjacencyOnlyCount,
    brokenReferenceCount:c.brokenReferenceCount,
    beforeTextSha256:c.beforeTextSha256,afterTextSha256:c.afterTextSha256});
   cleanDocs.push({sourceWork:rec.sourceWork,stage,brokenReferenceCount:c.brokenReferenceCount});
  });
 });
 const cleanFalsePositives=cleanDocs.reduce((n,d)=>n+d.brokenReferenceCount,0);
 const synth=syntheticCases?evaluateSynth(syntheticCases):null;
 const falsified=synth?(synth.hits<synth.required||cleanFalsePositives>THRESHOLDS.cleanFalsePositiveMax):cleanFalsePositives>THRESHOLDS.cleanFalsePositiveMax;
 const changedPairs=pairs.filter(p=>p.changedCount>0);
 const meanCone=changedPairs.length?changedPairs.reduce((a,b)=>a+b.coneSize,0)/changedPairs.length:null;
 const meanRatio=changedPairs.length?changedPairs.reduce((a,b)=>a+b.recheckNotRewriteRatio,0)/changedPairs.length:null;
 return {schema:EVAL_SCHEMA,sourceSchema:complete.schema,newModelCalls:0,rawTextIncluded:false,
  thresholds:{...THRESHOLDS},pairs,changedPairCount:changedPairs.length,
  meanConeSize:meanCone===null?null:round(meanCone,2),
  meanDependencyConeSize:changedPairs.length?round(changedPairs.reduce((a,b)=>a+b.dependencyConeSize,0)/changedPairs.length,2):null,
  meanStructuralSaturation:changedPairs.length?round(changedPairs.reduce((a,b)=>a+b.structuralSaturation,0)/changedPairs.length,4):null,
  meanDependencySaturation:changedPairs.length?round(changedPairs.reduce((a,b)=>a+b.dependencySaturation,0)/changedPairs.length,4):null,meanRecheckNotRewriteRatio:meanRatio===null?null:round(meanRatio,4),
  cleanDocs,cleanFalsePositives,synthetic:synth,falsified,
  verdict:falsified?'REJECTED':'NOT_REJECTED'};
}

function main(){
 const args=process.argv.slice(2),get=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null;};
 const inPath=get('--r923'),synthPath=get('--synth'),outPath=get('--out');
 if(!inPath){process.stderr.write('usage: node r930_revision_dependency_cone_v01.cjs --r923 FILE [--synth FILE] [--out FILE]\n');process.exitCode=2;return;}
 const complete=JSON.parse(fs.readFileSync(inPath,'utf8'));
 const synthetic=synthPath?JSON.parse(fs.readFileSync(synthPath,'utf8')).cases:undefined;
 const payload=JSON.stringify(evaluateR923(complete,synthetic),null,2)+'\n';
 if(outPath)fs.writeFileSync(outPath,payload);else process.stdout.write(payload);
}

module.exports={SCHEMA,EVAL_SCHEMA,THRESHOLDS,sha256,tokensOf,splitSentences,splitParagraphs,maskNonProse,
 stemOf,contentWord,contentWords,containment,parseDoc,brokenReferences,alignAfter,revisionDependencyCone,
 CONNECTIVES,startsWithConnective,dependencyMembers,
 evaluateSynth,evaluateR923};

if(require.main===module)main();
