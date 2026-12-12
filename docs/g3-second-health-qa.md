# 3학년 2학기 감염병과 건강한 생활

## 참고 자료와 범위

[WASH 교육 활동](https://www.wash-ed.org/s-projects-basic)의 직접 실습, [형광 로션 실험](https://www.niagararegion.ca/health/schools/curriculum/personal-safety-injury-prevention/handwashing-and-germs/glo-germ-instructions.pdf#page=1)의 잔여 표시, [질병관리청 자료](https://kdca.go.kr/bbs/kdca/42/310152/download.do#page=6)의 30초 손 씻기를 참고했다. [위생용품 사진](https://www.macgill.com/resource-library/comfort--hygiene.html)에서 마스크 주름과 귀걸이, 접힌 수건과 펌프를, [지역 행사 사진](https://www.downtownlincolnca.com/)에서 천막과 안내대를 비교했다. 예방접종은 [CDC의 설명](https://www.cdc.gov/respiratory-viruses/immune-health/)을 참고해 특정 감염병에 대한 보호를 설명한다.

모형의 방패와 숫자는 개념 설명용이다. 형광 표시는 시간과 문지른 거리에 따라 지수적으로 줄어드는 연출이다. 실제 감염 확률, 접종 효과, 손에 남은 미생물 수를 측정하지 않는다.

## Chrome에서 확인한 경로

| 활동 | 잘못된 순서와 복구 | 관찰 |
| --- | --- | --- |
| 안내 카드 | 분류 전에 접종 카드를 옮겨도 미기록. 두 모형을 분류한 뒤 방패로 가져가고 다시 회수 | 모형 25→75→25점, 다시 배치하면 제출 가능 |
| 함께 돌보는 행사 | 손 소독 표지판을 다른 자리에 놓았다가 회수 후 설치. 세 표지 중 하나를 다시 회수 | 배려 4점, 모형 위험 1칸에서 회수 시 제출 잠김. 재설치 후 다시 열림 |
| 예방 표지판 | 기침 자리에 모기장을 놓아도 기록 안 됨. 맞는 도구를 네 곳에 놓은 뒤 하나 회수 | 4→3→4곳으로 변경 |
| 예방 습관 | 마른 손에 비누를 옮기면 0초. 파란 손잡이를 누른 후 손 위에서 비누를 계속 움직이고 헹구기 | 30초에 헹구기 전까지 잠김. 이전 29.9초 기록에서 이어 할 때도 같은 결과 |

네 활동 모두 시점 초기화와 재진입 시 기록, 실험 초기화 뒤 답변 이유 보존을 대조했다. 휠 한 눈금은 15°로, 고정된 수평면 안에서 도구를 돌릴 수 있다. 작동 전후를 비교하기 위한 축소 모형으로 사람과 손의 실제 관절, 수건의 변형, 실제 광학 검사는 구현하지 않았다.

검사 기록은 로컬 `.superpowers/sdd/2026-12-12-g3-second/health-final.log` 및 `health-*.png`에 있다. 회귀 검사는 `node --test test/health-3d.test.mjs test/g3-second-health.test.js`로 실행한다.
