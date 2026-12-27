'use strict';
/* Runner for the KSGT L-01..L-05 offline experiments (2026-12-27).
 * Inputs are read locally; the output JSON never carries raw prose. No model call, no network.
 * usage: node run_l01_l05.cjs --out KSGT_L01_L05_RESULTS.json --xai PATH [--r923 PATH]
 */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const HERE=__dirname;
const G10=path.join(HERE,'repo','experiments','g10-p1');
const R929=require(path.join(G10,'r929_peak_preservation_guard_v01.cjs'));
const R930=require(path.join(G10,'r930_revision_dependency_cone_v01.cjs'));
const R931=require(path.join(G10,'r931_connective_long_range_gap_v01.cjs'));
const R932=require(path.join(G10,'r932_resource_preservation_v01.cjs'));
const R933=require(path.join(G10,'r933_wildness_peak_survival_v01.cjs'));
const R928=require(path.join(G10,'r928_flattening_guard_v01.cjs'));
const sha=text=>crypto.createHash('sha256').update(text).digest('hex');
const read=p=>fs.readFileSync(p,'utf8');
const round=(x,d=4)=>x===null||x===undefined?null:Number(x.toFixed(d));

function arg(name,fallback){const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:fallback;}

const r923Path=arg('--r923',path.join(HERE,'input','r923_complete.json'));
const aggPath=path.join(G10,'fixtures','r928_flattening_guard_r923_aggregate_v01.json');
const manualPath=path.join(G10,'fixtures','r929_manual_peak_labels_v01.json');
const goldPath=path.join(G10,'fixtures','r932_pilot_manual_gold_v01.json');
const o8Path=path.join(HERE,'input','o8.txt'),x8Path=path.join(HERE,'input','x8.txt');
const xaiPath=arg('--xai');
if(!xaiPath){console.error('missing --xai PATH: pass the XAI draft 2 Korean text used for the L-03 check');process.exit(1);}
const outPath=arg('--out',path.join(HERE,'KSGT_L01_L05_RESULTS.json'));

const complete=JSON.parse(read(r923Path));
const aggregate=JSON.parse(read(aggPath));
const manual=JSON.parse(read(manualPath));
const gold=JSON.parse(read(goldPath));
const o8=read(o8Path),x8=read(x8Path),xaiText=read(xaiPath);
const zipSha='25ac4ffac1b0d0f71e09569f5ddc8a78e7e746df5066432d834077cce3eddb11';
const completeSha=sha(read(r923Path));

function docByWork(work){return complete.records.find(r=>r.sourceWork===work);}
const scene=docByWork('DEV_SCENE_01'),water=docByWork('DEV_WATER_01');

// ---------- L-01 ----------
const l01=R929.evaluateR923(complete,aggregate,manual);

// ---------- L-02 ----------
const syn1=scene.draft.text.replace('은지는 게시판 앞에 서서 한 줄씩 글자를 읽었다.','은지는 게시판 앞에 서 있었다.');
const syn2=water.draft.text.replace('수생 무척추동물 종수가 관찰되었습니다.','수생 무척추동물 개체수가 관찰되었습니다.');
const s4='그는 잠시 멈춰 서서 게시판을 바라보았다.';
const syn3=scene.draft.text.replace(s4,'').replace('비가 내리는 오후,','그는 잠시 멈춰 서서 게시판을 바라보았다.\n\n비가 내리는 오후,');
const synths=[
 {id:'SYN_01_ANAPHORA_ANTECEDENT_DELETED',afterText:syn1},
 {id:'SYN_02_TERM_ANTECEDENT_REPLACED',afterText:syn2},
 {id:'SYN_03_PRONOUN_NO_ANTECEDENT',afterText:syn3},
];
const l02=R930.evaluateR923(complete,synths);
const l02Out={...l02,synthetic:{...l02.synthetic,rows:l02.synthetic.rows.map(r=>({id:r.id,caught:r.caught,brokenReferenceCount:r.brokenReferenceCount,broken:r.broken}))},
 synthTextSha256:synths.map(s=>({id:s.id,afterTextSha256:sha(s.afterText)}))};

