import { SolarLab } from './labs/SolarLab.jsx';
import { FieldTrip } from './labs/FieldTrip.jsx';
import React, { useState } from 'react';
import { GasLab } from './GasLab.jsx';
import { Icon } from './icons.jsx';
import { MagnetRail } from './labs/MagnetRail.jsx';
import { useCardPlacement } from './labs/useCardPlacement.js';
import { PhysicsBench } from './labs/PhysicsBench.jsx';
import { EquipmentComparison } from './labs/EquipmentComparison.jsx';
import { RulerBench } from './labs/Grade3Second.jsx';
import { unitArtFor } from './catalog.js';
import { Workbench } from './labs/Workbench.jsx';
import { sampleReadingScene } from './labs/comparison-scenes.js';

const specimenHints = [
  ['메뚜기', 'grasshopper'], ['개구리', 'frog'], ['참새', 'sparrow'], ['산양', 'goral'], ['사막여우', 'fennec'],
  ['북극여우', 'arctic-fox'], ['해캄', 'spirogyra'], ['짚신벌레', 'paramecium'], ['단풍', 'maple'], ['은행', 'ginkgo'],
  ['새싹', 'seedling'], ['콩 씨', 'bean'], ['토끼', 'rabbit'], ['오리', 'duck'], ['물고기', 'fish'], ['뱀', 'snake'], ['잎', 'elliptic'],
];
const topicIcons = [
  [/자석|클립|자기/u, 'magnet'], [/달|천문|밤/u, 'moon'], [/기온|기후|날씨/u, 'cloud'],
  [/물|얼음|수증기/u, 'droplet'], [/공기|기체|피스톤/u, 'flask'], [/소리|울림|떨림/u, 'audio'],
  [/씨|자라|싹/u, 'sprout'], [/힘|무게|추|저울/u, 'scale'], [/바다|해안|흐름/u, 'waves'],
  [/동물|서식|먹이/u, 'paw'], [/나무|식물|잎/u, 'leaf'], [/바위|땅|지층/u, 'mountain'],
];

function CardGlyph({ label, fallback = 'box' }) {
  const sprite = specimenHints.find(([text]) => label.includes(text))?.[1];
  const icon = topicIcons.find(([pattern]) => pattern.test(label))?.[1] ?? fallback;
  return <span className="card-glyph" aria-hidden="true">{sprite
    ? <img loading="lazy" src={`/art/specimens/${sprite}.webp`} alt="" width="34" height="31" />
    : <Icon name={icon} size={20} />}</span>;
}

const rotated = (size) => Array.from({ length: size }, (_, i) => (i + size - 1) % size);

function shuffled(size) {
  const indices = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i -= 1) {
    const other = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[other]] = [indices[other], indices[i]];
  }
  return indices.every((item, i) => item === i) ? rotated(size) : indices;
}

function OrderActivity({ activity, value, change }) {
  const [initialOrder] = useState(() => shuffled(activity.items.length));
  const [held, setHeld] = useState(null);
  const order = value.order ?? initialOrder;
  function place(item, position) {
    const index = order.indexOf(item);
    if (index === -1 || position === index) { setHeld(null); return; }
    const next = [...order];
    next.splice(index, 1);
    next.splice(position, 0, item);
    setHeld(null);
    change({ ...value, order: next, ready: false, checked: false });
  }
  const cards = useCardPlacement(place);
  return <div className="placement-surface" ref={cards.surface}>
    <p className="quiet-text">옮길 카드와 놓을 자리를 차례로 누르거나 카드를 끌어 보세요.</p>
    <ol className="ordering-list picture-order">
      {order.map((item, index) => <li key={item} data-order-item={item} data-card-target={index} className={held === item ? 'held' : ''}>
        <button type="button" className="order-card" {...cards.cardProps(item)}
          aria-pressed={held === item} onClick={() => held === null ? setHeld(item) : place(held, index)}>
          <span className="order-number">{index + 1}</span><CardGlyph label={activity.items[item]} fallback="notebook" /><span>{activity.items[item]}</span>
        </button><div className="stepper">
        <button type="button" disabled={index === 0} aria-label={`${activity.items[item]} 앞으로`} onClick={() => place(item, index - 1)}>↑</button>
        <button type="button" disabled={index === order.length - 1} aria-label={`${activity.items[item]} 뒤로`} onClick={() => place(item, index + 1)}>↓</button>
      </div></li>)}
    </ol>
    <button type="button" className="button light small" onClick={() => change({ ...value, order, checked: true, checks: (value.checks ?? 0) + 1, ready: order.every((item, i) => item === i) })}>순서 확인</button>
    {value.checked && !value.ready && value.checks >= 2 && <p className="quiet-text">첫 번째 순서의 단서 · {activity.items[0]}</p>}
  </div>;
}

