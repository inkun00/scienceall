# 3~6학년 149개 활동 실물·조작·퀘스트 검증 계획

2026-12-14 · 기준 커밋 `caf4a371fb7ab506f28ecdbb499f638885eada12` · 작업 브랜치 `codex/lab-fidelity`

사용자 요청은 실물에 근거한 외형과 움직임, 실제 실험에 가까운 자유 조작, 게임형 UI와 보상, PC 및 모바일 성능이다. 이전 판정과 이번 검사를 분리한다. 완료 조건은 **각 활동에서** 총괄·과학·Labster·자유도 검토자의 판정이 모두 충족이고 최신 검사본과 배포 대상의 코드·자산이 동일한 것이다.

## 재개와 판정

1. `docs/verification-ledger.md` 끝에서 12월 14일 이후 마지막 검사본과 미충족 경로를 본다. `git status --short`, `git write-tree`, `git diff`로 메모와 실제 파일이 같은지 확인한다. 아래 순서에서 처음으로 네 판정이 모두 확인되지 않은 단원부터 미해결 경로를 재현한다. 활동 주소는 `/#quest/{단원 ID}/{활동 ID}`이다.
2. 단원별 기존 QA 자료와 외부 공개 자료를 확인하고 기준 화면과 새 화면, 직접 설치·조작·잘못 놓기·자유 순서·취소·복구·기구 복귀와 실험 초기화를 비교한다. 현장 탐사와 실내 실험, 현미경과 우주 모형도 별도로 확인한다. 차이가 큰 부분을 먼저 고친다.
3. 편집 단위마다 변경 파일과 이전 및 현재 트리, 과거 실패와 실험 방법을 세 독립 검사관에게 즉시 전달한다. 총괄은 화면과 과제·증거·전이·최초 보상·재진입을 본다. 미통과 경로는 재현하고 수정한 뒤 다시 같은 검사를 한다. 각 판정을 대장에 남긴다.
4. 단원별 정상·오류·회복을 브라우저에서 재현하고 중간 상태와 수치를 확인한다. Chrome PC, 좁은 뷰포트 및 터치 에뮬레이션으로 실행한다. 화면 및 동작 지연, 렌더 호출 수, 반응 중 프레임 간격과 반복 진입 오류를 구별한다. 에뮬레이션 결과를 실물 휴대폰의 수치로 간주하지 않는다.
5. 실험의 수치 근거와 모형·기구의 한계, 관찰값과 계산값을 구별한다. 공개 [Labster 조작 안내](https://help.labster.com/en/articles/9177445-how-to-navigate-in-labster-s-new-2024-simulations)와 [화면 안내](https://help.labster.com/en/articles/9140422-new-2024-simulation-look-feel-evolution-in-labster-s-virtual-labs)를 이용해 목표 표시, 조작 단서, 과학적 피드백과 가독성을 비교한다. 비공개 장면·내부 엔진은 비교 대상에 포함하지 않는다.
6. 관련 자동 검사, 전체 `npm test`, `npm run build`, 최종 화면 회귀와 판정 일치를 확인한다. 전체 통과 후에만 GitHub와 Vercel에 배포하고 운영 주소의 커밋과 실제 화면을 대조한다.

## 대상과 순서

등록된 `app/content/index.js` 기준 32단원 149개다. 아래 번호와 활동 ID를 대장에 사용한다. 대장에 이번 회차의 개별 근거가 없는 활동은 미검증이다.

| 순서 | 단원 ID | 단원 | 수 | 활동 ID |
| --- | --- | --- | ---: | --- |
| 1 | g3-1-force | 힘과 우리 생활 | 5 | move, level, spring, lever, ramp |
| 2 | g3-1-animals | 동물의 생활 | 5 | classify, land, water-air, habitats, invention |
| 3 | g3-1-plants | 식물의 생활 | 5 | leaves, field, pond, desert, design |
| 4 | g3-1-life-cycles | 생물의 한살이 | 5 | butterfly, animals, seeds, growth, plant-cycles |
| 5 | g3-2-matter | 물체와 물질 | 5 | materials, properties, solid-liquid, air, design |
| 6 | g3-2-earth-sea | 지구와 바다 | 6 | surface, area, salt, coast, tides, mudflat |
| 7 | g3-2-sound | 소리의 성질 | 5 | vibrate, volume, pitch, medium, noise |
| 8 | g3-2-health | 감염병과 건강한 생활 | 4 | infection, community-impact, routes, habits |
| 9 | g4-1-magnets | 자석의 이용 | 4 | metal-sort, pole-inspection, compass-bench, magnetic-latch |
| 10 | g4-1-water-states | 물의 상태 변화 | 5 | water-forms, freezing-measurement, vapor-route, condensation-trail, collector-design |
| 11 | g4-1-land-change | 땅의 변화 | 4 | river-trail, volcano-model, rock-samples, ground-alert |
| 12 | g4-1-small-living-things | 다양한 생물과 우리 생활 | 5 | fungi-cabinet, pond-slide, bacteria-cards, microbe-impacts, science-exhibit |
| 13 | g4-2-night-sky | 밤하늘 관찰 | 4 | moon-surface, moon-calendar, planet-map, polaris-route |
| 14 | g4-2-ecosystems | 생물과 환경 | 4 | pond-components, pond-roles, pond-food-web, pond-protection |
| 15 | g4-2-gases | 여러 가지 기체 | 5 | weigh-air, temperature, pressure, gas-uses, air-powered-device |
| 16 | g4-2-climate-change | 기후변화와 우리 생활 | 5 | climate-records, human-activities, rising-sea, climate-impacts, climate-plan |
| 17 | g5-1-strata | 지층과 화석 | 5 | deposition, layers, grains, mold, clues |
| 18 | g5-1-light | 빛의 성질 | 5 | visibility, straight, reflection, refraction, lens |
| 19 | g5-1-solutions | 용해와 용액 | 5 | dissolve, solute-type, temperature, concentration, compare |
| 20 | g5-1-human-body | 우리 몸의 구조와 기능 | 5 | muscles, digestion, breathing, circulation, excretion |
| 21 | g5-2-mixtures | 혼합물의 분리 | 5 | sieve, magnet-sort, layers, salt-sand, clean-water |
| 22 | g5-2-weather | 날씨와 우리 생활 | 4 | station, dew-fog-cloud, sea-breeze, pressure-map |
| 23 | g5-2-heat | 열과 우리 생활 | 5 | thermometer, contact, conduction, heat-paths, insulation |
| 24 | g5-2-resources | 자원과 에너지 | 4 | resource-stocks, renewable-site, reuse, efficient-home |
| 25 | g6-1-acids | 산과 염기 | 5 | indicator, carbonate, mixing, daily-use, acidification |
| 26 | g6-1-motion | 물체의 운동 | 4 | position-time, speed-gates, compare, braking |
| 27 | g6-1-plant-structures | 식물의 구조와 기능 | 5 | cells, roots, stems, leaves, flower-fruit |
| 28 | g6-1-earth-motion | 지구의 운동 | 4 | sun-path, star-path, day-night, orbit |
| 29 | g6-2-seasons | 계절의 변화 | 4 | solar-shadow, daylength, heating-angle, axis-tilt |
| 30 | g6-2-combustion | 물질의 연소 | 4 | material-change, oxygen-cover, products, air-impact |
| 31 | g6-2-electricity | 전기의 이용 | 5 | closed-loop, conductor, series, electromagnet, efficient |
| 32 | g6-2-careers | 과학과 나의 진로 | 4 | heat-survey, rain-design, job-tools, career-plan |

## 01. 힘과 우리 생활

[기존 기구 사진과 기준](../../g3-force-qa.md), [PhET 힘과 운동](https://phet.colorado.edu/en/simulations/forces-and-motion-basics), [균형](https://phet.colorado.edu/en/simulations/balancing-act), [질량과 용수철](https://phet.colorado.edu/en/simulations/masses-and-springs), [OpenStax 지레와 빗면](https://openstax.org/books/physics/pages/9-3-simple-machines), [실물 저울](https://spark.iop.org/simple-balance-2), [과학 기구 구성](https://sciencefirst.com/wp-content/uploads/2017/05/32950-Simple-Machines-Kit.pdf)을 대조한다.

- move에서 두 상자·책·문·서랍을 순서 없이 다루고 같은 바닥에서 정지 마찰 한계와 실제 입력을 구분한다.
- level에서 빈 접시 탈착·추 이동·양팔 거리 변경과 토크에 따른 수평 및 두 방향 기울기를 확인한다.
- spring에서 저울과 꾸러미를 설치하고 뺀다. 단독·결합 하중과 정지 전후, 눈금과 고리 연결을 확인한다.
- lever에서 위치에 따라 힘의 효과가 달라지고, 막대와 받침, 손잡이의 힘이 함께 작용해 경첩이 실제 열린 순간만 기록해야 한다.
- ramp에서 평지·짧은 판·긴 판, 중간 이탈과 판 교체, 중력 성분과 입력 최댓값을 확인한다.
