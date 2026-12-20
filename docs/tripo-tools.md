# Tripo Studio 실험 도구 교체 기록

2026-12-19 · 기준 `cc30765` · 3~6학년 활동 149개의 기존 실험 화면을 먼저 훑고, 실루엣·재질·조작 지점에서 차이가 큰 10종을 골라 실제 실험에 적용했다. 전체 물체를 1대1로 계측한 유사도 점수는 없다. 모델이 보이는지와 물리적으로 과제가 가능한지를 별도로 확인한다.

왼쪽은 현재 코드로 그린 대체 모델, 오른쪽은 적용한 모델이다. 실험 장면에서 도구를 분리해 같은 카메라와 조명으로 렌더링했다. 행별로 확대 비율이 다르다. 대체 망치에도 방향과 자루 길이 보정이 들어 있다.

![실험 도구와 암석 비교](tripo-comparison.jpg)

| 실험과 대상 | 실물과 비교한 지점 | Studio 작업 ID | 배포용 파일과 바이트 |
|---|---|---|---|
| 3-2 물체와 물질 · 망치 | [양면 망치](https://www.kstools.com/en/products/hand-tools-catalogue/hammer/club-hammer/1276/club-hammer)의 평평한 양 끝, 쇠머리와 나무 자루 연결부 | 48b93bad-effb-40b8-9472-7c8bc22d709c | club-hammer.glb 456,424 |
| 3-2 물체와 물질 · 손전등 | [LED 손전등](https://www.nightstick.com/products/nsr-9944xl)의 반사판, 테두리, 손잡이, 스위치 | 6c1e501a-52fb-420f-9fe8-c2a565835583 | flashlight.glb 397,008 |
| 5-1 지층과 화석 · 발굴 붓 | [평붓](https://static-content.cromwell.co.uk/pdfs/s/medusa_attachments/ken/ken9070330k_tds.pdf)의 퍼진 솔과 금속 고정부, 목재 손잡이 | c354238b-4cf9-463d-ada0-26e080b17ad8 | fossil-brush.glb 610,596 |
| 3-2 지구와 바다 · 조사선 | [ORKA](https://aquavision.nl/wp-content/uploads/2016/05/Orka_v09102015.pdf)의 선수, 난간, 창이 있는 조타실과 안테나 | 4a1d40f2-9ac6-45b3-8485-68aa7f239e02 | survey-boat.glb 807,372 |
| 4-1 땅의 변화 · A와 D | [현무암](https://geology.com/rocks/basalt.shtml)의 어두운 바탕과 기공, 깨진 면 | 55fa9fb0-d1fc-462e-8472-5810627b2426 | basalt.glb 428,136 |
| 4-1 땅의 변화 · B와 C | [화강암](https://geology.com/rocks/granite.shtml)의 밝고 굵은 광물 결정과 모서리 | f07c7aab-93a5-494e-994a-0bae64406351 | granite.glb 207,300 |

## 첫 6종의 생성과 적용

- Studio 비공개 생성 6건, 건당 40크레딧. 첫 작업 때 기존 망치를 재사용하고 5건을 추가했다. 원본 272,161,072바이트를 glTF Transform과 Meshoptimizer로 줄이고 실험의 로컬 좌표에 맞춰 방향·길이·높이를 보정했다. 6개 결과는 총 2,906,836바이트다. 기구의 내장 색상 이미지는 1,024픽셀로 줄였다. GLB 원본과 임시 변환 도구는 앱에 포함하지 않았다.
- 실험별로 필요한 모델만 가져온다. 손으로 잡을 면을 등록하기 전에 모델을 넣고, 로드 실패 시 코드로 그린 모델을 사용한다. 암석은 Tripo 형상에 수업용 광물 재질을 입힌다. 같은 암종의 두 번째 표본은 반대쪽 면과 다른 입자 무늬를 쓴다.
- 망치의 질량과 손전등 투과율, 암석 알갱이 수치는 수업 설정값이다. 제조사 제품과 일치하는 실측값으로 해석하지 않는다. 조사선은 볼록한 선체의 접촉과 기존 대표 체적 기반 부력을 쓴다. 붓은 1cm 격자마다 아래쪽 정점을 추려 이동 경로와 타원체 흙더미의 겹침을 검사한다. 개별 섬유의 휘어짐과 물의 유동 전부를 계산하지 않는다.
- 동적 눈금·표시창·회전 관절·유체가 필요한 물체는 외형만 바꾸면 실험값이나 움직임을 잃을 수 있어 첫 6종에서 제외했다. 표본 분류와 무관한 나머지 실험도구의 개별 실물 대조와 실기기 성능은 미검증이다.
## 해안과 갯벌에서 추가한 4종

[DJI 촬영용 드론](https://www.dji.com/phantom-4-pro)의 구조와 [NOAA 해양 쓰레기 사진집 75·78쪽](https://marinedebris.noaa.gov/live/s3fs-public/publications-files/TM_NOS-ORR_46.pdf#page=75), [해안에서 흔한 물체](https://oceanservice.noaa.gov/facts/most-common-ocean-litter.html)를 참고했다. 왼쪽은 모델을 불러올 수 없을 때 표시하는 기존 도형, 오른쪽은 적용한 Tripo 모델이다. 각 물체를 분리해 조명과 시점을 맞췄다. 행 사이의 크기 비율은 실제와 다르다.

![해안 드론과 갯벌 쓰레기 비교](tripo-shore-comparison.jpg)

| 3-2 지구와 바다 | 실물과 비교한 지점 | Studio 작업 ID | 앱 파일과 바이트 |
|---|---|---|---|
| 해안 · 관찰 드론 | 네 모터와 날개, 카메라와 착륙대 | a9543a62-858d-431e-a090-0378150516a6 | coast-drone.glb 633,716 |
| 갯벌 · 음료 캔 | 열린 고리와 테두리, 찌그러진 금속 옆면 | 42e2c911-edb7-4fba-a3c2-1fdfeb6158f7 | marine-can.glb 232,288 |
| 갯벌 · 포장 봉지 | 찢어진 가장자리, 접힌 필름, 밀봉선 | 94308b45-69ff-46b9-ad3d-3af6cf65e184 | snack-wrapper.glb 259,960 |
| 갯벌 · 페트병 | 병목, 뚜껑, 눌린 옆면과 굴곡 | 972a6217-5c2d-497f-bb90-fa9a4aceb3ac | pet-bottle.glb 214,840 |

- Studio에서 비공개로 4건을 추가 생성했다. 건당 40크레딧으로 160크레딧을 사용했다. 원본 201,714,812바이트를 1,340,804바이트로 줄였다. 누적 10종은 4,247,640바이트다. 해안에서는 드론만, 갯벌에서는 쓰레기 3종만 요청한다.
- 드론은 삼각형 16,898개와 1,024픽셀 색상 이미지, 나머지는 각 5,496~5,500개와 768픽셀 이미지를 쓴다. 한 덩어리였던 날개를 축별로 분리해 이웃한 날개가 반대 방향으로 돈다. 드론은 조작 위치와 장애물 높이로 고도가 결정되는 교육용 모형이다. 실제 비행 제어와 공기 흐름, 카메라의 광학 특성은 재현하지 않는다.
- 갯벌 쓰레기는 실제 보이는 정점에서 볼록 껍질을 만들고 중력과 바닥 접촉을 계산한다. 수거함 바닥에 안정적으로 닿은 뒤 기록한다. 캔·봉지·병의 높이는 각각 158·52·171mm로 장면에 맞춘 값이다. 봉지의 변형, 병의 굴절과 미세한 찌그러짐에 따른 접촉은 계산하지 않는다.

검사 회차와 재현 경로는 [검증 대장](verification-ledger.md)에 기록했다.

## 2026-12-20 · T8~T9 신규 16종

[149개 활동별 검토 및 미적용 후보](tripo-audit.md) · 검증 중 변환 중지. Studio H3.5 비공개 생성에 640크레딧 사용. 잔액 405. 원본 합계 909,864,636바이트, 웹용 5,794,232바이트. 웹용은 삼각형과 텍스처를 줄인 버전이다. 이후의 gzip·Brotli 실험은 이 웹용 파일을 기준으로 한 무손실 압축이다.

| 물체 | 파일 | 바이트 | Studio 작업 ID |
|---|---|---:|---|
| 물뿌리개 | watering-can.glb | 601,808 | bced7916-5f98-451e-9860-7cfdf40ca6b8 |
| 승용차 | hatchback.glb | 446,516 | 97c7cc03-8ca8-4043-8f93-e80cf99e047e |
| 마을버스 | city-bus.glb | 380,072 | 9a9361db-b7b9-4b78-ba6d-8beca417d65e |
| 석탄 | coal-heap.glb | 347,416 | 6425d4f0-ee0f-4afe-97af-b2d03ab49e31 |
| 석회암·탄산칼슘 | limestone.glb | 350,948 | 5d38389d-9c10-4c39-b2ba-32c361c53d6a |
| 고형비누 | bar-soap.glb | 123,772 | 96f3cc98-ecc9-4679-b57a-d0d7e9a5b5a7 |
| 역암 | conglomerate.glb | 489,172 | 741eb2ca-cb4e-4e1b-b7a9-aeb301b3f032 |
| 사암 | sandstone.glb | 466,224 | 0e1b01c5-96f0-41eb-8c11-89345bbe5676 |
| 이암 | mudstone.glb | 316,824 | 0ab8177f-d6d9-453a-80ef-089cf2f14944 |
| 느티나무 | zelkova.glb | 417,944 | 0dff3292-6829-442b-8a1e-68b7d7fbd705 |
| 탐지기 | humidity-meter.glb | 249,868 | 5d7c05ca-adeb-4b4b-b4eb-924b4e61c060 |
| 주전자 | steel-kettle.glb | 212,400 | 540ed69c-3f90-446e-8cf4-8d384dc03fe6 |
| 선인장 | column-cactus.glb | 593,244 | 175a6b2b-e392-4474-99db-53c63db68c64 |
| 광원 | optical-source.glb | 353,184 | 4655622b-5e09-4df7-9af3-5ce22a83e2ad |
| 전자저울 | lab-balance.glb | 211,096 | e2c4e850-f0ed-4b81-91c5-e74a5cebe6e4 |
| 열판 | hot-plate.glb | 233,744 | a5bde054-e9ef-450d-acdd-566f45163a9e |

- 물뿌리개 두 크기의 분사판과 모형 출수점, 주전자 입구와 김의 위치를 비교했다. 탐지기는 외형만 온습도계를 참고했다. 수증기와 물방울을 구별하는 교육용 모형이다. 저울의 계량판과 표시창, 열판의 회전 손잡이, 광원의 스위치와 광축은 별도 부품이다.
- 암석은 퇴적물·입자 크기와 접촉 지점을 가르치는 모형이다. 천연 표본 크기와 산 반응량을 측정한 파일이 아니다. 산 실험에서는 석회암 외형을 밝은 탄산칼슘 표본에도 재사용했다. 연못에는 이전에 만든 병·캔·봉지를 사용했다.
- 형태 비교에 사용한 자료는 [Haws](https://haws.co.uk/pages/the-rose-perfected), [Kia](https://www.kia.com/uk/new-cars/hatchback-cars/), [현대자동차](https://www.hyundai.com/ccontents/carmng/CP00000010/elec-city-2026-catalog.pdf#page=1), [Dove](https://www.dove.com/ph/p/pink-beauty-bar.html/08717163616468), [USGS](https://www.usgs.gov/media/images/bituminous-coal), [역암](https://geology.com/rocks/conglomerate.shtml), [사암](https://geology.com/rocks/sandstone.shtml), [석회암](https://geology.com/rocks/limestone.shtml), [이암](https://www.geolsoc.org.uk/ks3/gsl/education/resources/rockcycle/page3523.html), [느티나무](https://plants.ces.ncsu.edu/plants/zelkova-serrata/), [선인장](https://www.rhs.org.uk/plants/3433/cereus-validus/details), [Testo](https://www.testo.com/en-US/products/humidity/air-humidity/testo-605-h2/p/0560-6054), [KitchenAid](https://www.kitchenaid.com/countertop-appliances/pinch-of-help/types-of-tea-kettles), [PASCO](https://www.pasco.com/products/lab-apparatus/light-and-optics/basic-optics/basic-optics-light-source), [OHAUS](https://us.ohaus.com/en-us/products/balances-scales/portable-balances/scout-stx/stx1202-am) 및 활동별 조사 부록이다.
