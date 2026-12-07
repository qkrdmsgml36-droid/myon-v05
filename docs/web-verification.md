# MYON 웹앱(PWA) 배포·검증 기록 (2026-12-07)

플레이 스토어 출시 전, 아이폰·PC 브라우저에서 바로 쓰도록 v0.6을 **웹 빌드(PWA)** 로 GitHub Pages에 올린 기록입니다.
추가 비용은 없습니다 — GitHub Pages 무료, 서버·API 없음.

## 1. 배포 위치

| 항목 | 값 |
|---|---|
| 웹앱 | <https://qkrdmsgml36-droid.github.io/myon-v05/app/> |
| 랜딩(스토어 심사용) | <https://qkrdmsgml36-droid.github.io/myon-v05/> |
| 개인정보 처리방침 | <https://qkrdmsgml36-droid.github.io/myon-v05/privacy.html> |
| 이용약관 | <https://qkrdmsgml36-droid.github.io/myon-v05/terms.html> |
| app-ads.txt | <https://qkrdmsgml36-droid.github.io/myon-v05/app-ads.txt> |
| 저장소/브랜치 | `qkrdmsgml36-droid/myon-v05` · `main` · Pages 소스 `/docs` |

- 기존 심사용 페이지는 **그대로** 두고, 웹앱만 `docs/app/`에 추가했습니다. 루트 `index.html`에는 "웹앱 열기" 버튼만 더했습니다.
- `docs/.nojekyll` 덕분에 `_expo/` 번들 폴더가 그대로 배포됩니다.

## 2. 빌드 방법

```bash
./tools/build-web.sh     # npx expo export --platform web → docs/app/ (아이콘·매니페스트 포함)
```

- `app.json` → `web.output: "single"`, `experiments.baseUrl: "/myon-v05/app"` 이라 번들 경로가 서브패스로 나옵니다.
- `web/index.template.html`: PWA 메타, 아이폰 홈 화면 아이콘, 로딩 스플래시, 데스크톱 430px 중앙 정렬.
- `web/manifest.webmanifest`, `web/icons/*` (192/512/1024 + apple-touch 180 + favicon 32). 아이콘은 `python3 web/make-icons.py`.

## 3. 웹 폴백 (네이티브 기능 대체)

| 기능 | 네이티브 | 웹(PWA) |
|---|---|---|
| 병원용 PDF | expo-print → PDF 공유 | 같은 HTML을 새 탭으로 열고 **인쇄 → PDF 저장** (상단 인쇄 바) |
| JSON 백업 | cacheDirectory + 공유 시트 | **JSON 파일 다운로드** / 복원은 파일 선택 |
| 데일리룩 사진 | documentDirectory 복사 | 고른 사진을 data URI로 저장 (룩북 PDF에도 포함) |
| 알림(복약·호흡) | 로컬 알림 예약 | 브라우저에서 예약 불가 — 설정 시 안내 문구만 표시 |
| 광고 | AdMob 배너 | 플레이스홀더(광고 없음) |
| 확인/오류 창 | 네이티브 Alert | `window.confirm`/`window.alert`로 연결 (`src/webAlert.ts`) — react-native-web의 Alert는 원래 아무것도 하지 않음 |

## 4. 검증 결과 (2026-12-07 실측)

- `npx tsc --noEmit` → **오류 0건**
- 배포 URL HTTP 상태: `/` 200 · `/app/` 200 · `/privacy.html` 200 · `/terms.html` 200 · `/app-ads.txt` 200 · `/app/manifest.webmanifest` 200 · `/app/icons/apple-touch-icon-180.png` 200
- 실제 브라우저(Chrome)로 접속: 홈·케어·증상·기록·데일리·설정 6탭 모두 렌더링, 빈 화면·에러 오버레이 없음
- 증상 1건 기록 → 새로고침 후에도 유지(localStorage) → JSON 내보내기 821B에 `symptomLogs` 1건 포함 확인
- 증상 화면 "샘플 PDF 보기" → 새 탭에 인쇄 바와 함께 병원용 요약 표시 → 인쇄 실행 시 **PDF 94,510B 생성** (`downloads/MYON · 병원 상담용 요약.pdf`)
- "모든 기록 삭제" → 브라우저 확인창에 한국어 문구 표시, 취소 시 데이터 유지
- PWA 메타 확인: `apple-mobile-web-app-capable=yes`, `apple-mobile-web-app-title=MYON`, `theme-color=#527C6D`, `viewport=…,viewport-fit=cover`, 매니페스트·아이콘 로드 정상, 깨진 이미지 0개
- 화면 캡처: `browser/myon-home-mobile-2026-12-07-153110.png`, `browser/myon-daily-mobile-2026-12-07-153147.png`, `browser/myon-web-print-preview-2026-12-07-152649.png`

## 5. 아이폰에서 홈 화면에 추가

1. **사파리**로 <https://qkrdmsgml36-droid.github.io/myon-v05/app/> 접속 (크롬 앱에서는 홈 화면 추가가 제한됩니다)
2. 하단 **공유** 버튼 → **홈 화면에 추가** → 이름 "MYON" 확인 → 추가
3. 홈 화면 아이콘으로 열면 주소창 없이 앱처럼 실행됩니다. 기록은 그 브라우저 저장소에만 남습니다.

## 6. 남은 것

- 커스텀 도메인 없음(무료 유지). 도메인을 붙이면 `baseUrl`만 바꿔 재빌드하면 됩니다.
- 오프라인 실행(서비스 워커)은 아직 없습니다. 필요하면 `expo-router` 정적 출력 + SW 추가로 확장.
- 안드로이드 실기기 확보 후 스토어 빌드(AAB)는 기존 계획대로 진행.
