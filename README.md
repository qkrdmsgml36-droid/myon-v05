# MYON: Midlife Daily Care — v0.6

갱년기·미들라이프 데일리 케어 앱 **마이온**의 v0.6 **갱년기 특화** 버전입니다.
v0.5(5탭·i18n·페이월) 위에 ① 증상 30종 카탈로그, ② 규칙 기반 7/30일 패턴 인사이트,
③ 병원 제출용 1~2페이지 PDF(Doctor Visit Summary)를 얹었습니다. 서버·유료 API 없이
전부 기기 안에서 계산·생성합니다.

<br/>

## 1. 실행 (Expo Go)

```bash
cd myon-v05
npm install --legacy-peer-deps   # expo-router의 radix-ui peer 경고 회피
npx expo start                   # QR 코드를 Expo Go로 스캔
```

- **Expo Go에서 그대로 실행됩니다.** RevenueCat/AdMob 같은 네이티브 모듈은 번들에 들어가지 않습니다
  (`src/providers/storeAdapters.ts`가 `null`을 돌려주고, 결제는 미리보기 어댑터가 대신합니다).
- 페이월·플랜·체험·Pro 잠금·광고 자리는 **전부 실제로 동작**합니다. 다만 Expo Go에서는 돈이 나가지 않고
  배너 자리에는 플레이스홀더가 보입니다.
- 알림은 Expo Go에서 예약은 되지만 표시가 제한될 수 있습니다. 실기기 개발 빌드에서 최종 확인하세요.

## 2. 웹앱 (PWA, 0원) — 아이폰·PC 브라우저

플레이 스토어 출시 전에도 바로 쓸 수 있도록 웹 빌드를 GitHub Pages에 함께 배포합니다.

- 접속: <https://qkrdmsgml36-droid.github.io/myon-v05/app/>
- 아이폰: **사파리로 열기 → 공유 → 홈 화면에 추가** (아이콘·전체화면 실행)
- 스토어 심사용 페이지는 그대로입니다: `/privacy.html`, `/terms.html`, `/app-ads.txt`
- 기록은 브라우저 저장소(localStorage)에만 남습니다. 서버 전송 없음.

```bash
./tools/build-web.sh        # npx expo export --platform web → docs/app/
```

- `app.json`의 `experiments.baseUrl`이 `/myon-v05/app`이므로 번들 경로는 서브패스로 나옵니다.
- 웹 폴백: PDF 내보내기는 새 탭 + 인쇄(브라우저에서 PDF 저장), 백업은 JSON 다운로드,
  데일리룩 사진은 data URI로 저장합니다. 알림(복약·호흡)은 브라우저에서 지원되지 않습니다.