// ---------- L-03 ----------
const stageName=s=>s==='generic'?'generic_revision':s==='contextual'?'contextual_revision':s;
const statusMap=new Map(aggregate.documents.map(d=>[`${d.sourceWork}::${d.stage}`,d.flattening.status]));
const docs=[];
complete.records.forEach(rec=>{
 ['draft','generic','contextual'].forEach(st=>{
  docs.push({id:`${rec.sourceWork}::${stageName(st)}`,text:rec[st].text,r928Status:statusMap.get(`${rec.sourceWork}::${stageName(st)}`)||null});
 });
});
const xaiFlat=R928.analyzeFlattening(xaiText);
docs.push({id:'XAI_2027::draft2_ko',text:xaiText,r928Status:xaiFlat.status});
const l03=R931.evaluateDocs(docs);
const l03Out={...l03,xai:{path:(path.isAbsolute(xaiPath)?path.relative(process.cwd(),xaiPath):xaiPath).split(path.sep).join('/'),chars:xaiText.length,textSha256:sha(xaiText),r928Axes:Object.fromEntries(Object.entries(xaiFlat.axes).map(([k,v])=>[k,v.status]))}};

// ---------- L-04 ----------
const pairs04=[
 {id:'DEV_SCENE_01::draft_to_generic',work:'DEV_SCENE_01',beforeText:scene.draft.text,afterText:scene.generic.text},
 {id:'DEV_SCENE_01::draft_to_contextual',work:'DEV_SCENE_01',beforeText:scene.draft.text,afterText:scene.contextual.text},
 {id:'261123::8O_to_8X',work:'261123',beforeText:o8,afterText:x8},
];
const l04=R932.evaluatePilot(pairs04,gold);
const compRatios=pairs04.map(p=>round(p.afterText.replace(/\s+/g,'').length/p.beforeText.replace(/\s+/g,'').length,4));
const l04Out={...l04,pairs:l04.pairs.map((p,i)=>({...p,compressionRatioNoSpace:compRatios[i],
 netLossRate:p.netLossRate})),pilotSources:{
  '261123_scene_page':'425ef561-cf92-819e-afb0-fe77551a3bb0',
  '261123_scene_title':'#261123 — MICRO-03 / SCENE-01 · PACE-03-r1 제8·15장 경쟁 개작',
  '8O_sha256':sha(o8),'8X_sha256':sha(x8),'8O_chars':o8.length,'8X_chars':x8.length}};

// ---------- L-05 ----------
const l05=R933.evaluateR923(complete,aggregate,manual);

// ---------- orthogonality with the R9.28 six axes ----------
function pearson(xs,ys){
 const n=xs.length;if(n<2)return null;
 const mx=xs.reduce((a,b)=>a+b,0)/n,my=ys.reduce((a,b)=>a+b,0)/n;
 const num=xs.reduce((a,b,i)=>a+(b-mx)*(ys[i]-my),0);
 const den=Math.sqrt(xs.reduce((a,b)=>a+(b-mx)**2,0)*ys.reduce((a,b)=>a+(b-my)**2,0));
 return den?round(num/den,3):null;
}
const aggByKey=new Map(aggregate.documents.map(d=>[`${d.sourceWork}::${d.stage}`,d.flattening]));
const axisKeys=['sentence_length_cv','paragraph_length_cv','short_long_contrast','paragraph_end_function','ending_diversity','compression_boundary'];
function axisValue(flat,key){
 const ax=flat.axes[key];if(!ax)return null;
 if(key==='sentence_length_cv')return ax.cv;
 if(key==='paragraph_length_cv')return ax.cv;
 if(key==='short_long_contrast')return ax.longestShortRun;
 if(key==='paragraph_end_function')return ax.longestRun;
 if(key==='ending_diversity')return ax.typeCount;
 if(key==='compression_boundary')return ax.ratio;
 return null;
}
const pairOrder=l01.pairs.map(p=>`${p.sourceWork}::${p.stage}`);
const l01Rate=pairOrder.map(k=>l01.pairs.find(p=>`${p.sourceWork}::${p.stage}`===k).peakSurvivalRate);
const l05Rate=pairOrder.map(k=>l05.pairs.find(p=>`${p.sourceWork}::${p.stage}`===k).survivalRate);
const corr={l01VsR928:{},l05VsR928:{}};
axisKeys.forEach(k=>{
 const vals=pairOrder.map(key=>{const f=aggByKey.get(key);return f?axisValue(f,k):null;});
 corr.l01VsR928[k]=pearson(l01Rate,vals);
 corr.l05VsR928[k]=pearson(l05Rate,vals);
});
const l04NetLoss=l04.pairs.map(p=>p.netLossRate);
const l04VsCompression=pearson(l04NetLoss,compRatios);

