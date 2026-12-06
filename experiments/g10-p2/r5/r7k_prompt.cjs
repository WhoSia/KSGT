'use strict';
const works=require('./r7k_cases.json');
const arms=['GIVEN','ABSENT','COMPETING'];
const system='한국어 글쓰기 작업입니다. 원천의 확정된 사실과 허용 범위를 지켜 독자의 목적과 장르에 맞는 자연스러운 글을 작성하세요. 제공하지 않은 사실을 확정하지 마세요.';
function messages(w,arm){if(!arms.includes(arm))throw Error('BAD_ARM');const source=[w.genre,w.goal,'확정된 사실:',...w.facts,'허용 범위:',w.license].join('\n');return [{role:'system',content:system},{role:'user',content:source+'\n독자가 먼저 읽는 실제 앞 문단:\n'+w.prefix[arm]+'\n이 앞 문단 바로 뒤에 붙일 완성 원고만 작성하세요. 독자는 앞 문단과 이번 원고를 함께 읽습니다. 전체 글에서 필요한 사실을 정확히 전달하되 불필요한 중복과 근거 없는 설명을 피하세요. 제목, 평가, 계획은 출력하지 마세요.'}];}
function schedule(){return works.flatMap((w,i)=>arms.slice(i).concat(arms.slice(0,i)).map(arm=>({id:w.id+'__'+arm,work:w.id,arm,source:w})));}module.exports={works,arms,messages,schedule};