function MatchActivity({ activity, value, change }) {
  const [slot, setSlot] = useState(null);
  const [candidate, setCandidate] = useState(null);
  const selected = value.selected ?? {};
  const rights = [...new Set(activity.pairs.map(([, right]) => right))];
  const toReveal = activity.pairs.findIndex(([, right], i) => rights[selected[i]] !== right);
  function connect(index, target = slot) {
    if (target === null) return;
    change({ ...value, selected: { ...selected, [target]: index }, ready: false, checked: false });
    setSlot(null);
    setCandidate(null);
  }
  const cards = useCardPlacement(connect);
  return <div className="placement-surface" ref={cards.surface}>
    <p className="quiet-text">아래의 짝을 위 카드로 끌어 놓으세요. 짝을 이룰 두 카드를 하나씩 눌러도 돼요.</p>
    <div className="picture-match" aria-label="짝을 연결할 카드">{activity.pairs.map(([label], index) => <button type="button" className="match-slot" key={index} data-card-target={index} aria-pressed={slot === index}
      onClick={() => candidate === null ? setSlot((previous) => previous === index ? null : index) : connect(candidate, index)}>
      <span className="match-content"><CardGlyph label={label} /><strong>{label}</strong></span>
      <span className="match-target"><Icon name={rights[selected[index]] ? 'check' : 'plus'} size={13} /> {rights[selected[index]] ?? '짝 놓기'}</span>
    </button>)}</div>
    <div className="match-tray" aria-label="짝 후보">{rotated(rights.length).map((i) => <button type="button" key={i} {...cards.cardProps(i)} aria-label={`짝: ${rights[i]}`} aria-pressed={candidate === i}
      onClick={() => slot === null ? setCandidate((previous) => previous === i ? null : i) : connect(i)}><CardGlyph label={rights[i]} fallback="compass" /><span>{rights[i]}</span></button>)}</div>
    <button type="button" className="button light small" disabled={!activity.pairs.every((_, i) => typeof selected[i] === 'number')}
      onClick={() => change({ ...value, checked: true, checks: (value.checks ?? 0) + 1, ready: toReveal < 0 })}>연결 확인</button>
    {value.checked && !value.ready && value.checks >= 2 && toReveal >= 0 && <p className="quiet-text">연결할 때 참고해요. {activity.pairs[toReveal].join(' → ')}</p>}
  </div>;
}

