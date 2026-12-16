import React, { useCallback, useRef, useState } from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, labelsFor, record } from '../physics/g4Term2AUnit3d.js';
import { ecoLessons, ecoLabelsFor, ecoRecord } from '../physics/g4Ecosystem.js';

const skyTasks={
  'moon-surface':['표면 확대','어두운 핀','둥근 핀','달의 바다','충돌구'],
  'moon-calendar':['모형 확대','초승','상현','보름','하현','그믐','계획','밝은 쪽'],
  'planet-map':['행성 확대','수','금','지','화','목','토','천','해','비교'],
  'polaris-route':['하늘 확대','태양','금성','북쪽','방향'],
};
const skyGuide={
  'moon-surface':'확대경 중심을 한 지형 안에서 조금씩 옮겨요. 적당한 높이에서 놓을 때 관찰이 기록돼요. 각 판 앞의 작은 금속 홈에 핀을 꽂아요.',
  'moon-calendar':'금색 손잡이를 좌우로 돌리면 날짜가 바뀌어요. 8일과 23일의 밝은 면을 비교하고 다섯 달을 맞춰요. 관찰 계획은 카드를 꽂은 뒤에도 수정할 수 있어요.',
  'polaris-route':'황금 손잡이를 끌어 투명 자의 첫 칸을 두 번째 노란 별에 맞춰요. 다섯 칸 더 나아간 끝 고리 근처에서 북극성을 찾아요.',
  'planet-map':'실험대의 여덟 구슬은 잡기 좋은 크기의 교구예요. 자리만 맞춰도 되고 우주에서 크기부터 비교해도 돼요. 탐사 기록은 우주에서 남겨요.',
};
function Lab({ quest, mountName, value, change, onCompare }) {
  const {title}=lessons[quest];
  const guide=quest==='planet-map'?'칸은 거리 순서만 나타내요. 구슬 놓기는 선택이에요. 우주에서 각 행성의 순서와 모습을 기록해요.':lessons[quest].guide;
  const { entries } = record(quest, value);
  const fields = useRef(null);
  const rule=useRef(null);
  const goals=skyTasks[quest],labels=labelsFor(quest);
  const keepToolsChange = useCallback(
    (next) => change((current) => ({ ...next, tools: current?.tools })),
    [change],
  );
  const loadRuntime = useCallback(async () => {
    const runtime = await import('./g4Term2AUnit3dRuntime.js');
    return {
      [mountName]: (canvas, options) => runtime[mountName](canvas, {
        ...options,
        onRule(angle){if(rule.current)rule.current.value=angle;},
        onPlan(day,date,time){
          const form=fields.current;
          if(!form)return;
          form.elements.lunarDay.value=day;
          form.elements.nextDate.value=date;
          form.elements.nextTime.value=time;
        },
      }),
    };
  }, [mountName]);
  return (
    <Matter3DShell
      value={value}
      change={keepToolsChange}
      mountName={mountName}
      loadRuntime={loadRuntime}
      ariaLabel={`${title} 3D 실험대`}
      loadingText="실험대를 준비하고 있어요…"
      defaultHint={guide}
      guideItems={[guide,skyGuide[quest],'들고 휠로 회전하고 Shift와 휠로 높이를 바꿔요. Q와 E로도 높낮이를 맞춰요. 터치는 두 번째 손가락을 좌우 또는 위아래로 끌어요. Esc로 취소해요.']}
      research={{close:goals[0],steps:Object.keys(labels).filter(k=>k!=='Compare').map((k,i)=>[goals[i+1],Boolean(entries[k])])}}
      logItems={Object.entries(labels).filter(([id])=>id!=='Compare').map(([id, label]) => ({ label, value: quest==='planet-map' && entries[id] ? '관찰함' : entries[id] ?? '관찰 전' }))}
      toolbar={(controls) => (
        <div className="story-controls-row">
          {quest === 'moon-calendar' && (
            <form ref={fields} onSubmit={(e) => e.preventDefault()}>
              <label>
                모형의 음력 날짜
                <input
                  type="range" name="lunarDay"
                  min="1"
                  max="30"
                  defaultValue="1"
                  onChange={(e) => controls.current?.action('age', Number(e.target.value) - 1)}
                />
              </label>
              <label>
                다음 달 관찰일
                <select
                  defaultValue="" name="nextDate"
                  onChange={(e) => controls.current?.action('date', e.target.value)}
                >
                  <option value="">날짜 선택</option>
                  {Array.from({ length: 30 }, (_, i) => <option key={i}>음력 {i + 1}일</option>)}
                </select>
              </label>
              <label>
                관찰 시각
                <input
                  type="time" name="nextTime"
                  onChange={(e) => controls.current?.action('time', e.target.value)}
                />
              </label>
            </form>
          )}
          {quest === 'polaris-route' && <label>자의 방향 <input aria-label="별자리 자 방향" ref={rule} type="range" min="-70" max="70" step="1"
            defaultValue="-35" onChange={e=>controls.current?.action('angle',+e.target.value)}/></label>}
          {quest === 'planet-map' && (
            <button type="button" onClick={onCompare}>
              지구·목성 크기 비교
            </button>
          )}
          <button type="button" onClick={() => controls.current?.eyeLevel()}>눈높이에서 보기</button>
          {quest.startsWith('moon-')&&<details className="sky-source">
            <summary>달 관찰 자료와 축척</summary>
            {quest==='moon-surface'?<p>달의 바다는 현무암이 만든 넓은 평원이에요. 왼쪽 비의 바다 주변은 폭 1,610 km, 높이 12배이고 오른쪽 티코 충돌구 주변은 폭 178 km, 높이 3배예요. 금색 눈금은 각 폭의 1/5이에요. 고도는 달의 기준 반지름 1,737.4 km에서 잰 값이고, 색 지도는 고도보다 흐리게 보일 수 있어요.</p>:
              <p>북반구에서 북쪽을 위로 놓고 음력 첫날을 삭으로 둔 약 29.5일 주기 모형이에요. 실제로는 달이 뜨는 때와 기울기가 바뀌고, 음력 30일이 없는 달도 있어요. 계획한 시각에 달이 보일지는 실제 달력을 확인해요.</p>}
            <a href="https://svs.gsfc.nasa.gov/4720/" target="_blank" rel="noreferrer">NASA / GSFC · LRO, LROC, LOLA · Ernie Wright</a>
          </details>}
          {quest==='polaris-route'&&<details className="sky-source"><summary>별 지도를 읽는 법</summary><p>북극 주변 하늘을 펼친 별 지도예요. 메라크에서 두베를 지나 약 다섯 간격 더 가면 북극성 가까이에 닿아요. 간격은 각도로 잰 것이고 먼 배경의 점은 장식이에요.</p></details>}
        </div>
      )}
    />
  );
}

