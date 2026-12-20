# 여덟 사건의 오프닝과 엔딩 구현 계획

목표는 [사건집](../../story/season-stories.md)의 여덟 독립 사건을 현재 앱의 의뢰와 단서 수집 결과에 연결하는 것이다. app/campaign.js의 학기·의뢰·confirmed 집계를 그대로 이용한다. 장비와 종합 실험, 실험 조작, 경험치와 마지막 퀘스트 저장 규칙은 변경하지 않는다.

- [x] 산마루 원본의 두 장면과 현재 의뢰서 화면을 확인한다. 같은 방식으로 3-2부터 6-2까지 생성하고 인물, 단서, 절반 경계를 검사한다. [이미지 생성 기록](../../story/scene-prompts.md)에 최종 프롬프트를 남긴다.
- [x] test/case-stories.test.mjs에서 학기별 장면과 자산, 미확정·완료 경계와 독립성을 검사한다. app/content/caseStories.js에는 사건별 대사와 대체 설명을 두고 public/art/story에 WebP 8장을 둔다.
- [x] app/CaseStory.jsx와 app/caseStory.css에 세 대목씩 읽는 대화창, 이전·다음·건너뛰기·다시 보기, 저장 실패 시 복귀를 구현한다. app/Voyage.jsx와 app/main.jsx에서 학기와 모드를 분리하고 app/Expedition.jsx에서 완료 후 이동을 안내한다.
- [x] 코드와 자산을 한 패치로 반영하고 해시를 기록한 직후 독립 검증을 요청한다. node --test test/case-stories.test.mjs test/detective-cases.test.mjs 및 npm test, npm run build를 실행한다.
- [x] Chrome에서 산마루부터 확인하고 나머지 7건을 PC와 좁은 터치 화면에서 재검사한다. 마지막 단서 직전·직후, 이전 페이지, 재진입, 모드 전환, 그림 로드 실패, 기록 보존을 확인하고 최종 해시를 대조한다.

## 최종 검사본 SHA256

1차와 달라진 파일은 대체 설명을 수정한 caseStories.js와 화면 높이를 조정한 caseStory.css다. [검증 대장](../../verification-ledger.md)에 재현 결과를 남겼다.

```
211F714CDB10D944074A24C3D7CBA5480A97DABC71530A4262249DBD1B9D5480 app\main.jsx
BC3A3A353C597E19227121CD1AC2CF6E10298BCFC01C60A286CA1A71CF3C58D2 app\Expedition.jsx
1B8205849AD5EC7AFACA1C64AB26E256FABA67312B93AC3EF6C15648E00139D8 app\Voyage.jsx
FCE0DF3FF9E4C943F9A915697FB84E11A6D8AD6BF4182B22D548B34E07E2F4E7 app\content\caseStories.js
4DC6D44FC8FF7E397AF9F744BBB68525A852F4EA08F729ED64B57139C7BC7315 app\CaseStory.jsx
CDEACF210369A3307EAA37B604A01078B578C198306F7F7AE067218924663BD1 app\caseStory.css
63C43CA9495FA0C9168B49B5AE7C444D6C3ED7620C79E65ECC02D25421D28360 test\case-stories.test.mjs
7C006E7174FC00356D15AB19F92129303C719DD398A50EFD6F91F72EFD4578B6 public\art\story\3-1.webp
A8CDDB15B72726DF0F5EA80FD90E9F4E50C9B6DFC3DBC75307B22A48EC763B09 public\art\story\3-2.webp
EE57CF985A293C3B45745792AD02A4289765F7FF388F7E21C3E8C140987FE4F4 public\art\story\4-1.webp
0DF9D24BDB7F29E9207FF0ED6DBE1B09D5B9275FA2935C3C9378EA9F2468AA36 public\art\story\4-2.webp
EEFBA92D80E0E434A755B06EA11D953BF7CAD0CE7B3038D1D307F371F7292E5E public\art\story\5-1.webp
1850AC405F4714278BA76A1BBD488463A06ECD95918176A90E5BF1AC2EED8C74 public\art\story\5-2.webp
04D5DAA1DC84FF73DB4451089B9E9EB2CF3B6DADFDC97FAA0642CC7D740329CE public\art\story\6-1.webp
A5D076DA4E441F95EDA3F819C528908AEED9D24D51CA9C0DDCBEF2163E9C94D3 public\art\story\6-2.webp
```
