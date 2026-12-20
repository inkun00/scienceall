import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { lightObservation, angleReading } from '../app/physics/g5Term1AUnit3d.js';
import { units } from '../app/catalog.js';

test('지도서 8권의 각론 시작 쪽과 마지막 쪽이 단원별 출처와 일치한다', () => {
  const boundaries = [
    [116,216,316,412,512], [116,222,318,414,504],
    [116,212,306,412,498], [116,220,316,416,510],
    [116,208,302,392,486], [116,206,308,416,498],
    [116,220,312,402,500], [116,206,306,400,478],
  ];
  boundaries.forEach((pages, index) => {
    const grade = 3 + Math.floor(index / 2), term = 1 + index % 2;
    const book = units.filter(u => u.grade === grade && u.term === term);
    assert.equal(book.length, 4);
    book.forEach(({ source }, i) => {
      assert.equal(source.file, '초_과학' + grade + '-' + term + '(정용재)_지도서.pdf');
      assert.equal(source.pages, pages[i] + '–' + (pages[i + 1] - 1));
    });
  });
});

test('3-1 414쪽 어린 식물의 자람은 물과 햇빛을 다룬다', () => {
  const { guide, question } = units.find(u => u.id === 'g3-1-life-cycles').quests.find(q => q.id === 'growth');
  assert.match(guide, /물과 햇빛/);
  assert.doesNotMatch(guide + question.options[question.correct], /온도/);
});

test('기본·적용·보충·재확인 문항과 해설은 학생 학습 범위에서 출제한다', () => {
  const keys = new Set();
  for (const unit of units) for (const quest of unit.quests) {
    const key = unit.id + '/' + quest.id;
    keys.add(key);
    const text = [quest.title, quest.concept, quest.mission, quest.guide, quest.lab?.note];
    for (const kind of ['question', 'transfer', 'remedy', 'recheck']) {
      const item = quest[kind];
      assert.ok(item.options[item.correct], key);
      assert.equal(new Set(item.options).size, item.options.length, key);
      text.push(item.prompt, ...item.options);
    }
    assert.doesNotMatch(text.join(' '), /입사각|반사각|굴절각|전자기파|평균 속력|감속도|오줌관|오른심장|씨방|포도당|가변 저항|저항을 18|전구 저항|두 전압|m\/s²|시간 상수|\bpH|전체 전압/, key);
  }
  assert.equal(keys.size, 149);
});

test('5-1 210쪽 각도가 포함된 저장 기록에서도 빛이 간 길을 안내한다', () => {
  const path = angleReading({incidence:25,refraction:18.5});
  assert.equal(lightObservation('refraction','공기 → 물 · '+path+' · 반사 2% · 통과 98%'),'공기 → 물 · 조금 비스듬히 · 빛길이 꺾여요');
  assert.equal(lightObservation('reflection','입사각 35.0° = 반사각 35.0° · 빛받이 빗나감'),'반사된 빛 · 빛받이 빗나감');
});

import { record as plantRecord } from '../app/physics/g6Term1BUnit3d.js';
import { circuitObservation } from '../app/physics/electricalReadings.js';
import { chemistryObservation, lakeObservation } from '../app/physics/g6Term1AUnit3d.js';

test('이전 관찰의 표본과 배율을 확인하고 학생용 표현으로 복원한다', () => {
  const old = {entries:['100× · 세포벽과 핵','400× · 기공과 공변세포의 엽록체']};
  const saved = plantRecord('cells', old);
  assert.ok(saved.ready);
  assert.match(saved.entries[1],/^400× · 잎의 작은 구멍/);
  assert.equal(plantRecord('cells',{entries:old.entries.slice().reverse()}).ready,false);
  assert.equal(plantRecord('flower-fruit',{entries:['씨방 속 밑씨']}).entries[0],'암술 속 밑씨');
});

test('전지와 호수의 측정 기록에서 학생은 관찰한 변화를 읽는다', () => {
  const two='3.0 V · 166.7 mA · 0.500 W · 전지 두 개';
  assert.equal(circuitObservation(two,true),'전지 두 개 · 더 밝음');
  assert.equal(circuitObservation(two),'전지 두 개');
  assert.equal(circuitObservation('3.0 V · 55.6 mA · 0.056 W · 4배 전력 · 더 밝음',false),'전지 두 개');
  assert.equal(circuitObservation('구리 · 78.9 mA · 전구 켜짐 · 가변 저항 2 Ω'),'구리 · 전구 켜짐 · 다이얼 2칸');
  assert.equal(chemistryObservation('pH 5.32 · 모형 활력 44'),'산성이 뚜렷해요 · 물고기 움직임 줄어듦');
});

test('6학년 탐침과 실험대 안내에 계산용 수치나 심화 용어가 남지 않는다', () => {
  assert.deepEqual([7,6.8,5].map(ph=>lakeObservation(ph,true)),['처음과 비슷','조금 변함','산성']);
  for (const path of [
    'G6CircuitBench.jsx', 'g6CircuitKit.js', 'g6ChemistryKit.js', 'g6MotionKit.js',
    'G6Term1AUnit3DLabs.jsx', 'g6Motion3dRuntime.js', 'g6PlantKit.js', 'g6PlantSections.js',
    'G6SeasonBench.jsx', 'g6HeatingAngle3dRuntime.js'
  ]) {
    const source=readFileSync(new URL('../app/labs/'+path,import.meta.url),'utf8');
    assert.doesNotMatch(source,/저항을 18|전류계 범위|병렬 접점|['"]pH['"]|pH\.toFixed|μ|평지 이론값|씨방|W\/m²/,path);
  }
});
