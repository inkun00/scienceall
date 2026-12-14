import {HEATING_ARC_RADIUS as span,lessons,heatDistance,heatAngle} from '../physics/g6Term2AUnit3d.js';
import {sensor} from './g6SeasonKit.js';
import {degree as r} from '../physics/earthMotion.js';

const messages={
  'power-on':'전원이 켜졌어요. 빛과 온도 변화를 살펴보세요.',
  unstable:'비추는 동안 램프의 자리나 각도가 바뀌었어요. 이 기록은 정식 비교에서 제외해요.',
  'too-short':'같은 각도로 2초 이상 비춘 뒤 전원을 끄세요.',
  warm:'시작 온도가 달라요. 판의 온도가 20.0 °C로 내려간 뒤에도 몇 초 더 식혀 다시 비춰 보세요.',
  reference:'첫 기록을 남겼어요. 다른 판을 골라 다른 각도로 같은 시간만큼 비추세요.',
  'same-plate':'다른 지표에 비춘 결과를 비교 기록으로 남겨요.',
  distance:'램프 거리가 달라요. 첫 거리로 맞추고 판이 식으면 다시 비춰 보세요.',
  angle:'두 각도가 너무 비슷해요. 5° 이상 다르게 비춰 보세요.',
  'need-time':'첫 기록과 같은 시간까지 더 오래 비춰 보세요.',
  matched:'같은 시간에 얼마나 따뜻해졌는지 비교할 수 있어요.',
};
export function heatPanel(a){
  const {arm,rate,reading,temperatures:t,aligned,reference:ref,power}=a;
  const lit=aligned&&power;
  const status=rate===0?'시간 정지':!aligned?'눈금 밖':!power?'전원 꺼짐':a.comparable?'측정 중':'자유 실험';
  const line=(a.selected?'B':'A')+' · '+heatAngle(arm.angle)+'° · '+heatDistance(arm.distance)+'배 · '+status;
  const note='현재 A '+t[0].toFixed(2)+' °C · B '+t[1].toFixed(2)+' °C · '+reading.irradiance.toFixed(1)+' W/m²';
  const time='측정 '+a.elapsed.toFixed(2)+'초'+(ref?' · 기준 '+ref.elapsed.toFixed(2)+'초':'');
  let hint=messages[a.message]||a.message||lessons['heating-angle'][1];
  if(a.held==='Needle')hint='뒤쪽 각도기로 램프를 돌려요. 바늘 끝과 각도 눈금을 맞춰요.';
  else if(a.held==='Extend')hint='주황 손잡이를 봉을 따라 밀고 당겨요. 각도는 그대로이고 거리만 달라져요.';
  else if(a.held==='Lamp')hint='각도와 거리를 함께 바꿔요. 각도 눈금과 주황 손잡이를 확인해요.';
  else if(!aligned)hint='눈금 밖이에요. 전원을 눌러도 빛은 꺼져요. 15~90°, 거리 1~1.4배로 옮기세요.';
  else if(rate===0)hint='시간이 멈췄어요. 속도를 선택하면 이어서 실험할 수 있어요.';
  else if(lit){
    if(!a.comparable)hint=messages.unstable;
    else if(a.sampleReady)hint='같은 시간의 온도를 확보했어요. 전원을 끄면 기록해요.';
    else if(ref&&ref.plate===a.selected)hint=messages['same-plate'];
    else if(ref&&arm.distance!==(ref.distance??1))hint=messages.distance;
    else if(ref&&Math.abs(ref.angle-arm.angle)<5)hint=messages.angle;
    else if(!ref&&a.elapsed>=2)hint='첫 측정으로 쓸 수 있는 시간이에요. 전원을 끄면 조건을 확인해요.';
  }
  if(!power&&!a.held&&a.matched&&aligned&&rate!==0&&(!a.message||a.message==='matched')){
    hint='두 판의 비교를 마쳤어요. 위의 현재 온도는 계속 변해요. 저장한 같은 시각의 온도는 관측 수첩에서 비교해요.';
  }else if(!power&&!a.held&&ref&&!a.message&&aligned&&rate!==0){
    hint='첫 온도를 기록했어요. '+(ref.plate===0?'오른쪽':'왼쪽')+' 판에서 거리와 시간을 맞춰요.';
  }
  return {line,note,time,hint};
}

export function dragHeat(lab,g,x,y){
  const base=sensor(g.i),direction=g.i?-1:1;
  x=(x-base.x)*direction;y-=base.y;
  if(g.id==='Extend'){
    const theta=g.arm.angle*r;
    const along=x*Math.cos(theta)+y*Math.sin(theta);
    lab.aim(g.arm.angle,(along+.066)/span,true);
  }else{
    const angle=Math.atan2(y,x)/r;
    lab.aim(angle,g.id==='Needle'?lab.state.arm.distance:Math.hypot(x,y)/span,g.id!=='Needle');
  }
}
export function heatKeys(e,lab){
  const a=lab.state,key=e.key.toLowerCase();
  if(e.repeat&&key==='p')return false;
  if(key==='arrowup'||key==='arrowdown'){
    lab.operate('angle',Math.min(90,Math.max(15,a.arm.angle+(key==='arrowup'?5:-5))));
  }else if(key==='1'||key==='2')lab.operate('plate',Number(key)-1);
  else if(key==='p')lab.operate('power');
  else return false;
  return true;
}
