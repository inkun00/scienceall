import {mountSurvey as mount} from './g6FieldRuntime.js';
export { mountG6ElecLoop3D, mountG6ElecConductor3D, mountG6ElecSeries3D,
  mountG6ElecMagnet3D, mountG6ElecEfficient3D } from './g6Electricity3dRuntime.js';
export const mountG6CareerHeat3D=(canvas,options)=>mount(canvas,'heat-survey',options);
export const mountG6CareerRain3D=(canvas,options)=>mount(canvas,'rain-design',options);
export const mountG6CareerTools3D=(canvas,options)=>mount(canvas,'job-tools',options);
export const mountG6CareerPlan3D=(canvas,options)=>mount(canvas,'career-plan',options);
