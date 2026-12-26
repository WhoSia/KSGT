'use strict';
/* R9.27 Hugging Face Korean corpus candidate admission gate (metadata-only manifest).
 * Deterministic allowlist, provenance, access and field-boundary checks. No text ingestion,
 * no network call, no training permission: an admitted candidate is method-development
 * material only and feeds the existing R9.16 provenance record through adapterRecord().
 */
const crypto=require('node:crypto'),fs=require('node:fs');
const MANIFEST_SCHEMA='ksgt.r927.hf-corpus-candidate-manifest.v1';
const AGGREGATE_SCHEMA='ksgt.r927.hf-corpus-admission-aggregate.v1';
const PERMISSIVE_LICENSES=new Set(['cc0-1.0','cc-by-4.0','cc-by-3.0','cc-by-2.0','cc-by-sa-4.0','cc-by-sa-3.0','mit','apache-2.0']);
const ADMITTED_SOURCE_KINDS=new Set(['HUMAN_WRITTEN','HUMAN_SUMMARY','HUMAN_AUTHORED_PUBLIC_DOMAIN']);
const ALLOWED_TERMS_RISK=new Set(['NONE','ATTRIBUTION_OR_SHAREALIKE']);
const MAX_CONFIG_BYTES=50*1024*1024*1024;
const DECISIONS=['ADMIT_METHOD_DEV','HOLD','REJECT'];
const PASS='PASS',WARN='WARN',FAIL='FAIL';
const HEX40=/^[0-9a-f]{40}$/;

function sha256(text){return crypto.createHash('sha256').update(String(text)).digest('hex');}
function has(list,v){return Array.isArray(list)&&list.includes(v);}

function evaluateCandidate(c){
 if(!c||typeof c.id!=='string'||!c.id.trim())throw Error('CANDIDATE_REQUIRED');
 const checks=[];
 const add=(rule,status,code)=>checks.push(code?{rule,status,code}:{rule,status});
 if(typeof c.license==='string'&&PERMISSIVE_LICENSES.has(c.license))add('LICENSE_ALLOWLIST',PASS);
 else add('LICENSE_ALLOWLIST',FAIL,'LICENSE_NOT_ALLOWLISTED');
 if(typeof c.licenseEvidenceUrl==='string'&&c.licenseEvidenceUrl.startsWith('https://'))add('LICENSE_EVIDENCE',PASS);
 else add('LICENSE_EVIDENCE',FAIL,'NO_LICENSE_EVIDENCE_URL');
 if(c.gated===true||c.private===true)add('OPEN_ACCESS',FAIL,'GATED_OR_PRIVATE');
 else add('OPEN_ACCESS',PASS);
 if(Array.isArray(c.languages)&&c.languages.length)add('KOREAN_LANGUAGE',has(c.languages,'ko')?PASS:FAIL,has(c.languages,'ko')?null:'NO_KOREAN_LANGUAGE_TAG');
 else add('KOREAN_LANGUAGE',WARN,'LANGUAGE_TAG_UNVERIFIED');
 if(typeof c.revision==='string'&&HEX40.test(c.revision))add('REVISION_PIN',PASS);
 else add('REVISION_PIN',FAIL,'NO_REVISION_PIN');
 if(typeof c.totalRows==='number'&&c.totalRows>0)add('ROW_COUNT',PASS);
 else if(c.totalRows===0)add('ROW_COUNT',FAIL,'ZERO_ROWS');
 else add('ROW_COUNT',WARN,'ROWS_UNVERIFIED');
 if(ADMITTED_SOURCE_KINDS.has(c.sourceKind))add('PROVENANCE',PASS);
 else add('PROVENANCE',WARN,'SYNTHETIC_OR_MIXED_PROVENANCE');
 if(ALLOWED_TERMS_RISK.has(c.termsRisk))add('TERMS_RISK',PASS);
 else add('TERMS_RISK',WARN,'TERMS_RISK_OPEN');
 if(typeof c.configBytes==='number'&&c.configBytes>MAX_CONFIG_BYTES)add('CONFIG_SIZE',WARN,'CONFIG_TOO_LARGE');
 else add('CONFIG_SIZE',PASS);
 const admitted=Array.isArray(c.admittedFields)?c.admittedFields:[];
 if(admitted.length)add('ADMITTED_FIELDS',PASS);else add('ADMITTED_FIELDS',WARN,'NO_ADMITTED_FIELDS');
 const overlap=admitted.filter(f=>has(c.aiAnnotatedFields,f));
 if(overlap.length)add('AI_ANNOTATION_BOUNDARY',FAIL,'AI_ANNOTATED_FIELD_ADMITTED');
 else add('AI_ANNOTATION_BOUNDARY',PASS);
 if(c.probeRow&&c.probeRow.available===true)add('PROBE_ROW',PASS);
 else add('PROBE_ROW',WARN,'PROBE_ROW_UNAVAILABLE');
 const failed=checks.some(x=>x.status===FAIL),warned=checks.some(x=>x.status===WARN);
 const decision=failed?'REJECT':(warned?'HOLD':'ADMIT_METHOD_DEV');
 return {id:c.id,decision,checks,reasons:checks.filter(x=>x.status!==PASS).map(x=>x.code||x.status)};
}

