import React, { useCallback, useRef, useState } from 'react';
import { Matter3DShell } from './MatterUnit3DLabs.jsx';
import { lessons, labelsFor, record } from '../physics/g4Term2AUnit3d.js';
import { ecoLessons, ecoLabelsFor, ecoRecord } from '../physics/g4Ecosystem.js';

function Lab({ quest, mountName, value, change, onCompare }) {
  const {title}=lessons[quest];
  const guide=quest==='planet-map'?'칸은 거리 순서만 나타내요. 우주에서 거리를 따로 기록해요.':lessons[quest].guide;
  const { entries } = record(quest, value);
  const fields = useRef(null);
  const keepToolsChange = useCallback(
    (next) => change((current) => ({ ...next, tools: current?.tools })),
    [change],
  );
  const loadRuntime = useCallback(async () => {
    const runtime = await import('./g4Term2AUnit3dRuntime.js');
    return {
      [mountName]: (canvas, options) => runtime[mountName](canvas, {
        ...options,
        onReset: () => fields.current?.reset(),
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
      guideItems={[guide]}
      logItems={Object.entries(labelsFor(quest)).map(([id, label]) => ({ label, value: entries[id] ?? '관찰 전' }))}
      toolbar={(controls) => (
        <div className="story-controls-row">
          {quest === 'moon-calendar' && (
            <form ref={fields} onSubmit={(e) => e.preventDefault()}>
              <label>
                모형의 음력 날짜
                <input
                  type="range"
                  min="1"
                  max="30"
                  defaultValue="1"
                  onChange={(e) => controls.current?.action('age', Number(e.target.value) - 1)}
                />
              </label>
              <label>
                다음 달 관찰일
                <select
                  defaultValue=""
                  disabled={Boolean(entries.Plan)}
                  onChange={(e) => controls.current?.action('date', e.target.value)}
                >
                  <option value="">날짜 선택</option>
                  {Array.from({ length: 29 }, (_, i) => <option key={i}>음력 {i + 1}일</option>)}
                </select>
              </label>
              <label>
                관찰 시각
                <input
                  type="time"
                  disabled={Boolean(entries.Plan)}
                  onChange={(e) => controls.current?.action('time', e.target.value)}
                />
              </label>
            </form>
          )}
          {quest === 'planet-map' && (
            <button type="button" onClick={onCompare}>
              지구·목성 지름 재기
            </button>
          )}
          <button type="button" onClick={() => controls.current?.eyeLevel()}>
            눈높이에서 보기
          </button>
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
  Snake: '물뱀(유혈목이)',
  Fungus: '버섯(균류)',
  Deck: '목재 관찰 데크',
  Bin: '분리수거함',
  Sign: '보전 안내판',
};

const ECO_GUIDE_ITEMS = {
  'pond-components': [
    '연못 속 물·돌·풀·참개구리를 직접 누르거나 아래 관찰 버튼으로 가까이 살펴보세요.',
    '선택한 요소가 살아 있는 생물인지, 비생물 환경인지 분류 버튼으로 기록하세요.',
    '햇빛 세기나 연못 수위를 낮춰 물풀의 광합성과 개구리 활동이 어떻게 변하는지 확인하세요.',
  ],
  'pond-roles': [
    '연못에서 갈대·연못 달팽이·버섯(균류)을 가까이 관찰하고 생산자·소비자·분해자로 분류하세요.',
    '낙엽 떨어뜨리기 버튼을 눌러 썩은 통나무 위의 버섯이 낙엽을 분해해 흙 양분을 늘리는 과정을 관찰하세요.',
  ],
  'pond-food-web': [
    '먹이가 되는 생물을 먼저 누르고, 그 생물을 먹는 포식자를 이어서 눌러 먹이그물 4개를 연결하세요.',
    '메뚜기 감소 실험 버튼을 눌러 개구리가 나방으로 먹이를 전환하며 개체 수가 어떻게 변하는지 관찰하세요.',
  ],
  'pond-protection': [
    '목재 관찰 데크·분리수거함·보전 안내판을 직접 끌어 붉은 원으로 표시된 알맞은 훼손 구역에 놓으세요.',
    '세 시설을 모두 설치한 뒤 연못의 물 맑기, 용존산소, 개구리 활동과 생태 건강도가 회복되는 모습을 관찰하세요.',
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
      guideItems={ECO_GUIDE_ITEMS[quest]}
      showLiveReading="below"
      resetLabel="연못 초기화"
      logItems={Object.entries(ecoLabelsFor(quest)).map(([id, label]) => ({
        label,
        value: entries[id] ?? '관찰 전',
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
          {quest === 'pond-components' && (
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
              disabled={ecoState.detritusAdded}
            >
              {ecoState.detritusAdded ? '낙엽 분해 관찰 중' : '낙엽 떨어뜨리기'}
            </button>
          )}
          {quest === 'pond-food-web' && (
            <button
              type="button"
              onClick={() => controls.current?.action('perturb')}
              disabled={ecoState.perturbed}
            >
              {ecoState.perturbed ? '메뚜기 감소 실험 중' : '메뚜기 감소 실험'}
            </button>
          )}
          <button type="button" onClick={() => controls.current?.eyeLevel()}>
            눈높이에서 보기
          </button>
        </div>
      )}
      activityControls={(controls) => (
        <div className="story-controls-row" style={{ flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.4rem' }}>
          {quest === 'pond-components' && (
            <>
              <span style={{ fontWeight: 600 }}>관찰 대상: {selectedLabel}</span>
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
              <span style={{ fontWeight: 600 }}>관찰 생물: {selectedLabel}</span>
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
                {linkFromLabel ? `먹이 출발: ${linkFromLabel} → 포식자 선택` : '먹이가 되는 생물부터 선택하세요'}
              </span>
              {[
                { id: 'Grass', label: '풀' },
                { id: 'Grasshopper', label: '벼메뚜기' },
                { id: 'Moth', label: '연못 나방' },
                { id: 'Frog', label: '참개구리' },
                { id: 'Snake', label: '물뱀' },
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
            </>
          )}

          {quest === 'pond-protection' && (
            <>
              <span style={{ fontWeight: 600 }}>
                시설을 3D 연못의 붉은 구역으로 직접 끌어다 놓으세요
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
