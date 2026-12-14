import { shoreReady } from '../physics/earthEvidence.js';
import { matterReady } from '../physics/matterEvidence.js';
import { lifeReady } from '../physics/lifeEvidence.js';
import { plantReady } from '../physics/plantEvidence.js';
import { animalReady } from '../physics/animalEvidence.js';
import { forceReady } from '../physics/forceEvidence.js';
import { siteFor } from './fieldSites.js';
import React from 'react';
import { gasPilotKey } from '../storage.js';
import { units } from '../content/index.js';
import { UpperGradeLab } from './UpperGradeLab.jsx';
import { firstGrade3Labs } from './Grade3First.jsx';
import { firstGrade3MoreLabs } from './Grade3FirstMore.jsx';
import { secondGrade3Labs } from './Grade3Second.jsx';
import { secondGrade3MoreLabs } from './Grade3SecondMore.jsx';
import { firstGrade4Labs } from './Grade4First.jsx';
import { firstGrade4MoreLabs } from './Grade4FirstMore.jsx';
import { secondGrade4Labs } from './Grade4Second.jsx';
import { secondGrade4MoreLabs } from './Grade4SecondMore.jsx';
import { gasWorkbenchLabs } from './GasWorkbenchLabs.jsx';
import { gasCylinderLabs } from './GasCylinderPilot.jsx';
import { gasLiftLabs } from './GasLiftPilot.jsx';
import { benchLessons } from './BenchLessons.jsx';
import { CargoPushLab } from './CargoPushLab.jsx';
import { Balance3DLab, Lever3DLab, Ramp3DLab, Spring3DLab } from './ForceUnit3DLabs.jsx';
import {
  AnimalClassify3DLab,
  AnimalHabitats3DLab,
  AnimalInvention3DLab,
  LandAnimals3DLab,
  WaterAirAnimals3DLab,
} from './AnimalUnit3DLabs.jsx';
import {
  PlantDesert3DLab,
  PlantDesign3DLab,
  PlantField3DLab,
  PlantLeaves3DLab,
  PlantPond3DLab,
} from './PlantUnit3DLabs.jsx';
import {
  Butterfly3DLab,
  NurseryAnimals3DLab,
  PlantGrowth3DLab,
  PlantSeasons3DLab,
  SeedsGermination3DLab,
} from './LifeCycles3DLabs.jsx';
import {
  AirCup3DLab,
  MatterDesign3DLab,
  MatterMaterials3DLab,
  MatterProperties3DLab,
  SolidLiquid3DLab,
} from './MatterUnit3DLabs.jsx';

import {
  EarthSurface3DLab, EarthArea3DLab, SaltWater3DLab, CoastTerrain3DLab, Tides3DLab, Mudflat3DLab,
} from './EarthSeaUnit3DLabs.jsx';

import { soundRecord } from '../physics/soundEvidence.js';
import { SoundVibrate3DLab, SoundVolume3DLab, SoundPitch3DLab, SoundMedium3DLab, SoundNoise3DLab } from './SoundUnit3DLabs.jsx';

import { HealthInfection3DLab, HealthCommunity3DLab, HealthRoutes3DLab, HealthHabits3DLab } from './HealthUnit3DLabs.jsx';
import { lessons as healthLessons, initialRecord as healthRecord } from '../physics/healthUnit3d.js';

import * as g6Term2B from './G6Term2BUnit3DLabs.jsx';
import { lessons as g6Term2BLessons, record as g6Term2BRecord } from '../physics/g6Term2BUnit3d.js';

function g6Term2BEntry(quest,Component) {
  const [title,prompt]=g6Term2BLessons[quest];
  return {title,prompt,mode: '3D',version:'g6-2-b-3d',Component,isReady:value=>g6Term2BRecord(quest,value).ready};
}
const g6Term2BLabs={
  'g6-2-electricity/closed-loop': g6Term2BEntry('closed-loop',g6Term2B.G6ElecLoop3DLab),
  'g6-2-electricity/conductor': g6Term2BEntry('conductor',g6Term2B.G6ElecConductor3DLab),
  'g6-2-electricity/series': g6Term2BEntry('series',g6Term2B.G6ElecSeries3DLab),
  'g6-2-electricity/electromagnet': g6Term2BEntry('electromagnet',g6Term2B.G6ElecMagnet3DLab),
  'g6-2-electricity/efficient': g6Term2BEntry('efficient',g6Term2B.G6ElecEfficient3DLab),
  'g6-2-careers/heat-survey': g6Term2BEntry('heat-survey',g6Term2B.G6CareerHeat3DLab),
  'g6-2-careers/rain-design': g6Term2BEntry('rain-design',g6Term2B.G6CareerRain3DLab),
  'g6-2-careers/job-tools': g6Term2BEntry('job-tools',g6Term2B.G6CareerTools3DLab),
  'g6-2-careers/career-plan': g6Term2BEntry('career-plan',g6Term2B.G6CareerPlan3DLab),
};

