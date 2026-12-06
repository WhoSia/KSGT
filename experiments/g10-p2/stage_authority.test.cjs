"use strict";
const {test}=require("node:test"),a=require("node:assert/strict"),s=require("../../CURRENT_STAGE.json");

test("approved G10-P2 title and evidence scope remain open",()=>{
 a.equal(s.current_stage,"G10-P2");
 a.equal(s.status,"OPEN_R7K_DEVELOPMENT_COMPLETE_QUALITY_HOLD");
 a.equal(s.official_name,"KSGT Generation X G10-P2 — Reader-State-Coupled Korean Writing Architecture: Source-Grounded Discourse Dynamics, Adaptive Realization & Human-Validated Quality–Cost Trade-offs");
 a.equal(s.canonical_notion_id,"41fef561-cf92-8105-a17b-c0c33a9701bc");
});
test("P1 authority and R4a historical stage explicitly preserved",()=>{
 a.equal(s.historical_g10_p1_authority.actual_new_g10_model_generations,295);
 a.equal(s.historical_g10_p1_authority.independent_korean_reader_preference,0);
 a.equal(s.historical_g10_p1_authority.validated_prose_quality_gain,"NONE_PROVEN_GLOBAL_OR_LOCAL");
 a.equal(s.historical_g10_p2_r4a_latest_experiment.identifier,"G10-P2 R4a");
 a.equal(s.historical_g10_p2_r4a_latest_experiment.totalProviderCalls,60);
 a.equal(s.historical_g10_p2_r4a_latest_experiment.tokensTotal,49978);
});
test("P2 cumulative model calls count R2/R2b/R4a/R4b/R5a/R5b once, never read-only recovery",()=>{
 const c=s.current_authority;
 a.equal(c.new_g10_p2_r2_extractor_calls,80);
 a.equal(c.new_g10_p2_r2b_extractor_calls,48);
 a.equal(c.r3_new_provider_calls,0);
 a.equal(c.r4a_provider_calls,60);
 a.equal(c.r4b_real_provider_calls,20);
 a.equal(c.r5a_real_provider_calls,40);
 a.equal(c.r5a_real_independent_reader_ratings,0);
 a.equal(c.r5a_independent_source_audits,0);
 const legacy=80+48+0+60+20+40+(c.r5b_new_writer_provider_calls||0)+(c.r5c_real_provider_calls||0)+(c.r5d_real_provider_calls||0)+(c.r5f_real_provider_calls||0)+(c.r5g_real_provider_calls||0)+(c.r5h_real_provider_calls||0)+(c.r5i_new_provider_calls||0);
 a.equal(legacy,340);
 const r=c.r6_call_reconciliation;
 a.equal(r.base_r5i,legacy);
 a.equal(r.runs.length,27);
 a.equal(new Set(r.runs.map(x=>x.run)).size,27);
 a.equal(r.runs.find(x=>x.run===46000261677).id,"R6o");
 a.ok(r.runs.every(x=>Number.isSafeInteger(x.calls)&&x.calls>0));
 a.equal(r.incremental_calls,r.runs.reduce((n,x)=>n+x.calls,0));
 a.equal(r.incremental_calls,360);
 a.equal(c.real_provider_model_calls,legacy+r.incremental_calls);
 a.equal(s.latest_experiment.newModelCalls,20);
 a.equal(s.latest_experiment.posthocReplayNewModelCalls,0);
 a.equal(s.latest_experiment.stageCumulativeModelCalls,208);
 a.equal(c.trained_new_models,0);
});
test("strict fixed before-quote result and separate posthoc adapter result both recorded",()=>{
 const c=s.current_authority;
 a.equal(c.r4b_strict_exact_quote_patch_applied,3);
 a.equal(c.r4b_posthoc_whitespace_aligned_patch_applied,6);
 a.equal(c.r4b_posthoc_edge_space_rescues,3);
 a.equal(c.r4b_rewrite_target_quote_removed,6);
 a.equal(s.latest_experiment.strictSpanRemoved,3);
 a.equal(s.latest_experiment.posthocEdgeAlignedSpanRemoved,6);
 a.equal(s.latest_experiment.notIndependentHeldout,true);
});
test("distinct reader and auditor forms prepared but zero independent human responses",()=>{
 const c=s.current_authority;
 a.equal(c.r4b_reader_form_count,4);
 a.equal(c.r4b_auditor_form_count,4);
 a.equal(c.r4b_human_forms_unique_source_works,4);
 a.equal(c.real_independent_korean_reader_ratings,0);
 a.equal(c.source_fidelity_independent_gold,0);
 a.equal(s.latest_experiment.independentReaderRatings,0);
 a.equal(s.latest_experiment.independentSourceAuditRatings,0);
 a.equal(s.latest_experiment.semanticallyVerifiedWholeTextGain,"NONE_PROVEN");
 a.equal(c.complete_korean_prose_quality_advantage,"UNOBSERVED");
});
test("R5 prospective design is not mislabelled as a completed model experiment",()=>{
 a.equal(s.current_authority.r5_prospective_protocol_present,true);
 a.equal(s.latest_experiment.identifier,"G10-P2 R4b.1");
 a.match(s.next_scientific_action,/DATA_FIRST/);
 a.equal(s.operating_constitution.fresh_recruitment_authorized,false);
 a.equal(s.operating_constitution.elicited_packet_default,false);
 a.equal(s.operating_constitution.population_preference,"UNESTABLISHED_NOT_MAINLINE_GATE");
});

