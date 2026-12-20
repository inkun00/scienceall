# 초등학교 6학년 과학 단원별 검증 계획

**목표** 두 교사가 한 단원씩 독립적으로 확인해 두 명 모두 통과한 뒤 다음으로 넘어간다. 새 모델 생성과 변환은 하지 않는다.

**대상** 정용재 6학년 과학 지도서 1·2학기, app/content/grade6First.js와 grade6Second.js, 연결된 app/physics와 app/labs, 관찰 및 문항 채점 코드, test/g6*.test.mjs. 실험 결과는 수업용 모형값이다.

**방식** 각 단원에서 두 검사관에게 동시에 목표·탐구·문항·해설·오개념·결과를 대조하도록 맡긴다. 로컬 Chrome에서 직접 조작하고 정답을 주지 않아야 하는 경로도 점검한다. 실패를 재현해 원인과 회귀 검사를 한 번에 수정하고 변경 직후 같은 두 교사와 조작 변경 시 자유도 검사관에게 재검사를 맡긴다. 판단 결과와 검사본 식별값은 검증 대장에 남긴다. 마지막에 npm run build와 npm test를 실행한다.

- [x] 1. 산과 염기 (g6-1-acids) · indicator, carbonate, mixing, daily-use, acidification
- [x] 2. 물체의 운동 (g6-1-motion) · position-time, speed-gates, compare, braking
- [x] 3. 식물의 구조와 기능 (g6-1-plant-structures) · cells, roots, stems, leaves, flower-fruit
- [x] 4. 지구의 운동 (g6-1-earth-motion) · sun-path, star-path, day-night, orbit
- [x] 5. 계절의 변화 (g6-2-seasons) · solar-shadow, daylength, heating-angle, axis-tilt
- [x] 6. 물질의 연소 (g6-2-combustion) · material-change, oxygen-cover, products, air-impact
- [x] 7. 전기의 이용 (g6-2-electricity) · closed-loop, conductor, series, electromagnet, efficient
- [x] 8. 과학과 나의 진로 (g6-2-careers) · heat-survey, rain-design, job-tools, career-plan

이 검증은 구현된 활동과 성취기준의 정합성을 다룬다. 지도서 전체 차시를 앱으로 복제하는 작업이나 실물 기기의 실험값 보증은 포함하지 않는다.