import * as g6Term2A from './G6Term2AUnit3DLabs.jsx';
import { lessons as g6Term2ALessons, record as g6Term2ARecord } from '../physics/g6Term2AUnit3d.js';

function g6Term2AEntry(quest,Component) {
  const [title,prompt]=g6Term2ALessons[quest];
  return {title,prompt,mode: '3D',isReady:value=>g6Term2ARecord(quest,value).ready,version:quest==='heating-angle' ? 'g6-radiation-thermal-3d' : 'g6-2-a-3d',Component};
}
const g6Term2ALabs={
  'g6-2-seasons/solar-shadow': g6Term2AEntry('solar-shadow',g6Term2A.G6SeasonShadow3DLab),
  'g6-2-seasons/daylength': g6Term2AEntry('daylength',g6Term2A.G6SeasonDaylength3DLab),
  'g6-2-seasons/heating-angle': g6Term2AEntry('heating-angle',g6Term2A.G6SeasonHeating3DLab),
  'g6-2-seasons/axis-tilt': g6Term2AEntry('axis-tilt',g6Term2A.G6SeasonAxis3DLab),
  'g6-2-combustion/material-change': g6Term2AEntry('material-change',g6Term2A.G6CombChange3DLab),
  'g6-2-combustion/oxygen-cover': g6Term2AEntry('oxygen-cover',g6Term2A.G6CombOxygen3DLab),
  'g6-2-combustion/products': g6Term2AEntry('products',g6Term2A.G6CombProducts3DLab),
  'g6-2-combustion/air-impact': g6Term2AEntry('air-impact',g6Term2A.G6CombImpact3DLab),
};

import * as g6Term1B from './G6Term1BUnit3DLabs.jsx';
import { lessons as g6Term1BLessons, record as g6Term1BRecord } from '../physics/g6Term1BUnit3d.js';

function g6Term1BEntry(quest,Component) {
  const [title,prompt]=g6Term1BLessons[quest];
  return {title,prompt,mode: '3D',version:'g6-1-b-3d',Component,
    isReady:saved=>g6Term1BRecord(quest,saved).ready};
}
const g6Term1BLabs={
  'g6-1-plant-structures/cells': g6Term1BEntry('cells',g6Term1B.G6PlantCells3DLab),
  'g6-1-plant-structures/roots': g6Term1BEntry('roots',g6Term1B.G6PlantRoots3DLab),
  'g6-1-plant-structures/stems': g6Term1BEntry('stems',g6Term1B.G6PlantStems3DLab),
  'g6-1-plant-structures/leaves': g6Term1BEntry('leaves',g6Term1B.G6PlantLeaves3DLab),
  'g6-1-plant-structures/flower-fruit': g6Term1BEntry('flower-fruit',g6Term1B.G6PlantFlower3DLab),
  'g6-1-earth-motion/sun-path': g6Term1BEntry('sun-path',g6Term1B.G6EarthSunPath3DLab),
  'g6-1-earth-motion/star-path': g6Term1BEntry('star-path',g6Term1B.G6EarthStarPath3DLab),
  'g6-1-earth-motion/day-night': g6Term1BEntry('day-night',g6Term1B.G6EarthDayNight3DLab),
  'g6-1-earth-motion/orbit': g6Term1BEntry('orbit',g6Term1B.G6EarthOrbit3DLab),
};

import * as g6Term1A from './G6Term1AUnit3DLabs.jsx';
import { lessons as g6Term1ALessons, record as g6Term1ARecord } from '../physics/g6Term1AUnit3d.js';

function g6Term1AEntry(quest,Component) {
  const [title,prompt]=g6Term1ALessons[quest];
  return {title,prompt,mode: '3D',version:'g6-1-a-3d',Component,
    ...(['mixing','indicator','carbonate'].includes(quest)?{isReady:saved=>g6Term1ARecord(quest,saved).ready}:{})};
}
const g6Term1ALabs={
  'g6-1-acids/indicator': g6Term1AEntry('indicator',g6Term1A.G6AcidIndicator3DLab),
  'g6-1-acids/carbonate': g6Term1AEntry('carbonate',g6Term1A.G6AcidCarbonate3DLab),
  'g6-1-acids/mixing': g6Term1AEntry('mixing',g6Term1A.G6AcidMixing3DLab),
  'g6-1-acids/daily-use': g6Term1AEntry('daily-use',g6Term1A.G6AcidDailyUse3DLab),
  'g6-1-acids/acidification': g6Term1AEntry('acidification',g6Term1A.G6AcidLake3DLab),
  'g6-1-motion/position-time': g6Term1AEntry('position-time',g6Term1A.G6MotionPosTime3DLab),
  'g6-1-motion/speed-gates': g6Term1AEntry('speed-gates',g6Term1A.G6MotionGates3DLab),
  'g6-1-motion/compare': g6Term1AEntry('compare',g6Term1A.G6MotionCompare3DLab),
  'g6-1-motion/braking': g6Term1AEntry('braking',g6Term1A.G6MotionBraking3DLab),
};

