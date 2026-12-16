# 2026-12-16 · 물체 접점과 휠 조작 검사

## 판정 범위

- 3~6학년 8학기·32단원의 기존 149개 실험에서 물체를 누른 지점에 손을 두고 이동하는 경로를 점검했다. 물체에서 기울기·고정 축·걸이·도달 범위 같은 원래 제약을 유지한다. 카메라, 고정 손잡이, 링크 연결은 각 실험의 입력 방식으로 확인했다.
- 망치(3-2 물체와 물질), 북채(3-2 소리의 성질), 공이(5-1 우리 몸의 구조와 기능)에 상하 휠을 적용했다. 휠을 내리면 아래로, 올리면 위로 움직인다. 회전은 망치 Alt+휠, 북채 Shift+휠이다. 높이를 조금씩 조절할 때는 망치 Shift+휠, 북채 Alt+휠을 쓴다. 놓아서 떨어뜨리는 경로와 터치의 두 번째 손가락 조작을 유지한다. 공이는 누르는 방향에서만 접촉한 과자가 부서진다.
- 실제 화면에서 읽은 좌표는 **게임 좌표**다. Rapier의 강체·충격량과 화면 진동을 나누어 검사했다. 휠의 방향과 세기는 손으로 움직이는 명령으로 모형화했고, 손이 가한 실제 힘을 측정한 값은 아니다. 막힌 아랫면에 상향 타격으로 새 관찰 기록을 만들지 않는다. 전 활동의 모든 물체 조합·모든 화면 크기나 실기기, 실험 목표 149건의 전 과정 완주를 의미하지 않는다.
- 디자인 참고는 [Labster의 힘 실험](https://www.labster.com/simulations/forces-and-free-body-diagrams), [자기장](https://www.labster.com/simulations/magnetic-fields), [공개 데모](https://www.labster.com/simulations/demo)다. 구현 기준은 [Three.js Raycaster](https://threejs.org/docs/pages/Raycaster.html), [Rapier 접촉 조회](https://rapier.rs/docs/user_guides/javascript/scene_queries/), [휠 단위](https://developer.mozilla.org/en-US/docs/Web/API/WheelEvent/deltaMode)를 확인했다. 유료 화면과 내부 엔진은 대조하지 않았다.

## 독립 검사와 수정

검사 전 교육과정 변경본을 보존했다. 임시 인덱스로 앱·자산·스크립트·테스트·실행 설정 범위의 Git 트리를 만들었으며 실제 작업 인덱스와 분리했다. 변경 직전 기준은 `edd752a2e9de3c07c250bec773ebd536adbcec91`다. 각 회차에서 독립 세 판정을 받기 전에 다음 소스를 변경하지 않았다. 로컬 임시 로그는 `.superpowers/sdd/2026-12-16-grip/` 아래에 있다.

| 회차 · Git 트리 | 과학·물리 | 자유도 | Labster | 재현·조치·검사 자료 |
|---|---|---|---|---|
| 1 · `f97aefbcbf78bce83fc8d89fb6673ed03ce56694` | 미충족 | 미충족 | 미충족 | 기존 손 오프셋 고정을 표면 좌표로 바꾸고 세 도구 휠을 구현했다. 북채를 내려 북 옆으로 밀고 올리면 허위 진동, 들어 놓으면 낙하 누락, 접시 테두리로 잡으면 깊이 0.3692 이탈. 터치·빗나감 안내도 오류. pre, post, rep1, repbalance, repguide, reptouch 로그. |
| 2 · `cf7499b85c84ad8d0c97fdf10af2793dca648882` | 미충족 | 미충족 | 미충족 | 북통·받침 충돌, 낙하와 접시 깊이, 안내를 수정했다. 북은 진동 98%, 접시 4칸 장착을 확인했다. 망치 최고점 낙하 시 A의 소리와 B의 빠른 타격 누락을 재현했다. rb2s, rs2, fi-hammer-r2, sv-fall2 로그. |
| 3 · `d05d2ab9c649676abd8ae54e0b41af92afc2057b` | 미충족 | 충족 | 미충족 | 망치 운동 중 240 Hz로 세분화하고 접촉쌍의 충격량과 법선을 확인했다. 최고점과 재료 네 종류가 모두 기록됐다. A·B·C에서 표본에 댄 채 휠을 연속으로 내리면 매번 소리가 나는 문제를 재현했다. again3, sv-strips3, fi-allhits-r3 로그. |
| 4 · `81525082766d4c3e72bbeaf7c7599f68a1ecc24b` | 충족 | 충족 | 충족 | 시작 방향에 이미 닿은 표면이 있는지 확인하고 얇은 표본의 탁상 제약을 추가했다. 첫 타격·재타격·접촉 중 무음 정상. 별도 관찰에서 A의 렌더 중심이 반두께 0.018보다 낮은 0.0149까지 내려가는 현상을 발견했다. sv-repeat4, sv-fall4, li-r4-redo, fi-repeat-r4 로그. |
| 5 · `b92cc035519239facbccb50c50f0db3f08a80863` | 조작 충족 | 충족 | 표시 미충족 | 반동 0.24초까지 물리 제약을 연장했다. 물리 위치 복사 뒤 화면 연출용 진동을 더하는 단계에서 표본 바닥이 약 0.0031 아래로 내려감을 분리 측정했다. fall5, sv-physical5, li-r5-clock 로그. |
| 6 · `7a63e3aa8dc599ff37b8d63d37745e00ecbc9e86` | 충족 | 충족 | 충족 | 회전된 직육면체의 반높이를 물리와 렌더링이 공유한다. 진동 후 화면의 가장 낮은 모서리가 탁상 아래로 내려가지 않게 했다. 391개 화면의 표시 바닥 최솟값 0, 84개 화면에서 모델 정점 1,764개씩 검사했다. li-r6-rebound, li-r6-vertices, fi-corners-r6, sv-fall6 로그. |

물리 검사관은 최종본에서 최고점·기본 낙하 5/5, 각 표본 강·약 타격 8/8을 확인했다. 별도 128프레임에서 회전한 8개 모서리와 GLB 전 정점의 최저 높이는 각각 0과 약 +0.00000001이었다. 강체의 모형 좌표에는 최대 약 0.00044의 수치 오차가 있었다. 렌더링 표본의 탁상 관통과 기록 누락은 재현되지 않았다. 자유도 검사관은 접촉 중 같은 방향 입력 3회씩과 재상승 뒤 연속 5회 입력, 역순·취소를 확인했다.

### 다시 확인하는 순서

1. `npm run build` 후 `npx vite preview --host 127.0.0.1 --port 5396`에서 `#quest/g3-2-matter/materials`로 간다. 망치 머리와 손잡이 끝을 번갈아 잡아 옮기고 Esc로 되돌린다. 너비 1366, 높이 836에서 손잡이(633,595)를 잡아 표본 A 위(371,532)로 옮긴다. 휠 위로 들어 최고점에서 놓고, 같은 동작을 이번에는 휠 아래로 쳐서 비교한다. B·C·D에서도 반복한다. 맞닿은 채 내리기를 반복한 다음 들어 다시 친다. 손잡이만 닿을 때와 빈 탁자도 비교한다.
2. `#quest/g3-2-sound/vibrate`에서 북채 손잡이를 잡고 제자리에서 휠을 내려 북통 옆으로 끈다. 북 안으로 들어가지 않아야 한다. 올려 북 위로 옮긴 뒤 정상 타격한다. 철금과 고무줄도 확인한다. 재진입과 초기화로 3/3과 0/3을 비교한다.
3. `#quest/g5-1-human-body/digestion`에서 공이를 잡아 같은 위치에서 내리고 올린다. 과자 가루가 0에서 3.6 g으로 바뀌고 들어 올려도 보존되며 Esc로 0으로 되돌아간다. `#quest/g3-1-force/level`에서는 접시 앞 테두리를 잡아 양쪽 4칸에 매달고 깊이 0과 수평을 확인한다.

## 최종 검사 범위와 근거

- 검사본과 작업본의 Git 트리 `7a63e3aa8dc599ff37b8d63d37745e00ecbc9e86`가 일치했다. 변경 파일 28개와 SHA-256은 아래에 보존했다. `git diff --check`와 `npm run build`, `npm test -- --test-concurrency=2`에서 테스트 1,248건이 통과했다. 빌드는 일부 번들이 500 kB보다 크다는 경고를 남겼다.
- Chrome 1366×768에서 3~4학년 76/76 및 5~6학년 73/73을 열었다. 활동 제목·그림 크기·WebGL 렌더링·가로 넘침을 확인하고 실제 포인터로 한 지점 이상을 누르고 끌어 취소·놓기를 시도했다. 일반 조작 134개와 개별 경로 15개에 중복·누락이 없다. 확인한 대상과 반응을 아래에 적었다. 수위계·먹이그물 같은 고정 조작은 해당 반응으로 확인했다.
- 로컬 정적 미리보기의 `/api/status`는 502였다. 모델 및 조작 화면에 다른 요청 실패나 페이지 예외는 없었다. 온라인 답변 진단은 검사 범위에 포함하지 않았다. 모바일은 360px·390px 터치 에뮬레이션에서 대표 경로를 확인했다.
- `lower6-release.json`, `upper6-release.json`, `sp6-summary.json`, `matrix6.md`, `base6.log`, `w6.log`, `touch6.log`, `r6-tests.log`, `r6-build.log`는 로컬 검사용 파일이다. 기준 자료는 `docs/superpowers/plans/2026-12-16-grip.md`에 있다.
- 게임 총괄이 [8학기 줄거리](story/season-stories.md), [보상 목록](story/items.md), [첫 학기 설계](story/g3-1-design.md)와 [요약본](../output/pdf/scienceall-story.pdf)을 검토했다. 동일 이름 5쌍은 단원과 활동을 합친 키로 식별한다. 연도별 사진과 결과 대사의 일치, 물갈퀴 비교 조건, 갈고리 패드, 7화 전송 시각의 근거를 보완해 재검토했다. 32단원, 전체 키와 고유 아이템 각 149개, 산마루 사용 판정 20개, 학기 결말 8개를 대조했다. 새 스토리는 설계만 검증했고 구현 및 배포는 하지 않았다.

## 활동별 확인표

| 단원/활동 | 제목 | 관찰한 대상과 반응 | 입력 검사 |
|---|---|---|---|
| `g3-1-force/move` | 상자를 출발시켜 | books · 잡기 커서 | 개별 |
| `g3-1-force/level` | 흔들리는 무게 검사대 | left · 손 표시 | 공통 |
| `g3-1-force/spring` | 수상한 두 꾸러미 | cloth · 손 표시 | 공통 |
| `g3-1-force/lever` | 끼인 뚜껑 들어 올리기 | bar · 손 표시 | 공통 |
| `g3-1-force/ramp` | 경사로 놓기 | long · 손 표시 | 공통 |
| `g3-1-animals/classify` | 관찰실 카드 나누기 | magnifier · 손 표시 | 공통 |
| `g3-1-animals/land` | 흙길에서 끊긴 발자국 | mole · 손 표시 | 공통 |
| `g3-1-animals/water-air` | 수면 위와 수면 아래 | fish · 손 표시 | 공통 |
| `g3-1-animals/habitats` | 서식지에서 온 음성 쪽지 | goral · 손 표시 | 공통 |
| `g3-1-animals/invention` | 수영 장갑 새 도면 | sled · 손 표시 | 공통 |
| `g3-1-plants/leaves` | 잎 도감의 빈 칸 | magnifier · 손 표시 | 공통 |
| `g3-1-plants/field` | 숲가 길의 두 줄기 | pine · 손 표시 | 공통 |
| `g3-1-plants/pond` | 연못의 세 층 | current · 손 표시 | 공통 |
| `g3-1-plants/desert` | 물을 간직한 줄기 | cactus · 손 표시 | 공통 |
| `g3-1-plants/design` | 정원 주머니 고정장치 | hooks15 · 손 표시 | 공통 |
| `g3-1-life-cycles/butterfly` | 나비 달력 복구 | ThermometerStand · 손 표시 | 공통 |
| `g3-1-life-cycles/animals` | 세 동물의 시작 사진 | NurseryScope · 손 표시 | 공통 |
| `g3-1-life-cycles/seeds` | 젖은 접시, 마른 접시 | SeedPadLeft · 손 표시 | 공통 |
| `g3-1-life-cycles/growth` | 싹이 난 뒤의 화분 | Pot_Dark · 손 표시 | 공통 |
| `g3-1-life-cycles/plant-cycles` | 계절을 건너는 식물 | SeasonLogger · 손 표시 | 공통 |
| `g3-2-matter/materials` | 물건 이름과 재료 이름 | hammer · 잡기 표시 | 공통 |
| `g3-2-matter/properties` | 재료 시험표 | strip:Glass · 잡기 표시 | 공통 |
| `g3-2-matter/solid-liquid` | 용기 바꾸기 검사 | wide · 잡기 표시 | 공통 |
| `g3-2-matter/air` | 보이지 않는 자리 | cup · 잡기 표시 | 공통 |
| `g3-2-matter/design` | 관찰 상자를 완성해 | box · 잡기 표시 | 공통 |
| `g3-2-earth-sea/surface` | 지구를 둘러싼 것 | Globe · 잡기 표시 | 공통 |
| `g3-2-earth-sea/area` | 푸른 칸을 세어 봐 | Globe · 잡기 표시 | 공통 |
| `g3-2-earth-sea/salt` | 물방울이 남긴 흔적 | DishSetFresh · 잡기 표시 | 공통 |
| `g3-2-earth-sea/coast` | 바닷가 사진의 자리 | Drone · 잡기 표시 | 공통 |
| `g3-2-earth-sea/tides` | 물이 물러난 뒤 | Boat · 잡기 표시 | 공통 |
| `g3-2-earth-sea/mudflat` | 갯벌에 남긴 관찰 발자국 | Loupe · 잡기 표시 | 공통 |
| `g3-2-sound/vibrate` | 움직임으로 소리 찾기 | String0 · 잡기 표시 | 공통 |
| `g3-2-sound/volume` | 작게 울리는 방송 신호 | Clamp · 잡기 표시 | 공통 |
| `g3-2-sound/pitch` | 높은 음의 암호 | Bar2 · 잡기 표시 | 공통 |
| `g3-2-sound/medium` | 소리가 건넌 길 | PlayWood · 잡기 표시 | 공통 |
| `g3-2-sound/noise` | 옆방을 위해 볼륨 내리기 | PanelEmpty · 잡기 표시 | 공통 |
| `g3-2-health/infection` | 감염병 분류 안내소 | VaccinePass · 잡기 표시 | 공통 |
| `g3-2-health/community-impact` | 함께 돌보는 행사 | Share · 잡기 표시 | 공통 |
| `g3-2-health/routes` | 상황에 맞는 예방 도구 | Net · 잡기 표시 | 공통 |
| `g3-2-health/habits` | 예방 습관 실천표 | Towel · 잡기 표시 | 공통 |
| `g4-1-magnets/metal-sort` | 섞인 부품에서 철 찾기 | Paper · 선택 표시 | 공통 |
| `g4-1-magnets/pole-inspection` | 막대자석의 힘 센 곳 표시하기 | Magnet · 선택 표시 | 공통 |
| `g4-1-magnets/compass-bench` | 극을 돌려 방향판 살리기 | Compass · 선택 표시 | 공통 |
| `g4-1-magnets/magnetic-latch` | 한 손으로 여는 문 만들기 | Plate · 선택 표시 | 공통 |
| `g4-1-water-states/water-forms` | 온실 물 표본 대조하기 | Beaker · 잡기 표시 | 공통 |
| `g4-1-water-states/freezing-measurement` | 얼어서 넘친 눈금의 비밀 | Sample · 잡기 표시 | 공통 |
| `g4-1-water-states/vapor-route` | 젖은 천에서 떠난 물 따라가기 | Beaker · 잡기 표시 | 공통 |
| `g4-1-water-states/condensation-trail` | 차가운 벽의 물방울 찾기 | Humidity · 잡기 표시 | 공통 |
| `g4-1-water-states/collector-design` | 물방울 수집기 조립하기 | Flat · 잡기 표시 | 공통 |
| `g4-1-land-change/river-trail` | 강이 옮긴 모래 추적하기 | Can · 잡기 표시 | 공통 |
| `g4-1-land-change/volcano-model` | 분출 흔적을 모형에 복원하기 | Melt · 잡기 표시 | 공통 |
| `g4-1-land-change/rock-samples` | 암석 보관함의 두 종류 | Lens · 잡기 표시 | 공통 |
| `g4-1-land-change/ground-alert` | 흔들린 마을의 안내판 | Cover · 잡기 표시 | 공통 |
| `g4-1-small-living-things/fungi-cabinet` | 버섯과 곰팡이 전시 칸 채우기 | Lens · 잡기 표시 | 공통 |
| `g4-1-small-living-things/pond-slide` | 현미경 속 연못 생물의 이름표 | Algae · 잡기 표시 | 공통 |
| `g4-1-small-living-things/bacteria-cards` | 세균의 역할 카드 검토하기 | Decay · 잡기 표시 | 공통 |
| `g4-1-small-living-things/microbe-impacts` | 작은 생물이 바꾼 세 장면 | Dial · 잡기 표시 | 공통 |
| `g4-1-small-living-things/science-exhibit` | 생활을 바꾼 생명과학 전시하기 | Breakdown · 잡기 표시 | 공통 |
| `g4-2-night-sky/moon-surface` | 달 표면에서 둥근 흔적 찾기 | Lens · 잡기 표시 | 공통 |
| `g4-2-night-sky/moon-calendar` | 달의 모양 달력 복구하기 | Plan · 잡기 표시 | 공통 |
| `g4-2-night-sky/planet-map` | 태양계 탐사 지도 완성하기 | Saturn · 잡기 표시 | 개별 |
| `g4-2-night-sky/polaris-route` | 별 지도에서 북쪽 찾기 | Rule · 잡기 표시 | 공통 |
| `g4-2-ecosystems/pond-components` | 연못 지도에 살아 있는 것 표시하기 | Float · 표시값 변화 | 개별 |
| `g4-2-ecosystems/pond-roles` | 갈대, 달팽이, 균류의 일거리 | Leaves · 잡기 표시 | 개별 |
| `g4-2-ecosystems/pond-food-web` | 개구리 먹이 관계 이어 보기 | Frog · 표시값 변화 | 개별 |
| `g4-2-ecosystems/pond-protection` | 산책길을 고쳐 연못 지키기 | Deck · 잡기 표시 | 개별 |
| `g4-2-gases/weigh-air` | 보이지 않는 추가 무게 | tank · 잡기 커서 | 공통 |
| `g4-2-gases/temperature` | 온도로 실린더 눈금 맞추기 | GlassShell · 장면 이동 | 개별 |
| `g4-2-gases/pressure` | 추를 바꿔 완충 장치 시험하기 | Weight1 · 장면 이동 | 개별 |
| `g4-2-gases/gas-uses` | 기지 보관함의 기체 쓰임 찾기 | air · 잡기 표시 | 개별 |
| `g4-2-gases/air-powered-device` | 공기로 운반대를 움직이기 | HeavyLoad · 잡기 커서 | 개별 |
| `g4-2-climate-change/climate-records` | 여러 해에 걸친 온도 기록 읽기 | WeatherDoor · 손 표시 | 공통 |
| `g4-2-climate-change/human-activities` | 배출이 늘어난 까닭 추적하기 | Traffic0 · 손 표시 | 공통 |
| `g4-2-climate-change/rising-sea` | 바닷물이 높아진 마을 지도 | First · 손 표시 | 공통 |
| `g4-2-climate-change/climate-impacts` | 더운 날과 마른 연못의 기록 | Canopy · 손 표시 | 공통 |
| `g4-2-climate-change/climate-plan` | 마을에서 오늘 시작할 일 정하기 | VisitBus · 손 표시 | 공통 |
| `g5-1-strata/deposition` | 수조에 쌓이는 층 | Hand · 손 표시 | 공통 |
| `g5-1-strata/layers` | 지층 단면의 경계 찾기 | FoldGrip · 잡기 표시 | 공통 |
| `g5-1-strata/grains` | 퇴적암 감별대 | Rock0 · 잡기 표시 | 공통 |
| `g5-1-strata/mold` | 화석 자국을 남기는 바닥 | Cover · 잡기 표시 | 공통 |
| `g5-1-strata/clues` | 사라진 옛 환경의 증거 | Fossil0 · 잡기 표시 | 공통 |
| `g5-1-light/visibility` | 어두운 상자 속 표본 | Block · 잡기 표시 | 공통 |
| `g5-1-light/straight` | 구멍판 세 장 | Screen · 잡기 표시 | 공통 |
| `g5-1-light/reflection` | 빛받이에 반사점 놓기 | Mirror · 잡기 표시 | 공통 |
| `g5-1-light/refraction` | 물과 공기의 경계에서 꺾이는 빛길 | Laser · 잡기 표시 | 공통 |
| `g5-1-light/lens` | 렌즈 뒤에 밝은 점 맞추기 | Screen · 잡기 표시 | 공통 |
| `g5-1-solutions/dissolve` | 보이지 않는 설탕의 질량 | Beaker0 · 잡기 표시 | 공통 |
| `g5-1-solutions/solute-type` | 소금과 설탕이 녹는 양 | Beaker0 · 잡기 표시 | 공통 |
| `g5-1-solutions/temperature` | 가열판 위의 설탕 용액 | Beaker0 · 잡기 표시 | 공통 |
| `g5-1-solutions/concentration` | 소금물의 진하기 맞추기 | Piston · 잡기 표시 | 공통 |
| `g5-1-solutions/compare` | 빨대 비중계로 비교하기 | Beaker0 · 잡기 표시 | 공통 |
| `g5-1-human-body/muscles` | 두 근육과 팔꿈치 | 굽힘 · 표시값 변화 | 개별 |
| `g5-1-human-body/digestion` | 잘게 씹으면 무엇이 달라질까? | pestle · 장면 이동 | 개별 |
| `g5-1-human-body/breathing` | 고무막과 풍선 호흡 모형 | membrane · 표시값 변화 | 개별 |
| `g5-1-human-body/circulation` | 심장은 혈액을 어떻게 보낼까? | pump · 표시값 변화 | 개별 |
| `g5-1-human-body/excretion` | 콩팥에서 방광까지 | tap · 표시값 변화 | 개별 |
| `g5-2-mixtures/sieve` | 자갈과 모래 고르기 | Fine · 잡기 표시 | 공통 |
| `g5-2-mixtures/magnet-sort` | 재활용장 철 조각 모으기 | Magnet · 잡기 표시 | 공통 |
| `g5-2-mixtures/layers` | 물과 기름을 따로 담기 | Cup0 · 잡기 표시 | 공통 |
| `g5-2-mixtures/salt-sand` | 거름종이와 증발 접시 연결하기 | Paper · 잡기 표시 | 공통 |
| `g5-2-mixtures/clean-water` | 여과 장치 고쳐 쓰기 | Gravel · 잡기 표시 | 공통 |
| `g5-2-weather/station` | 학교 주변의 기상 요소 재기 | Thermo · 잡기 표시 | 공통 |
| `g5-2-weather/dew-fog-cloud` | 차가운 곳에서 물방울 찾기 | Wet · 잡기 표시 | 공통 |
| `g5-2-weather/sea-breeze` | 모래와 물 위의 바람 관찰하기 | Shade · 잡기 표시 | 공통 |
| `g5-2-weather/pressure-map` | 기압 지도로 구름 예보하기 | Lift · 잡기 표시 | 공통 |
| `g5-2-heat/thermometer` | 세 비커의 온도 정확히 재기 | Thermo · 잡기 표시 | 공통 |
| `g5-2-heat/contact` | 두 물통 사이의 열 따라가기 | Hot · 잡기 표시 | 공통 |
| `g5-2-heat/conduction` | 막대를 따라가는 열 찾기 | Clamp · 잡기 표시 | 공통 |
| `g5-2-heat/heat-paths` | 움직이는 물과 열등의 빛 비교하기 | Shield · 잡기 표시 | 공통 |
| `g5-2-heat/insulation` | 보온 컵에 뚜껑과 단열 띠 달기 | Lid · 잡기 표시 | 공통 |
| `g5-2-resources/resource-stocks` | 같은 출력으로 자원 변화 비교하기 | Dial · 잡기 표시 | 공통 |
| `g5-2-resources/renewable-site` | 바람과 햇빛에 맞는 발전 위치 찾기 | Solar · 잡기 표시 | 공통 |
| `g5-2-resources/reuse` | 같은 수의 상자를 자원 적게 써서 준비하기 | Timber · 잡기 표시 | 공통 |
| `g5-2-resources/efficient-home` | 같은 밝기의 조명 전력 비교하기 | Filament · 잡기 표시 | 공통 |
| `g6-1-acids/indicator` | 지시약으로 세 용액 구별하기 | Dropper · 선택 표시 | 공통 |
| `g6-1-acids/carbonate` | 식초와 물에서 조각의 변화 비교하기 | CapLever · 선택 표시 | 공통 |
| `g6-1-acids/mixing` | 두 용액을 섞어 BTB 색 비교하기 | Piston0 · 선택 표시 | 공통 |
| `g6-1-acids/daily-use` | 청소 견본에 맞는 용액 찾기 | Cleaner0 · 선택 표시 | 공통 |
| `g6-1-acids/acidification` | 호수의 산성화와 생물에 미칠 영향 | Inlet · 손 표시 | 공통 |
| `g6-1-motion/position-time` | 수레 위치의 시간 기록 | Cart · 선택 표시 | 공통 |
| `g6-1-motion/speed-gates` | 두 광센서로 속력 재기 | Cart · 선택 표시 | 공통 |
| `g6-1-motion/compare` | 두 수레의 빠르기 판정 | Cart · 선택 표시 | 공통 |
| `g6-1-motion/braking` | 멈춤 거리를 넓혀 안전선 세우기 | Pavement · 선택 표시 | 공통 |
| `g6-1-plant-structures/cells` | 표본과 초점 손잡이로 세포 찾기 | Focus · 선택 표시 | 공통 |
| `g6-1-plant-structures/roots` | 뿌리가 있는 표본의 물 흡수 | Plant0 · 손 표시 | 공통 |
| `g6-1-plant-structures/stems` | 줄기의 물 이동 통로 추적 | Stem · 선택 표시 | 공통 |
| `g6-1-plant-structures/leaves` | 잎 있는 가지에서 생긴 물방울 | Cover0 · 선택 표시 | 공통 |
| `g6-1-plant-structures/flower-fruit` | 꽃과 열매 단면 비교 | Turntable · 손 표시 | 공통 |
| `g6-1-earth-motion/sun-path` | 태양 추적과 그림자 자국 | Rod · 선택 표시 | 공통 |
| `g6-1-earth-motion/star-path` | 북쪽 하늘 별과 북극성 추적 | Sky · 선택 표시 | 공통 |
| `g6-1-earth-motion/day-night` | 지구본을 돌려 낮과 밤 찾기 | Globe · 선택 표시 | 공통 |
| `g6-1-earth-motion/orbit` | 공전 궤도와 계절 별자리 | Earth · 선택 표시 | 공통 |
| `g6-2-seasons/solar-shadow` | 태양 고도와 그림자 재기 | Rod · 선택 표시 | 공통 |
| `g6-2-seasons/daylength` | 계절별 남중 고도와 낮의 길이 | Earth · 선택 표시 | 공통 |
| `g6-2-seasons/heating-angle` | 같은 빛을 받는 두 지표 | Plate0 · 선택 표시 | 공통 |
| `g6-2-seasons/axis-tilt` | 기울어진 자전축을 놓아 보는 공전 모형 | Tilted · 선택 표시 | 공통 |
| `g6-2-combustion/material-change` | 모양 변화와 물질 변화 비교하기 | Lens · 선택 표시 | 공통 |
| `g6-2-combustion/oxygen-cover` | 덮개 속 가상 불꽃 관찰하기 | Cover · 선택 표시 | 공통 |
| `g6-2-combustion/products` | 연소 전과 후의 모형 시료 살피기 | Probe · 선택 표시 | 공통 |
| `g6-2-combustion/air-impact` | 같은 일을 하며 배출량 줄이기 | Fossil · 선택 표시 | 공통 |
| `g6-2-electricity/closed-loop` | 전선 끝을 이어 불 켜기 | Load · 선택 표시 | 공통 |
| `g6-2-electricity/conductor` | 회로의 빈 곳에 시험편 끼우기 | Load · 선택 표시 | 공통 |
| `g6-2-electricity/series` | 전지를 더 넣어 밝기 비교하기 | Load · 선택 표시 | 공통 |
| `g6-2-electricity/electromagnet` | 전자석과 철 조각 시험하기 | Iron0 · 선택 표시 | 공통 |
| `g6-2-electricity/efficient` | 전력계로 조명과 대기 전력 살피기 | Meter · 선택 표시 | 공통 |
| `g6-2-careers/heat-survey` | 환경 조사원이 되어 온도 지도 만들기 | Thermometer · 선택 표시 | 공통 |
| `g6-2-careers/rain-design` | 같은 비가 내린 마을 설계 비교하기 | Garden · 선택 표시 | 공통 |
| `g6-2-careers/job-tools` | 동료의 도구로 현장 단서 찾기 | Survey · 선택 표시 | 공통 |
| `g6-2-careers/career-plan` | 문제·관찰·내 역할을 이어 조사 제안하기 | Gauge · 선택 표시 | 공통 |

## 조작 수정 파일의 SHA-256

~~~text
1941a2a1f08c817347da6ad3e5b6ed7435b0b375d5c106caa4288724c55cf9c8  app/labs/G5BodyLab.jsx
323508d85a74ebfb2f7ba8aaf46301e06fb0ac5904b2110c118294c9c4bb1905  app/labs/MatterUnit3DLabs.jsx
c6436ce35526d8160079186fa348062723344179a29f037be9ecf82fefdffa99  app/labs/SoundUnit3DLabs.jsx
e056d519a7ac006e28b65510a296b0023c25b447471df6abf70ccb2772ec03db  app/labs/airScaleInteraction.js
957b51c77a5c70efb2a429596bfeccb132f5274e825986240b897842d164025a  app/labs/animalUnit3dRuntime.js
d0d0b3de450da8bf7390697f602324f0cacafcd5a8516276238f42c119df92cd  app/labs/apparatusGestures.js
01c2bca4efb27f9f10da893cbb3afdbc4736ca5fce68c822bf89a9c5be74e8f6  app/labs/bodyGestures.js
68290163a4d4c51f658486d83b19208c11f393259b08fc4d937710e0d7c8494b  app/labs/cargoPushInteraction.js
b83b15d8df40863162b565efb7ebc8db56255ed26cb9f1ae43a6f98c4542d8eb  app/labs/cargoPushScene.js
e055bc1452b26428e3c4362d71688722a30124432a3b7f6b832500a78335873d  app/labs/earthSeaUnit3dRuntime.js
445b0b1be1c9f537f28eebed1d475b2199fd9301b6241f071af73746034071e6  app/labs/forceUnit3dRuntime.js
0eba636e751d4a1fde70d691c8245dbc3ab8a8e136cc8d87d5db8fc44caf9c96  app/labs/g4Ecosystem3dRuntime.js
ccf74998991fc65f69d7a0b13158e4685c80b4776172819302d050208294efc5  app/labs/g4Magnets3dRuntime.js
15961b151cfeb6ef6ed15a1742b0013096b678cf549fa9a141d0138790dc4cc2  app/labs/g4Term1BUnit3dRuntime.js
feefbce890b9a0ae805daff726eab192869053733e0ca7fb773628173e5e6d32  app/labs/g4Term2AUnit3dRuntime.js
3031dcfbd3721f056c6d6d0674ac9076429b52c7c84638a540b9861b4d8e6b12  app/labs/g5Solutions3dRuntime.js
42b15daba060e7918c188ea6039342fe2bbffde6b8276e633353e65d3b756f9d  app/labs/gasUseScene.js
d16f9fdd0935f33a8698dbfeb181b9eed68441be0c98e399e88cafc229dc1c8d  app/labs/healthUnit3dRuntime.js
dc0dfbab1597a4a60b898e46800f7e61d91aebadbc986aa7a3a430b3205b53ee  app/labs/labDragController.js
eaf4adbbade2204f355d9c69428eb6037807199639deb3b3e481e4165fb04a9b  app/labs/labPhysicsBench3d.js
511a97fda5d816d483c44c3d033085e8519f9f0efb9f4130cb6d29ce89b13b6a  app/labs/lifeCycles3dRuntime.js
ff14cecb1f1fc22154eb342944ba7ecfe0206191807d58a8672782c1c5091db9  app/labs/matterUnit3dRuntime.js
3e6d9508bbd3dba0994d6ac6b72ba18ff1e176f3833705f1e7c30e0331331b26  app/labs/plantUnit3dRuntime.js
bb6901eed1076a614be9852df4dbd6229c80eafb3c0561d70513f7aa5c51ce45  app/labs/soundUnit3dRuntime.js
09c94fdb09a7bab62ca718475d620a972cfd0799a79128f7beb351d01083e8bc  app/labs/surfaceGrip.js
a33cfdc7c527f7aa300cd94fba9d2b5ed891e9854ffa2eb2d0bb1a3f99af13e2  app/labs/useCardPlacement.js
2a81fc9ab85c7d30a42745d952b6fdde482637ef30dd7f9f8caf8a894066267f  app/physics/toolStroke.js
e3a2663bc732748c6e66582c74b9bbecc57503a407f53f41a13a17acb1e9dd7a  test/surface-grip.test.mjs
~~~
