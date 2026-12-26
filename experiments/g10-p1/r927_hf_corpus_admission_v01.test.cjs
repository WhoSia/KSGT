'use strict';
/* R9.27 Hugging Face Korean corpus candidate admission gate tests.
 * Synthetic candidates plus the committed 12-candidate metadata manifest; no network call,
 * no dataset text and no provider key are needed.
 */
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const G=require('./r927_hf_corpus_admission_v01.cjs');
const R916=require('./r916_corpus_provenance_v01.cjs');
const manifestBytes=fs.readFileSync(path.join(__dirname,'fixtures','r927_hf_candidate_manifest_v01.json'));
const manifest=JSON.parse(manifestBytes.toString('utf8'));
const agg=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','r927_hf_admission_aggregate_v01.json'),'utf8'));
const byId=Object.fromEntries(agg.rows.map(r=>[r.id,r]));
const base={id:'synthetic/candidate',revision:'a'.repeat(40),gated:false,private:false,license:'mit',
 languages:['ko'],licenseEvidenceUrl:'https://huggingface.co/datasets/synthetic/candidate/raw/main/README.md',
 totalRows:100,configBytes:1024,sourceKind:'HUMAN_WRITTEN',termsRisk:'NONE',admittedFields:['text'],
 aiAnnotatedFields:[],probeRow:{available:true},checkedAt:'2026-12-26'};

test('the committed aggregate reproduces from the committed manifest and counts 3 admit, 7 hold, 2 reject',()=>{
 a.equal(agg.schema,'ksgt.r927.hf-corpus-admission-aggregate.v1');
 a.equal(agg.manifestSha256,G.sha256(JSON.stringify(manifest)));
 a.deepEqual(agg.counts,{ADMIT_METHOD_DEV:3,HOLD:7,REJECT:2});
 a.equal(agg.candidateCount,12);
 a.deepEqual(G.aggregate(manifest),agg);
 a.deepEqual([agg.liveCalls,agg.rawTextIncluded],[0,false]);
});

test('the twelve decisions match the preregistered table',()=>{
 const expected={ 'bltlab/lr-sum':'ADMIT_METHOD_DEV','wikimedia/wikipedia':'ADMIT_METHOD_DEV',
  'werty1248/Korean-1930-Novel-Scene-Summarize':'ADMIT_METHOD_DEV','HPLT/HPLT2.0_cleaned':'HOLD',
  'coastral/korean-writing-style-instruct':'HOLD','heegyu/open-korean-instructions':'HOLD',
  'heegyu/korean-petitions':'HOLD','daekeun-ml/naver-news-summarization-ko':'HOLD',
  'lcw99/wikipedia-korean-20240501':'HOLD','eliceai/korean-webtext-edu':'HOLD',
  'seyoungsong/Open-Korean-Historical-Corpus':'REJECT','hanjunlee/KoreanPartyPressRelease':'REJECT'};
 a.equal(Object.keys(expected).length,12);
 for(const [id,decision] of Object.entries(expected))a.equal(byId[id].decision,decision,id);
 a.deepEqual(byId['HPLT/HPLT2.0_cleaned'].reasons,['CONFIG_TOO_LARGE']);
 a.ok(byId['seyoungsong/Open-Korean-Historical-Corpus'].reasons.includes('LICENSE_NOT_ALLOWLISTED'));
 a.ok(byId['hanjunlee/KoreanPartyPressRelease'].reasons.includes('GATED_OR_PRIVATE'));
});

test('a non-allowlisted or missing license is rejected',()=>{
 const nc=G.evaluateCandidate({...base,license:'cc-by-nc-4.0'});
 a.equal(nc.decision,'REJECT');a.ok(nc.reasons.includes('LICENSE_NOT_ALLOWLISTED'));
 const missing=G.evaluateCandidate({...base,license:undefined});
 a.equal(missing.decision,'REJECT');a.ok(missing.reasons.includes('LICENSE_NOT_ALLOWLISTED'));
 a.equal(G.evaluateCandidate({...base,license:'cc0-1.0'}).decision,'ADMIT_METHOD_DEV');
 a.equal(G.evaluateCandidate({...base,license:'apache-2.0',termsRisk:'ATTRIBUTION_OR_SHAREALIKE'}).decision,'ADMIT_METHOD_DEV');
});

test('gated or private candidates are rejected',()=>{
 for(const patch of [{gated:true},{private:true}]){
  const r=G.evaluateCandidate({...base,...patch});
  a.equal(r.decision,'REJECT');a.ok(r.reasons.includes('GATED_OR_PRIVATE'));
 }
});