const SELECTED_LABELS = {
  Water: '연못의 물',
  Stone: '물가 돌',
  Grass: '물가 풀·갈대',
  Reed: '갈대',
  Frog: '참개구리',
  Snail: '연못 달팽이',
  Grasshopper: '벼메뚜기',
  Moth: '연못 나방',
  Snake: '유혈목이',
  Leaves:'마른 잎', Float:'수위 조절 손잡이',
  Fungus: '버섯(균류)',
  Deck: '목재 관찰 데크',
  Bin: '분리수거함',
  Sign: '보전 안내판',
};

const POND_GOALS={
  'pond-components':['물','돌','풀','개구리','변화'],
  'pond-roles':['갈대','달팽이','균류'],
  'pond-food-web':['풀','메뚜기','나방','개구리','감소 실험'],
  'pond-protection':['데크','수거함','안내판','회복'],
};
const ECO_GUIDE_ITEMS = {
  'pond-components': [
    '연못 속 물·돌·풀·참개구리를 직접 누르거나 아래 관찰 버튼으로 가까이 살펴보세요.',
    '선택한 요소가 살아 있는 생물인지, 비생물 환경인지 분류 버튼으로 기록하세요.',
    '수위표의 주황 손잡이를 위아래로 끌거나 햇빛과 수위를 조절해요. 처음 85%에서 10%p 이상 바꿔 차이를 비교해요. 모형에서 식물과 개구리가 어떻게 달라지는지 살펴요.',
  ],
  'pond-roles': [
    '연못에서 갈대·연못 달팽이·버섯(균류)을 가까이 관찰하고 생산자·소비자·분해자로 분류하세요.',
    '앞쪽 나무 쟁반의 잎을 버섯 위로 끌어 놓아요. 분해자부터 예상해도 좋아요. 분해가 진행되면 낙엽 질량과 흙 양분이 바뀌어요.',
  ],
  'pond-food-web': [
    '먹이에서 먹는 생물로 끌거나 하나씩 눌러 연결해요. 같은 대상을 다시 누르면 선택이 풀려요. 화살표는 연못 전체 보기에서 확인해요.',
    '감소율을 바꾸고 실험을 반복해요. 같은 시점에서 출발한 두 모형의 3.2일 뒤 개체 수 지수를 비교해요. 화살표는 관찰 기록이고 동물은 한 종의 대표 모습이에요.',
  ],
  'pond-protection': [
    '목재 관찰 데크·분리수거함·보전 안내판을 직접 끌어 붉은 원으로 표시된 알맞은 훼손 구역에 놓으세요.',
    '잘못 놓으면 전 위치로, 설치 후 빈 곳으로 옮기면 원래 자리로 돌아와요. 시설을 이용하고 쓰레기도 꾸준히 수거하는 모형이에요. 세 시설을 함께 2.2주 유지해 변화를 기록해요.',
  ],
};