import * as g5Term2B from './G5Term2BUnit3DLabs.jsx';
import { lessons as g5Term2BLessons,record as g5Term2BRecord } from '../physics/g5Term2BUnit3d.js';

function g5Term2BEntry(quest,Component) {
  const [title,prompt]=g5Term2BLessons[quest];
  return {title,prompt,mode: '3D',version:'g5-2-b-3d',Component,
    isReady:saved=>g5Term2BRecord(quest,saved).ready};
}
const g5Term2BLabs={
  'g5-2-heat/thermometer': g5Term2BEntry('thermometer',g5Term2B.G5HeatThermometer3DLab),
  'g5-2-heat/contact': g5Term2BEntry('contact',g5Term2B.G5HeatContact3DLab),
  'g5-2-heat/conduction': g5Term2BEntry('conduction',g5Term2B.G5HeatConduction3DLab),
  'g5-2-heat/heat-paths': g5Term2BEntry('heat-paths',g5Term2B.G5HeatPaths3DLab),
  'g5-2-heat/insulation': g5Term2BEntry('insulation',g5Term2B.G5HeatInsulation3DLab),
  'g5-2-resources/resource-stocks': g5Term2BEntry('resource-stocks',g5Term2B.G5ResStocks3DLab),
  'g5-2-resources/renewable-site': g5Term2BEntry('renewable-site',g5Term2B.G5ResSite3DLab),
  'g5-2-resources/reuse': g5Term2BEntry('reuse',g5Term2B.G5ResReuse3DLab),
  'g5-2-resources/efficient-home': g5Term2BEntry('efficient-home',g5Term2B.G5ResEfficient3DLab),
};

import * as g5Term2A from './G5Term2AUnit3DLabs.jsx';
import { lessons as g5Term2ALessons, record as g5Term2ARecord } from '../physics/g5Term2AUnit3d.js';

function g5Term2AEntry(quest,Component) {
  const [title,prompt]=g5Term2ALessons[quest];
  return {title,prompt,mode: '3D',version:'g5-2-a-3d',Component,
    isReady:saved=>g5Term2ARecord(quest,saved).ready};
}
const g5Term2ALabs={
  'g5-2-mixtures/sieve': g5Term2AEntry('sieve',g5Term2A.G5MixSieve3DLab),
  'g5-2-mixtures/magnet-sort': g5Term2AEntry('magnet-sort',g5Term2A.G5MixMagnet3DLab),
  'g5-2-mixtures/layers': g5Term2AEntry('layers',g5Term2A.G5MixLayers3DLab),
  'g5-2-mixtures/salt-sand': g5Term2AEntry('salt-sand',g5Term2A.G5MixSaltSand3DLab),
  'g5-2-mixtures/clean-water': g5Term2AEntry('clean-water',g5Term2A.G5MixCleanWater3DLab),
  'g5-2-weather/station': g5Term2AEntry('station',g5Term2A.G5WxStation3DLab),
  'g5-2-weather/dew-fog-cloud': g5Term2AEntry('dew-fog-cloud',g5Term2A.G5WxDewFogCloud3DLab),
  'g5-2-weather/sea-breeze': g5Term2AEntry('sea-breeze',g5Term2A.G5WxSeaBreeze3DLab),
  'g5-2-weather/pressure-map': g5Term2AEntry('pressure-map',g5Term2A.G5WxPressureMap3DLab),
};

import * as g5Term1B from './G5Term1BUnit3DLabs.jsx';
import * as bodyEvidence from '../physics/g5BodyEvidence.js';
import { lessons as g5Term1BLessons } from '../physics/g5Term1BUnit3d.js';
import { solutionReady } from '../physics/g5SolutionsEvidence.js';

function g5BEntry(quest,Component) {
  const body=bodyEvidence.models[quest];
  if (body) return {title:body.title,prompt:body.guideItems[0],mode: '3D',Component,
    version:bodyEvidence.version,isReady:saved=>bodyEvidence.ready(quest,saved)};
  const [title,prompt]=g5Term1BLessons[quest];
  return {title,prompt,mode: '3D',version:quest==='solute-type' ? 'g5-solute-comparison-3d' : 'g5-1-b-3d',Component,
    isReady:saved=>solutionReady(quest,saved)};
}
const g5Term1BLabs={
  'g5-1-solutions/dissolve': g5BEntry('dissolve',g5Term1B.G5SolDissolve3DLab),
  'g5-1-solutions/solute-type': g5BEntry('solute-type',g5Term1B.G5SolType3DLab),
  'g5-1-solutions/temperature': g5BEntry('temperature',g5Term1B.G5SolTemp3DLab),
  'g5-1-solutions/concentration': g5BEntry('concentration',g5Term1B.G5SolConc3DLab),
  'g5-1-solutions/compare': g5BEntry('compare',g5Term1B.G5SolCompare3DLab),
  'g5-1-human-body/muscles': g5BEntry('muscles',g5Term1B.G5BodyMuscles3DLab),
  'g5-1-human-body/digestion': g5BEntry('digestion',g5Term1B.G5BodyDigestion3DLab),
  'g5-1-human-body/breathing': g5BEntry('breathing',g5Term1B.G5BodyBreathing3DLab),
  'g5-1-human-body/circulation': g5BEntry('circulation',g5Term1B.G5BodyCirculation3DLab),
  'g5-1-human-body/excretion': g5BEntry('excretion',g5Term1B.G5BodyExcretion3DLab),
};

