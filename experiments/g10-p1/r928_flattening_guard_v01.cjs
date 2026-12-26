'use strict';
/* R9.28 flattening guard v0.1 — descriptive anti-flattening axes for Korean prose.
 * Offline only: no model call, no network, no quality verdict. Each axis is reported
 * separately and there is deliberately no single composite score. Thresholds reuse
 * slop_gate v1.0.0 and the chat-archive compression boundary (0.60 warn / 0.50 fail).
 * A flag is a candidate for human review, never a claim about reader preference.
 */
const fs=require('node:fs'),crypto=require('node:crypto');
const SCHEMA='ksgt.g10.p1.flattening-guard.v1';
const AGGREGATE_SCHEMA='ksgt.r928.flattening-guard-aggregate.v1';
const PASS='PASS',WARN='WARN',FAIL='FAIL',NA='NOT_APPLICABLE';
const THRESHOLDS=Object.freeze({
 sentenceCvWarn:0.35,sentenceCvFail:0.25,minSentencesForCv:5,
 paragraphCvWarn:0.20,minParagraphs:3,
 shortMaxWords:8,shortRunWarn:2,shortRunFail:3,shortShareFail:0.45,
 paragraphEndRunWarn:2,paragraphEndRunFail:3,
 endingWindow:5,endingWindowDistinctWarn:2,endingRunWarn:3,
 compressionWarn:0.60,compressionFail:0.50,
});
const TOKEN_RE=/[A-Za-z0-9가-힣]+(?:['’\-][A-Za-z0-9가-힣]+)*/g;
const SENTENCE_RE=/[^.!?。！？]+(?:[.!?。！？]+|$)/g;
const JONG_SSANG=20;
const CLOSING_FUNCTIONS=[
 ['QUESTION',/\?\s*["'”’)\]]*$/],
 ['ACTION',/(?:하시기\s*바랍니다|하십시오|하세요|해\s*주(?:세요|시기)|확인하(?:시|세|기|세요)|신청하(?:시|세|기|세요)|참관하|제출하|문의하|방문하|살펴보(?:시|세|기)|기억하|해야\s*(?:합니다|한다)|필요가\s*있다)/],
 ['LIMITATION',/(?:할\s*수(?:는|도)?\s*없|수(?:는|도)?\s*없(?:습니다|다)|될\s*수\s*있(?:습니다|다)|과도한\s*단순화|근거가\s*부족|한계(?:가|를|로)|유보|미정|아직\s*(?:확정|정해|알려)|알려지지\s*않|확인되지\s*않|불확실|단정하(?:기|지)|해석에\s*주의|주의가\s*필요)/],
 ['TRANSITION',/(?:앞으로|향후|추후|다음\s*(?:해|단계|절|주)|이어질\s*(?:계획|것)|계획이(?:다|습니다)|예정|전환(?:되|됩|이다)|기대(?:할|되|됩)|뒤를\s*잇)/],
 ['SUMMARY',/(?:^|,\s*)(?:따라서|그러므로|종합하면|요약하면|결론적으로|이처럼|이와\s*같이|결국|전체적으로)|(?:시사한다|의미한다|뜻한다)/],
 ['INTERPRETATION',/(?:기인|때문이(?:다|었)|뿐이(?:다|었다|었을)|순간이(?:다|었다|었을)|의의|가치가|의미가|보여\s*준다|보여준다|해석(?:되|됩)|판단(?:되|됩))/],
 ['RESULT',/(?:관찰|확인|기록|측정|제공|진행)(?:되었습니다|되었다|됐습니다|됐다|됩니다|된다)[.!?。]?$|나타났(?:다|습니다)[.!?。]?$|나타나(?:다|습니다)[.!?。]?$|열립니다?[.!?。]?$|있었다[.!?。]?$/],
];
const sha256=text=>crypto.createHash('sha256').update(String(text)).digest('hex');
function tokensOf(text){return String(text).match(TOKEN_RE)||[];}
function splitSentences(text){
 const protectedText=String(text).replace(/(\d)\.(?=[\dA-Za-z])/g,'$1\u0000');
 return (protectedText.match(SENTENCE_RE)||[]).map(x=>x.replace(/\u0000/g,'.').trim()).filter(Boolean);
}
function splitParagraphs(text){return String(text).replace(/\r\n?/g,'\n').trim().split(/\n\s*\n+/).map(x=>x.trim()).filter(Boolean);}
function isNonProseLine(line){
 const s=line.trim();
 if(!s)return false;
 return /^#{1,6}\s/.test(s)||/^\|.*\|$/.test(s)||/^\|?\s*:?-{2,}/.test(s)||/^>/.test(s)||
  /^\$\$/.test(s)||/^\$[^$]+\$$/.test(s)||/^(?:---|\*\*\*|___)\s*$/.test(s)||/^\s*[-*+]\s+/.test(line)||/^\s*\d+[.)]\s+/.test(line);
}
function maskNonProse(text){
 const stripped=String(text).replace(/\r\n?/g,'\n')
  .replace(/<callout[^>]*>[\s\S]*?<\/callout>/g,m=>m.replace(/[^\n]/g,' '))
  .replace(/<[^>]+>/g,' ')
  .replace(/```[\s\S]*?```/g,m=>m.replace(/[^\n]/g,' '));
 return stripped.split('\n').map(line=>isNonProseLine(line)?'':line).join('\n');
}
function detectLanguage(text){
 const h=(text.match(/[가-힣]/g)||[]).length,l=(text.match(/[A-Za-z]/g)||[]).length;
 if(!h&&!l)return 'unknown';if(!h)return 'en';if(!l)return 'ko';
 return Math.min(h,l)/(h+l)>=0.20?(h>l?'ko':'en'):'mixed';
}
function worstStatus(list){if(list.includes(FAIL))return FAIL;if(list.includes(WARN))return WARN;return PASS;}
function round(x,d=3){return Number(x.toFixed(d));}

function endingType(sentence){
 const s=String(sentence).trim();
 if(/\?["'”’)\]]*$/.test(s))return 'QUESTION';
 if(/!["'”’)\]]*$/.test(s))return 'EXCLAIM';
 const core=s.replace(/["'”’)\]\s]+$/,'').replace(/[.!?。！？,~…]+$/,'').trim();
 const m=core.match(/[가-힣A-Za-z0-9]+$/),tok=m?m[0]:'';
 if(!tok)return 'OTHER';
 if(/[가-힣]$/.test(tok)){
  if(/니다$/.test(tok))return 'NIDA';
  if(/(?:요|죠)$/.test(tok))return 'YO';
  if(/(?:이다|아니다|있다|없다)$/.test(tok))return 'PRED';
  if(/다$/.test(tok)){
   const prev=tok[tok.length-2];
   if(prev&&/[가-힣]/.test(prev)){
    const code=prev.codePointAt(0)-0xAC00;
    if(code>=0&&code%28===JONG_SSANG)return 'PAST';
   }
   return 'PRES';
  }
  return 'OTHER';
 }
 const w=tok.toLowerCase();
 if(/ed$/.test(w))return 'EN_ED';if(/ing$/.test(w))return 'EN_ING';
 if(/s$/.test(w))return 'EN_PLURAL';return 'EN_OTHER';
}

function closingFunction(sentence){
 const s=String(sentence).trim();
 for(const [name,rx] of CLOSING_FUNCTIONS)if(rx.test(s))return name;
 return 'OTHER';
}

function longestRun(values){
 let best=0,run=0,prev=null;for(const v of values){if(v===prev)run++;else{run=1;prev=v;}if(run>best)best=run;}return best;
}

function axisSentenceCv(allSentences){
 const lengths=allSentences.map(s=>tokensOf(s).length).filter(n=>n>0);
 if(lengths.length<THRESHOLDS.minSentencesForCv)return {status:NA,reason:'TOO_FEW_SENTENCES',n:lengths.length};
 const mean=lengths.reduce((a,b)=>a+b,0)/lengths.length;
 const sd=Math.sqrt(lengths.reduce((a,b)=>a+(b-mean)**2,0)/lengths.length);
 const cv=mean?sd/mean:0;
 let status=PASS,code=null;
 if(cv<THRESHOLDS.sentenceCvFail){status=FAIL;code='SENTENCE_CV_BELOW_0_25';}
 else if(cv<THRESHOLDS.sentenceCvWarn){status=WARN;code='SENTENCE_CV_BELOW_0_35';}
 return {status,code,n:lengths.length,mean:round(mean,2),sd:round(sd,2),cv:round(cv),min:Math.min(...lengths),max:Math.max(...lengths)};
}

function axisParagraphCv(paraWordLengths){
 if(paraWordLengths.length<THRESHOLDS.minParagraphs)return {status:NA,reason:'TOO_FEW_PARAGRAPHS',n:paraWordLengths.length};
 const mean=paraWordLengths.reduce((a,b)=>a+b,0)/paraWordLengths.length;
 const sd=Math.sqrt(paraWordLengths.reduce((a,b)=>a+(b-mean)**2,0)/paraWordLengths.length);
 const cv=mean?sd/mean:0;
 const status=cv<THRESHOLDS.paragraphCvWarn?WARN:PASS;
 return {status,code:status===WARN?'PARAGRAPH_CV_BELOW_0_20':null,n:paraWordLengths.length,mean:round(mean,1),sd:round(sd,1),cv:round(cv),min:Math.min(...paraWordLengths),max:Math.max(...paraWordLengths)};
}

function longestTrueRun(values){
 let best=0,run=0;for(const v of values){if(v)run++;else run=0;if(run>best)best=run;}return best;
}

function axisShortLong(paraSentences){
 const lengths=paraSentences.map(xs=>xs.map(s=>tokensOf(s).length).filter(n=>n>0)).flat();
 const shortRuns=paraSentences.map(xs=>longestTrueRun(xs.map(s=>{const n=tokensOf(s).length;return n>0&&n<=THRESHOLDS.shortMaxWords;})));
 const longestShortRun=shortRuns.length?Math.max(...shortRuns):0;
 const shortCount=lengths.filter(n=>n>0&&n<=THRESHOLDS.shortMaxWords).length,total=lengths.length;
 const share=total?shortCount/total:0,mn=Math.min(...lengths),mx=Math.max(...lengths);
 const reasons=[];let status=PASS;
 if(longestShortRun>=THRESHOLDS.shortRunFail){status=FAIL;reasons.push('SHORT_RUN_3');}
 else if(longestShortRun>=THRESHOLDS.shortRunWarn){status=WARN;reasons.push('SHORT_RUN_2');}
 if(total>=THRESHOLDS.minSentencesForCv&&share>=THRESHOLDS.shortShareFail){status=status===FAIL?FAIL:WARN;reasons.push('SHORT_SHARE_OVER_0_45');}
 if(total>=THRESHOLDS.minSentencesForCv&&shortCount===0){status=status===FAIL?FAIL:WARN;reasons.push('NO_SHORT_SENTENCE');}
 return {status,code:reasons[0]||null,shortMaxWords:THRESHOLDS.shortMaxWords,shortCount,total,shortShare:round(share),longestShortRun,
  shortestWords:mn,longestWords:mx,maxMinRatio:mn?round(mx/mn,2):null};
}

function longestIdentifiedRun(sequence){
 let best=0,run=0,prev=null;
 for(const v of sequence){if(v!=='OTHER'&&v===prev)run++;else{run=1;prev=v;}if(v!=='OTHER'&&run>best)best=run;}
 return best;
}
function axisClosingFunctions(paraSentences,language){
 if(language==='en'||language==='unknown')return {status:NA,reason:'KOREAN_CLOSING_CUES_ONLY',sequence:[],longestRun:0};
 if(paraSentences.length<2)return {status:NA,reason:'TOO_FEW_PARAGRAPHS',sequence:[],longestRun:0};
 const sequence=paraSentences.map(xs=>closingFunction(xs[xs.length-1]));
 const run=longestIdentifiedRun(sequence),distinct=new Set(sequence.filter(x=>x!=='OTHER')).size;
 let status=PASS,code=null;
 if(run>=THRESHOLDS.paragraphEndRunFail){status=FAIL;code='CLOSING_FUNCTION_RUN_3';}
 else if(run>=THRESHOLDS.paragraphEndRunWarn){status=WARN;code='CLOSING_FUNCTION_RUN_2';}
 return {status,code,sequence,longestRun:run,distinct};
}

function axisEndingDiversity(allSentences,language){
 const types=allSentences.map(endingType);
 const counts={};for(const t of types)counts[t]=(counts[t]||0)+1;
 const run=longestRun(types);
 if(language==='en'||language==='unknown')return {status:NA,reason:'KOREAN_ENDING_ONLY',endingTypes:types,typeCounts:counts,longestRun:run};
 const w=THRESHOLDS.endingWindow,windows=[];
 if(types.length>=w)for(let i=0;i+w<=types.length;i++)windows.push(new Set(types.slice(i,i+w)).size);
 const minWindowDistinct=windows.length?Math.min(...windows):null;
 const lowWindows=windows.filter(d=>d<=THRESHOLDS.endingWindowDistinctWarn).length;
 let status=PASS,code=null;
 if(run>=THRESHOLDS.endingRunWarn){status=WARN;code='ENDING_RUN_3';}
 else if(windows.length&&lowWindows>0){status=WARN;code='ENDING_WINDOW_LOW_DIVERSITY';}
 return {status,code,window:w,typeCounts:counts,typeCount:Object.keys(counts).length,longestRun:run,
  windowCount:windows.length,minWindowDistinct,lowWindowCount:lowWindows};
}

function compressionBoundary(before,after){
 if(typeof before!=='string'||typeof after!=='string')throw Error('BEFORE_AND_AFTER_REQUIRED');
 const b=before.trim(),a=after.trim(),beforeChars=b.length,afterChars=a.length;
 const ratio=beforeChars?round(afterChars/beforeChars,4):null;
 const noSpace=s=>s.replace(/\s+/g,'').length;
 const noSpaceRatio=noSpace(b)?round(noSpace(a)/noSpace(b),4):null;
 const beforeSentences=splitSentences(b.replace(/\n+/g,' ')).length;
 const afterSentences=splitSentences(a.replace(/\n+/g,' ')).length;
 let status=PASS,code=null;
 if(ratio!==null){
  if(ratio<THRESHOLDS.compressionFail){status=FAIL;code='COMPRESSION_BELOW_0_50';}
  else if(ratio<THRESHOLDS.compressionWarn){status=WARN;code='COMPRESSION_BELOW_0_60';}
 }
 return {status,code,beforeChars,afterChars,ratio,noSpaceRatio,marginToWarn:ratio===null?null:round(ratio-THRESHOLDS.compressionWarn,4),
  beforeSentences,afterSentences,deletedChars:beforeChars-afterChars,deletedSentences:beforeSentences-afterSentences,
  thresholdWarn:THRESHOLDS.compressionWarn,thresholdFail:THRESHOLDS.compressionFail};
}

function flagsFrom(axes){
 const flags=[];
 for(const [axis,a] of Object.entries(axes)){
  if(a&&(a.status===WARN||a.status===FAIL))flags.push({axis,status:a.status,code:a.code||null});
 }
 return flags;
}

function analyzeFlattening(text,{before}={}){
 if(typeof text!=='string'||!text.trim())throw Error('TEXT_REQUIRED');
 const raw=text.replace(/\r\n?/g,'\n').trim(),normalized=maskNonProse(raw);
 const paragraphs=splitParagraphs(normalized);
 const paraSentences=paragraphs.map(splitSentences).filter(xs=>xs.length);
 const allSentences=paraSentences.flat();
 if(!allSentences.length)throw Error('NO_SENTENCES');
 const language=detectLanguage(normalized);
 const paraWordLengths=paraSentences.map(xs=>tokensOf(xs.join(' ')).length);
 const axes={
  sentence_length_cv:axisSentenceCv(allSentences),
  paragraph_length_cv:axisParagraphCv(paraWordLengths),
  short_long_contrast:axisShortLong(paraSentences),
  paragraph_end_function:axisClosingFunctions(paraSentences,language),
  ending_diversity:axisEndingDiversity(allSentences,language),
 };
 if(before!==undefined)axes.compression_boundary=compressionBoundary(before,text);
 const flags=flagsFrom(axes);
 return {schema:SCHEMA,language,counts:{chars:raw.length,proseChars:normalized.replace(/\s+/g,'').length,words:tokensOf(normalized).length,
  sentences:allSentences.length,paragraphs:paraSentences.length},thresholds:{...THRESHOLDS},axes,flags,status:worstStatus(flags.map(f=>f.status))};
}

function rescoreR923(complete){
 if(!complete||complete.schema!=='ksgt.r923.real-groq-pipeline.v1'||!Array.isArray(complete.records))throw Error('R923_COMPLETE_REQUIRED');
 const jobs=complete.records.flatMap(rec=>{const draft=rec.draft?.text;
  return [['draft',draft,undefined],['generic_revision',rec.generic?.text,draft],['contextual_revision',rec.contextual?.text,draft]]
   .map(([stage,text,before])=>({sourceWork:rec.sourceWork,stage,text,before}));});
 const documents=[];
 for(const job of jobs){
  if(typeof job.text!=='string'||!job.text.trim())continue;
  documents.push({sourceWork:job.sourceWork,stage:job.stage,textSha256:sha256(job.text),flattening:analyzeFlattening(job.text,{before:job.before})});
 }
 return {schema:AGGREGATE_SCHEMA,sourceSchema:complete.schema,model:complete.model||null,
  documentCount:documents.length,newModelCalls:0,rawTextIncluded:false,thresholds:{...THRESHOLDS},documents};
}

function main(){
 const args=process.argv.slice(2),get=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null;};
 const inPath=get('--r923'),outPath=get('--out');
 if(!inPath){process.stderr.write('usage: node r928_flattening_guard_v01.cjs --r923 FILE --out FILE\n');process.exitCode=2;return;}
 const complete=JSON.parse(fs.readFileSync(inPath,'utf8'));
 const payload=JSON.stringify(rescoreR923(complete),null,2)+'\n';
 if(outPath)fs.writeFileSync(outPath,payload);else process.stdout.write(payload);
}

module.exports={SCHEMA,AGGREGATE_SCHEMA,PASS,WARN,FAIL,NA,THRESHOLDS,CLOSING_FUNCTIONS,sha256,tokensOf,splitSentences,
 splitParagraphs,maskNonProse,detectLanguage,endingType,closingFunction,compressionBoundary,analyzeFlattening,rescoreR923};

if(require.main===module)main();
