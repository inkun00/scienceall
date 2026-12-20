import React,{useState} from 'react';
import {town,rain,river,plan} from '../physics/fieldEvidence.js';

const source='https://www.kma.go.kr/kma/servlet/NeoboardProcess?bid=press&callback=https%3A%2F%2Fwww.kma.go.kr%2Fkma%2Fnews%2Fpress.jsp&fno=3&k=ATC202501090914273_5224b681-109f-4180-9e3b-70b8308abec0.pdf&mode=download&num=1194448&ses=USERSESSION';
const topics={
  [town]:{
    title:'미래의 더위 · 쉼터 회의',
    data:'2024년 우리나라 연평균 기온은 14.5 °C였어요. 평년(1991~2020년)보다 2.0 °C 높았어요.',
    context:'기온은 공기의 온도예요. 실험대에서 잰 것은 특정 시각에 가정한 지표의 온도예요. 전국 연평균 기온과 바로 비교할 수 없어요.',
    debate:'더운 날이 잦아진다면 어느 길에 그늘이 필요할까요? 나무가 자랄 시간과 햇빛을 원하는 주민 의견도 있어요. 차양과 나무의 장단점을 토의해요.'
  },
  [rain]:{
    title:'미래의 큰비 · 빗물 정원 회의',
    data:'2024년 7~9월 우리나라 관측 지점 16곳에서 한 시간에 100 mm 이상의 비가 내린 기록이 있어요.',
    context:'비의 깊이는 mm로, 물의 부피는 L로 나타내요. 1 m²에 30 mm가 내리면 30 L예요. 모형에서 비가 내리는 시간은 줄였어요. 실제로는 흙이 이미 젖어 있으면 물이 덜 스며들 수 있어요.',
    debate:'짧은 시간에 큰비가 반복되면 어디가 위험할까요? 정원과 보행로에 필요한 면적, 유지 비용도 고려해 친구와 설계를 비교해요.'
  },
  [river]:{
    title:'현장 조사로 만나는 직업',
    context:'측량 기사는 같은 위치의 자동 레벨로 읽은 두 표척의 눈금 차이로 높이를 비교해요. 생태 해설사는 발자국을 살펴 주변 생물을 소개해요. 흔적 하나로 종류를 확정할 수는 없어요. 양식장 관리자는 물고기가 살기 알맞은지 알아보려고 수온 등 여러 자료를 살펴요.',
    debate:'다큐멘터리 연출자가 이 하천을 소개하려면 누구에게 어떤 자료를 부탁하면 좋을까요? 같은 측정 결과를 다른 직업에서는 어떻게 쓸까요?',
    fields:['관심 있는 직업','관찰한 결과와 그 직업에서 쓰는 방법','더 필요한 자료와 그 까닭']
  },
  [plan]:{
    title:'나의 미래 직업 명함',
    context:'보드에서 고른 조사 역할과 다른 직업도 좋아요. 요리사는 온도에 따른 재료의 변화를, 무대 디자이너는 빛의 반사와 그림자를 이용해요.',
    debate:'기술이 발달하면 그 직업은 어떻게 달라질까요? 예를 들어 촬영용 드론을 쓰게 된 연출자는 바람과 비행 원리를 알아야 해요. 우리 마을 조사에 참여한다면 어떤 일을 맡을지도 소개해요.',
    fields:['내가 희망하는 직업','내가 쓸 과학 원리나 기술과 그 까닭','마을 문제 해결에 필요한 자료와 활용 방법','미래에 달라질 일과 지금부터 준비할 일']
  }
};

function Worksheet({q,labels,entries,ready}){
  const {title,data,context,debate,fields=['앞으로 생길 수 있는 문제와 근거','모형의 결과를 활용한 해결 방법','과학만으로 해결하기 어려운 점과 다른 의견']}=topics[q];
  const [answers,write]=useState({});
  const parts=fields.map((label,i)=>[label,answers[i]?.trim()||'']);
  const complete=parts.every(([,v])=>v);
  const file=[title,...(data?[data,'기상청 2024년 연 기후특성 · '+source]:[]),context,debate,
    '과학 탐정 · 모형 활동 기록',...entries.map((entry,i)=>labels[i]+' · '+entry),
    ...parts.map(([label,v])=>label+'\n'+v)].join('\n\n');
  return <>
    {data&&<><p><strong>기상청 관측 자료</strong> {data}</p>
      <a href={source} target="_blank" rel="noreferrer">기상청 2024년 연 기후특성 · 1쪽</a>
      <p>한 해의 기록으로 우리 마을의 미래를 단정할 수 없어요. 아래 모형 자료와 구분해요.</p></>}
    <p>{context}</p><p>{debate}</p>
    <p>실험 수첩과 함께 발표 자료를 만들어요. 이름과 연락처는 적지 않아요.</p>
    {fields.map((label,i)=><label key={label} style={{display:'block',marginBlock:8}}>{label}
      <textarea style={{display:'block',width:'100%',boxSizing:'border-box'}} maxLength={q===plan&&!i?40:300} value={answers[i]||''}
        onChange={e=>write({...answers,[i]:e.target.value})}/>
    </label>)}
    {complete&&<article style={{background:'#10364a',padding:'1rem',borderRadius:12,overflowWrap:'anywhere'}}>
      <strong style={{color:'#96f4d4'}}>{q===plan?parts[0][1]:title}</strong>
      {parts.slice(q===plan?1:0).map(([label,v])=><p key={label} style={{color:'white',whiteSpace:'pre-wrap'}}>{label}<br/>{v}</p>)}
    </article>}
    {ready&&complete?<a download={title+'.txt'} href={'data:text/plain;charset=utf-8,'+encodeURIComponent(file)}>발표 자료 저장</a>:
      <p>모형의 비교 또는 조사안을 완성하고 위 칸을 채우면 저장할 수 있어요.</p>}
    <p>보드나 비교 기록만 지워도 글은 남아요. 처음 자리로 돌아가거나 나가기 전에 파일로 저장하고 친구에게 소개해요. 서로 다른 의견이 나오면 어떤 자료를 더 모아야 할지 이야기해요.</p>
  </>;
}

export function CareerSheet({q,controls,...rest}){
  const [trial,clear]=React.useReducer(n=>n+1,0);
  React.useEffect(()=>{
    const live=controls.current;
    live?.connectWorksheet(clear);
    return ()=>live?.connectWorksheet(null);
  },[controls]);
  return <details className="air-scale-guide">
    <summary>{topics[q].title}</summary>
    <Worksheet key={trial} q={q} {...rest}/>
  </details>;
}