import * as g5Term1A from './G5Term1AUnit3DLabs.jsx';
import { lessons as g5Term1ALessons, record as g5Term1ARecord } from '../physics/g5Term1AUnit3d.js';

function g5Entry(quest, Component) {
  const [title,prompt]=g5Term1ALessons[quest];
  return {title,prompt,mode: '3D',version:'g5-1-a-3d',Component,
    isReady:saved=>g5Term1ARecord(quest,saved).ready};
}
const g5Term1ALabs={
  'g5-1-strata/deposition': g5Entry('deposition',g5Term1A.G5StrataDeposition3DLab),
  'g5-1-strata/layers': g5Entry('layers',g5Term1A.G5StrataLayers3DLab),
  'g5-1-strata/grains': g5Entry('grains',g5Term1A.G5StrataGrains3DLab),
  'g5-1-strata/mold': g5Entry('mold',g5Term1A.G5StrataMold3DLab),
  'g5-1-strata/clues': g5Entry('clues',g5Term1A.G5StrataClues3DLab),
  'g5-1-light/visibility': g5Entry('visibility',g5Term1A.G5LightVisibility3DLab),
  'g5-1-light/straight': g5Entry('straight',g5Term1A.G5LightStraight3DLab),
  'g5-1-light/reflection': g5Entry('reflection',g5Term1A.G5LightReflection3DLab),
  'g5-1-light/refraction': g5Entry('refraction',g5Term1A.G5LightRefraction3DLab),
  'g5-1-light/lens': g5Entry('lens',g5Term1A.G5LightLens3DLab),
};

import * as term2B from './G4Term2BUnit3DLabs.jsx';
import { lessons as term2BLessons, record as climateRecord } from '../physics/g4Term2BUnit3d.js';

function term2BEntry(quest,Component) {
  const {title,guide}=term2BLessons[quest];
  return {title,prompt:guide,mode: '3D',version:quest==='rising-sea' ? 'g4-sea-level-melt-3d' : 'g4-2-b-3d',Component,
    evidenceActivity:quest==='climate-records'||quest==='climate-plan',
    isReady:saved=>climateRecord(quest,saved).ready};
}
const term2BLabs={
  'g4-2-climate-change/climate-records': term2BEntry('climate-records',term2B.G4ClimateRecords3DLab),
  'g4-2-climate-change/human-activities': term2BEntry('human-activities',term2B.G4ClimateActivities3DLab),
  'g4-2-climate-change/rising-sea': term2BEntry('rising-sea',term2B.G4ClimateSea3DLab),
  'g4-2-climate-change/climate-impacts': term2BEntry('climate-impacts',term2B.G4ClimateImpacts3DLab),
  'g4-2-climate-change/climate-plan': term2BEntry('climate-plan',term2B.G4ClimatePlan3DLab),
};

import * as term2A from './G4Term2AUnit3DLabs.jsx';
import { lessons as term2ALessons,record as skyRecord } from '../physics/g4Term2AUnit3d.js';
import { ECO_VERSION, ecoLessons, ecoRecord } from '../physics/g4Ecosystem.js';

function term2AEntry(quest,Component) {
  const {title,guide}=term2ALessons[quest];
  return {title,prompt:guide,mode: '3D',version:'g4-2-a-3d',Component,isReady:saved=>skyRecord(quest,saved).ready};
}
function ecoEntry(quest,Component) {
  const {title,guide}=ecoLessons[quest];
  return {
    title,
    prompt:guide,
    mode: '3D',
    version:ECO_VERSION,
    Component,
    isReady:saved=>ecoRecord(quest,saved).ready,
  };
}
const term2ALabs={
  'g4-2-night-sky/moon-surface': term2AEntry('moon-surface',term2A.G4SkyMoonSurface3DLab),
  'g4-2-night-sky/moon-calendar': term2AEntry('moon-calendar',term2A.G4SkyMoonCalendar3DLab),
  'g4-2-night-sky/planet-map': term2AEntry('planet-map',term2A.G4SkyPlanetMap3DLab),
  'g4-2-night-sky/polaris-route': term2AEntry('polaris-route',term2A.G4SkyPolaris3DLab),
  'g4-2-ecosystems/pond-components': ecoEntry('pond-components',term2A.G4EcoComponents3DLab),
  'g4-2-ecosystems/pond-roles': ecoEntry('pond-roles',term2A.G4EcoRoles3DLab),
  'g4-2-ecosystems/pond-food-web': ecoEntry('pond-food-web',term2A.G4EcoFoodWeb3DLab),
  'g4-2-ecosystems/pond-protection': ecoEntry('pond-protection',term2A.G4EcoProtection3DLab),
};