- 아이콘: `python3 web/make-icons.py` (브랜드 초록 #527C6D + 크림 M).

## 3. 구조

```
app/
  _layout.tsx          SafeArea + ErrorBoundary + AppProvider
  index.tsx            6탭 셸 (Home/Care/Symptoms/Log/Daily/Settings)
src/
  i18n.ts              en/ko 사전 + 기기 언어 감지 + 응급번호 현지화
  store.ts             데이터 모델 v3(증상 로그 추가), .bak 안전장치, v2→v3 마이그레이션 (키 mayon_native_v1 유지)
  menopause.ts         갱년기 증상 30종·유발요인·시간대·단계 정적 카탈로그 (영/한)
  insights.ts          규칙 기반 7/30일 패턴 계산 + 문장 생성 (서버·API 0원)
  doctorReport.ts      병원 제출용 요약 HTML 생성기 (순수 함수) + 샘플 데이터
  monetization.ts      플랜·엔타이틀먼트·체험·광고 정책 (UI가 닿는 유일한 결제 계층)
  monetization.config.ts  스토어 키/광고단위 (여기만 채우면 됨)
  PaywallModal.tsx     주간/월간/연간 + 7일 체험 + 67% 앵커링
  AdSlot.tsx           Home/Symptoms/Log/Daily 전용 배너 (Care·호흡·응급은 타입에서 차단)
  report.ts            PDF 내보내기(요약·룩북·의사용) — expo-print + expo-sharing
  notifications.ts     복약·호흡·체험종료 알림 (양언어)
  AppProviders.tsx     데이터·언어·Pro 상태·페이월 단일 컨텍스트
  components/          ui.tsx(카드/버튼/칩/세그먼트), TabBar, ErrorBoundary
  screens/             HomeScreen, CareScreen, SymptomScreen, LogScreen, DailyScreen, SettingsScreen
  providers/           storeAdapters.ts + revenuecat.ts.example + admob.ts.example
tools/
  preview.ts           PDF HTML을 Node에서 생성·검증하는 오프라인 체크
  pdf-check.sh         tsc 컴파일 + 검사 22항목 + out/*.html 생성
  build-web.sh         expo export --platform web → docs/app/ (PWA)
  build-web.py         내보낸 HTML에 PWA 메타·매니페스트·아이콘 입히기
web/                   index.template.html, manifest.webmanifest, icons/, make-icons.py
```

## 4. 6탭

| 탭 | 내용 |
|---|---|
| **Home** | 인사·날짜, 다음 생리 D-day(참고용), 오늘의 케어 3체크(호흡·복약·안부), 열감/밤중 깨짐/기분 기복 원탭 기록(증상 로그로 저장), 다음 병원 일정, 최근 기록 3개, 오늘의 룩, 무료 배너, 하단 광고 |
| **Care** | `Breath / Meds / Safety` 세그먼트 — 호흡 타이머(4-7-8·박스·6-0-6), Pro 사운드 팩 잠금 미리보기, 복약 알림(무료 2개 / Pro 무제한·이름 숨김·7일 순응도), 응급 119·112 / 911·988, 안심 연락처(무료 1명) — **광고 없음** |
| **Symptoms** | 30종 증상 카탈로그 기록(분류→증상→강도 1~5→유발요인→시간→메모), 오늘 기록 목록(탭하면 수정), 7/30일 규칙 기반 인사이트(가장 잦은 시간대·강도 추이·수면 동반율·상위 유발요인), 시간대 막대, **병원 상담용 PDF**(30/90일, 샘플 미리보기 무료·전체 내보내기 Pro) |
| **Log** | 7일/30일/전체 필터, 7일 막대 추이, 8종 기록 추가 시트, 날짜별 타임라인·삭제, 병원 상담용 요약으로 가는 카드 |
| **Daily** | 사진 촬영/앨범, 스타일·태그·한마디, 무료 월 10장 / Pro 무제한, 3열 그리드, 룩북 PDF(Pro), 제휴 고지 |
| **Settings** | 언어 Auto/English/한국어, 갱년기 단계(선택, PDF에 한 줄), 구독 상태·복원·관리, Pro 미리보기 토글, JSON 백업/복원(v3), 전체 삭제, 약관·의료 고지, 버전 |

## 5. 무료 vs Pro

| 기능 | Free | Pro |
|---|---|---|
| 모든 건강 기록·주기 예측·7일 보기 | 무제한 | 무제한 |
| 호흡 | 2종 무제한 | 3종 + 사운드 팩 |
| 복약 | 2개 | 무제한 + 잠금화면 이름 숨김 + 30일 |
| 안심 연락처 | 1명 | 무제한 |
| 데일리룩 | 월 10장 | 무제한 + 룩북 PDF |
| 갱년기 증상 기록 · 7/30일 인사이트 | 무제한 | 무제한 |
| 병원 상담용 PDF | 샘플 PDF 미리보기 | 내 기록 30/90일 전체 내보내기 |
| 리포트 | 미리보기 | 12개월 추이 + PDF |
| 광고 | 배너 | 없음 |

## 6. 가격 (페이월 기본값)

| 플랜 | USD | KRW |
|---|---|---|
| 주간 | $4.99 | ₩6,500 |
| 월간 | $9.99 | ₩12,000 |
| **연간 + 7일 무료체험** | **$39.99 (67% 절약)** | **₩45,000 (69% 절약)** |

연간이 기본 선택입니다. 주간·월간은 즉시 과금, 체험은 연간에만 붙습니다(Clue 방식).
실제 스토어 가격이 로드되면 `getPlans()`가 그 가격으로 덮어씁니다.

## 7. 스토어 빌드로 전환 (키만 꽂는 3단계)

1. `src/monetization.config.ts`에 `revenueCatApiKey`를 채웁니다.
   AdMob 앱 ID(`appIdIos`/`appIdAndroid`)와 광고 단위 ID(`unitsIos`/`unitsAndroid`)는
   2026-12-04 발급분이 이미 들어 있습니다(게시자 `pub-8855864910262526`).
2. `npx expo install react-native-purchases react-native-google-mobile-ads`
3. `src/providers/revenuecat.ts.example`, `admob.ts.example`의 안내대로 실제 어댑터를 만들고
   `src/providers/storeAdapters.ts`에서 반환합니다. EAS 개발 빌드로 실행하세요(Expo Go 불가).

RevenueCat 대시보드: Entitlement `pro`, Offering `default`,
`$rc_annual`(myon_annual_3999, 7일 체험) / `$rc_monthly` / `$rc_weekly`.

## 8. v0.4에서 고친 버그

1. **데일리룩 날짜** — `saveLook()`이 입력값 `lookDate`를 무시하고 `today()`를 저장하던 문제를
   `date: lookDate`로 고쳤습니다(이제 과거 날짜 사진도 올바르게 저장).
2. **데이터 유실 방지** — JSON 파싱 실패 시 초기값으로 덮어쓰던 `load()`를 바꿔,
   손상 원본을 `mayon_native_v1.corrupt.<시각>`으로 격리하고 `mayon_native_v1.bak`로 복구합니다.
   사용자에게는 상단 배너로 알립니다.
3. **제휴 링크 등록 UI 제거** — 일반 사용자 화면에서 운영자용 쿠팡 링크 등록 폼을 완전히 제거했습니다
   (심사·신뢰 리스크). `affiliateLinks` 필드는 마이그레이션용으로만 남겨 두었습니다.

## 9. 안전 · 개인정보 원칙

- 기록은 기기 AsyncStorage에만 저장됩니다. 계정·서버·클라우드 동기화 없음.
- 응급 버튼은 전화 앱을 열기만 하며 자동 신고하지 않습니다.
- 안부 미응답을 위험으로 판정하지 않고 가족에게 자동 전송하지 않습니다(v0.6).
- 광고는 Home/Log/Daily에만, 건강 데이터 타게팅 없이(비개인화) 노출합니다.
- 이 앱은 진단·치료·피임 수단이 아닙니다. 주기 예상은 참고용입니다.

## 10. 검증 결과

### 웹앱/PWA (2026-12-07)

- `npx tsc --noEmit` → **오류 0건**
- 배포: <https://qkrdmsgml36-droid.github.io/myon-v05/app/> · 6탭 렌더링·기록 유지·PDF 인쇄(2페이지) 실측
- 자세한 기록은 `docs/web-verification.md`.

### v0.6 (2026-12-04)

- `npx tsc --noEmit` → **오류 0건**
- `tools/pdf-check.sh` → **22/22 통과** (샘플 32건·열감/발한 집계·시간대·추이·수면 동반율·
  v2→v3 마이그레이션·면책 문구·SAMPLE 배너)
- 병원용 PDF 실제 인쇄 → **A4 2페이지** (30일 샘플 / 90일 실데이터 / 30종 전부 기록한 최악 케이스 모두 2페이지)
- 미리보기: `work/myon-doctor-pdf-preview.png`(국문 1쪽), `-page2.png`, `-en.png`
- 자세한 기록은 `docs/v0.6-verification.md`.

### v0.5 (2026-12-02)

- `npx tsc --noEmit` → **오류 0건**
- `npx expo-doctor` → **18/18 통과**
- `npx expo export --platform ios` → 번들 성공 (2.96 MB hbc)
- `npx expo export --platform android` → 번들 성공
- 로직 스모크 테스트 52항목 통과 (마이그레이션·손상복구·날짜버그·i18n·가격·체험)
- 두 플랫폼 모두 네이티브 모듈 미설치 상태(Expo Go 구성)에서 번들되었습니다. 자세한 기록은
  `docs/v0.5-verification.md`.