function CompareActivity({ activity, value, change, toolIds }) {
  const selected = value.selected ?? [];
  const max = Math.max(...activity.values.map(Math.abs), 1);
  if (activity.apparatus) return <EquipmentComparison {...{ activity, value, change, toolIds }} />;
  function observe(i) {
    const next = [...new Set([...selected, i])];
    change({ ...value, selected: next, ready: next.length === activity.labels.length });
  }
  return <>
    <PhysicsBench scene3d={sampleReadingScene} sceneState={{activity}} label="두 자료를 읽는 관찰대" hint="관찰할 자료에 돋보기를 올려 눈금을 읽어 보세요."
      items={[{ id: 'lens', label: '돋보기', shape: 'circle', x: 200, y: 40, w: 54, h: 54 }]}
      zones={activity.labels.map((label, i) => ({ id: String(i), label, x: (i + .5) * 400 / activity.labels.length, y: 132, w: 340 / activity.labels.length, h: 95 }))}
      onDrop={(_, zone) => { if (zone !== null) observe(Number(zone)); }} />
    <div className={`compare-grid ${toolIds.includes('magnifier') ? 'is-enlarged' : ''}`}>
      {activity.labels.map((label, i) => <button type="button" className={selected.includes(i) ? 'measured' : ''} key={label} aria-pressed={selected.includes(i)} onClick={() => observe(i)}><CardGlyph label={label} fallback="gauge" /><span>{label}</span><div className="measure-track" aria-hidden="true"><i style={{ '--measure': `${Math.abs(activity.values[i]) / max * 100}%` }} /></div>
        <strong>{selected.includes(i) ? `${activity.values[i]} ${activity.unit || ''}` : '측정값 보기'}</strong></button>)}
    </div>
    {value.ready && toolIds.includes('balance') && <p className="instrument-reading"><Icon name="scale" size={17} /> 두 값의 차이 {Math.abs(activity.values[0] - activity.values[1])} {activity.unit}</p>}
  </>;
}

export function Activity({ activity, unitId, lab, value = {}, change, toolIds }) {
  if (!lab && activity.kind === 'gas') return <GasLab value={value} change={change} mode={activity.mode} toolIds={toolIds} />;
  const components = { order: OrderActivity, match: MatchActivity, compare: CompareActivity, sound: RulerBench, magnet: MagnetRail };
  const Control = lab?.Component ?? components[activity.kind];
  if (!Control) return null;
  const visual = lab || ['sound', 'magnet', 'compare'].includes(activity.kind);
  const artUrl = lab?.art ?? unitArtFor(unitId);
  const art = artUrl ? { '--lab-art': `url('${artUrl}')` } : undefined;
  if (unitId === 'g3-1-animals') Object.assign(art, {
    '--lab-art-desert': "url('/art/habitats/desert.webp')",
    '--lab-art-mountain': "url('/art/habitats/mountain.webp')",
    '--lab-art-ice': "url('/art/habitats/ice.webp')",
  });
  const instrument=<Control {...{activity,value,change,toolIds}}/>;
  const space=/\/(planet-map|polaris-route|day-night|orbit|axis-tilt|sun-path|solar-shadow|daylength|heating-angle)$/.test(lab?.site?.id);
  const experiment = fieldLink => <Workbench className={`picture-workbench${lab?.version === 'gas-pilot' ? ' gas-pilot-workbench' : ''}`} style={art}
    expandable={Boolean(visual)} evidenceActivity={lab?.evidenceActivity} value={value} change={change} label={lab?.title ?? '관찰대'} headingClassName="picture-workbench-heading"
    heading={<div className="workbench-heading-content">
      {fieldLink ?? <span className="workbench-label"><Icon name={visual ? 'lab' : 'box'} size={16} /> {lab?.title ?? (visual ? '관찰대' : '카드 퍼즐')}</span>}
      <h3>{lab?.prompt ?? activity.prompt ?? '자석의 두 극을 각각 마주 대 보세요.'}</h3>
    </div>}>
    {space?<SolarLab id={lab.site.id} {...{value,change}}>{instrument}</SolarLab>:instrument}
    {!lab && value.checked && <p className={`feedback inline ${value.ready ? 'good' : ''}`} role="status">{value.ready ? '관찰을 마쳤어요. 알아낸 것을 기록해요.' : '한 가지씩 다시 살펴봐요. 어떤 항목에서 순서나 연결이 달라졌나요?'}</p>}
  </Workbench>;
  return lab?.site?.points
    ? <FieldTrip key={lab.site.id + (value.experimentRunId ?? '')} site={lab.site} value={value} change={change}>{experiment}</FieldTrip>
    : experiment();
}