import * as term1B from './G4Term1BUnit3DLabs.jsx';
import { lessons as term1BLessons,record as labRecord1B } from '../physics/g4Term1BUnit3d.js';

const term1BEntry = (quest, Component) => ({
  title:term1BLessons[quest][0], prompt:term1BLessons[quest][1], mode: '3D', version:'g4-1-b-3d', Component,
  isReady:saved=>labRecord1B(quest,saved).ready,
});
const term1BLabs = {
  'g4-1-land-change/river-trail': term1BEntry('river-trail',term1B.G4LandRiver3DLab),
  'g4-1-land-change/volcano-model': term1BEntry('volcano-model',term1B.G4LandVolcano3DLab),
  'g4-1-land-change/rock-samples': term1BEntry('rock-samples',term1B.G4LandRocks3DLab),
  'g4-1-land-change/ground-alert': term1BEntry('ground-alert',term1B.G4LandAlert3DLab),
  'g4-1-small-living-things/fungi-cabinet': term1BEntry('fungi-cabinet',term1B.G4BioFungi3DLab),
  'g4-1-small-living-things/pond-slide': term1BEntry('pond-slide',term1B.G4BioPond3DLab),
  'g4-1-small-living-things/bacteria-cards': term1BEntry('bacteria-cards',term1B.G4BioBacteria3DLab),
  'g4-1-small-living-things/microbe-impacts': term1BEntry('microbe-impacts',term1B.G4BioImpacts3DLab),
  'g4-1-small-living-things/science-exhibit': term1BEntry('science-exhibit',term1B.G4BioExhibit3DLab),
};

import * as term1 from './G4Term1AUnit3DLabs.jsx';
import { lessons as term1Lessons } from '../physics/g4Term1AUnit3d.js';

const term1Entry = (quest,Component) => ({
  title:term1Lessons[quest][0], prompt:term1Lessons[quest][1], mode: '3D', version:'g4-1-a-3d', Component,
});
const term1Labs = {
  'g4-1-magnets/metal-sort': term1Entry('metal-sort',term1.G4MagMetalSort3DLab),
  'g4-1-magnets/pole-inspection': term1Entry('pole-inspection',term1.G4MagPoleInspection3DLab),
  'g4-1-magnets/compass-bench': term1Entry('compass-bench',term1.G4MagCompassBench3DLab),
  'g4-1-magnets/magnetic-latch': term1Entry('magnetic-latch',term1.G4MagLatch3DLab),
  'g4-1-water-states/water-forms': term1Entry('water-forms',term1.G4WaterForms3DLab),
  'g4-1-water-states/freezing-measurement': term1Entry('freezing-measurement',term1.G4WaterFreezing3DLab),
  'g4-1-water-states/vapor-route': term1Entry('vapor-route',term1.G4WaterVapor3DLab),
  'g4-1-water-states/condensation-trail': term1Entry('condensation-trail',term1.G4WaterCondensation3DLab),
  'g4-1-water-states/collector-design': term1Entry('collector-design',term1.G4WaterCollector3DLab),
};

const healthUnit3DLabs = {
  'g3-2-health/infection': { title: healthLessons['infection'].title, prompt: healthLessons['infection'].guide, mode: '3D', version: 'health-3d', isReady:s=>healthRecord('infection',s).ready, Component: HealthInfection3DLab },
  'g3-2-health/community-impact': { title: healthLessons['community-impact'].title, prompt: healthLessons['community-impact'].guide, mode: '3D', version: 'health-3d', isReady:s=>healthRecord('community-impact',s).ready, Component: HealthCommunity3DLab },
  'g3-2-health/routes': { title: healthLessons['routes'].title, prompt: healthLessons['routes'].guide, mode: '3D', version: 'health-3d', isReady:s=>healthRecord('routes',s).ready, Component: HealthRoutes3DLab },
  'g3-2-health/habits': { title: healthLessons['habits'].title, prompt: healthLessons['habits'].guide, mode: '3D', version: 'health-3d', isReady:s=>healthRecord('habits',s).ready, Component: HealthHabits3DLab },
};

const soundUnit3DLabs = {
  'g3-2-sound/vibrate': { isReady:value=>soundRecord('vibrate',value).ready, title: '움직임으로 소리 찾기', prompt: '북채로 악기를 두드리고 떨리는 곳을 찾아보세요.', mode: '3D', version: 'sound-3d', Component: SoundVibrate3DLab },
  'g3-2-sound/volume': { isReady:value=>soundRecord('volume',value).ready, title: '작게 울리는 방송 신호', prompt: '같은 자를 약하게, 세게 튕겨 소리 크기를 비교하세요.', mode: '3D', version: 'sound-3d', Component: SoundVolume3DLab },
  'g3-2-sound/pitch': { isReady:value=>soundRecord('pitch',value).ready, title: '높은 음의 암호', prompt: '자의 길이를 바꾸며 같은 세기로 튕겨 보세요.', mode: '3D', version: 'sound-3d', Component: SoundPitch3DLab },
  'g3-2-sound/medium': { isReady:value=>soundRecord('medium',value).ready, title: '소리가 건넌 길', prompt: '측정기를 나무와 물, 공기 통로에 대 보세요.', mode: '3D', version: 'sound-3d', Component: SoundMedium3DLab },
  'g3-2-sound/noise': { isReady:value=>soundRecord('noise',value).ready, title: '옆방을 위해 볼륨 내리기', prompt: '방음재를 끼워 옆방의 소리를 비교하세요.', mode: '3D', version: 'sound-3d', Component: SoundNoise3DLab },
};