function validateManifest(manifest){
 const errors=[];
 if(!manifest||typeof manifest!=='object'||manifest.schema!==MANIFEST_SCHEMA)errors.push('MANIFEST_SCHEMA_MISMATCH');
 if(!manifest||!Array.isArray(manifest.candidates)||!manifest.candidates.length)errors.push('CANDIDATES_REQUIRED');
 const ids=new Set();
 for(const c of (manifest&&manifest.candidates||[])){
  if(!c||typeof c.id!=='string'||!c.id.trim()){errors.push('CANDIDATE_ID_REQUIRED');continue;}
  if(ids.has(c.id))errors.push('DUPLICATE_CANDIDATE_ID:'+c.id);
  ids.add(c.id);
 }
 return {ok:errors.length===0,errors};
}

function adapterRecord(c,sample){
 if(!c||typeof c.id!=='string'||!c.id.trim())throw Error('CANDIDATE_REQUIRED');
 if(!sample||typeof sample!=='object')throw Error('SAMPLE_REQUIRED');
 for(const k of ['workId','text','genre','split'])if(typeof sample[k]!=='string'||!sample[k].trim())throw Error('SAMPLE_'+k+'_REQUIRED');
 if(sample.train===true)throw Error('TRAINING_NOT_ALLOWED_BY_ADMISSION');
 return {datasetId:c.id,workId:sample.workId,text:sample.text,genre:sample.genre,split:sample.split,
  permission:'RESEARCH_ONLY',permissionEvidenceId:c.licenseEvidenceUrl,license:c.license||null,
  revision:c.revision||null,sourceKind:c.sourceKind||null,admittedFields:Array.isArray(c.admittedFields)?[...c.admittedFields]:[]};
}

function aggregate(manifest){
 const shape=validateManifest(manifest);
 if(!shape.ok)throw Error('MANIFEST_INVALID:'+shape.errors[0]);
 const rows=manifest.candidates.map(evaluateCandidate);
 const counts={ADMIT_METHOD_DEV:0,HOLD:0,REJECT:0};
 for(const r of rows)counts[r.decision]++;
 return {schema:AGGREGATE_SCHEMA,manifestSchema:manifest.schema,manifestSha256:sha256(JSON.stringify(manifest)),
  rule:{permissiveLicenses:[...PERMISSIVE_LICENSES].sort(),admittedSourceKinds:[...ADMITTED_SOURCE_KINDS].sort(),
   allowedTermsRisk:[...ALLOWED_TERMS_RISK].sort(),maxConfigBytes:MAX_CONFIG_BYTES},
  candidateCount:rows.length,counts,rows,liveCalls:0,rawTextIncluded:false};
}

function main(){
 const args=process.argv.slice(2),get=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null;};
 const manifestPath=get('--manifest'),outPath=get('--out');
 if(!manifestPath){process.stderr.write('usage: node r927_hf_corpus_admission_v01.cjs --manifest FILE --out FILE\n');process.exitCode=2;return;}
 const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 const payload=JSON.stringify(aggregate(manifest),null,2)+'\n';
 if(outPath)fs.writeFileSync(outPath,payload);else process.stdout.write(payload);
}

module.exports={MANIFEST_SCHEMA,AGGREGATE_SCHEMA,PERMISSIVE_LICENSES,ADMITTED_SOURCE_KINDS,ALLOWED_TERMS_RISK,
 MAX_CONFIG_BYTES,DECISIONS,PASS,WARN,FAIL,sha256,evaluateCandidate,validateManifest,adapterRecord,aggregate};

if(require.main===module)main();
