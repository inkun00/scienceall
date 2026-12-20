import React,{useState} from 'react';

const facts={
  cells:['세포의 경계와 핵 찾기','40배에서 관찰할 곳을 가운데에 놓고 배율을 높여 초점을 다시 맞춰요. 양파 표피에서 작은 칸의 두꺼운 경계는 세포벽이고, 칸 안의 진하게 물든 둥근 부분은 핵이에요. 세포벽 안쪽에는 세포막이 있어요. 이 표본에서는 둘을 따로 구별하기 어려워요.'],
  roots:['뿌리의 역할과 비교 조건','두 표본 모두 물에 담그고 한쪽만 뿌리로 물이 들어가지 못하게 막았어요. 두 컵에서 증발한 양이 같다면 물이 더 줄어든 까닭은 무엇일까요? 뿌리털은 물과 닿는 면적을 넓혀요. 뿌리는 식물을 지탱하고 당근처럼 양분을 저장하기도 해요.'],
  stems:['색 물이 지나간 자리','줄기는 식물을 지탱하고 물과 양분이 이동하는 길이 돼요. 색 물 실험에서 직접 확인하는 것은 물의 이동이에요. 감자처럼 양분을 저장하는 줄기도 있어요.'],
  leaves:['빛과 녹말 비교 실험 · 증산과 광합성','물이 잎의 기공 등을 통해 수증기로 빠져나가는 증산 작용은 뿌리에서 잎까지 물이 이동하는 데 도움을 줘요. 물방울 관찰과 별개로 잎에서 양분이 만들어지는 조건을 알아봐요.'],
  'flower-fruit':['꽃가루받이와 여러 식물 소개 자료 만들기','토마토꽃의 꽃받침과 꽃잎, 수술과 암술을 찾아봐요. 수술에서 나온 꽃가루가 암술머리에 옮겨 붙는 것을 꽃가루받이라고 해요. 이후 수정이 이루어지면 밑씨는 씨로, 암술의 아랫부분은 열매로 자라요.']
};

function Starch({onCompare}){
  const [light,setLight]=useState([true,false]);
  const [prepared,prepare]=useState(false);
  const [tested,test]=useState([false,false]);
  function change(next){setLight(next);prepare(false);test([false,false]);}
  function detect(i){
    const next=tested.map((v,j)=>j===i||v);
    test(next);
    if(next.every(Boolean)&&light[0]!==light[1])onCompare(light[0]);
  }
  return <>
    <p>미리 어둠에 두어 녹말이 거의 없는 같은 식물의 비슷한 잎 두 장이에요. 물과 이산화 탄소는 충분하고 온도와 시간은 같아요. 빛 조건을 바꾸면 새 잎으로 다시 시작해요.</p>
    <button type="button" disabled={prepared} onClick={()=>prepare(true)}>몇 시간 뒤 · 선생님이 탈색하고 헹군 잎 받기</button>
    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
      {light.map((lit,i)=>{
        const name=['가','나'][i];
        const color=tested[i]?(lit?'#202350':'#ae7023'):prepared?'#e6dfbc':'#579946';
        return <div key={name}>
          <label>잎 {name} <select value={+lit} onChange={e=>change(light.map((v,j)=>i===j?e.target.value==='1':v))}>
            <option value="1">빛 받기</option><option value="0">빛 가리기</option>
          </select></label>
          <svg aria-hidden="true" viewBox="0 0 120 64" style={{display:'block',width:'100%',maxWidth:160}}>
            <path fill={color} stroke="#436152" d="M10 54 Q18 0 108 6 Q85 69 10 54Z"/>
            <path fill="none" stroke="#83966d" strokeWidth="2" d="M3 58L103 9M30 44L38 22M48 36L83 35M61 29L67 14"/>
          </svg>
          <button type="button" disabled={!prepared||tested[i]} onClick={()=>detect(i)}>{name}에 검출액 떨어뜨리기</button>
          <p role="status">{tested[i]?lit?'청람색 · 녹말 검출':'황갈색 유지 · 녹말 미검출':prepared?'탈색한 잎':'처리 전'}</p>
        </div>
      })}
    </div>
    <p>검출액은 아이오딘-아이오딘화 칼륨 용액이에요. 색은 모형의 예상 결과예요.</p>
    {tested.every(Boolean)&&<p role="status">{light[0]===light[1]?'둘 다 같은 조건이에요. 한쪽만 가리고 다시 비교해요.':'빛을 받은 잎에서만 녹말을 확인했어요. 식물이 빛에너지를 이용해 물과 이산화 탄소로 양분을 만드는 작용이 광합성이에요. 만들어진 양분의 일부는 녹말로 저장되고 일부는 줄기를 통해 다른 부분으로 이동해요.'}</p>}
    <button type="button" onClick={()=>change([true,false])}>빛 조건 초기화</button> <small>성공한 비교 기록은 남아요. 실험 전체를 초기화하면 지워져요.</small>
  </>;
}

function PlantCard({entries}){
  const [plant,pick]=useState('당근 · 굵은 뿌리에 양분을 저장해요.');
  const [note,write]=useState('');
  const card=['식물의 생김새와 하는 일','토마토 · '+entries.join(' → '),'나의 관찰과 설명 · '+note.trim(),plant].join('\n');
  return <>
    <p>꽃과 두 열매를 관찰하고 토마토의 씨가 생기는 과정과 하는 일을 적어요. 다른 식물의 특징을 골라 소개 자료를 만들고 친구에게 설명해요.</p>
    <label>비교 식물 <select value={plant} onChange={e=>pick(e.target.value)}>
      <option>당근 · 굵은 뿌리에 양분을 저장해요.</option>
      <option>선인장 · 두꺼운 초록색 줄기에 물을 저장해요.</option>
    </select></label>
    <label>토마토 관찰과 설명 <textarea maxLength={400} value={note} onChange={e=>write(e.target.value)}/></label>
    {entries.every(Boolean)&&note.trim()&&<a href={'data:text/plain;charset=utf-8,'+encodeURIComponent(card)} download="식물-소개.txt">식물 소개 자료 저장</a>}
  </>;
}

export function PlantNotes({quest,entries,onCompare,controls}){
  const [trial,reset]=React.useReducer(n=>n+1,0);
  React.useEffect(()=>{
    const scene=controls.current;
    scene?.connectNotesReset(reset);
    return ()=>scene?.connectNotesReset(null);
  },[controls]);
  const [title,body]=facts[quest];
  return <details className="air-scale-guide">
    <summary>{title}</summary><p>{body}</p>
    {quest==='leaves'&&<Starch key={trial} onCompare={onCompare}/>}
    {quest==='flower-fruit'&&<PlantCard key={trial} entries={entries}/>}
  </details>;
}