const earthSeaUnit3DLabs = {
  'g3-2-earth-sea/surface': { isReady:s=>shoreReady('surface',s), title: '지구 대기 관측대', prompt: '육지와 바다 위에서 바람개비가 도는 모습을 살펴보세요.', mode: '3D', version: 'earth-sea-3d', Component: EarthSurface3DLab },
  'g3-2-earth-sea/area': { isReady:s=>shoreReady('area',s), title: '지구 면적 비교판', prompt: '같은 넓이의 100칸에서 바다와 육지를 세어 보세요.', mode: '3D', version: 'earth-sea-3d', Component: EarthArea3DLab },
  'g3-2-earth-sea/salt': { isReady:s=>shoreReady('salt',s), title: '민물과 바닷물 비교대', prompt: '같은 양의 물을 증발시키고 남은 물질을 비교하세요.', mode: '3D', version: 'earth-sea-3d', Component: SaltWater3DLab },
  'g3-2-earth-sea/coast': { isReady:s=>shoreReady('coast',s), title: '해안 지형 관측소', prompt: '드론으로 물가를 살피고 지형마다 특징을 기록하세요.', mode: '3D', version: 'earth-sea-3d', Component: CoastTerrain3DLab },
  'g3-2-earth-sea/tides': { isReady:s=>shoreReady('tides',s), title: '항구의 물높이', prompt: '관측 시간을 바꾸며 밀물과 썰물의 수위와 배를 비교하세요.', mode: '3D', version: 'earth-sea-3d', Component: Tides3DLab },
  'g3-2-earth-sea/mudflat': { isReady:s=>shoreReady('mudflat',s), title: '갯벌 생태 관찰대', prompt: '생물의 굴을 관찰하고 갯벌의 쓰레기를 수거하세요.', mode: '3D', version: 'earth-sea-3d', Component: Mudflat3DLab },
};

const forceUnit3DLabs = {
  'g3-1-force/move': {
    isReady: forceReady.move,
    title: '산마루 화물창고 실험대',
    prompt: '문을 밀고 서랍을 당겨 보세요. 한 상자에 책을 싣고 두 상자를 움직여 힘을 비교하세요.',
    mode: '3D',
    Component: CargoPushLab,
  },
  'g3-1-force/level': {
    isReady: forceReady.level,
    title: '산마루 무게 검사대',
    prompt: '두 접시를 같은 칸에 걸고 양쪽에 추를 올려 수평과 두 방향 기울기를 관찰하세요.',
    mode: '3D',
    Component: Balance3DLab,
  },
  'g3-1-force/spring': {
    isReady: forceReady.spring,
    title: '산마루 용수철저울',
    prompt: '스탠드에 저울을 걸고 천과 쇠 꾸러미를 하나씩 달아 눈금을 비교하세요.',
    mode: '3D',
    Component: Spring3DLab,
  },
  'g3-1-force/lever': {
    isReady: forceReady.lever,
    title: '산마루 화물 점검구',
    prompt: '받침대와 긴 막대를 놓고 반대쪽 손잡이를 눌러 무거운 뚜껑을 들어 올려 보세요.',
    mode: '3D',
    Component: Lever3DLab,
  },
  'g3-1-force/ramp': {
    isReady: forceReady.ramp,
    title: '산마루 경사로 출입문',
    prompt: '가파른 길과 완만한 길에서 화물 수레를 직접 밀어 올려 필요한 힘을 비교해 보세요.',
    mode: '3D',
    Component: Ramp3DLab,
  },
};

