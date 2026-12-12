# 현미경, 자유 조작과 태양계 탐사

기준본 2a32800. 3~6학년 32개 단원 149개 활동을 대상으로 한다. 현장 활동은 입장과 탐사 단서 수집의 순서를 분리한다. 관찰이 성립하는 물리 조건, 설명 과제, 점수와 재도전은 보존한다.

| 사용자 표현 | 실험에서 확인할 동작 | 검증 |
|---|---|---|
| 우주 공간에서 각 행성의 크기와 거리 | 태양과 8개 행성 선택, 근접 비행과 공전, 임의 두 천체 지름 비교, 기록 | 공통 길이 단위, 태양 중심 거리, 타원 궤도와 지름비, 모바일, 재진입과 초기화 |
| 배율도 조정해서 해상도 깨짐 없이 | pond-slide와 cells에서 10배 접안과 4·10·40배 대물, 재물대, 초점과 빛을 조작 | 네 표본 각각의 관찰 중심과 시야 폭, 고밀도 화면 재렌더, 빈 시야, 초점 이탈과 재관찰 |
| 정해진 순서에 연연하지 말고 | 현장과 실험대 자유 왕복, 설치·시간·비교 조작의 순서를 분리 | 149개 진입 확인 및 학년별 역순·무효 입력·단일 관찰·복구 |
| 검증 에이전트로 여러번 | 독립 판정과 실패 동작 재검사 | 변경 트리별 증거와 남은 범위는 docs/verification-ledger.md에 남긴다 |

1. 4학년 태양계 모형을 기준 사례로 우주 장면과 퀘스트를 연결한다. 태양·금성 구분, 지구 운동과 계절의 연계 활동에서는 원래 실험대로 돌아올 수 있게 한다.
2. 현장 단서가 없어도 도구를 열고 기록을 보존한다. 나비, 달과 깃발, 전구, 단면 등에서 순서만 검사하는 조건을 조정한다.
3. 현미경은 표본과 조작을 3D 실험대와 관찰창에서 공유한다. 벡터로 표본을 다시 그리며 초점이 어긋난 흐림과 화소 확대를 구분한다.
4. 변경마다 재검사하고 빌드, 테스트, 브라우저 시나리오와 실제 화면을 대조한다.

## 자료와 모형 한계

- [NASA Eyes](https://science.nasa.gov/eyes/)의 탐사와 대상 전환을 참고했다. [JPL 행성 물리량](https://ssd.jpl.nasa.gov/planets/phys_par.html)의 평균 반지름과 [궤도 표 1](https://ssd.jpl.nasa.gov/planets/approx_pos.html)의 J2000 요소를 사용한다. 지구는 지구·달 질량중심 궤도를 사용한다. 고정 타원에서 케플러 방정식을 푼 교육용 위치로 실시간 천체력과 다르다. 지름 비교는 정사영으로 간격을 줄인다.
- public/art/solar의 천체·고리·구름·별 배경은 [Solar System Scope](https://www.solarsystemscope.com/textures/)가 제공하는 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 2K 지도다. 파일 이름에서 2k_를 생략하고 원본을 구면 및 고리에 투영했다. 광량, 색과 자전축 방향은 설명용이다.
- [Idaho State University](https://www.isu.edu/biology/biolab/instructor-training/technology/microscopes/)의 복합 현미경 배율과 상 반전, [Nikon](https://www.microscopyu.com/microscopy-basics/depth-of-field-and-depth-of-focus)의 초점 심도, [Labster](https://www.labster.com/simulations/light-microscopy)의 공개 조작 과제를 참고한다. 표본의 색, 위치, 초점 범위는 교육용 가상값이다.

## 대상 목록

| 단원 | 현장 | 실내 |
|---|---|---|
| g3-1-force | — | move, level, spring, lever, ramp |
| g3-1-animals | classify, land, water-air, habitats | invention |
| g3-1-plants | leaves, field, pond, desert, design | — |
| g3-1-life-cycles | butterfly, animals, seeds, growth, plant-cycles | — |
| g3-2-matter | — | materials, properties, solid-liquid, air, design |
| g3-2-earth-sea | surface, area, salt, coast, tides, mudflat | — |
| g3-2-sound | — | vibrate, volume, pitch, medium, noise |
| g3-2-health | — | infection, community-impact, routes, habits |
| g4-1-magnets | — | metal-sort, pole-inspection, compass-bench, magnetic-latch |
| g4-1-water-states | water-forms, condensation-trail | freezing-measurement, vapor-route, collector-design |
| g4-1-land-change | river-trail, volcano-model, rock-samples, ground-alert | — |
| g4-1-small-living-things | fungi-cabinet, pond-slide, microbe-impacts | bacteria-cards, science-exhibit |
| g4-2-night-sky | moon-surface, moon-calendar, planet-map, polaris-route | — |
| g4-2-ecosystems | pond-components, pond-roles, pond-food-web, pond-protection | — |
| g4-2-gases | — | weigh-air, temperature, pressure, gas-uses, air-powered-device |
| g4-2-climate-change | climate-records, human-activities, rising-sea, climate-impacts, climate-plan | — |
| g5-1-strata | deposition, layers, grains, mold, clues | — |
| g5-1-light | — | visibility, straight, reflection, refraction, lens |
| g5-1-solutions | — | dissolve, solute-type, temperature, concentration, compare |
| g5-1-human-body | — | muscles, digestion, breathing, circulation, excretion |
| g5-2-mixtures | sieve, salt-sand, clean-water | magnet-sort, layers |
| g5-2-weather | station, dew-fog-cloud, sea-breeze, pressure-map | — |
| g5-2-heat | — | thermometer, contact, conduction, heat-paths, insulation |
| g5-2-resources | resource-stocks, renewable-site | reuse, efficient-home |
| g6-1-acids | acidification | indicator, carbonate, mixing, daily-use |
| g6-1-motion | position-time, speed-gates, compare, braking | — |
| g6-1-plant-structures | cells, roots, stems, leaves, flower-fruit | — |
| g6-1-earth-motion | sun-path, star-path, day-night, orbit | — |
| g6-2-seasons | solar-shadow, daylength, heating-angle, axis-tilt | — |
| g6-2-combustion | air-impact | material-change, oxygen-cover, products |
| g6-2-electricity | — | closed-loop, conductor, series, electromagnet, efficient |
| g6-2-careers | heat-survey, rain-design, job-tools, career-plan | — |
