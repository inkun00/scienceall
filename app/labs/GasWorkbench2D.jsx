import { AirScaleLab } from './AirScaleLab.jsx';
import { GasUses } from './GasUsesLab.jsx';

export const gasWorkbenchLabs = {
  'g4-2-gases/weigh-air': { title: '공기의 무게 실험대', prompt: '같은 밀폐 통을 공기를 더 넣기 전과 후에 재어요.', mode: '3D', Component: AirScaleLab },
  'g4-2-gases/gas-uses': { title: '기체의 쓰임 전시장', prompt: '풍선과 탄산수, 산소 표본을 직접 움직여 세 기체의 성질을 찾아요.', mode: '3D', Component: GasUses },
};