const animalUnit3DLabs = {
  'g3-1-animals/classify': {
    isReady:s=>animalReady('classify',s),
    title: '동물 관찰실 분류대',
    prompt: '돋보기로 잠자리·달팽이·개구리의 날개를 관찰하고 같은 기준으로 분류 상자에 넣어 보세요.',
    mode: '3D',
    Component: AnimalClassify3DLab,
  },
  'g3-1-animals/land': {
    isReady:s=>animalReady('land',s),
    title: '숲길과 땅속 단면 관찰대',
    prompt: '두더지·토끼·지렁이를 눌러 움직임을 보고 카메라로 세 동물의 이동을 기록하세요.',
    mode: '3D',
    Component: LandAnimals3DLab,
  },
  'g3-1-animals/water-air': {
    isReady:s=>animalReady('water-air',s),
    title: '수면 위·아래 생태 수조',
    prompt: '물고기·오리·나비의 움직임을 보고 카메라로 이동 거리를 비교하세요.',
    mode: '3D',
    Component: WaterAirAnimals3DLab,
  },
  'g3-1-animals/habitats': {
    isReady:s=>animalReady('habitats',s),
    title: '3대 서식지 디오라마 지도',
    prompt: '사막여우·산양·북극여우를 바위산·극지방·사막 중 알맞은 서식지로 옮겨 보세요.',
    mode: '3D',
    Component: AnimalHabitats3DLab,
  },
  'g3-1-animals/invention': {
    isReady:s=>animalReady('invention',s),
    title: '생체모방 수영 수조 시험대',
    prompt: '맨손과 오리 물갈퀴 장갑을 수조 썰매에 끼워 같은 빠르기로 물을 저어 비교해 보세요.',
    mode: '3D',
    Component: AnimalInvention3DLab,
  },
};

const plantUnit3DLabs = {
  'g3-1-plants/leaves': {
    isReady:s=>plantReady('leaves',s),
    title: '물길 정원 잎 분류대',
    prompt: '돋보기로 잎의 실제 가장자리 모양을 확대해 보고 매끈한 쪽과 톱니 모양 쪽으로 분류해 보세요.',
    mode: '3D',
    Component: PlantLeaves3DLab,
  },
  'g3-1-plants/field': {
    isReady:s=>plantReady('field',s),
    title: '숲가 길 줄기·뿌리 시험대',
    prompt: '땅속 뿌리를 확인하고 바람발생기로 소나무와 민들레 줄기가 휘어지는 정도를 비교해 보세요.',
    mode: '3D',
    Component: PlantField3DLab,
  },
  'g3-1-plants/pond': {
    isReady:s=>plantReady('pond',s),
    title: '정원의 세 층 연못 수조',
    prompt: '부들·수련·부레옥잠·나사말을 유리 연못에 넣어 수면과 바닥을 기준으로 잎과 뿌리의 위치를 비교해 보세요.',
    mode: '3D',
    Component: PlantPond3DLab,
  },
  'g3-1-plants/desert': {
    isReady:s=>plantReady('desert',s),
    title: '모래 정원 사막 온실',
    prompt: '같은 물 100 g에서 7일 동안 선인장과 넓은 잎 식물이 잃는 물의 양을 비교해 보세요.',
    mode: '3D',
    Component: PlantDesert3DLab,
  },
  'g3-1-plants/design': {
    isReady:s=>plantReady('design',s),
    title: '정원 주머니 갈고리 시험대',
    prompt: '도꼬마리 열매에서 힌트를 얻은 갈고리 5개와 15개 패드의 분리 힘을 직접 당겨 비교해 보세요.',
    mode: '3D',
    Component: PlantDesign3DLab,
  },
};

const lifeCyclesUnit3DLabs = {
  'g3-1-life-cycles/butterfly': {
    title: '배추흰나비 3D 사육장',
    prompt: '사육 온도를 정하고 배추흰나비가 알·애벌레·번데기·어른벌레로 자라는 날짜를 기록해 보세요.',
    mode: '3D',
    isReady:s=>lifeReady('butterfly',s),
    Component: Butterfly3DLab,
  },
  'g3-1-life-cycles/animals': {
    title: '사계절 관찰소 3D 보육실',
    prompt: '관찰경으로 병아리·강아지·개구리의 자람을 살펴보고 태어나는 방법의 차이를 비교해 보세요.',
    mode: '3D',
    isReady:s=>lifeReady('animals',s),
    Component: NurseryAnimals3DLab,
  },
  'g3-1-life-cycles/seeds': {
    title: '콩 씨 3D 발아 비교 실험대',
    prompt: '스포이트로 한쪽 접시만 촉촉하게 적셔 물이 씨가 싹 트는 데 필요한지 확인해 보세요.',
    mode: '3D',
    isReady:s=>lifeReady('seeds',s),
    Component: SeedsGermination3DLab,
  },
  'g3-1-life-cycles/growth': {
    title: '빛·물 3D 생장실',
    prompt: '물을 같은 양으로 맞추고 빛만 바꿔요. 7일 뒤 줄기가 더 긴 쪽의 잎도 더 크고 푸를까요?',
    mode: '3D',
    isReady:s=>lifeReady('growth',s),
    Component: PlantGrowth3DLab,
  },
  'g3-1-life-cycles/plant-cycles': {
    title: '사계절 3D 온실 달력',
    prompt: '두 화단에 센서를 꽂아 첫해 두 식물의 열매와 두 번째 겨울을 기록해요. 새로 심지 않아도 살아 있는 식물을 찾으세요.',
    mode: '3D',
    isReady:s=>lifeReady('plant-cycles',s),
    Component: PlantSeasons3DLab,
  },
};

