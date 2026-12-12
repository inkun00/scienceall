# 3학년 2학기 물체와 물질

## 비교 자료와 관찰 방법

- [PhET 부력](https://phet.colorado.edu/en/simulations/buoyancy)과 [자바실험실 부력 비교](https://javalab.org/ko/buoyancy_comparison/)에서 같은 부피의 표본이 물에 잠기는 정도와 수면이 달라지는 방식을 비교했다. [전자저울 사진](https://www.fruugo.fr/analytical-balance-5000g-x-001g-accuracy-lab-scale-high-precision-electronic-analytical-balance/p-169845548-363047253?language=en)과 [바이스 사진](https://www.cnbrt.net/product/multi-strip-polishing-vise)에서 계량판과 본체, 고정구의 턱과 손잡이를 확인했다.
- [FAA의 거꾸로 든 컵 실험](https://www.faa.gov/media/28556#page=19)과 [휴지를 넣은 컵 사진](https://portalpekalongan.pikiran-rakyat.com/pendidikan/amp/pr-1914519643/eksperimen-sederhana-untuk-anak-tissue-tetap-kering-meskipun-didalam-air-simak-penjelasannya)을 참고해 입구를 통한 휴지 설치와 기울일 때의 수면·기포를 비교했다.
- [비커와 눈금실린더](https://es.scribd.com/document/544227777/Probeta-y-vaso-precipitado) 및 [경사판 실물](https://shopee.ph/Physics-Inclined-Plane-Full-Set-J2108-Mechanics-Experiment-Equipment-Scale-Long-Wooden-Board-Plastic-i.1639063591.40822590641)의 입구와 눈금, 기울기 표시와 손으로 잡을 부분을 참고했다.

## Chrome 조작 결과

| 활동 | 입력과 실패 조건 | 화면에서 읽은 모형 결과 |
| --- | --- | --- |
| 물건과 재료 | 빈 저울에서 영점을 조정하고 한 번에 표본 한 개를 올린다. 자석을 접근시키고 네 가지를 분류한다. | 안정 시간 0.23초를 두었다. 나무·유리·고무·철 순으로 9.3·37.5·16.8·118.1 g을 표시했다. |
| 재료 성질 | 표본 없이 추부터 놓으면 기록되지 않았다. 표본을 고정하고 손전등과 추를 옮겼다. 못을 가만히 댄 뒤 실제로 긁어 보았다. | 나무의 투과율은 0%로 표시됐고 긁은 거리로 판정했다. 추가 검사에서 고무는 9.3 mm 휘었고 유리는 가라앉고 나무는 떴다. |
| 고체·액체 | 그릇 밖으로 부어 64 mL가 흘렀다. 초기화하고 금색 손잡이를 들어 좁은 그릇에 부었다. 블록을 넣고 다시 열었다. | 최종 빌드에서 물 150 mL, 흘린 물 0 mL였다. 블록을 넣자 수면이 7.6→8.1 cm로 올랐다. 재진입 시 유지됐고 초기화 시 넓은 그릇 150 mL, 3.2 cm로 돌아갔다. |
| 거꾸로 세운 컵 | 옆면에 놓은 휴지는 설치되지 않았다. 입구로 넣고 똑바로 담갔다 꺼낸 뒤 다시 담가 손잡이로 기울였다. | 처음에는 마른 상태였다. 48°로 기울인 시행에서 기포와 젖은 휴지를 보고 꺼내 두 관찰을 마쳤다. |
| 표본 관찰 상자 | 조립 전 기울기만으로는 통과하지 않았다. 투명 창과 고무 받침을 끼우고 손잡이로 판을 들었다. | 31°에서 상자가 판에 닿아 안정된 뒤 기록했다. 독립 검사에서 34°의 표시와 기록이 일치하고 창을 빼면 제출이 잠겼다. |

## 계산과 한계

질량과 표본 성질은 수업용 물성값으로 계산한다. 거꾸로 든 컵은 공기 압력과 부피의 관계를 단면으로 근사하고 입구에서 빠진 공기를 기포로 나타낸다. 물 붓기는 원통 단면과 기울기로 남는 양을 구하고 초과량의 제곱근에 비례하는 유량을 시간에 따라 적분한다. 물줄기의 예상 낙하지점이 받는 그릇을 벗어나면 흘린 물에 더한다.

기존 70 mL 평면 실험과 150 mL 입체 실험의 용기 높이를 분리했다. 좁은 그릇의 유효 높이는 0.52 ÷ 0.062 ≈ 8.387 cm, 단면적은 π × 2.5² cm²다. 150 mL와 블록 10 cm³를 합친 높이 약 8.149 cm가 안에 들어간다. 화면 모형의 가로 비율은 식에서 쓰는 원통과 차이가 있다. 연속 유체의 난류, 표면장력, 실제 재료의 미세 변형을 풀지 않는다. 일부 도구의 이동 평면과 회전축, 설치 범위에 제약이 있다.

검사 명령은 `node --test test/matter-unit-3d.test.mjs test/g3-second-matter.test.js test/water-transfer.test.mjs`다. 로컬 `.superpowers/sdd/2026-12-12-g3-second/`의 `matter.log`는 초기 검사, `mredo.log`와 `capacity.log`는 재검사 기록이다.