test("P3 proposal and inherited holds do not change stage authority",()=>{
 a.equal(s.current_stage,"G10-P2");
 a.equal(s.proposed_next_stage.identifier,"G10-P3");
 a.equal(s.proposed_next_stage.status,"PROPOSAL_ONLY_NO_PROMOTION");
 a.equal(s.historical_g10_p1_p2_proposal.identifier,"G10-P2");
 a.equal(s.historical_g10_p2_r5i_stage_snapshot.provider_calls,340);
 a.equal(s.current_authority.rights_scope_status,"HOLD");
 a.equal(s.historical_r6xy_development.r6y_calls,0);
 a.equal(s.historical_r6z_development.r6z_calls,4);
 a.equal(s.historical_r7a_development.r7a_calls,18);
 a.equal(s.historical_r7bc_development.r7b_calls,24);
 a.equal(s.historical_r7d_development.r7d_calls,24);
 a.equal(s.historical_r7ef_development.r7e_calls,16);
 a.equal(s.historical_r7ef_development.r7f_calls,8);
 a.equal(s.historical_r7bc_development.r7c_calls,16);
 a.equal(s.historical_r6z_development.r6z_run,46028384605);
 a.equal(s.historical_r7a_development.r7a_run,46029606917);
 a.equal(s.historical_r7bc_development.r7b_run,46030432309);
 a.equal(s.historical_r7d_development.r7d_run,46032006425);
 a.equal(s.historical_r7ef_development.r7e_run,46122629391);
 a.equal(s.historical_r7ef_development.r7f_run,46122900072);
 a.equal(s.historical_r7bc_development.r7c_run,46030763844);
 a.equal(s.latest_r6_development.quality_advantage,"UNESTABLISHED");
});

 test("gated review keeps all six dimensions and excludes blocked paths from Pareto frontier",()=>{const {frontier}=require("./r5/r7_review_policy.cjs"),r=require("./r5/r7_review_current.json"),v=frontier(r);a.deepEqual(v.frontier,["expressive_generation","native_trace_reconstruction"]);a.equal(v.promotionAllowed,false);a.ok(v.held.some(x=>x.id==="independent_reader"&&x.gate==="DEFER"));const x=structuredClone(r);x.candidates.push({id:"inferior",scores:[0,0,0,0,0,0],gate:"ACTIONABLE"});a.ok(frontier(x).dominated.includes("inferior"));x.candidates[0].scores[0]=1.1;a.throws(()=>frontier(x),/BAD_CANDIDATE/);});

 test("research constitution forbids automatic human-recruitment and packet activation",()=>{const p=s.operating_constitution,r=require("./r5/r7_review_current.json");a.equal(p.fresh_recruitment_authorized,false);a.equal(p.elicited_packet_default,false);a.equal(p.reader_packet_status,"HISTORICAL_NOT_FOR_DISTRIBUTION");a.equal(p.cross_disciplinary_theory_required,true);a.equal(p.commit_target_per_substantive_research_loop,30);a.equal(p.extended_research_commit_target,100);a.equal(r.candidates.find(x=>x.id==="reader_outcome_packet").gate,"STOP");a.equal(r.gates.freshRecruitmentAuthorized,false);});

test("R7h scoped live evidence and optional joint branching",()=>{const d=s.historical_r7h_development,r=require("./r5/r7_review_current.json");a.equal(d.r7h_calls,12);a.equal(d.r7h_run,46127879614);a.equal(d.r7h_tokens,d.separate_tokens+d.joint_tokens);a.equal(d.continuations,16);a.equal(d.quality_advantage,"UNESTABLISHED");a.equal(r.candidates.find(x=>x.id==="joint_branch_generation").gate,"DEFER");a.equal(s.current_authority.real_provider_model_calls,700);});

test("R7i failures are counted but never promoted to complete outputs",()=>{const d=s.historical_r7i_development,c=s.current_authority.r6_call_reconciliation;a.equal(d.r7i_truncated_calls,1);a.equal(d.r7i2_calls,16);a.equal(d.r7i2_tokens,d.plan_tokens+d.draft_tokens);a.equal(d.finals,8);a.equal(c.runs.find(x=>x.id==="R7i").metadata,"FAILED_TRUNCATED_ACTUAL_PROVIDER_RESPONSE_RECEIPT_REPLAY");a.equal(d.quality_advantage,"UNESTABLISHED");});

test("R7j negative prompt result retains the direct rival and study authority",()=>{const d=s.historical_r7j_development,c=s.current_authority.r6_call_reconciliation;a.equal(d.r7j_calls,8);a.equal(d.r7j_tokens,d.direct_tokens+d.relation_tokens);a.ok(d.relation_tokens>d.direct_tokens);a.equal(d.finals,8);a.equal(c.runs.find(x=>x.id==="R7j").run,47702562027);a.equal(d.quality_advantage,"UNESTABLISHED");a.equal(s.operating_constitution.passive_study_first,true);a.equal(s.operating_constitution.study_note_authority,"STUDIED_NOT_MODEL_TRAINING");});

test("R7k reader-visible context contrast and finite support scope remain distinct",()=>{const d=s.latest_r6_development,c=s.current_authority.r6_call_reconciliation;a.equal(d.r7k_calls,9);a.equal(d.r7k_tokens,d.given_tokens+d.absent_tokens+d.competing_tokens);a.equal(d.finals,9);a.equal(c.runs.find(x=>x.id==="R7k").run,47703967294);a.equal(d.finite_context_cases,32768);a.equal(d.false_intersection_passes,9424);a.equal(d.quality_advantage,"UNESTABLISHED");});