const matterUnit3DLabs = {
  'g3-2-matter/materials': {
    isReady:s=>matterReady('materials',s),
    title: '물건과 재료 3D 조사대',
    prompt: '시편을 전자저울·막대자석·망치로 직접 조사해 물체를 이루는 물질을 판별해 보세요.',
    mode: '3D',
    Component: MatterMaterials3DLab,
  },
  'g3-2-matter/properties': {
    isReady:s=>matterReady('properties',s),
    title: '재료 성질 3D 시험대',
    prompt: '손전등·황동 추·쇠못·물 수조를 직접 사용해 나무·유리·고무·철의 성질을 비교해 보세요.',
    mode: '3D',
    Component: MatterProperties3DLab,
  },
  'g3-2-matter/solid-liquid': {
    isReady:s=>matterReady('solid-liquid',s),
    title: '고체·액체 3D 용기 실험대',
    prompt: '넓은 그릇의 물을 좁은 그릇으로 직접 기울여 붓고 고체 블록도 옮겨 모양과 높이 변화를 비교해 보세요.',
    mode: '3D',
    Component: SolidLiquid3DLab,
  },
  'g3-2-matter/air': {
    isReady:s=>matterReady('air',s),
    title: '거꾸로 세운 컵 3D 수조',
    prompt: '거꾸로 세운 컵을 수직으로 물속에 넣었다가 기울여 보며 보이지 않는 공기가 차지하는 자리를 확인해 보세요.',
    mode: '3D',
    Component: AirCup3DLab,
  },
  'g3-2-matter/design': {
    isReady:s=>matterReady('design',s),
    title: '표본 관찰 상자 3D 설계 시험대',
    prompt: '투명한 창문과 미끄러지지 않는 받침을 직접 상자에 조립하고 30° 경사에서 시험해 보세요.',
    mode: '3D',
    Component: MatterDesign3DLab,
  },
};

const pilotArtwork = { 'weigh-air': 'scale', 'gas-uses': 'uses' };
const gasPilot = Object.fromEntries(Object.entries({ ...gasWorkbenchLabs, ...gasCylinderLabs, ...gasLiftLabs }).map(([key, lab]) => {
  const id = key.split('/').at(-1);
  return [key, { ...lab, version: 'gas-pilot', art: `/art/gas-pilot/${pilotArtwork[id] ?? `thumb-${id}`}.webp` }];
}));

const upperLabs = Object.fromEntries(units.flatMap(({ id: unitId, quests }) => quests.filter((quest) => quest.lab)
  .map((quest) => {
    const lab = { ...quest.lab, instructionsId: unitId + '-' + quest.id + '-instructions' };
    function Component(props) {
      return React.createElement(UpperGradeLab, { ...props, lab });
    }
    return [unitId + '/' + quest.id, {
      title: quest.lab.title ?? quest.title,
      prompt: quest.mission,
      version: 'upper-lab',
      mode: '3D',
      Component,
    }];
  })));

const labs = {
  ...firstGrade3Labs,
  ...firstGrade3MoreLabs,
  ...secondGrade3Labs,
  ...secondGrade3MoreLabs,
  ...firstGrade4Labs,
  ...firstGrade4MoreLabs,
  ...secondGrade4Labs,
  ...secondGrade4MoreLabs,
  ...benchLessons,
  ...forceUnit3DLabs,
  ...animalUnit3DLabs,
  ...plantUnit3DLabs,
  ...lifeCyclesUnit3DLabs,
  ...matterUnit3DLabs,
  ...earthSeaUnit3DLabs,
  ...soundUnit3DLabs,
  ...healthUnit3DLabs,
  ...gasPilot,
  ...upperLabs,
  ...term1Labs,
  ...term1BLabs,
  ...term2ALabs,
  ...term2BLabs,
  ...g5Term1ALabs,
  ...g5Term1BLabs,
  ...g5Term2ALabs,
  ...g5Term2BLabs,
  ...g6Term1ALabs,
  ...g6Term1BLabs,
  ...g6Term2ALabs,
  ...g6Term2BLabs,
};

for (const [key,lab] of Object.entries(labs)) {
  labs[key] = {...lab, site:siteFor(...key.split('/'))};
}

export const labFor = (unit, quest) => labs[`${unit?.id}/${quest?.id}`];
export const hasExperiment = (unit, quest) => Boolean(labFor(unit, quest)) || ['magnet', 'sound', 'compare', 'gas'].includes(quest?.activity?.kind);

export function activityKeyFor(profile, unit, quest) {
  const lab = labFor(unit, quest);
  if (lab?.version === 'gas-pilot') return gasPilotKey(profile, unit.id, quest.id);
  const key = `${profile}/${unit.id}/${quest.id}`;
  if (lab?.version === 'g4-2-b-3d' || lab?.version === 'g4-2-a-3d' || lab?.version === 'g4-1-a-3d' || lab?.version === 'health-3d' || lab?.version === 'sound-3d') return `${key}/${lab.version}`;
  if (quest.activity?.kind === 'sound' || benchLessons[`${unit.id}/${quest.id}`]) return key;
  return lab ? `${key}/${lab.version ?? 'visual'}` : key;
}