function EcoLab({ quest, mountName, value, change }) {
  const { title, guide } = ecoLessons[quest];
  const { entries } = ecoRecord(quest, value);
  const [ecoState, setEcoState] = useState({
    selectedId: null,
    linkFromId: null,
    sunlight: 85,
    waterLevel: 85,
    detritusAdded: false,
    perturbed: false,
    inspected: {},
    paused:false,rate:1,reduction:80,
    placed: {},
  });

  const keepToolsChange = useCallback(
    (next) => change((current) => ({ ...next, tools: current?.tools })),
    [change],
  );

  const loadRuntime = useCallback(async () => {
    const runtime = await import('./g4Ecosystem3dRuntime.js');
    return {
      [mountName]: (canvas, options) => runtime[mountName](canvas, {
        ...options,
        onEcoState: (snap) => setEcoState(snap),
      }),
    };
  }, [mountName]);

  const selectedLabel = ecoState.selectedId ? (SELECTED_LABELS[ecoState.selectedId] || ecoState.selectedId) : '없음';
  const linkFromLabel = ecoState.linkFromId ? (SELECTED_LABELS[ecoState.linkFromId] || ecoState.linkFromId) : null;

  return (
    <Matter3DShell
      value={value}
      change={keepToolsChange}
      mountName={mountName}
      loadRuntime={loadRuntime}
      ariaLabel={`${title} 3D 연못 생태계`}
      loadingText="살아 있는 연못 생태계를 불러오고 있어요…"
      defaultHint={guide}
      research={{close:'현장 확대',steps:Object.keys(ecoLabelsFor(quest)).map((id,i)=>[POND_GOALS[quest][i],!!entries[id]])}}
      guideItems={[...ECO_GUIDE_ITEMS[quest],
        '확대해도 동물이 움직이면 시점이 따라가요. 시점 초기화로 연못 전체를 봐요. 수치와 시간은 비교용 모형이고 동물·시설은 보기 쉽게 크기를 조정했어요.',
        ...(['pond-roles','pond-protection'].includes(quest)?['물체를 들고 휠로 회전, Shift와 휠이나 Q·E로 높이 조절, 터치는 두 번째 손가락으로 회전·높이 조절. Esc로 취소해요.']:[])]}
      showLiveReading="below"
      resetLabel="연못 초기화"
      logItems={Object.entries(ecoLabelsFor(quest)).map(([id, label]) => ({
        label,
        value: entries[id]?.replace(/ · 산소 [0-9.]+ mg\/L$/, '').replace('광합성','양분 만들기') ?? '관찰 전',
      }))}
      toolbar={(controls) => (
        <div className="story-controls-row">
          {(quest === 'pond-components' || quest === 'pond-roles') && (
            <label>
              햇빛 세기 ({ecoState.sunlight}%)
              <input
                type="range"
                min="10"
                max="100"
                step="5"
                value={ecoState.sunlight}
                onChange={(e) => controls.current?.action('sunlight', Number(e.target.value))}
              />
            </label>
          )}
          {(quest === 'pond-components' || quest === 'pond-roles') && (
            <label>
              연못 수위 ({ecoState.waterLevel}%)
              <input
                type="range"
                min="20"
                max="100"
                step="5"
                value={ecoState.waterLevel}
                onChange={(e) => controls.current?.action('waterLevel', Number(e.target.value))}
              />
            </label>
          )}
          {quest === 'pond-roles' && (
            <button
              type="button"
              onClick={() => controls.current?.action('addDetritus')}
            >
              낙엽 떨어뜨리기
            </button>
          )}
          {quest === 'pond-food-web' && <>
            <label>메뚜기 감소율 {ecoState.reduction}%
              <input type="range" min="10" max="95" step="5" value={ecoState.reduction}
                onChange={e=>controls.current?.action('reduction',Number(e.target.value))}/>
            </label>
            <button type="button" onClick={()=>controls.current?.action('perturb')}>메뚜기 감소 실험</button>
            {ecoState.hasControl&&<button type="button" onClick={()=>controls.current?.action('undoPerturb')}>감소 전으로</button>}
          </>}
          <button type="button" aria-pressed={ecoState.paused} onClick={()=>controls.current?.action('pause')}>
            {ecoState.paused?'시간 이어가기':'시간 멈춤'}
          </button>
          {ecoState.paused?<button type="button" onClick={()=>controls.current?.action('step')}>0.5초 진행</button>:
            <select aria-label="시간 배속" value={ecoState.rate} onChange={e=>controls.current?.action('rate',Number(e.target.value))}>
              {[.5,1,2].map(r=><option key={r} value={r}>{r}배속</option>)}
            </select>}
          <button type="button" onClick={() => controls.current?.eyeLevel()}>
            눈높이에서 보기
          </button>
        </div>
      )}
      activityControls={(controls) => (
        <div className="story-controls-row" style={{ flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.4rem' }}>
          {quest === 'pond-components' && (
            <>
              <span style={{ fontWeight: 600 }}>관찰 대상 · {selectedLabel}</span>
              {ecoLessons['pond-components'].items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => controls.current?.action('focus', item.id)}
                  aria-pressed={ecoState.selectedId === item.id}
                >
                  {item.label} 보기
                </button>
              ))}
              <button
                type="button"
                onClick={() => controls.current?.action('classifyComponent', 'Biotic')}
              >
                생물 요소로 분류
              </button>
              <button
                type="button"
                onClick={() => controls.current?.action('classifyComponent', 'Abiotic')}
              >
                비생물 요소로 분류
              </button>
            </>
          )}

          {quest === 'pond-roles' && (
            <>
              <span style={{ fontWeight: 600 }}>관찰 생물 · {selectedLabel}{ecoState.pending?' · 분해자 예상 중':''}</span>
              {ecoLessons['pond-roles'].items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => controls.current?.action('focus', item.id)}
                  aria-pressed={ecoState.selectedId === item.id}
                >
                  {item.label} 보기
                </button>
              ))}
              <button type="button" onClick={() => controls.current?.action('classifyRole', 'Producer')}>
                생산자로 분류
              </button>
              <button type="button" onClick={() => controls.current?.action('classifyRole', 'Consumer')}>
                소비자로 분류
              </button>
              <button type="button" onClick={() => controls.current?.action('classifyRole', 'Decomposer')}>
                분해자로 분류
              </button>
            </>
          )}

          {quest === 'pond-food-web' && (
            <>
              <span style={{ fontWeight: 600 }}>
                {linkFromLabel ? `먹이 출발 · ${linkFromLabel} → 포식자 선택` : '먹이가 되는 생물부터 선택하세요'}
              </span>
              {[
                { id: 'Grass', label: '풀' },
                { id: 'Grasshopper', label: '벼메뚜기' },
                { id: 'Moth', label: '연못 나방' },
                { id: 'Frog', label: '참개구리' },
                { id: 'Snake', label: '유혈목이' },
              ].map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => controls.current?.action('focus', sp.id)}
                  aria-pressed={ecoState.linkFromId === sp.id}
                >
                  {sp.label}
                </button>
              ))}
              {linkFromLabel&&<button type="button" onClick={()=>controls.current?.action('unlink')}>선택 취소</button>}
              {ecoLessons[quest].links.filter(l=>entries[l.id]).map(link=><button key={link.id} type="button"
                onClick={()=>controls.current?.action('unlink',link.id)}>{link.label} 해제</button>)}
            </>
          )}

          {quest === 'pond-protection' && (
            <>
              <span style={{ fontWeight: 600 }}>
                붉은 원으로 끌어 놓아요. 회수하려면 설치한 시설을 빈 곳으로 옮겨요.
              </span>
              {ecoLessons['pond-protection'].measures.map((m) => (
                <span key={m.id} style={{ opacity: ecoState.placed?.[m.id] ? 1 : 0.72 }}>
                  {ecoState.placed?.[m.id] ? '✓ ' : '• '}
                  {m.label}
                </span>
              ))}
            </>
          )}
        </div>
      )}
    />
  );
}

export const G4SkyMoonSurface3DLab = (props) => <Lab {...props} quest="moon-surface" mountName="mountG4SkyMoonSurface3D" />;
export const G4SkyMoonCalendar3DLab = (props) => <Lab {...props} quest="moon-calendar" mountName="mountG4SkyMoonCalendar3D" />;
export const G4SkyPlanetMap3DLab = (props) => <Lab {...props} quest="planet-map" mountName="mountG4SkyPlanetMap3D" />;
export const G4SkyPolaris3DLab = (props) => <Lab {...props} quest="polaris-route" mountName="mountG4SkyPolaris3D" />;
export const G4EcoComponents3DLab = (props) => <EcoLab {...props} quest="pond-components" mountName="mountG4EcoComponents3D" />;
export const G4EcoRoles3DLab = (props) => <EcoLab {...props} quest="pond-roles" mountName="mountG4EcoRoles3D" />;
export const G4EcoFoodWeb3DLab = (props) => <EcoLab {...props} quest="pond-food-web" mountName="mountG4EcoFoodWeb3D" />;
export const G4EcoProtection3DLab = (props) => <EcoLab {...props} quest="pond-protection" mountName="mountG4EcoProtection3D" />;
