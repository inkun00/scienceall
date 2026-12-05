import * as digestion from './g5BodyDigestion.js'
import * as excretion from './g5BodyExcretion.js'
import * as circulation from './g5BodyCirculation.js'
import * as breathing from './g5BodyBreathing.js'
import * as muscles from './g5BodyMuscles.js'

export const models = {digestion,excretion,circulation,breathing,muscles}
export const version = 'g5-body-comparison-1'
export const sources = {
  digestion:['NIDDK · 소화 기관', 'https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works'],
  excretion:['NIDDK · 콩팥', 'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work'],
  circulation:['NHLBI · 심장과 혈액의 흐름', 'https://www.nhlbi.nih.gov/health/heart/blood-flow'],
  breathing:['NHLBI · 호흡과 기체 교환', 'https://www.nhlbi.nih.gov/health/lungs/breathing-benefits'],
  muscles:['OpenStax · Anatomy & Physiology 2e 11.1', 'https://openstax.org/books/anatomy-and-physiology-2e/pages/11-1-interactions-of-skeletal-muscles-their-fascicle-arrangement-and-their-lever-systems'],
}

export function observations(q,s) {
  const a=s?.observations, model=models[q]
  if (s?.bodyVersion!==version || s.quest!==q || !Array.isArray(a) ||
      a.length>2 || !model.valid(a[0])) return []
  return a.length===2 && model.compare(a[0],a[1]) ? a : [a[0]]
}

export const ready=(q,s)=>observations(q,s).length===2

export function record(q,previous,sample) {
  const a=observations(q,previous)
  if (!models[q].valid(sample) || a.length===2 || a.length && !models[q].compare(a[0],sample)) return previous
  const samples=[...a,sample]
  return {...previous,bodyVersion:version,quest:q,observations:samples,
    entries:samples.map(models[q].describe),ready:samples.length===2}
}
