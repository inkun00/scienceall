# 149개 활동의 3D 모델 교체 후보

2026-12-20 · T9 `02db0b3f2b91247b2691c283e03e14f13a523c28` · 사용자 요청으로 추가 변환 중지

## 현재 집계

- 외형 차이가 두드러진 우선 후보는 **17개 활동 18종**이다. 배경·확대 비교가 필요한 후보 9종까지 합하면 **30개 활동 27종**이다. 기존 모델 재활용을 먼저 검토할 두 종은 합계에서 제외했다.
- app/catalog.js의 149개 키와 아래 선별표의 키 149개를 순서대로 대조했다. 누락과 중복은 없다. 주요 물체와 도구를 대상으로 기존 화면·코드·실물 자료를 비교했다. 모든 소품의 실측이나 149개 활동 전부에 대한 최종 조작 판정은 아니다.
- 같은 형상을 여러 활동에서 써도 한 종으로 셌다. 장갑 두 종류, 꽃과 열매처럼 모양의 차이 자체가 학습 대상이면 따로 셌다. 움직이는 부품은 교체가 필요한 외장만 포함한다. 색상·재질·조명·위치만으로 고칠 수 있는 항목은 제외했다. 모델 종류 수는 생성 시도 횟수와 다를 수 있다.
- 아래 표는 실물과의 차이를 바탕으로 한 추정이다. 3명 검사관의 활동별 사전 비교에서 T8·T9에 이미 반영한 대상을 빼고 묶었다. 실물과의 일치율을 점수로 측정하지 않았다. T9의 탐지기 가림과 연못 병 위치는 새 모델이 필요 없는 수정 사항이다.

## 우선 후보 18종

| 물체 | 활동 | 근거와 보존할 기능 |
|---|---|---|
| 천 꾸러미 | `g3-1-force/spring` | 매듭·주름이 약함. 저울 고리 보존 |
| 경사판 수레 차체 | `g3-1-force/ramp` | 차축 포크와 손잡이 체결부가 단순함. 굴러가는 바퀴 분리 |
| 일반 장갑 | `g3-1-animals/invention` | 손끝·손바닥 형상, 원단 이음부 |
| 물갈퀴 장갑 | `g3-1-animals/invention` | 손가락 사이 막과 손바닥의 연결. 일반 장갑과 면적 차이 유지 |
| 바람 발생기 날개와 회전자 | `g3-1-plants/field` | 평판형 날개를 휜 날개로 교체. 회전축 보존 |
| 소음계 외장 | `g3-2-sound/noise` | 마이크·방풍망과 표시창의 비율 |
| 손 소독제 펌프 용기 | `g3-2-health/community-impact` | 펌프 목·누름부·어깨가 단순함 |
| 현미경 지지대와 하부 본체 | `g4-1-small-living-things/pond-slide` | 굵은 관 모양의 지지대. 회전판·렌즈와 초점 조절부는 별도 유지 |
| 발효빵 | `g4-1-small-living-things/science-exhibit` | 갈라진 껍질과 기공 대신 세 줄의 홈이 반복됨 |
| 조개껍데기 | `g5-1-strata/mold` | 경첩과 가장자리의 굴곡. 같은 형상을 본뜨기에도 사용 |
| 과자 | `g5-1-human-body/digestion` | 얇은 판 형태. 조각의 부서짐과 크기 맞춤 |
| 자갈 | `g5-2-mixtures/sieve` · `g5-2-mixtures/clean-water` | 체와 여과통에 쓸 불규칙한 모양. 체눈별 입자 크기 유지 |
| 재활용 금속 조각 | `g5-2-mixtures/magnet-sort` | 작은 블록 모양. 파단면과 구겨짐 필요 |
| 세제 도포기 외장 | `g6-1-acids/daily-use` | 손잡이와 도포부가 단순함. 손 소독제 용기와 용도가 다름 |
| 뿌리 관찰 식물 | `g6-1-plant-structures/roots` | 규칙적인 잔뿌리 분포. 수위와 차단부 보존 |
| 증산 실험용 잎 달린 가지 | `g6-1-plant-structures/leaves` | 마디·잎자루의 반복. 잎을 뗀 대조군은 같은 가지 사용 |
| 토마토꽃 | `g6-1-plant-structures/flower-fruit` | 꽃잎·수술의 입체적 배치 |
| 토마토 열매와 단면 | `g6-1-plant-structures/flower-fruit` | 씨방과 씨가 평면에 붙어 보임. 익기 전후의 색은 재사용 |

## 추가 검토 9종

| 물체 | 활동 | 근거와 보존할 기능 |
|---|---|---|
| 서식지 바위 | `g3-1-animals/habitats` | 매끈한 바위 윤곽. 기존 화강암과 축척 비교 후 결정 |
| 해안 절벽 암면 | `g3-2-earth-sea/coast` | 매끈한 암면. 지형 핀을 받는 표면을 보존할 수 있는지 확인 |
| 낙엽 | `g4-1-small-living-things/bacteria-cards` · `g4-2-ecosystems/pond-roles` | 같은 윤곽이 반복됨. 분해 단계·생태계 활동 공유 |
| 연못·해안 가장자리 돌 | `g4-2-ecosystems/pond-components` · `g5-2-resources/renewable-site` | 반복되는 배경석. 기존 암석 또는 자갈 변형으로 대체할 수 있음 |
| 풀 포기 | `g4-2-ecosystems/pond-components` · `g6-2-careers/heat-survey` · `g6-2-careers/rain-design` | 반복되는 지표 식생. 배치·크기 조절만으로 충분한지 비교 |
| 축소 주택 | `g4-2-climate-change/rising-sea` · `g5-2-weather/pressure-map` | 지붕·벽 형태가 반복됨. 수위 접촉과 마을 위치 보존 |
| 호수 수초 | `g6-1-acids/acidification` | 다각형 잎이 반복됨. 기존 수생식물 재사용 검토 |
| 탄 종이 잔해 | `g6-2-combustion/material-change` | 재의 가장자리와 깊이는 확대 비교 필요 |
| TV 외장 | `g6-2-electricity/efficient` | 화면과 받침이 단순함. 플러그와 소비 전력 표시는 유지 |

## 신규 생성 집계에서 제외한 재활용 후보 2종

| 물체 | 활동 | 근거와 보존할 기능 |
|---|---|---|
| 제동 차량 외장 | `g6-1-motion/braking` | 기존 해치백에서 차체만 분리 가능한지 확인. 바퀴·축은 유지 |
| 온도 조사용 그늘 나무 | `g6-2-careers/heat-survey` | 기존 느티나무의 수관과 온도 측정 구역을 정합할 수 있는지 확인 |

## T7 선별 후 반영한 28개 활동

다음 활동은 T9 빌드에서 대상 GLB 요청과 표시를 확인했다. 이미 바꾼 물체와 같은 장면의 남은 후보가 다를 수 있다. 가령 발전 입지에서는 나무를 바꾸었고 해안 돌은 검토 대상이다. [파일별 기록](tripo-tools.md)과 [검증 대장](verification-ledger.md)을 함께 본다.

| 활동 | 적용한 파일 이름에서 확장자를 뺀 값 |
|---|---|
| `g3-1-life-cycles/growth` | watering-can |
| `g4-1-land-change/river-trail` | watering-can |
| `g3-2-health/habits` | bar-soap |
| `g3-2-health/routes` | bar-soap |
| `g4-2-climate-change/human-activities` | hatchback |
| `g4-2-climate-change/climate-plan` | city-bus · hatchback |
| `g4-2-ecosystems/pond-protection` | pet-bottle · marine-can · snack-wrapper |
| `g5-1-strata/grains` | mudstone · sandstone · conglomerate · limestone |
| `g5-2-weather/station` | zelkova |
| `g5-2-weather/pressure-map` | zelkova |
| `g5-2-resources/resource-stocks` | coal-heap |
| `g5-2-resources/renewable-site` | zelkova |
| `g6-1-acids/carbonate` | limestone |
| `g6-1-acids/acidification` | limestone |
| `g6-2-combustion/air-impact` | coal-heap |
| `g3-1-plants/desert` | column-cactus |
| `g4-1-water-states/water-forms` | steel-kettle |
| `g4-1-water-states/vapor-route` | humidity-meter |
| `g4-1-water-states/condensation-trail` | humidity-meter |
| `g4-2-gases/weigh-air` | lab-balance |
| `g5-1-light/visibility` | optical-source |
| `g5-1-light/straight` | optical-source |
| `g5-1-light/reflection` | optical-source |
| `g5-1-light/refraction` | optical-source |
| `g5-1-light/lens` | optical-source |
| `g5-1-solutions/dissolve` | lab-balance |
| `g5-1-solutions/temperature` | hot-plate |
| `g5-2-mixtures/salt-sand` | hot-plate |

## 부록 · 교체 전 149개 활동별 외형 조사

아래 세 표는 **변경 전** 검사 기록이다. 현재 남은 수량은 위 집계를 따른다. 비교 이미지 및 내부 실험 기록 경로는 로컬 검사용 폴더를 기준으로 한다.