test('revision pin, license evidence URL and Korean language tag are checked',()=>{
 a.ok(G.evaluateCandidate({...base,revision:'abc123'}).reasons.includes('NO_REVISION_PIN'));
 a.ok(G.evaluateCandidate({...base,licenseEvidenceUrl:'ftp://x'}).reasons.includes('NO_LICENSE_EVIDENCE_URL'));
 a.equal(G.evaluateCandidate({...base,languages:['en']}).decision,'REJECT');
 a.ok(G.evaluateCandidate({...base,languages:['en']}).reasons.includes('NO_KOREAN_LANGUAGE_TAG'));
 const noLang=G.evaluateCandidate({...base,languages:[]});
 a.equal(noLang.decision,'HOLD');a.ok(noLang.reasons.includes('LANGUAGE_TAG_UNVERIFIED'));
});

test('admitting an AI-annotated field is a hard failure',()=>{
 const r=G.evaluateCandidate({...base,admittedFields:['text','scenario'],aiAnnotatedFields:['scenario','event']});
 a.equal(r.decision,'REJECT');a.ok(r.reasons.includes('AI_ANNOTATED_FIELD_ADMITTED'));
 const ok=G.evaluateCandidate({...base,admittedFields:['id','text'],aiAnnotatedFields:['scenario']});
 a.equal(ok.decision,'ADMIT_METHOD_DEV');
});

test('synthetic, mixed, open terms risk, unverified rows and oversized configs hold',()=>{
 a.deepEqual(G.evaluateCandidate({...base,sourceKind:'SYNTHETIC'}).reasons,['SYNTHETIC_OR_MIXED_PROVENANCE']);
 a.deepEqual(G.evaluateCandidate({...base,termsRisk:'UPSTREAM_PRESS_COPYRIGHT'}).reasons,['TERMS_RISK_OPEN']);
 a.deepEqual(G.evaluateCandidate({...base,totalRows:undefined}).reasons,['ROWS_UNVERIFIED']);
 a.deepEqual(G.evaluateCandidate({...base,configBytes:60*1024*1024*1024}).reasons,['CONFIG_TOO_LARGE']);
 a.deepEqual(G.evaluateCandidate({...base,admittedFields:[]}).reasons,['NO_ADMITTED_FIELDS']);
 a.deepEqual(G.evaluateCandidate({...base,probeRow:{available:false}}).reasons,['PROBE_ROW_UNAVAILABLE']);
 a.equal(G.evaluateCandidate({...base,totalRows:0}).reasons[0],'ZERO_ROWS');
 a.equal(G.evaluateCandidate({...base,totalRows:0}).decision,'REJECT');
});

test('adapterRecord feeds the R9.16 provenance gate with RESEARCH_ONLY and no training permission',()=>{
 const cand=manifest.candidates.find(c=>c.id==='bltlab/lr-sum');
 const rec=G.adapterRecord(cand,{workId:'voa-0001',text:'검증용 합성 레코드 문장이다.',genre:'news',split:'development'});
 a.deepEqual([rec.permission,rec.permissionEvidenceId],[ 'RESEARCH_ONLY',cand.licenseEvidenceUrl]);
 const row=R916.checkRecord(rec);
 a.equal(row.permission,'RESEARCH_ONLY');
 a.ok(row.normalizedTextSha256.length===64);
 a.equal(JSON.stringify(row).includes('검증용 합성 레코드'),false);
 a.throws(()=>G.adapterRecord(cand,{workId:'w',text:'t',genre:'g',split:'development',train:true}),/TRAINING_NOT_ALLOWED_BY_ADMISSION/);
 a.throws(()=>G.adapterRecord(cand,{workId:'w',text:'',genre:'g',split:'development'}),/SAMPLE_text_REQUIRED/);
});

test('the manifest stores hashes, lengths and a Hangul ratio, never corpus text',()=>{
 let longest=0,deepestProbeKeys=new Set();
 (function walk(x){ if(typeof x==='string'){longest=Math.max(longest,x.length);} else if(Array.isArray(x))x.forEach(walk); else if(x&&typeof x==='object')Object.keys(x).forEach(k=>walk(x[k])); })(manifest);
 a.ok(longest<300,`longest string ${longest}`);
 for(const c of manifest.candidates){
  for(const f of Object.values(c.probeRow.fields||{}))for(const k of Object.keys(f))deepestProbeKeys.add(k);
 }
 a.deepEqual([...deepestProbeKeys].sort(),['chars','hangulRatio','items','sha256'].sort());
 a.ok(manifest.candidates.every(c=>typeof c.revision==='string'&&c.revision.length===40));
});

test('validateManifest reports shape errors without throwing',()=>{
 a.deepEqual(G.validateManifest(manifest),{ok:true,errors:[]});
 a.equal(G.validateManifest({schema:'x',candidates:[]}).ok,false);
 const bad={schema:G.MANIFEST_SCHEMA,candidates:[{id:'a/b'},{id:'a/b'}]};
 a.ok(G.validateManifest(bad).errors.includes('DUPLICATE_CANDIDATE_ID:a/b'));
 a.throws(()=>G.aggregate({schema:'x',candidates:[]}),/MANIFEST_INVALID/);
});
