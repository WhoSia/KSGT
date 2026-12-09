'use strict';
const works=require('./r7j_cases.json');
const arms=['DIRECT','RELATION'];
const system='한국어 글쓰기 작업을 합니다. 확정된 사실과 허용된 추론·창작 범위를 지키면서 독자의 목적과 장르에 맞는 자연스러운 원고를 작성하세요. 제공하지 않은 사실을 임의로 확정하지 마세요.';
function messages(w,arm){if(!arms.includes(arm))throw Error('BAD_ARM');const source=[w.genre,w.goal,'확정된 사실:',...w.facts,'허용 범위:',w.license].join('\n');const shared='\n사건과 관계를 문맥에서 이해할 수 있게 쓰고, 불필요한 해설이나 반복적인 요약은 피하세요. 160~300자 정도의 완성 원고만 작성하세요. 제목, 계획, 평가, 메타 설명은 출력하지 마세요.';const intervention=arm==='RELATION'?'\n반복되는 대상이나 표현이 앞뒤 맥락에서 맡는 역할을 각각 파악하고, 그 관계의 변화를 구체적인 장면이나 근거 있는 비교로 실현하세요. 새 사건이나 원인을 덧붙여 관계를 만들지 마세요. 설명문에서는 필요한 관계를 직접 밝혀도 됩니다.':'';return [{role:'system',content:system},{role:'user',content:source+intervention+shared}];}
function schedule(){return works.flatMap((w,i)=>(i%2?arms.slice().reverse():arms).map(arm=>({id:w.id+'__'+arm,work:w.id,arm,source:w})));}module.exports={works,arms,messages,schedule};
