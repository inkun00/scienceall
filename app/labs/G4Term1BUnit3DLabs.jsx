import React, { useRef } from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons,record } from '../physics/g4Term1BUnit3d.js';

function Lab({quest,mountName,value,change}){
  const [title,guide,labels]=lessons[quest];
  const {entries}=record(quest,value);
  const slider=useRef(null);
  const loader=React.useCallback(async()=>{
    const runtime=await import('./g4Term1BUnit3dRuntime.js');
    return {[mountName]:(canvas,options)=>runtime[mountName](canvas,{...options,
      onReset(){if(slider.current)slider.current.value=0;}
    })};
  },[mountName]);
  const setting=quest==='pond-slide'?['focus','현미경 초점']:quest==='ground-alert'?['strength','흔들림 강도']:null;
  return <Matter3DShell {...{value,change,mountName}} loadRuntime={loader}
    ariaLabel={title+' 3D 실험대'} loadingText="실험 도구를 준비하고 있어요…" defaultHint={guide}
    guideItems={[guide]} logItems={Object.entries(labels).map(([id,label])=>({label,value:entries[id]??'관찰 전'}))}
    toolbar={controls=><div className="story-controls-row">
      {quest==='volcano-model' && <button type="button" onClick={()=>controls.current?.action('erupt')}>분출 시작</button>}
      {setting && <label>{setting[1]} <input ref={slider} type="range" min="0" max="100" defaultValue="0"
        onChange={e=>controls.current?.action(setting[0],Number(e.target.value)/100)}/></label>}
      <button type="button" onClick={()=>controls.current?.eyeLevel()}>눈높이에서 보기</button>
    </div>}/>;
}
export const G4LandRiver3DLab=props=><Lab {...props} quest="river-trail" mountName="mountG4LandRiver3D"/>;
export const G4LandVolcano3DLab=props=><Lab {...props} quest="volcano-model" mountName="mountG4LandVolcano3D"/>;
export const G4LandRocks3DLab=props=><Lab {...props} quest="rock-samples" mountName="mountG4LandRocks3D"/>;
export const G4LandAlert3DLab=props=><Lab {...props} quest="ground-alert" mountName="mountG4LandAlert3D"/>;
export const G4BioFungi3DLab=props=><Lab {...props} quest="fungi-cabinet" mountName="mountG4BioFungi3D"/>;
export const G4BioPond3DLab=props=><Lab {...props} quest="pond-slide" mountName="mountG4BioPond3D"/>;
export const G4BioBacteria3DLab=props=><Lab {...props} quest="bacteria-cards" mountName="mountG4BioBacteria3D"/>;
export const G4BioImpacts3DLab=props=><Lab {...props} quest="microbe-impacts" mountName="mountG4BioImpacts3D"/>;
export const G4BioExhibit3DLab=props=><Lab {...props} quest="science-exhibit" mountName="mountG4BioExhibit3D"/>;
