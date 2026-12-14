import { tipDeflection, evaluateDesignBox, evaluateSpecimenMaterial, MATTER_SPECIMENS, restorePour } from './matterUnit3d.js';
import { transferReadingComplete } from './water-transfer.js';

// Recompute each objective from the observation log, including zero and false readings.
export function specimenMeasured(specimen, evidence) {
  const sample = evaluateSpecimenMaterial(specimen.index);
  return Number.isFinite(evidence?.mass) && Math.abs(evidence.mass - sample.massG) < .051
    && evidence.magnet === sample.magnetic;
}

export function matterGoals(id, v = {}) {
  switch (id) {
    case 'materials':
      return MATTER_SPECIMENS.map((m, i) => ['표본 ' + 'ABCD'[i],
        specimenMeasured(m, v.evidence?.[m.id]) && v.classified?.[m.id] === m.id]);
    case 'properties': {
      const tests = MATTER_SPECIMENS.map(m => {
        const t = v.tested?.[m.id], sample = evaluateSpecimenMaterial(m.index);
        if (!t) return [];
        return [
          t.light === sample.lightPct + '%',
          (t.bend==='0.01 mm 미만' && tipDeflection(sample.bendMm,-.10)<.01) || (typeof t.bend === 'string' &&
            /^\d+(?:\.\d+)? mm$/.test(t.bend) && parseFloat(t.bend) <= sample.bendMm + .01),
          t.scratch === (sample.scratchable ? '긁힘' : '안 긁힘'),
          t.water === (sample.floats ? '뜸' : '가라앉음'),
        ];
      });
      return [...['빛','굽힘','긁힘','물'].map((name, i) => [name, tests.some(t => t[i])]),
        ['두 재료', tests.filter(t => t.some(Boolean)).length >= 2]];
    }
    case 'solid-liquid': {
      const water = restorePour(v);
      return [['물 150 mL', transferReadingComplete(water, 150)], ['블록 넣기', v.observedCubeInCup === true]];
    }
    case 'air':
      return [['수직 · 마름', v.seenUpright === true], ['기울임 · 젖음', v.seenTilted === true]];
    case 'design': {
      const { ideal, transparent, slidesAtRamp } = evaluateDesignBox(v);
      const stable = v.testedSlide === true && Number.isFinite(v.rampDeg) && v.rampDeg >= 30 && v.rampDeg <= 35
        && Number.isFinite(v.displacementCm) && v.displacementCm >= 0 && v.displacementCm <= 5;
      return [['투명 창', transparent], ['미끄럼 방지', v.footId === 'Rubber'],
        ['경사판 정지', ideal && !slidesAtRamp && stable]];
    }
    default:
      return [];
  }
}
export function matterReady(id, value) {
  const goals = matterGoals(id, value ?? {});
  return goals.length > 0 && goals.every(([, done]) => done);
}