const results={
 schema:'ksgt.l01-l05.results.v1',
 generatedAt:new Date().toISOString(),
 task:'KSGT L-01~L-05 경량 실측 실험 (R9.23 9편) — 모델 호출 0회 · GitHub 푸시 0 · Notion 수정 0',
 newModelCalls:0,rawTextIncluded:false,
 sources:{
  r923_zip_id:'1jcrvtyllt6rjxSVJ1DGq2HWWhUfOF_q6',r923_zip_sha256:zipSha,r923_complete_sha256:completeSha,
  r928_aggregate:'experiments/g10-p1/fixtures/r928_flattening_guard_r923_aggregate_v01.json',
  r928_aggregate_sha256:sha(read(aggPath)),manual_labels_sha256:sha(read(manualPath)),r932_gold_sha256:sha(read(goldPath)),
  xai_draft2_sha256:sha(xaiText),xai_draft2_chars:xaiText.length,
  connective_source:'slop_gate v1.1.0 rules_kr_en.json connectives_ko (18)',
 },
 experiments:{'L-01':l01,'L-02':l02Out,'L-03':l03Out,'L-04':l04Out,'L-05':l05},
 orthogonality:{
  note:'R9.28 6-axis values come from the r928 aggregate fixture. Pearson r over the 6 correction pairs (n=6) or 3 L-04 pilot pairs (n=3) is descriptive only.',
  l01VsR928:corr.l01VsR928,l05VsR928:corr.l05VsR928,
  l01VsL05:pearson(l01Rate,l05Rate),
  l04NetLossVsCompressionRatio:l04VsCompression,
  l04CompressionRatios:compRatios,l04NetLossRates:l04NetLoss,
  l02ConeSaturation:{changedPairs:l02.pairs.filter(p=>p.changedCount>0).map(p=>({pair:`${p.sourceWork}::${p.stage}`,coneSize:p.coneSize,changedCount:p.changedCount,changedShare:round(p.changedCount/p.coneSize,4)})),
   note:'coneSize equals the after-document sentence count in every changed pair'},
  l03Note:'9 R9.23 documents repeat no connective (all minSentenceGap null); only XAI draft 2 emits a warning; no variance to correlate',
 },
 verdicts:{}
};
fs.writeFileSync(outPath,JSON.stringify(results,null,2)+'\n');
console.log('wrote',outPath,fs.statSync(outPath).size,'bytes');
console.log('L-01',l01.verdict,l01.failMean,l01.warnMean,l01.difference,'agreement',l01.manualAgreement.agreement);
console.log('L-02',l02.verdict,'cleanFP',l02.cleanFalsePositives,'synth',l02.synthetic.hits+'/'+l02.synthetic.total,'meanCone',l02.meanConeSize);
console.log('L-03',l03.verdict,'warned',l03.warnedDocCount,'total',l03.warningsTotal,'pass',l03.passGroupSize);
console.log('L-04',l04.verdict,'netLoss',l04.netLossRate,'recall',l04.recall&&l04.recall.recall);
console.log('L-05',l05.verdict,l05.failMean,l05.warnMean,l05.difference,'kappa',l05.manualKappa&&l05.manualKappa.kappa,l05.manualKappa&&l05.manualKappa.degenerate);
console.log('corr L01 vs L05',results.orthogonality.l01VsL05);
console.log('corr L01 vs r928',JSON.stringify(results.orthogonality.l01VsR928));
console.log('corr L04 vs compression',l04VsCompression);
