import React, { useState } from 'react';
import { Icon } from './icons.jsx';
import { preference, hasTemporaryChoice, chooseFluid, labels, resolveQuality } from './physics/fluidQuality.js';
import './fluidControl.css';

export function FluidControl(){
  const [choice,setChoice]=useState(preference);
  const [saved,setSaved]=useState(()=>!hasTemporaryChoice());
  const hints={
    auto:'이 기기에서는 '+labels[resolveQuality('auto')]+' 단계로 시작해요. 느려지면 물결 계산을 줄여요.',
    light:'느린 기기에서 물결과 물튀김을 줄여요.',
    standard:'물결과 물방울을 균형 있게 표현해요.',
    high:'물결과 물튀김을 세밀하게 표현해요. WebGPU가 없으면 CPU로 계산해요.',
  };
  return <fieldset className="fluid-control" aria-describedby="fluid-help">
    <legend><Icon name="waves" size={18}/>유체 구현 정도</legend>
    <div className="fluid-options">{Object.entries(labels).map(([key,label])=>
      <label key={key}>
        <input type="radio" name="fluid-quality" value={key} checked={key===choice}
          onChange={()=>{setSaved(chooseFluid(key));setChoice(key);}}/>
        <span>{label}</span>
      </label>)}</div>
    <p id="fluid-help" role="status">{hints[choice]} {saved?'다음 실험부터 적용돼요.':'저장할 수 없어 이 탭에서만 적용돼요.'}</p>
  </fieldset>;
}
