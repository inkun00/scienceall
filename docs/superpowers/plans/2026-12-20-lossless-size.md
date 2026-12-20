# 배포 파일 무손실 최적화 구현 계획

**목표** GitHub main b4ebeae의 78,227,719바이트를 기준으로 배포 크기와 첫 화면 전송량을 줄인다. 기존 로컬 초안은 보존한다.

**구조** Vite가 복사한 dist 모델에서 동일한 데이터 구간을 한 번만 저장한다. 모델 원본과 이미지, PDF용 글꼴은 그대로 사용한다. Node.js와 Chrome으로 검사한다.

- [x] scripts/pack-glb.mjs와 test/pack-glb.test.mjs에서 단일 BIN, 정렬, 모든 bufferView 바이트와 속성, 예외 시 원본 유지, 재실행 안정성을 검사한다.
- [x] scripts/compress-assets.mjs에서 오프라인 해시 생성 전 최적화하고 Vercel에서는 로컬 서버 전용 gzip 사본을 생략한다. scripts/build-offline.mjs의 지형 자료 누락도 확인한다.
- [x] public/art/voyage/Jua-Regular.ttf를 전체 글자가 든 WOFF2로 대체하고 app/voyage.css와 output/pdf/scienceall-story.html 경로를 갱신한다. 글자 윤곽, 화면과 PDF 원본을 확인한다.
- [x] 두 작업 트리에서 npm test, npm run build를 실행한다. 기존 배포판과 변경본은 같은 조건으로 측정한다. 실제 화면에서 모델, 오프라인 저장, 재접속을 검증하고 독립 검사와 최종 해시를 기록한다.
