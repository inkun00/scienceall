# 전 학년 현장 탐사 적용과 검증

학생이 선택한 방식은 “3D 숲·강가·해안 등에서 주변을 둘러보고 관찰 지점으로 이동해 직접 실험하기”다.
처음에는 자연 관찰도 벽과 탁자가 있는 실내에 놓이거나 연못의 사각 경계가 노출됐다.

| 요청 | 구현 범위 | 합격 확인 |
| --- | --- | --- |
| 모든 학년과 단원 | 3~6학년 8학기 32단원 149활동의 실제 식별자를 fieldSites.js에서 대조한다. 현장 79개, 장비와 통제 조건이 중심인 실내 70개 | 목록 자동 검사와 활동별 화면 검사 |
| 실제 장소 | Three.js 지형, 수면, 식생, 표본, 관측 기구를 배치하고 활동마다 두 지점을 둔다 | 전경에서 시선을 바꾸고 이동한다. 근접해서 대상을 짚고 다른 지점으로 돌아간다 |
| 직접 실험 | 선택한 대상의 특징을 현장 수첩으로 남기고 같은 환경에서 비교 모형을 조작한다 | 빈 곳, 드래그, 취소, 이동만으로는 기록되지 않는다. 기존 실험 조건까지 채워야 답안이 열린다 |
| 복구 | 같은 회차의 실험 측정 기록과 현장 선택을 보존한다 | 현장 복귀와 재방문, 초기화 후 이전 회차의 쓰기 차단, 확대와 Esc, 키보드와 터치를 확인한다 |

## 순서와 비교 자료

1. 전 활동의 장소를 배정한다. 숲, 강변과 갯벌에서 지면 접촉, 가림, 표식 위치를 확인한 뒤 다른 환경에 적용한다.
2. 관찰 지점 이동과 광선 선택을 별도로 구현한다. 퀘스트와 자유 실험, 선행 활동, 연습에서 같은 활동 정의를 사용한다.
3. 도구는 모형 장면에 둔다. [Labster 생물 다양성](https://www.labster.com/simulations/biodiversity)과 [해양 생물학](https://www.labster.com/simulations/marine-biology)의 공개 설명에서 서식지와 관찰 근거를 연결하는 흐름을 참고했다.
4. 변경 직후 독립 검증, Labster 검사, 게임 총괄 검사를 요청한다. 실행과 화면 결과 및 회차별 수정 사항은 검증 대장에 기록한다.

## 자산과 재현 범위

[Poly Haven의 CC0 자산](https://polyhaven.com/license)을 WebP로 변환해 로컬에서 제공한다.
- [forest_ground_04](https://polyhaven.com/a/forest_ground_04)
- [coast_sand_rocks_02](https://polyhaven.com/a/coast_sand_rocks_02)
- [rock_face_03](https://polyhaven.com/a/rock_face_03)
- [bark_brown_02](https://polyhaven.com/a/bark_brown_02)
- [grass_path_2](https://polyhaven.com/a/grass_path_2)
- [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)

가상 지형과 물가 경계는 절차적으로 생성한다. 지표와 표본은 교육용 축척이며 특정 좌표의 측량, 실제 조수나 기상 예측, 천체 위치 실측은 포함하지 않는다.
관찰은 마지막으로 선택한 대상의 특징을 남긴다. 실험 도구의 임시 위치는 장면을 다시 열 때 초기 위치로 돌아갈 수 있다.

## 생물 재검증

| 사용자 표현 | 기대 결과 | 검사 방법 |
| --- | --- | --- |
| 생물체의 모습 | 체형, 무늬, 다리와 날개 수, 눈과 부속지, 물에 잠기는 부위를 실제 자료와 대조한다 | 전경과 확대 장면에서 실루엣과 지면 접촉을 확인한다 |
| 행동 | 환경별 움직임과 실제 관절의 움직임을 연결한다 | 시간 차를 두고 몸 안쪽 관절의 변환과 화면을 확인한다. 카메라와 물결 변화만으로 판정하지 않는다 |
| 검증하고 수정 | 식물이나 받침대를 건드려 동물 관찰이 되지 않아야 한다 | 현장과 비교 실험에서 정상·오조작·돌아가기·초기화 경로를 다시 검사한다 |

- [토끼과](https://animaldiversity.org/accounts/Leporidae/)와 [산양](https://animaldiversity.org/accounts/Naemorhedus_caudatus/)의 몸 비율, 귀와 뿔, 다리 특징을 비교한다.
- [청둥오리](https://www.allaboutbirds.org/guide/Mallard/id/)의 수컷 깃 색, 부리와 수면 위치, [물고기](https://www.floridamuseum.ufl.edu/discover-fish/fish/how-fish-swim/)의 몸과 지느러미 움직임을 살핀다.
- [배추흰나비](https://ask.ifas.ufl.edu/publication/IN283)의 유충과 성충, [곤충의 구조](https://www.nhm.ac.uk/schools/teaching-resources/key-stage-1/animal-and-human-bodies/parts-of-an-insect.html)를 기준으로 표본을 비교한다.
- [달팽이](https://ask.ifas.ufl.edu/publication/in893) 촉각과 발, [게](https://www.southendpier.co.uk/wildlife-1/shore-crab) 집게와 보행 다리, [개구리](https://animaldiversity.org/accounts/Lithobates_catesbeianus/) 뒷발을 참고한다.
- [식물 기관](https://mastergardener.tennessee.edu/chapter-3-basic-botany-plant-physiology-and-plant-classification/)을 참고해 잎맥, 뿌리 곁가지, 꽃의 구조를 확인한다.

사진과 도감에서 확인한 특징을 절차적 메시와 관절로 재구성한다. 관절 각도와 속도는 관찰을 돕는 근삿값이다. 실제 개체의 3D 스캔이나 행동 추적 실측값과의 동등성이 입증된 것은 아니다.
