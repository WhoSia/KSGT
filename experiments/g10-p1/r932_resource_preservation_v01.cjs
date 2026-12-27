'use strict';
/* R9.32 Resource Preservation v0.1 — offline resource-type retention for Korean prose edits.
 * Triage ticket L-04 / T-07. No model call, no network, no quality verdict.
 * Four resource categories: colour words, mimetic words (의성의태어), adnominals (관형어) and
 * sentence-final ending types (어미). preservation = after types / before types; loss_rate =
 * 1 - preservation. No POS tagger: the lexicons and suffix rules are explicit and fixed first.
 */
const fs=require('node:fs'),crypto=require('node:crypto');
const SCHEMA='ksgt.g10.p1.resource-preservation.v1';
const EVAL_SCHEMA='ksgt.r932.resource-preservation-eval.v1';
const CATEGORIES=Object.freeze(['color','mimetic','adnominal','ending']);
const THRESHOLDS=Object.freeze({lossWarn:0.20,noSignalLoss:0.05,recallMin:0.80});
const COLOR_LEXICON=['빨갛','빨간','빨강','붉','노랗','노란','노랑','누렇','파랗','파란','파랑','푸르','푸른','초록','녹색','하얗','하얀','하양','희다','흰','검다','검은','검정','까맣','까만','회색','잿빛','은빛','금빛','보라','자주','분홍','갈색','밤색','청색','황색','주황','남색','연두','쪽빛','살구빛','발갛','시뻘겋','새하얗','새까맣','알록달록','울긋불긋'];
const MIMETIC_LEXICON=['반짝','번쩍','깜빡','깜박','살랑','사르르','슬그머니','슬며시','엉금엉금','데굴','또각','톡톡','쿵','쾅','짹짹','멍멍','야옹','꼬르륵','딸랑','짤랑','빙그레','싱글벙글','허둥지둥','비틀비틀','휘청','까르르','후다닥','두근','콩닥','부스럭','바스락','사각사각','아삭','반질','매끈','말랑','폭신','아기자기','소곤','소근','웅성','왁자지껄','조잘','재잘','중얼','덜컥','덜컹','찌릿','짜릿','찡긋','방긋','생글','해죽','히죽','벌컥','벌떡','털썩','풀썩','간질','근질','오싹','섬뜩','찝찝','꿈틀','꼼틀','바동','파닥','펄럭','팔랑','나풀','하늘하늘','사뿐','총총','주룩','보슬','부슬','후두둑','두둑','끼룩','구구','찌르르','살살','살금','갸웃','끄덕','주뼛','쭈뼛','심쿵'];
const DETERMINERS=new Set(['이','그','저','새','한','두','세','네','모든','여러','다른','어떤','무슨','어느','몇','첫','옛','헌','이런','그런','저런','웬','각','매','온갖','별','다음','이번','지난','지난번','자기','제일','전','본','해당','맨','이날','그날']);
const ADNOMINAL_FORM_LIST=new Set(['하는','되는','이는','오는','가는','보는','아는','내리는','이동하는','내려가는','굴리는','만드는','옮기는','만나는','쉬는','있는','없는','않은','같은','작은','많은','적은','지긋한','기다란','따뜻한','큰']);
const ADNOMINAL_SUFFIX_RE=/(?:한|된|인|린|긴|힌|친|낀|던|튼|운|픈|론|진|춘|른)$/;
const NON_GENITIVE_UI=new Set(['거의','임의','정의','주의','편의','합의','회의','결의','개의','무의','사의']);
const TOKEN_RE=/[A-Za-z0-9가-힣]+(?:['’\-][A-Za-z0-9가-힣]+)*/g;
const SENTENCE_RE=/[^.!?。！？]+(?:[.!?。！？]+[”"’')\]]*|$)/g;
const sha256=text=>crypto.createHash('sha256').update(String(text)).digest('hex');
const round=(x,d=4)=>Number(x.toFixed(d));

function tokensOf(text){return String(text).match(TOKEN_RE)||[];}
function splitSentences(text){
 const protectedText=String(text).replace(/(\d)\.(?=[\dA-Za-z])/g,'$1\u0000');
 return (protectedText.match(SENTENCE_RE)||[]).map(x=>x.replace(/\u0000/g,'.').trim()).filter(Boolean);
}
function splitParagraphs(text){return String(text).replace(/\r\n?/g,'\n').trim().split(/\n\s*\n+/).map(x=>x.trim()).filter(Boolean);}
function maskMarkup(text){return String(text).replace(/\r\n?/g,'\n').replace(/<[^>]+>/g,' ');}
function charCodeOf(syllable){return syllable&&syllable.length===1?syllable.codePointAt(0)-0xAC00:null;}

function endingType(sentence){
 const cleaned=String(sentence).trim().replace(/[.!?。！？"”’')\]…]+$/,'').trim();
 const m=cleaned.match(/[가-힣A-Za-z]+$/);
 const last=m?m[0]:'';
 if(!last)return 'OTHER';
 if(/습니다$/.test(last))return '습니다';
 if(/니다$/.test(last))return '니다';
 if(/까$/.test(last))return '까';
 if(/죠$/.test(last))return '죠';
 if(/요$/.test(last))return '요';
 if(/네$/.test(last))return '네';
 if(/군$/.test(last))return '군';
 if(/지$/.test(last))return '지';
 if(/이다$/.test(last))return '이다';
 if(/아니다$/.test(last))return '아니다';
 if(/다$/.test(last)){
  const prev=last[last.length-2];
  const code=charCodeOf(prev);
  if(code!==null&&code%28===20)return 'PAST';
  return '다';
 }
 return 'OTHER';
}

function matchesLexicon(token,lexicon){return lexicon.find(word=>word.length>=1&&token.startsWith(word));}

function resourceTypes(text){
 if(typeof text!=='string'||!text.trim())throw Error('TEXT_REQUIRED');
 const body=maskMarkup(text);
 const tokens=tokensOf(body);
 const color=new Set(),mimetic=new Set(),adnominal=new Set(),ending=new Set();
 tokens.forEach(t=>{
  const c=matchesLexicon(t,COLOR_LEXICON);if(c)color.add(c);
  const mim=matchesLexicon(t,MIMETIC_LEXICON);if(mim)mimetic.add(mim);
  if(DETERMINERS.has(t)||(t.length>=2&&t.endsWith('의')&&!NON_GENITIVE_UI.has(t))||ADNOMINAL_FORM_LIST.has(t)||(t.length>=2&&ADNOMINAL_SUFFIX_RE.test(t)))adnominal.add(t);
 });
 splitParagraphs(body).forEach(p=>splitSentences(p).forEach(s=>ending.add(endingType(s))));
 return {schema:SCHEMA,tokens:tokens.length,color:[...color],mimetic:[...mimetic],adnominal:[...adnominal],ending:[...ending],
  typeCounts:{color:color.size,mimetic:mimetic.size,adnominal:adnominal.size,ending:ending.size},textSha256:sha256(text)};
}

function preservation(beforeText,afterText){
 if(typeof beforeText!=='string'||!beforeText.trim())throw Error('BEFORE_TEXT_REQUIRED');
 if(typeof afterText!=='string'||!afterText.trim())throw Error('AFTER_TEXT_REQUIRED');
 const before=resourceTypes(beforeText),after=resourceTypes(afterText);
 const categories={};
 CATEGORIES.forEach(cat=>{
  const b=before.typeCounts[cat],aft=after.typeCounts[cat];
  const p=b?round(aft/b,4):null;
  categories[cat]={beforeTypes:b,afterTypes:aft,preservation:p,lossRate:p===null?null:round(1-p,4),
   lost:before[cat].filter(x=>!after[cat].includes(x)),added:after[cat].filter(x=>!before[cat].includes(x))};
 });
 const active=CATEGORIES.filter(cat=>before.typeCounts[cat]>0);
 const totalBefore=active.reduce((n,c)=>n+before.typeCounts[c],0);
 const totalAfter=active.reduce((n,c)=>n+after.typeCounts[c],0);
 return {schema:SCHEMA,categories,activeCategories:active,
  netLossRate:totalBefore?round(1-totalAfter/totalBefore,4):null,
  pooledBeforeTypes:totalBefore,pooledAfterTypes:totalAfter,
  beforeTypeLists:{color:before.color,mimetic:before.mimetic,adnominal:before.adnominal,ending:before.ending}};
}

function evaluatePilot(pairs,gold){
 if(!Array.isArray(pairs))throw Error('PAIRS_REQUIRED');
 const beforeLists={};
 const rows=pairs.map(p=>{
  const r=preservation(p.beforeText,p.afterText);
  beforeLists[p.id]=r.beforeTypeLists;
  return {id:p.id,work:p.work||null,categories:r.categories,activeCategories:r.activeCategories,
   netLossRate:r.netLossRate,pooledBeforeTypes:r.pooledBeforeTypes,pooledAfterTypes:r.pooledAfterTypes,
   beforeTextSha256:sha256(p.beforeText),afterTextSha256:sha256(p.afterText)};
 });
 const pooledBefore=rows.reduce((n,r)=>n+r.pooledBeforeTypes,0);
 const pooledAfter=rows.reduce((n,r)=>n+r.pooledAfterTypes,0);
 const netLossRate=pooledBefore?round(1-pooledAfter/pooledBefore,4):null;
 const lost=[];
 rows.forEach(r=>CATEGORIES.forEach(cat=>{
  (r.categories[cat].lost||[]).forEach(t=>lost.push({id:r.id,category:cat,type:t}));
 }));
 const falsified=netLossRate!==null&&netLossRate<THRESHOLDS.noSignalLoss;
 let recall=null;
 if(gold&&Array.isArray(gold.items)){
  const hit=gold.items.filter(it=>{
   const lists=beforeLists[it.id];
   return !!lists&&Array.isArray(lists[it.category])&&lists[it.category].includes(it.type);
  }).length;
  recall={total:gold.items.length,hit,recall:gold.items.length?round(hit/gold.items.length,4):null,
   threshold:THRESHOLDS.recallMin,valid:gold.items.length?hit/gold.items.length>=THRESHOLDS.recallMin:null};
 }
 const valid=recall?recall.valid:null;
 const verdict=valid===false?'INVALID_LEXICON_RECALL':falsified?'REJECTED':'NOT_REJECTED';
 return {schema:EVAL_SCHEMA,newModelCalls:0,rawTextIncluded:false,thresholds:{...THRESHOLDS},categories:[...CATEGORIES],
  pairs:rows,pooledBeforeTypes:pooledBefore,pooledAfterTypes:pooledAfter,netLossRate,lostTypes:lost,
  recall,falsified,valid,verdict};
}

function main(){
 const args=process.argv.slice(2),get=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null;};
 const inPath=get('--text'),pairPath=get('--pilot'),goldPath=get('--gold'),outPath=get('--out');
 if(!inPath&&!pairPath){process.stderr.write('usage: node r932_resource_preservation_v01.cjs --text FILE | --pilot FILE [--gold FILE] [--out FILE]\n');process.exitCode=2;return;}
 let payload;
 if(pairPath){
  const pairs=JSON.parse(fs.readFileSync(pairPath,'utf8')).pairs;
  const gold=goldPath?JSON.parse(fs.readFileSync(goldPath,'utf8')):undefined;
  payload=JSON.stringify(evaluatePilot(pairs,gold),null,2)+'\n';
 }else{
  payload=JSON.stringify(resourceTypes(fs.readFileSync(inPath,'utf8')),null,2)+'\n';
 }
 if(outPath)fs.writeFileSync(outPath,payload);else process.stdout.write(payload);
}

module.exports={SCHEMA,EVAL_SCHEMA,CATEGORIES,THRESHOLDS,COLOR_LEXICON,MIMETIC_LEXICON,DETERMINERS,ADNOMINAL_FORM_LIST,
 sha256,tokensOf,splitSentences,splitParagraphs,endingType,resourceTypes,preservation,evaluatePilot};

if(require.main===module)main();