### 3학년 전 활동과 4학년 1학기 자석·물의 상태 변화 외형 사전 선별

검사본 T7 `1c1473ce0ff267d0564313180e2dd2ae76b4c3a9` · app/catalog.js에서 49개 활동을 대조했다. `lower6-*.webp` 49개와 `sheet0.jpg`, `sheet40.jpg`는 T7 이전의 원경이므로 교체된 자산은 T7 소스와 별도 검증 자료로 구분했다. 주요 비교 범위는 실루엣·재질·구별 단서와 움직여야 하는 부위다. 모든 표본의 실측 치수와 동작은 이 선별에서 검증하지 않았다. 유지는 단일 메시 교체를 우선하지 않는다는 뜻이다.

| unitId/questId | 대상 물체들 | 실물의 특징과 구현 차이 | 교체 후보 또는 유지 근거 |
|---|---|---|---|
| g3-1-force/move | 화물 상자, 책, 적재대 | 판지 접힘선·테이프와 책등이 구분된다. 골판지 단면과 눌린 모서리는 단순하다. | 유지. 적재와 미는 면의 경계가 중요하다. |
| g3-1-force/level | 양팔저울, 황동 추 3개 | 추의 목과 원형 접시, 두 지지줄 묶음은 구분된다. 축의 받침날은 단순하다. | 유지. 접시별 이동·회전 및 추 바닥 접촉을 보존한다. |
| g3-1-force/spring | 용수철저울, 스탠드, 천·쇠 꾸러미 | 실제 저울처럼 고리와 눈금이 분리된다. 천 꾸러미는 네모반듯하고 매듭·주름이 약하다. | 천 꾸러미가 차순위 후보. 하중을 거는 고리와 저울 눈금은 유지한다. |
| g3-1-force/lever | 긴 막대, 받침, 뚜껑 | 막대와 삼각 지지대는 실험용 지레 구조와 맞는다. 점검구의 패킹과 경첩은 단순하다. | 유지. 막대 아래 접점과 회전축이 우선이다. |
| g3-1-force/ramp | 수레, 화물, 두 경사판 | 상자와 바퀴는 보이나 바퀴 포크·축과 손잡이의 체결부가 약하다. | 수레 차체만 차순위 후보. 바퀴와 경사판의 실제 굴림·접촉은 별도로 둔다. |
| g3-1-animals/classify | 잠자리·달팽이·개구리 표본, 돋보기, 분류함 | 날개, 나선 껍데기, 긴 뒷다리로 구별된다. 표본 크기는 비교용이고 날개맥과 젖은 피부의 광택은 단순하다. | 유지. 돋보기 확대 시 표본별 세부 재질을 따로 점검한다. |
| g3-1-animals/land | 두더지·토끼·지렁이, 촬영 카메라, 삼각대 | 원통형 렌즈, 셔터와 뒤 화면이 있다. 실물의 무늬 있는 그립·조절환과 동물 털 표현은 약하다. | 카메라 유지. fieldInstruments.js의 LCD와 거치부가 분리돼 있다. |
| g3-1-animals/water-air | 물고기·오리·나비, 수조, 촬영 카메라 | 수면과 물속을 구분하고 카메라를 삼각대에 놓는다. 비늘·깃털·날개 투과 효과는 단순하다. | 공용 카메라 유지. 지느러미·날개는 변형되는 구조로 유지한다. |
| g3-1-animals/habitats | 산양·북극여우·사막여우, 바위·눈·모래 모형 | 두 여우의 귀 크기·털색은 구분된다. 바위 면과 눈더미는 매끈한 덩어리로 보인다. | 거친 바위 표면이 차순위 후보. 동물의 발굽과 귀 비율은 따로 보존한다. |
| g3-1-animals/invention | 일반 장갑, 물갈퀴 장갑, 수조, 썰매 | 손가락 사이 막을 비교할 수 있지만 손끝과 손바닥이 둥근 막대에 가깝고 원단 접합부가 약하다. | 장갑 두 종이 한 쌍의 후보. 면적 차이·장착축이 일치해야 한다. |
| g3-1-plants/leaves | 목련·느티나무·동백·벚나무 잎, 돋보기 | 톱니와 매끈한 가장자리, 주맥·곁맥이 구별된다. 색과 반점은 실제 개체보다 일정하다. | 유지. 종별 톱니·잎맥과 동백 실사 자료가 분류 근거다. |
| g3-1-plants/field | 소나무, 민들레, 바람발생기, 뿌리 단면 | 보호망과 전원 단추가 있지만 회전 날개가 평평한 판이다. 실물 날개는 안팎의 휨이 다르다. | 날개·회전자만 차순위 후보. 보호망·회전축과 두 줄기의 휨을 유지한다. |
| g3-1-plants/pond | 부들·수련·부레옥잠·나사말, 수조 | 물 위의 잎과 가라앉은 뿌리는 구별된다. 수련 잎맥과 수중 뿌리 갈래는 단순하다. | 유지. 식물별 부유·고정 위치와 잎의 움직임을 분리한다. |
| g3-1-plants/desert | 선인장, 넓은 잎 식물, 화분과 저울 | 세로 능선·가시가 일정 간격으로 반복되고 넓은 잎의 굴곡도 유사하다. | 선인장 몸통이 차순위 후보. 화분 접지와 질량 표시는 유지한다. |
| g3-1-plants/design | 도꼬마리 열매, 갈고리 패드, 천·스프링 | 실제 갈고리보다 확대되고 배열이 규칙적이다. 패드별 수량을 비교할 수 있다. | 유지. 5개·15개 갈고리와 천 고리의 정확한 대응이 필요하다. |
| g3-1-life-cycles/butterfly | 배추흰나비 발달 단계, 사육장, 관찰경, 온도계 | 망·먹이 잎·온도 표시가 구별된다. 알과 어린 애벌레는 관찰용으로 확대됐다. | 유지. 성장 단계와 날개 펼침을 단일 정적 자산으로 바꾸지 않는다. |
| g3-1-life-cycles/animals | 병아리·강아지·개구리 발달 단계, 관찰경 | 알·둥지·어미와 유생을 구분하나 털과 껍질 질감은 단순하다. | 유지. 단계가 바뀌는 표본은 각 발달 시점별 검사가 필요하다. |
| g3-1-life-cycles/seeds | 콩 씨앗, 접시, 눈금 스포이트, 온도계 | 실물의 가는 관과 고무구가 분리되고 눈금이 있다. 콩 껍질의 얼룩과 크기가 일정하다. | 유지. 유리관 끝과 점적 위치, 씨앗의 발아 변형을 보존한다. |
| g3-1-life-cycles/growth | 원예 물뿌리개, 화분, 조명, 차광 상자 | Haws 제품과 비교하면 몸통·목·고리 접합부가 직선적이다. 급수구는 어두운 타원이고 분사판은 작은 점 7개다. | 우선 후보 WateringCan. 빈 입구·손잡이·분사판을 갖춘 원예 물뿌리개로 교체하고 4학년 하천 Can과 공용 검토. |
| g3-1-life-cycles/plant-cycles | 콩·여러해살이 나무, 계절 기록계 | 겨울 나목과 콩의 생활사가 구분된다. 가는 가지 분지와 수피 굴곡은 반복적이다. | 유지. 계절별 잎·꽃·열매 변화와 기록계 화면을 보존한다. |
| g3-2-matter/materials | 망치, 자석, 전자저울, 고정대와 시편 | T7의 망치는 머리·자루의 재질이 나뉜다. 저울과 시편은 모서리 마감이 단순하다. | 기존 Tripo 망치 유지. 금속성·재료 분류용 시편 형태는 보존한다. |
| g3-2-matter/properties | 손전등, 쇠못, 추, 수조, 시편 | T7에서 손전등 외피와 렌즈를 구분할 수 있다. 못의 끝과 추는 단순하지만 기능을 읽을 수 있다. | 기존 Tripo 손전등과 빛의 출발점, 시편 휨 유지. |
| g3-2-matter/solid-liquid | 넓은 용기, 좁은 용기, 물, 고체 블록 | 높이·지름과 눈금이 다르다. 금색 조작 손잡이는 일반 실험용 비커와 다르다. | 유지. 투명 용기 안쪽과 150 mL 수면 계산이 맞아야 한다. |
| g3-2-matter/air | 거꾸로 세운 투명 컵, 종이, 수조 | 컵 둘레와 종이가 보인다. 실물 유리의 굴절과 젖은 종이의 섬유 표현은 제한적이다. | 유지. 컵 입구 평면과 공기·물 경계가 핵심이다. |
| g3-2-matter/design | 표본 상자, 창, 바닥 받침, 경사 시험대 | 창틀과 받침 홈이 뚜렷하다. 모서리 접합부와 잠금장치는 단순하다. | 유지. 조립 공차와 미끄럼 시험의 접지면을 보존한다. |
| g3-2-earth-sea/surface | 지구본, 바람개비, 받침 | 해륙 표면과 축이 구분된다. 바람개비는 비교 관찰용으로 확대됐다. | 유지. 해륙 위치와 회전 날개를 보존한다. |
| g3-2-earth-sea/area | 지구본, 확대경, 격자와 면적 블록 | 지구본의 해안선과 동일 면적 칸의 역할이 다르다. 블록은 축척 모형이다. | 유지. 격자 수와 색이 측정 기준이다. |
| g3-2-earth-sea/salt | 비커, 달걀, 비중계, 스포이트, 가열판·증발 접시 | 수면·눈금·비중계 위치가 보인다. 유리 두께와 스포이트 고무구는 단순하다. | 유지. 가열판과 유리 기구, 부력에 따라 움직이는 기구를 분리한다. |
| g3-2-earth-sea/coast | 촬영 드론, 지형 핀, 절벽, 갯바위와 방파제 | DJI형 네 모터·착륙대·하부 카메라가 T7에 있다. 절벽 표면은 사진보다 매끈하다. | 기존 Tripo 드론 유지. 절벽 암면이 차순위 후보이며 핀 접촉면은 일치시킨다. |
| g3-2-earth-sea/tides | 조사선, 조위계, 계단과 시계 | 선체·선실과 선측 구조가 구분된다. 항구 단면은 축약된 비교대다. | 기존 Tripo 조사선 유지. 선저와 물높이·계단 접촉을 보존한다. |
| g3-2-earth-sea/mudflat | 구겨진 캔, 과자 봉지, PET 병, 관찰경, 수거함 | NOAA 사진처럼 캔의 찌그러짐, 뜯긴 포장지, 병의 눌린 면이 T7에 보인다. 풍화·오염은 약하다. | 세 Tripo 자산 유지. 지표와 바닥의 높이, 개별 수거 판정 확인. |
| g3-2-sound/vibrate | 북, 북채, 철금, 고무줄과 쌀알 | 채머리와 손잡이, 북의 테두리, 철금판이 분리된다. 채머리의 천 또는 고무 표면은 단순하다. | 유지. 타격점·채머리 반경이 음과 쌀알 운동에 연결된다. |
| g3-2-sound/volume | 눈금 자, 조임쇠, 진폭 표시 장치 | 고정 나사와 자유단이 구별된다. 실험대의 불빛은 진폭을 알리는 보조 표시다. | 유지. 고정 경계와 자의 굽힘이 중요하다. |
| g3-2-sound/pitch | 눈금 자, 클램프, 철금 | 일반 철금보다 판 수가 적지만 길이가 다른 판과 고정점이 보인다. | 유지. 8·12·16 cm의 길이와 진동 길이가 일치해야 한다. |
| g3-2-sound/medium | 스피커 3대, 나무판, 수조, 공기 경로, 수신기 | 실제 2웨이 스피커처럼 큰 진동판과 작은 유닛이 있다. 공기 통로는 원형 안내선이다. | 유지. soundWorkshopDetails.js의 진동판과 매체별 통로를 분리한다. |
| g3-2-sound/noise | 스피커, 소리 측정기와 차음판 | 모니터 스피커 형상은 가깝다. 실제 소음계의 길쭉한 마이크·방풍망과 표시창 비율은 다르다. | 소음계 외장을 차순위 후보로 둔다. 음량 표시와 차음판 홈은 유지한다. |
| g3-2-health/infection | 독감·꽃가루 교육 모형, 접종 카드, 방패 표식 | 병원체와 꽃가루가 확대된 분류용 표식이다. 방패는 보호를 뜻하는 기호다. | 분류 기호 유지. 미세 구조를 실물 관측 영상으로 간주하지 않는다. |
| g3-2-health/community-impact | 행사 부스, 손 소독대, 마스크, 안내 표지 | 천막과 펌프가 구별된다. 손 소독제 펌프 목과 누름부, 용기 어깨가 단순하다. | 펌프 용기 차순위 후보. 표지와 부스는 유지한다. |
| g3-2-health/routes | 마스크, 모기장, 끓인 물, 비누, 손잡이 | 마스크의 주름과 귀걸이, 망의 격자가 있다. 비누는 모서리만 둥글고 윗면이 평평한 살구색 블록이다. | 우선 후보 Soap. 곡면 고형 비누 한 개를 habits와 공유하고 표식 받침은 분리한다. |
| g3-2-health/habits | 비누, 수건, 옷소매, 세면대, 손 | 실제 세숫비누의 둥근 측벽과 볼록한 등 대신 낮은 블록과 흰 고리로 표현한다. 수건 접힘도 규칙적이다. | 우선 후보 Soap. routes와 공유하되 비누 받침 높이·손 접촉·거품은 별도 유지. |
| g4-1-magnets/metal-sort | 막대자석, 종이, 캔, 단추, 나무, 클립, 나사 | 캔은 Al 표기·당김 고리·뚜껑이 있고 나사에 십자 홈과 나선이 있다. 판재결은 단순하다. | 유지. 알루미늄 표기가 있는 온전한 캔은 갯벌의 파손 캔과 구분한다. |
| g4-1-magnets/pole-inspection | 무표시 막대자석, 클립, 극 표지 | 휘어진 철선과 검은 막대가 보인다. 무표시 표면은 극을 직접 찾기 위한 조건이다. | 유지. 클립의 선과 부착 위치, 두 표지를 보존한다. |
| g4-1-magnets/compass-bench | 막대자석 두 개, 나침반과 방향 표시 | 회전 바늘과 자석 양극은 식별된다. 배경 화살표는 자기장 설명 표시다. | 유지. 바늘 축과 극 방향을 고정 자산으로 합치지 않는다. |
| g4-1-magnets/magnetic-latch | 선풍기, 문짝, 자석, 손잡이와 재료판 | 실제처럼 별도 회전 날개·원형 보호망·풍량 다이얼이 있다. 모터 뒤판은 단순하다. | 유지. 보호망과 로터의 틈 및 문 회전축을 보존한다. |
| g4-1-water-states/water-forms | 얼음, 비커, 주전자와 세 분류대 | 주전자의 뚜껑·절연 손잡이·주둥이는 있으나 몸체가 구에 가깝고 손잡이 체결부가 단순하다. | 주전자 외장 차순위 후보. 열린 주둥이 위치와 김 발생점을 일치시킨다. |
| g4-1-water-states/freezing-measurement | 눈금 실린더 두 개, 전자저울, 온도 조절기 | 실제 실린더와 비교하면 단면이 넓다. 읽기 쉬운 눈금, 받침과 영점 조작부가 있다. | 유지. 얼음층과 눈금·저울 표시를 보존한다. |
| g4-1-water-states/vapor-route | 열판, 비커, 젖은 천, 탐지기 | 탐지기는 짧은 주황색 끝과 H₂O 표시가 달린 상자다. 휴대용 온습도계의 통풍 슬롯·센서봉과 차이가 크다. | 공용 탐지기 외장 후보. 온습도계 외형과 교실 모형의 상태 판정을 구분하고 직접 측정값처럼 표시하지 않는다. |
| g4-1-water-states/condensation-trail | 찬컵, 얼음, 따뜻한 수조, 습도 다이얼, 탐침 | 컵 표면의 물방울과 수조는 분리된다. 실제 온습도계와 달리 탐침 끝이 짧고 흡기부가 불분명하다. | vapor-route와 Probe 외장을 공유할 후보. 탐침 끝 위치와 물방울 판정은 그대로 둔다. |
| g4-1-water-states/collector-design | 평판, 구멍판, 경사판, 받는 컵과 가열부 | 판의 구멍·경사와 컵의 입구가 보인다. 판 고정부와 재료 표면은 단순하다. | 유지. 판 아래 물방울 이동과 컵의 받는 면이 핵심이다. |

#### 소스 근거

- `scripts/build_g3_life_cycles_models.py` 703행 및 `app/labs/lifeCyclesDetails.js` 410·449행에서 물뿌리개 몸통과 구멍 표현을 확인했다. `app/labs/g4ExhibitDetails.js` 103행의 하천용 도구는 이미 개구부와 Reservoir가 있어 같은 모델을 쓰려면 수면을 보존해야 한다.
- `app/labs/healthModelDetails.js`에서 두 활동의 Soap 본체를 RoundedBoxGeometry로 만든다. routes와 habits의 로컬 높이가 다르다. `app/labs/g4WaterTools.js` 103행의 Probe도 두 활동 공용이다.
- `app/labs/fieldInstruments.js`, `soundWorkshopDetails.js`, `g4MagnetKit.js`, `plantModelDetails.js`의 별도 LCD·진동판·회전자·잎맥을 확인해 고정형 교체의 영향을 구분했다.

#### 공개 비교 자료

- 힘과 도구 · [PASCO 용수철저울](https://www.pasco.com/products/lab-supplies/measurement/metric-spring-scale-1-n-range) · [PASCO 정역학 실험 장치](https://cdn.pasco.com/product_document/Statics-System-ME-9502.pdf#page=16) · [Vernier 수레와 트랙](https://www.vernier.com/product/dynamics-cart-and-track-system/)
- 관찰과 동물 · [Sony 소형 카메라](https://www.sony.com/en/SonyInfo/design/gallery/DSC-RX100/) · [Edmund 손잡이 확대경](https://www.edmundoptics.com/c/handheld-magnifiers/631/) · [샌디에이고 동물원 사막여우](https://animals.sandiegozoo.org/animals/fennec-fox) · [개구리와 두꺼비](https://animals.sandiegozoo.org/animals/frog-and-toad)
- 식물과 생장 · [동백나무 표본 사진](https://commons.wikimedia.org/wiki/File:Starr_070906-8731_Camellia_japonica.jpg) · [RHS 수련](https://www.rhs.org.uk/plants/waterlilies/growing-guide) · [RHS 선인장](https://www.rhs.org.uk/plants/types/cacti-succulents) · [Haws 물뿌리개](https://haws.co.uk/pages/what-design-is-your-watering-can) · [Vornado 탁상 송풍기](https://vornado.com/products/fit-personal-air-circulator?variant=42464893042782)
- 물질과 해안 · [Corning 눈금 비커](https://ecatalog.corning.com/life-sciences/b2b/KR/en/General-Labware/Beakers/Beakers%2C-Glass/PYREX%C2%AE-Beakers%2C-Low-Form%2C-Double-Scale%2C-Graduated/p/1000-250) · [DJI Phantom 4 Pro](https://www.dji.com/support/product/phantom-4-pro) · [NOAA 포장지·병 75쪽](https://marinedebris.noaa.gov/live/s3fs-public/publications-files/TM_NOS-ORR_46.pdf#page=75) · [NOAA 금속 캔 78쪽](https://marinedebris.noaa.gov/live/s3fs-public/publications-files/TM_NOS-ORR_46.pdf#page=78)
- 소리 · [Yamaha 진동판과 스피커](https://hub.yamaha.com/proaudio/recording/a-history-of-yamaha-studio-reference-monitors/) · [Yamaha 타악기](https://hub.yamaha.com/drums/percussion/whats-the-difference-between-marimba-and-xylophone/) · [Vernier 소음계](https://www.vernier.com/manuals/slm-bta)
- 건강 · [Dove 분홍 고형 세정제](https://www.dove.com/uk/p/pink-beauty-bar.sm.html/08720181319464) · [Kao 비누](https://www.kao.com/my/products/white/wht_elegant_01/) · [3M 마스크](https://multimedia.3m.com/mws/media/1836716O/3m-health-care-surgical-masks-and-respirators.pdf#page=3) · [펌프 용기](https://www.softsoap.com/en-us/products/hand-soap/vanilla-coconut-milk)
- 자석과 물 · [UCAR 자석·나침반](https://scied.ucar.edu/activity/climate-discovery/planet-magnet) · [IOP 자석 실험](https://spark.iop.org/experiments-magnets) · [Le Creuset 주전자](https://www.lecreuset.co.uk/en_GB/guide-to-stovetop-whistling-kettles/cap0177.html) · [Testo 온습도계](https://www.testo.com/en-UK/testo-605-h1/p/0560-6053)


### B 범위 실물 비교 및 교체 후보 선별

T7 트리 `1c1473ce0ff267d0564313180e2dd2ae76b4c3a9` 기준 11개 단원 52개 활동의 1차 외형 검토다. `app/catalog.js`에서 내보내는 순서대로 활동의 주요 도구와 관찰 대상을 정리했다. 기본 시점의 식별성, 실제 물체의 윤곽·부품·재질, 현재 조작 지점과의 연결을 기준으로 삼았다. 유지 의견은 일괄 교체가 필요하지 않다는 뜻이다. 모든 개별 소품의 정밀 실측이나 조작 합격을 의미하지 않는다.

화면 근거는 `../2026-12-16-grip/{lower6,upper6}-*.webp` 중 `sheet40.jpg`, `sheet80.jpg`의 40–43, 48–52, 58–95, 101–105번이다. 원본을 다시 모은 `li7-{land,life,climate,sky,optics,strata,mixture}.jpg`도 함께 확인했다. 촬영 뒤 바뀐 표본·발굴 붓은 T7 소스와 모델 로드 조건을 우선했다. 작은 화면에서 보이지 않는 부품은 소스에서 대조했다. 실제 작동은 교체별로 재검사한다.

| unitId/questId | 대상 물체들 | 실물의 특징과 구현 차이 | 교체 후보 또는 유지 근거 |
|---|---|---|---|
| g4-1-land-change/river-trail | 모래 수로·물뿌리개·수전·집수부 | 실물의 굽은 주둥이와 다공 살수판, 물통 테두리를 표현했다. 수로는 실제 하천보다 폭과 경사가 일정하다. | 유지. 급수구와 출수 위치, 이동하는 퇴적 입자와 연결된다. |
| g4-1-land-change/volcano-model | 화산체·분화구·용암·화산재·기체 표지 | 분화구 벽과 능선이 있지만 실제 불규칙한 침식면보다 방사형 골이 반복된다. | 유지. 분출 계산과 같은 경사면을 쓴다. 표면 재질은 개선 여지가 있다. |
| g4-1-land-change/rock-samples | 현무암·화강암 표본 4개·돋보기·보관함 | 현무암의 기공과 화강암의 밝고 어두운 결정이 구별된다. 과거 캡처 뒤 T5에서 두 종류 표본 메시가 바뀌었다. | T7 모델 유지. 같은 암종 내 표본마다 기공과 무늬 분포 차이는 추가 검토. |
| g4-1-land-change/ground-alert | 교실·책상·책·출입문·화산재 모형·대응 카드 | 책상에 상판·금속 다리·받침이 있고 책은 표지와 책등이 다르다. 모형 교실의 규모는 작다. | 유지. 흔들림과 책의 접촉면 높이가 연결된다. |
| g4-1-small-living-things/fungi-cabinet | 버섯·곰팡이 표본·습도 카드·돋보기 | 갓 가장자리와 주름살, 대가 분리돼 있다. 곰팡이는 군락 단위로 축약됐다. | 유지. 갓과 관찰용 표본을 구분할 수 있다. |
| g4-1-small-living-things/pond-slide | 현미경·회전판·프레파라트·관찰 화면 | 실제 교육용 현미경처럼 조명, 재물대 클립, 4·10·40배 색띠 대물렌즈를 갖췄다. 경통 지지대는 굵은 관 모양이다. | 가동부 유지. 외관 후보는 지지대와 하부 본체만 분리해 검토. |
| g4-1-small-living-things/bacteria-cards | 발효 용기·낙엽·세면대·펌프 용기·카드 | 수전 굴곡과 펌프가 보인다. 타원형 낙엽은 잎맥이 있지만 같은 윤곽이 반복된다. | 낙엽 외형 변형 후보. 분해 전후 크기와 카드 표시를 보존. |
| g4-1-small-living-things/microbe-impacts | 반죽·생선·유제품·미생물 표지 | 반죽에는 기포가 있고 물고기는 눈·지느러미·복부 색이 구별된다. 수조 전체를 보면 세부가 작다. | 유지. 꼬리 움직임과 반죽 팽창에 맞춰 표면이 바뀐다. |
| g4-1-small-living-things/science-exhibit | 빵·비누·정화조 모형·전시 카드 | 빵은 타원체와 직선 홈 세 줄이라 실제 발효빵의 갈라진 껍질·기포가 약하다. | 빵 교체 후보. 이동 카드의 바닥과 글자는 유지. |
| g4-2-night-sky/moon-surface | 달의 바다·충돌구 지형판·표시 핀·돋보기 | 밝고 어두운 표면과 분화구 경사 및 테두리가 다르다. 판은 관찰 구역만 잘라 제시한다. | 지형 자료 기반 메시 유지. 장식용 달 자산으로 교체하면 고도 대조가 어긋날 수 있다. |
| g4-2-night-sky/moon-calendar | 달 위상 모형·일자 카드·달력 받침 | 달 표면에 빛이 닿은 쪽이 날짜별로 바뀐다. 여러 날의 달을 한 진열대에 놓은 교구다. | 유지. 조명 방향·날짜와 연결된 구면이 필요하다. |
| g4-2-night-sky/planet-map | 태양·행성·우주 배경 | 지구의 대륙과 바다가 구별되고 다른 행성은 축척에 따라 작아진다. 정지 화면에서 행성 간 거리를 측정하지 않았다. | 자료 기반 구체와 궤도 유지. 크기와 거리 검증은 별도 항목. |
| g4-2-night-sky/polaris-route | 별자리판·북극성·방향선·핀 | 실제 북쪽 하늘의 기준별을 점과 연결선으로 표시한 성도다. 별빛 밝기 범위는 축약했다. | 유지. 배치와 방향선의 관계가 핵심이다. |
| g4-2-ecosystems/pond-components | 연못·수초·물·돌·개구리·부표 | 수면과 식생, 연못 가장자리의 돌이 구분된다. 돌과 풀의 비슷한 형상이 반복된다. | 수면과 개구리 동작 유지. 반복되는 돌·풀은 여러 변형으로 교체 검토. |
| g4-2-ecosystems/pond-roles | 갈대·달팽이·균류·낙엽 | 갈대와 균류의 서식 위치가 다르다. 기본 시점에서는 달팽이와 낙엽의 표면이 작다. | 달팽이의 가동부 유지. 낙엽은 세균 카드와 함께 재사용 검토. |
| g4-2-ecosystems/pond-food-web | 풀·메뚜기·나방·참개구리·뱀 | 관찰 대상과 먹이 관계가 연결된다. 기본 화면에서 날개와 뒷다리 같은 세부가 작다. | 동작이 연결된 생물 유지. 종별 외형은 근접 화면 추가 대조 필요. |
| g4-2-ecosystems/pond-protection | 산책 데크·수거함·안내판·배수구·쓰레기 | 병과 컵을 나타낸 쓰레기가 작은 반투명 직육면체 세 개다. 병목·뚜껑·포장지 주름이 없다. | 우선 교체. T7 PET병·봉투·캔을 축소 재사용하고 유출량에 따른 표시 조건은 보존. |
| g4-2-gases/weigh-air | 전자저울·공기통·밸브·압력계·손펌프 | 공기통 어깨와 압력계, 펌프 손잡이·호스가 구분된다. 저울 외장은 평평하고 단순하다. | 저울 본체 개선 후보. 표시창과 영점 버튼, 계량 접촉면은 유지. |
| g4-2-gases/temperature | 냉온 수조·급수통·실린더·피스톤 | 실제 투명 수조와 눈금 실린더의 형태가 있다. 급수통과 밸브는 매끈한 원통 위주다. | 유지. 수면과 피스톤 이동, 눈금이 가려지지 않아야 한다. |
| g4-2-gases/pressure | 눈금 실린더·피스톤·하중 추 | 실제 장치의 투명 벽과 피스톤 높이, 추를 구분한다. 추의 표면은 색상별로 단순화됐다. | 유지. 하중에 따른 위치와 질량 표기가 우선이다. |
| g4-2-gases/gas-uses | 풍선·꼭지·연결관·기체 용기·분석기 | 풍선 목과 고리, 연결관은 보인다. 풍선에 큰 식별 띠가 붙어 있다. | 유지. 기체에 따라 달라지는 풍선과 관측 표지가 필요하다. |
| g4-2-gases/air-powered-device | 공압 운반대·두 실린더·압력계·호스 | 피스톤과 운반판, 두 관의 연결이 보인다. 실물 금속 이음부보다 표면이 단순하다. | 작동 부품 유지. 광택과 체결부는 별도 보완. |
| g4-2-climate-change/climate-records | 백엽상·온도계·관측 자료판 | 통풍용 겹살과 문, 온도계 눈금이 있고 실제 관측소보다 크기가 과장됐다. | 유지. 문을 여닫고 눈금을 읽는 구조가 있다. |
| g4-2-climate-change/human-activities | 승용차·공장·숲·측정기 | 실차의 경사진 앞유리·문·거울·바퀴집과 달리 창과 차체가 3단 상자 모양이다. | 최우선 교체. 무상표 5도어 승용차 한 종을 기준 차량과 이동 차량 세 대에 공유. |
| g4-2-climate-change/rising-sea | 해수 수조·산책로·집·회관·수위자·가열 다이얼 | 단차와 눈금, 건물 지붕이 분리돼 있다. 집과 회관은 비슷한 형태로 축소됐다. | 주택은 개선 후보. 표고 3·7·12 cm와 수면이 닿는 면은 유지. |
| g4-2-climate-change/climate-impacts | 지붕·차양·온도 표시기·마른 연못·밭 | 천막의 줄무늬와 지지대는 구별된다. 두 지붕 모양이 같고 연못은 축약됐다. | 비교 조건을 맞춘 집과 차양 유지. 토양의 균열·재질 보완 검토. |
| g4-2-climate-change/climate-plan | 승용차·마을버스·그늘·회관·예산 동전 | 승용차의 차체 굴곡이 약하다. 버스는 출입문·창·통풍구가 있지만 차체와 창이 평평하다. | 최우선은 배출 활동의 승용차를 두 대에 공유. 마을버스는 별도 후보로 버스 카드에도 재사용. |
| g5-1-strata/deposition | 수조·자갈·모래·진흙·혼합 막대·눈금 | 종류별로 입자와 침전층이 구분된다. 수조는 실험용 직육면체이고 실제 퇴적지의 거친 바닥은 생략됐다. | 유지. 층 높이와 입자 이동을 보여 주는 구조다. |
| g5-1-strata/layers | 지층 단면·밀기와 들기 손잡이·눈금자 | 평탄한 층에서 시작해 휘거나 끊기는 모형이다. 실제 노두보다 초기 경계가 균일하다. | 변형되는 층과 눈금자 유지. 층별 무늬 보완. |
| g5-1-strata/grains | 이암·사암·역암·석회암·돋보기·스포이트·문지름 패드 | 이암·사암·역암의 몸체가 비슷한 납작 타원체다. 단일 석재 지도를 공유해 깨진 모서리와 층리 차이가 약하다. | 우선 교체 후보 4종. 역암의 둥근 자갈과 바탕을 우선하고 입자·돋보기·산 반응 위치를 맞춘다. |
| g5-1-strata/mold | 조개 껍데기·찰흙·석고 반죽 용기·본 | 부채꼴 골과 성장선은 있으나 일정한 둥근 돌기들이 반복된다. 가장자리와 경첩은 단순하다. | 껍데기 교체 후보. 조개와 음각·양각을 같은 표면에서 추출할 때 함께 전환. |
| g5-1-strata/clues | 암모나이트·고사리·발자국 화석판·붓 | 나선형 껍데기와 잎, 발가락 형태를 표면에 따로 표현했다. T5에서 발굴 붓이 교체됐다. | 붓 유지. 화석은 퇴적물 제거와 맞물려 있으므로 표면과 덮개 함께 대조. |
| g5-1-light/visibility | 광원·가림판·어두운 상자·관찰 표본·눈 | 실제 광학 광원에는 렌즈·광출구·조작부가 구분된다. 현재도 스위치와 출구가 있으나 몸체는 짧은 원통형이다. | 광원 외피 공유 후보. 내부 광축·스위치·가림판은 유지. |
| g5-1-light/straight | 광원·구멍판 세 장·스크린·받침 | 구멍과 받침이 따로 있고 광원은 다른 광학 활동과 같은 원통형이다. | 광원 외피만 공유 검토. 구멍·스크린 정렬은 보존. |
| g5-1-light/reflection | 광원·거울·각도판·빛받이 | 실험용 회전 각도판처럼 중심과 눈금이 보인다. 반사면·광출구는 단순화됐다. | 광원 외피 공유 검토. 거울 앞면과 각도판 중심 유지. |
| g5-1-light/refraction | 광원·수조·각도판·매질 경계 | 실물처럼 투명 수조에 수면이 보인다. 광원은 같은 단색 하우징이다. | 광원 외피 공유 검토. 수조 경계면·눈금·광출구를 가리지 않는다. |
| g5-1-light/lens | 평행광 광원·볼록렌즈·레일·스크린 | 실험대의 레일과 광축, 양면이 볼록한 투명 렌즈가 구분된다. 본체에 별도 평행광 판이 붙는다. | 하우징만 공통화 검토. 렌즈·발광판과 초점 이동 경로는 유지. |
| g5-1-solutions/dissolve | 비커·전자저울·설탕통·유리 막대 | 비커의 주둥이와 눈금, 계량판과 수치창이 있다. 저울 외장은 얇고 모서리가 단순하다. | 전자저울 외피 공유 후보. 공기 질량 활동과 계량판 크기·형태가 달라 별도 정합 필요. |
| g5-1-solutions/solute-type | 비커 두 개·소금통·설탕통·유리 막대 | 비커의 주둥이와 내용물 높이는 보인다. 흰색 용질은 멀리서 구분하기 어렵다. | 유지. 용질별 입자 크기와 라벨은 근접 시 확인. |
| g5-1-solutions/temperature | 가열판·온도계·비커·설탕통 | 가열판 상판과 조절 손잡이, 온도계 눈금이 있다. 측면 방열부와 외관이 단순하다. | 가열판 외장 후보. 상판과 다이얼·온도 표시는 유지. |
| g5-1-solutions/concentration | 주사기·플런저·튜브·비커·소금통 | 실물 계량 주사기처럼 눈금과 밀대가 보인다. 호스 연결부가 단순하다. | 유지. 밀대와 액면이 계량 부피를 직접 나타낸다. |
| g5-1-solutions/compare | 빨대 비중계·눈금·두 비커 | 가느다란 관과 눈금, 아래 추를 쓴 간이 교구다. 상용 유리 비중계와 형태가 다르다. | 수업용 빨대 비중계 유지. 담그는 깊이와 눈금 위치가 중요하다. |
| g5-1-human-body/muscles | 모형 팔·관절·고무줄·각도판·추 | 뼈와 근육을 막대와 두 탄성 부품으로 나타냈다. 인체 조직의 외형은 생략했다. | 실험용 관절 모형 유지. 회전축과 양측 당김을 볼 수 있다. |
| g5-1-human-body/digestion | 공이·지퍼백·과자·물컵·깔때기·망 | 공이의 손잡이와 둥근 끝, 망의 격자가 구별된다. 과자가 얇은 직사각형 판에 가깝다. | 과자 교체 후보. 깨지거나 녹는 조각의 기준 크기와 맞춰야 한다. |
| g5-1-human-body/breathing | 투명 병·Y자관·풍선 두 개·고무막·옆마개 | 기밀 병과 두 풍선, 아랫막이 보인다. 인체의 폐와 횡격막을 대신하는 교구다. | 유지. 팽창하는 풍선과 움직이는 막의 형태를 보존. |
| g5-1-human-body/circulation | 압착구·펌프 병·밸브·입출구·눈금 비커 | 한 방향 밸브와 튜브가 구분된다. 유체 경로를 보이기 위해 관 색이 강조됐다. | 유지. 압착과 역류 관찰이 가능한 투명 부품이다. |
| g5-1-human-body/excretion | 거름체·구슬·꼭지·수집통 | 여과를 그물과 색 구슬로 보여 준다. 실제 콩팥 속 미세 구조는 이 교구에서 다루지 않는다. | 교구 유지. 망과 구슬 지름, 배출구 관계가 중요하다. |
| g5-2-mixtures/sieve | 체 두 종류·자갈·모래·받침통 | 체의 격자 간격이 구분된다. 실제 각진 자갈보다 입자가 둥글고 균일하다. | 자갈의 외관 개선 후보. 통과할 수 있는 체눈과 입자 크기 보존. |
| g5-2-mixtures/magnet-sort | 회수용 자석·철 조각·다른 물질 조각·통 | 자석 손잡이와 회수부가 붙어 있다. 재활용 조각은 실물의 구겨짐과 파단면이 적은 작은 블록이다. | 금속 조각 외형 후보. 흡착면과 분리부 위치 유지. |
| g5-2-mixtures/layers | 분별깔때기·콕·스탠드·비커 두 개 | 실제 분별깔때기처럼 유리 몸체 아래에 콕과 배출관이 있다. 목과 연결부는 간결하다. | 투명 장치 유지. 두 층의 경계와 출구가 보여야 한다. |
| g5-2-mixtures/salt-sand | 거름종이·깔때기·증발 접시·가열판·비커 | 접시와 원형 가열부가 구분된다. 거름종이 주름과 젖은 섬유는 단순하다. | 가열판 외피 후보. 5-1 온도 활동과 달리 상판의 열선 형태를 유지. |
| g5-2-mixtures/clean-water | 여과통·스탠드·자갈·모래·천·흙탕물 용기 | 여과 재료 층이 구분되나 자갈 무늬가 반복되고 천의 가장자리가 매끈하다. | 자갈을 체 활동과 공유 검토. 투명통 및 재료별 층은 유지. |

#### 우선 확인할 소스

- `app/labs/g4ClimateField.js`의 vehicle에서 승용차 6개와 버스 2개를 구성한다. 앞쪽은 +X이다. 차체 폭, 바퀴의 최저점, 잡기 영역과 버스 카드 축척을 각각 유지한다.
- `scripts/build_g4_eco_models.py`의 build_restoration_props에서 Litter로 합친 상자 세 개를 만든다. `app/labs/g4Ecosystem3dRuntime.js`에서 강우 유출 상태에 따라 보임 여부가 바뀐다.
- `app/labs/g4ExhibitDetails.js`의 scope·stream·fungi·stationLife, `app/labs/g4LivingExhibit.js`, `app/labs/nightSkyModels.js`, `app/labs/gasUseScene.js`에서 원본 교구를 추가 가공한다.
- `app/labs/g5StrataGeology.js`의 createGrains와 `app/labs/g5FieldKit.js`의 prepareStone, `app/labs/g5StrataObservations.js`의 createMold에서 표면과 관찰·압입이 연결된다.
- `app/labs/g5OpticalKit.js`의 sourceHead, `app/labs/g5SolutionKit.js`, `app/labs/g5Body*.js`, `app/labs/g5MixtureKit.js`의 가동부·측정 눈금·광축과 유로를 모델 교체 때 보존한다.

#### 공개 비교 자료

- 땅·지층은 [미국 국립공원관리청의 하천 침식과 퇴적](https://www.nps.gov/subjects/geology/fluvial-landforms.htm), [암층 단면](https://www.nps.gov/piro/learn/nature/geologicformations.htm), [미국 지질조사국의 화산](https://pubs.usgs.gov/gip/volc/nature.html), [런던 자연사박물관의 화석 형성](https://www.nhm.ac.uk/discover/how-are-fossils-formed.html)을 참고했다.
- 생물·관찰 도구는 [미국 산림청 버섯 도감](https://www.fs.usda.gov/nrs/pubs/gtr/gtr_nrs79.pdf#page=9), [니콘 E100](https://www.microscope.healthcare.nikon.com/en_AOM/products/upright-microscopes/eclipse-e100), [짚신벌레 현미경 영상 자료](https://www.microscopyu.com/gallery-images/paramecium-protozoan-videos), [펜실베이니아주립대 연못 생태 자료](https://extension.psu.edu/pond-ecology)를 대조했다.
- 해양·연못 쓰레기는 [NOAA 사진집 PDF 75쪽 병과 포장지](https://marinedebris.noaa.gov/live/s3fs-public/publications-files/TM_NOS-ORR_46.pdf#page=75), [78쪽 캔](https://marinedebris.noaa.gov/live/s3fs-public/publications-files/TM_NOS-ORR_46.pdf#page=78)에 실렸다.
- 밤하늘은 NASA의 [달 충돌구](https://science.nasa.gov/moon/lunar-craters/), [달](https://science.nasa.gov/moon/facts/), [행성](https://science.nasa.gov/solar-system/planets/), [북극성 찾기](https://science.nasa.gov/solar-system/what-is-the-north-star-and-how-do-you-find-it/)를 참고했다.
- 기후 활동은 [기아 5도어 피칸토 전측면](https://www.kia.com/content/dam/kwcms/au/en/images/pdf/picanto/kia-picanto-brochure.pdf#page=1), [현대 카운티 외관](https://www.hyundai.com/kr/ko/c/products/bus/county/gallery-detail/exterior), [UCAR 대기 관측](https://scied.ucar.edu/learning-zone/atmosphere/how-we-study), [NASA 해수면](https://science.nasa.gov/earth/explore/earth-indicators/sea-leve/)을 참고했다. 차량은 외관의 비교 사례이며 브랜드 표식은 필요하지 않다.
- 기체·빛·용액은 PASCO의 [기체 피스톤 장치](https://www.pasco.com/products/lab-apparatus/thermodynamics/gas-laws/adiabatic-gas-law-apparatus), [광학 실험용 광원](https://www.pasco.com/products/lab-apparatus/light-and-optics/basic-optics-light-source), [가열 교반기](https://www.pasco.com/products/lab-apparatus/chemistry/ps-3401), [코닝 눈금 비커](https://ecatalog.corning.com/life-sciences/b2c/US/en/General-Labware/Beakers/Beakers%2C-Glass/PYREX%C2%AE-Beakers%2C-Low-Form%2C-Double-Scale%2C-Graduated/p/pyrexLFBeakerDSG), [UC 비중계](https://ucanr.edu/sites/default/files/2010-07/27804.pdf#page=2)를 참고했다.
- 몸 모형은 [OpenStax 순환과 호흡](https://openstax.org/books/concepts-biology/pages/16-3-circulatory-and-respiratory-systems)의 구조와 교구의 대응 범위로 비교했다. 혼합물 분리는 [RETSCH 실험용 체](https://www.retsch.com/products/sieving/test-sieves/), [LibreTexts 중력 여과](https://chem.libretexts.org/Courses/SUNY_Oneonta/Chem_221%3A_Organic_Chemistry_I_%28Bennett%29/2%3ALab_Textbook_%28Nichols%29/01%3A_General_Techniques/1.05%3A_Filtering_Methods/1.5C%3A_Gravity_Filtration)를 참고했다.


### T7 외형 비교 C

5학년 2학기 날씨·열·자원 13개와 6학년 35개. app/catalog.js에서 읽은 units 순서와 .superpowers/sdd/2026-12-16-grip/upper6-*.webp를 배열한 sheet80.jpg·sheet120.jpg, 해당 렌더러의 형태·재질·조작 구조를 대조했다. 번호는 아래 공개 비교 자료를 가리킨다. 유지 의견은 정적 모델 교체의 우선순위에 한정한다. 외형 일치율, 동작 및 점수 판정의 합격 기록이 아니다.

| unitId/questId | 대상 물체들 | 실물의 특징과 구현 차이 | 교체 후보 또는 유지 근거 |
| --- | --- | --- | --- |
| g5-2-weather/station | 온습도계, 풍향·풍속계, 우량계, 그늘 나무 | [1] 측정기별 눈금·회전컵·집수구가 구분된다. [2] 나뭇가지와 잎맥 대신 56개의 다각 덩어리로 수관을 표현했다. | 나무 교체 후보. 기기 회전축·눈금·측정점은 유지 |
| g5-2-weather/dew-fog-cloud | 냉각판, 젖은 스펀지, 온습도계, 응결층 | [3] 물방울 발생 위치가 핵심이다. 공기 덩어리를 움직이는 장치는 수증기를 다루는 수업용 표시다. | 표시와 동적 응결층 유지. 스펀지는 기공 재질 보완 |
| g5-2-weather/sea-breeze | 모래·물 접시, 온도계, 열등과 가림판 | [4] 실제 해안의 두 지표를 얕은 용기에 축소했다. 반사갓·소켓·레일이 따로 표현된다. | 열등과 가림판의 이동 및 온도 눈금 유지 |
| g5-2-weather/pressure-map | 기압계, 피스톤, 두 마을과 구름 | [3] 압력 단위와 바늘은 보인다. 집들은 동일한 지붕·벽을 반복한 지도 기호에 가깝다. | 기압계·피스톤 유지. 반복 주택은 축소 건물 교체 후보 |
| g5-2-heat/thermometer | 눈금 온도계, 물 비커 3개 | [5] 온도계 감온부·액주·눈금, 비커 벽과 수면이 분리돼 있다. 유리 굴절은 간략하다. | 감온부 접촉·액주 읽기 유지. 유리 재질 보완 |
| g5-2-heat/contact | 두 물통, 온도계, 간격재 | [5] 용기 단면이 직육면체이고 접촉벽을 색으로 강조했다. 실물과 같은 액주 눈금이 있다. | 두 평면이 맞닿아야 해 외벽·간격재와 온도계 유지 |
| g5-2-heat/conduction | 금속·나무 막대, 열원 집게, 탐침 | [6] 나란한 시험편에 온도 감지용 탐침과 가상 색띠가 있다. 실물 막대 자체가 색띠처럼 변하지는 않는다. | 집게 접점·탐침 위치와 색띠 유지. 나무결 재질 보완 |
| g5-2-heat/heat-paths | 가열판, 수조, 열등, 흡수판과 가림판 | [6] 실제 장치에 해당하는 열원과 수조를 분리했다. 내부 흐름 표시는 가시화용이다. | 수조 투명도와 물 흐름, 빛의 차폐에 연결된 부품 유지 |
| g5-2-heat/insulation | 보온 컵, 단열 띠, 뚜껑, 온도 표시기 | [5] 내부 온도를 비교하는 구조다. 띠는 섬유 무늬가 있으나 단면의 미세한 직조가 생략됐다. | 컵 지름·뚜껑 끼움 유지. 섬유 재질 보완 |
| g5-2-resources/resource-stocks | 발전소, 석탄, 태양광판, 플러그, 전구 | [7] 역청탄의 불규칙한 파단면·광택과 달리 정십이면체 24개를 반복했다. | 석탄 무더기 교체 후보. 연료량별 높이·가시성 유지 |
| g5-2-resources/renewable-site | 풍력 발전기, 태양광판, 그늘 계곡·해안 언덕 | [8] 기둥·회전날개·발전판의 지지대가 있다. [2] 계곡의 수관은 다각 덩어리, 해안 바위는 같은 모양을 반복한다. | 그늘 나무 및 해안 돌 교체 후보. 풍력축과 발전판 방향 유지 |
| g5-2-resources/reuse | 목재 통, 재사용 상자, 투입구, 컨베이어 | [9] 접힌 골판지·상자·원목을 구분하지만 목재도 종이와 유사한 표면의 각기둥이다. | 목재 묶음의 끝결·옆결 보완 후보. 개별 재고 표시와 상자 접힘 유지 |
| g5-2-resources/efficient-home | LED·백열전구, 소켓, 전력계 | [10] 나사식 금속부·절연체·중심 접점이 구현되고 전구별 광원 구조가 다르다. | 유리구·필라멘트·소켓 결합과 발광 유지 |
| g6-1-acids/indicator | BTB 스포이트, 시약병, 물·식초·베이킹소다 용기 | [11] 끝이 좁은 드로퍼와 용기 벽·수면·색이 구분된다. 유리 굴절은 단순화됐다. | 액적 출구와 색 변화 유지. 투명 재질 보완 |
| g6-1-acids/carbonate | 두 탄산칼슘 조각, 비커, 저울, 밀폐 장치 | [12] 유사한 석회질 조각에 비해 둥근 사각 다면체에 점을 붙인 형태로 파단면과 내부 입자 결이 약하다. 껍데기 자체를 쓰는 활동은 아니다. | 밝은 고순도 탄산칼슘 조각 우선 교체. 두 표본 동일 크기와 질량 감소·반응점 유지 |
| g6-1-acids/mixing | 양쪽 피스톤, 연결관, 눈금 비커 | [11] 용액의 색과 양을 따로 표현한다. 산·염기 공급은 교재의 점적 도구를 양측 피스톤으로 바꾼 모형이다. | 피스톤 행정·출구·수면 유지 |
| g6-1-acids/daily-use | 식초·세제 도구, 두 타일, 얼룩 | [11] 실제 용액을 손잡이 달린 소형 청소 도구에 담은 모형이다. 손잡이와 도포부가 단순하고 얼룩은 작은 점의 집합이다. | 펌프 외장 교체 후보. 도포면·액체 종류 라벨과 남은 얼룩 유지 |
| g6-1-acids/acidification | 석회석, 유입관, 밸브, 탐침, 물고기, 수초 | [12] 석회석은 납작한 다면체에 점무늬를 넣어 깨진 능선과 기공이 약하다. 수초 잎도 동일 다면체 반복이다. | 석회석 우선 교체. 수초는 후순위. 물고기는 지느러미 움직임 별도 검증 필요 |
| g6-1-motion/position-time | 실험용 수레, 궤도, 위치 눈금 | [13] 차축·베어링·고무 바퀴와 범퍼가 분리되고 상판은 단순한 색상 외장이다. | 바퀴 접지와 위치 원점 유지 |
| g6-1-motion/speed-gates | 차광판 수레, 광센서 2개, 궤도 | [13] 수레 위 차광판과 센서 틈이 맞물린다. 센서 하우징의 세부 배선은 단순하다. | 광로 높이·센서 간격과 차광판 통과 지점 유지 |
| g6-1-motion/compare | 모터 수레 2대, 출발판, 평행 궤도 | [13] 차체가 유사해도 모터·연결선·A/B 문자로 구별된다. | 두 차체의 동일 축간거리와 출발판 접촉 유지 |
| g6-1-motion/braking | 경사 궤도, 제동 차량, 안전선 | [13] 실험용 수레에 창과 등화를 덧붙인 형태로 실제 자동차 곡면·유리·타이어와 차이가 있다. | 차량 외장만 교체 후보. 시험용 차축·바퀴와 제동 기준점 유지 |
| g6-1-plant-structures/cells | 단안 현미경, 대물렌즈, 양파·잎 슬라이드 | [14] 접안부·회전 대물렌즈·재물대·초점 손잡이가 분리돼 있다. 단안부 외장은 단순한 원통이다. | 움직이는 광학부 유지. 현미경 시야 속 세포의 정확도는 별도 검사 |
| g6-1-plant-structures/roots | 뿌리 노출·차단 표본, 물컵 | [15] 가지와 뿌리가 굽지만 잔뿌리 분포와 잎의 반복 간격이 규칙적이다. | 잔뿌리·지상부 표본 교체 후보. 대조군 차단부와 수위 기준 유지 |
| g6-1-plant-structures/stems | 절단 줄기, 색 물, 돋보기 | [15] 단면의 물길은 표시되나 줄기 외벽과 절단부의 섬유 결이 균일하다. | 단면과 물길은 유지하고 외피 재질만 보완 |
| g6-1-plant-structures/leaves | 잎 있는 가지·없는 가지, 투명 덮개 | [15] 마디와 잎자루가 있으나 잎 모양과 간격이 반복된다. | 두 가지의 줄기 구조를 맞춰 지상부 교체 후보. 덮개와 응결면 유지 |
| g6-1-plant-structures/flower-fruit | 토마토 꽃·풋열매·익은 열매 단면, 회전판 | [15] 꽃잎·수술은 분리했다. 열매는 반구에 평면 단면을 붙여 씨와 씨방의 깊이가 약하다. | 열매 껍질과 꽃잎 교체 후보. 단면의 씨 위치·확대 자료 일치 조건 |
| g6-1-earth-motion/sun-path | 그림자 막대, 원판, 해 위치와 시계 | [16] 태양의 겉보기 운동을 실내 눈금판으로 바꾸었다. | 막대 높이·기준선과 그림자 투영 유지 |
| g6-1-earth-motion/star-path | 회전 별판, 방위표, 시간 표시 | [17] 평면 별자리 지도를 물리적인 테두리와 시간 표시로 구성했다. | 북극성 기준점·시각·별 점의 정렬 유지 |
| g6-1-earth-motion/day-night | 지구본, 조명, 받침대 | [16] 지표 무늬와 밝은 쪽이 보인다. 태양은 소형 실험등으로 대체됐다. | 지구본 회전축과 조명 광축 유지 |
| g6-1-earth-motion/orbit | 태양, 지구, 궤도와 별자리 | [16,17] 천체를 한 화면에 넣기 위한 크기·거리 축약과 안내선이 있다. | 정적 교체보다 지표·밤하늘 텍스처와 궤도 계산 유지 |
| g6-2-seasons/solar-shadow | 막대, 투명자, 이동 고리, 시각 조절판 | [16] 실제 일조 관측을 원판 위에 투영한다. 눈금과 투명 고리가 별개다. | 눈금·투영·고리 측정점 유지 |
| g6-2-seasons/daylength | 지구 모형, 전등, 계절별 위치판 | [16] 실제 계절별 밝은 영역을 축소등과 구체로 보여 준다. | 자전축·빛의 경계와 네 자리 기준 유지 |
| g6-2-seasons/heating-angle | 각도 조절 복사등 2대, 센서판과 온도 표시 | [6] 받침·각도 눈금과 복사판이 분리된다. 광원과 지표의 크기는 비교 실험용이다. | 두 광원 회전 중심·거리·센서판 유지 |
| g6-2-seasons/axis-tilt | 가변 자전축, 지구본, 태양 모형 | [16] 축 방향과 위도선을 강조한 공전 실험대다. | 축과 광축, 위도 표시가 연결돼 유지 |
| g6-2-combustion/material-change | 얼음·물, 철못·녹슨 못, 종이·탄 잔재, 확대경 | [18] 거치형 확대경과 여섯 표본을 구분한다. 재의 가장자리·잔해의 깊이는 실물 대조가 더 필요하다. | 표본 비교와 확대 장치 유지. 탄 종이 잔해 교체 후보 |
| g6-2-combustion/oxygen-cover | 초, 유리 덮개, 산소 탐침과 고정대 | [18] 촛불과 투명 용기의 배치는 유사하다. 센서와 조절대가 추가된 모형이다. | 덮개 입구·틈, 불꽃과 탐침 높이 유지 |
| g6-2-combustion/products | 기체병 2개, 냉각판, 석회수, 분석기 | [18] 연소 전후를 분리한 비교 장치로 병 내부를 보이기 위해 유리 반사를 줄였다. | 결로 표면과 투명도·흐림 변화 유지 |
| g6-2-combustion/air-impact | 화력·태양광·풍력 모형, 마을, 연료함 | [7,8] 발전기 종류가 구분된다. 석탄은 정이십면체 36개로 반복되어 층과 파단면이 약하다. | 5학년과 공유할 석탄 무더기 교체 후보. 발전기 단자·날개 유지 |
| g6-2-electricity/closed-loop | 전지, 집게 전선, 소켓, 꼬마전구 | [19] 집게 턱·전선·램프 중심 접점이 분리돼 있고 굽은 배선이 보인다. | 양쪽 접촉점과 케이블 변형 유지 |
| g6-2-electricity/conductor | 구리·흑연·플라스틱 시험편, 회로대 | [19] 시험편의 색과 광택으로 구분한다. 흑연의 얇은 층과 결이 약하다. | 접촉면 유지. 흑연·구리의 표면 재질 보완 |
| g6-2-electricity/series | 전지 2개, 홀더, 도선, 전구 | [19] 전지 방향과 홀더 접촉부가 구분되고 전지 외피 표시는 축약됐다. | 극성 구분과 결합 길이 유지 |
| g6-2-electricity/electromagnet | 감은 도선, 철심, 철 조각, 나침반 | [19] 코일과 바늘·철편이 분리되어 있다. 반복되는 철편은 규격 시험편에 해당한다. | 감은 수 변경·철심과의 간격·바늘 회전 유지 |
| g6-2-electricity/efficient | LED·백열전구, 전력계, TV와 플러그 | [10,19] 전구와 소켓이 구분되고 TV는 화면·받침이 단순한 축소 모형이다. | TV 외장 후순위 교체 후보. 전구 밝기·플러그 삽입점 유지 |
| g6-2-careers/heat-survey | 적외선 온도계, 나무 그늘, 풀밭, 포장면 | [20] 하향 렌즈·손잡이·방아쇠·표시창이 있다. 나뭇잎과 풀잎은 같은 모양을 반복한다. | 온도계 유지. 나무 교체 시 수관 그늘과 측정 범위를 확인 |
| g6-2-careers/rain-design | 강우 분사대, 정원·포장 시험판, 집수통 | [21] 빗물의 이동을 보는 축소형 시험판이다. 토양과 포장은 얕은 층으로 단순화됐다. | 분사구·유출구·집수통 수면 유지. 식생 보완 후보 |
| g6-2-careers/job-tools | 수준기, 표척 2개, 모래 발자국, 돋보기, 수온 탐침 | [22] 수온 탐침과 광학부는 분리된다. 새 발자국은 음각과 사진이 동일 패턴이다. | 표척 눈금·시선·물 접촉·사진 정렬 유지. 발자국의 실제 조류종 대조는 미검증 |
| g6-2-careers/career-plan | 조사 기구 모형, 자료 카드, 역할 배지 | [20,21] 실물 크기의 조작 기기가 아닌 조사 제안용 축소 모형과 기록 카드다. | 정보 판독과 카드별 대응 유지. 적외선 온도계는 조사 활동과 공통 외형 사용 |

#### 비교 자료

측정 장치와 실험 원리의 공개 비교 대상이다. 제품의 치수나 비공개 시뮬레이션과 동일하다는 뜻은 아니다.

1. [Vernier 기상 관측 기기](https://www.vernier.com/product/davis-vantage-pro2-plus-wireless-weather-station/)
2. [미네소타대 수목 외형](https://extension.umn.edu/natural-resources/forestry-and-wildlife/invasive-species/norway-maple)
3. [미국 기상청 응결과 날씨](https://www.weather.gov/crp/weather_education)
4. [미국 기상청 해풍 단면](https://www.weather.gov/media/mfr/summer2018.pdf#page=3)
5. [Vernier 액주 온도계와 탐침 비교](https://www.vernier.com/files/manuals/gotempquickstart.pdf#page=1)
6. [PASCO 열전도 실험대](https://www.pasco.com/products/item/heat-conduction-apparatus)
7. [USGS 역청탄 사진](https://www.usgs.gov/media/images/bituminous-coal)
8. [미국 에너지부 풍력 발전기](https://www.energy.gov/cmei/systems/how-do-wind-turbines-work)
9. [미국 환경보호청 골판지 상자](https://www.epa.gov/recycle/how-do-i-recycle-common-recyclables)
10. [미국 에너지부 조명 비교](https://www.energy.gov/sites/prod/files/consumer_light_bulb_changes.pdf#page=5)
11. [미국화학회 산·염기와 지시약](https://www.acs.org/middleschoolchemistry/lessonplans/chapter6/lesson9.html)
12. [USGS 석회석과 탄산칼슘](https://pubs.usgs.gov/gip/acidrain/4.html), [석회석 표본 사진](https://geology.com/rocks/limestone.shtml)
13. [Vernier 수레와 레일](https://www.vernier.com/product/dynamics-cart-and-track-system/)
14. [Celestron 단안 현미경](https://www.celestron.com/products/laboratory-biological-microscope)
15. [미네소타대 토마토 식물과 열매](https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-tomatoes)
16. [NASA 지구의 계절별 모습](https://science.nasa.gov/earth/earth-observatory/an-epic-view-of-the-seasons/)
17. [NASA 별판](https://assets.science.nasa.gov/content/dam/science/hpd/heat/heat-pdfs/Create-A-Star-Wheel-Activity.pdf#page=2)
18. [미국화학회 촛불·유리병 관찰](https://www.acs.org/education/whatischemistry/adventures-in-chemistry/experiments/flame-out.html), [변화의 증거](https://www.acs.org/middleschoolchemistry/lessonplans/chapter6/lesson1.html)
19. [PASCO 회로 실험대](https://www.pasco.com/products/lab-apparatus/electricity-and-magnetism/circuit-boards-and-kits/ac-dc-electronics-laboratory)
20. [Fluke 휴대용 적외선 온도계](https://www.fluke.com/en-us/product/temperature-measurement/ir-thermometers/fluke-68)
21. [미국 환경보호청 정원과 투수 포장](https://www.epa.gov/green-infrastructure/types-green-infrastructure)
22. [Vernier 온도 탐침](https://www.vernier.com/product/stainless-steel-temperature-probe/)
