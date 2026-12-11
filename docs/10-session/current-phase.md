# Current Phase

## 2026-12-11 회원 프로필과 Admin 회원 조회

[도메인 단위 개발 결정](https://github.com/hanumoka/zm-docs/blob/main/docs/governance/decisions/DEC-0303-zm-os-develops-by-domain-with-client-and-admin-webs.md)에 따라 첫 기능을 구현했다. 회원은 클라이언트 웹에서 자기 활동명을 바꾸고, 서비스 운영자는 별도 Admin 웹에서 회원 ID와 활동명을 조회한다. 게임 제작자 이름은 게임 등록·계정 화면에서 관리한다.

로컬에서 API 테스트 96개와 웹 단위 테스트 10개가 통과했다. 일반 회원과 운영자로 브라우저 세션을 나누어 활동명 저장·새로고침·다시 검색과 일반 회원의 Admin 접근 거부를 확인했다. 소유자가 [두 화면을 사용해 본 뒤](../01-architecture/platform-trial.md#회원-프로필과-admin-웹을-함께-확인하기) 다음 수정 범위를 정한다.

## 2026-12-03 실시간 연결 막기 확인과 보완 (zm-docs DEC-0274 8단계, DEC-0266) — ✅ 구현, 🔄 검토 대기

작업 브랜치 `feat/block-realtime-connections`(분기 기준 `main@5f20711`)에 구현했으며 main 반영 전이다. 새 웹 시험 `realtime-block`이 외부 서버 주소를 등록한 게임 안에서 연결을 시도해 Chrome 158에서 확인했다. 등록한 주소로의 일반 요청은 되고, WebSocket(`ws`·`wss`)은 등록한 주소라도 실행 CSP `connect-src`가 막는다. main의 CSP도 이미 막고 있었다. WebRTC·등록한 https 주소로의 WebTransport·EventSource는 브라우저가 강제하는 설정으로 막지 못해 한계로 남겼다. 실행 CSP에 `webrtc 'block'`을 더했지만 Chrome은 무시한다. 게임 등록 화면에 실시간 연결 안내를 보인다(DEC-0266 4). API 시험의 간헐 실패(`DROP DATABASE ... WITH (FORCE)` 때 잡히지 않은 FATAL)는 `Database.close`가 소켓이 닫힐 때까지 기다리지 않아서였고 고쳤다. 결과표는 [시험 계약](../01-architecture/platform-api-trial.md#게임-실행-영역의-연결-제한)에, 고른 세부·검증·한계는 [2026-12 기록](../11-archive/2026-12.md)에 있다.

## 2026-12-03 게임 소개 항목 (zm-docs DEC-0274 7단계, DEC-0268) — ✅ main 반영(PR #8, `main@5f20711`)

작업 브랜치 `feat/game-page-items`(분기 기준 `main@0eef584`)에 구현해 PR #8로 main에 반영했다. 게임마다 대표 이미지 1장·스크린샷(운영 설정 장수, 처음 5장)·조작법을, 버전마다 업데이트 내용을 둔다(zm-docs DEC-0268). 게임 등록과 내 게임에서 적고, 소개는 공개 버전의 업데이트 내용만 보인다. 그림은 파일 서명으로 PNG·JPEG·WebP만 받고, 게임이 공개 대상일 때만 API 경로로 내보낸다(DEC-0254). 게임을 지우면 그림 폴더도 기존 파일 정리 작업이 지운다(DEC-0258). 영상과 외부 화면은 없다. `desktop-icons` 웹 시험의 간헐 실패 원인(준비 전에 움직임)을 고치고 묶음 맨 뒤로 옮겼다. API는 [시험 계약](../01-architecture/platform-api-trial.md)에, 고른 세부·검증·한계는 [2026-12 기록](../11-archive/2026-12.md)에 있다.

## 2026-12-03 탈퇴할 때 게임 함께 삭제와 게임 신고 제거 (zm-docs DEC-0274 6단계) — ✅ main 반영(PR #7, `main@0eef584`)

작업 브랜치 `feat/withdrawal-deletes-games`(분기 기준 `main@696e70a`)에 구현해 PR #7로 main에 반영했다. 재인증·확인 뒤 탈퇴하면 같은 트랜잭션에서 그 회원의 게임을 공개 상태와 관계없이 모두 DEC-0258 단계로 삭제한다(zm-docs DEC-0272). 운영자 중지 게임도 막지 않으며, 확인 화면은 함께 삭제될 게임 수를 보이고, 조회 링크는 게임 파일 정리를 계정 정리와 따로 알린다. 정지된 회원도 제한 경로로 탈퇴한다. 가상 OS 시절 게임 신고 API·화면은 없앴다(DEC-0256). API는 [시험 계약](../01-architecture/platform-api-trial.md)에, 고른 세부·검증·한계는 [2026-12 기록](../11-archive/2026-12.md)에 있다. `desktop-icons` 웹 시험은 main에서도 실패한다.

## 2026-12-03 운영자 게임 중지 한 종류와 계정 이용 정지 (zm-docs DEC-0274 5단계) — ✅ 구현, 🔄 검토 대기

작업 브랜치 `feat/operator-game-stop`(분기 기준 `main@26cfeaa`)에 구현했으며 main 반영 전이다. 운영자 게임 중지를 `stopped` 한 종류로 합쳤다(zm-docs DEC-0253). 중지하면 모든 버전의 새 실행과 소유자 먼저 플레이를 막고, 발급한 실행 권한을 끊으며, 플레이 중인 화면은 안내와 함께 닫힌다. 공개 목록·소개·공개 API에서는 없는 게임과 같게 보이고(DEC-0254), 사유는 필수이며 소유자와 운영자만 본다(DEC-0255). 해제는 운영자만 하고 지금 공개 조건을 충족할 때만 돌아온다. 계정 이용 정지는 기존 동작을 확인하고 이력 조회와 같은 상태 거부만 보탰다(DEC-0271). 커뮤니티에 운영자 전용 `/operator` 화면을 더했다. API는 [시험 계약](../01-architecture/platform-api-trial.md)에, 고른 세부·검증·한계는 [2026-12 기록](../11-archive/2026-12.md)에 있다. 다음은 DEC-0274 6단계(탈퇴할 때 게임 함께 삭제)이며 시작하지 않았다.

## 2026-12-03 내 게임 관리와 제작자 이름 (zm-docs DEC-0274 4단계, DEC-0280) — ✅ main 반영(PR #5, `main@26cfeaa`)

작업 브랜치 `feat/my-games-and-creator-name`(분기 기준 `main@84045a1`)에 구현해 PR #5로 main에 반영했다. 내 게임(`/my/games`)에서 공개 중단·다시 공개(DEC-0257·0259)·게임 정보 수정(DEC-0259)·확인 뒤 바로 삭제(DEC-0258)를 하고, 운영자가 중지한 게임은 중지 사유를 보인다(DEC-0255). 처음 게임을 올릴 때 제작자 이름을 받아 목록·소개에 공개하고 내 계정에서 바꾼다(DEC-0280). API는 [시험 계약](../01-architecture/platform-api-trial.md)에, 고른 세부·검증·한계는 [2026-12 기록](../11-archive/2026-12.md)에 있다. 다음 5단계는 위 항목이다.

## 2026-12-03 게임 커뮤니티 화면 (zm-docs DEC-0274 3단계, DEC-0279) — ✅ main 반영(PR #4, `main@84045a1`)

작업 브랜치 `feat/community-screens`(분기 기준 `main@7e34ef8`)에 구현했으며 main 반영 전이다. zm-docs DEC-0279대로 `apps/platform-web`에 만들었다. 첫 화면(`/`)은 공개 게임 목록이고, 게임 소개(`/games/:id`)·플레이(`/games/:id/play`)·내 게임(`/my/games`)·게임 등록(`/my/games/new`)·새 버전(`/my/games/:id/versions/new`)·로그인(`/login?next=`)·내 계정(`/account`)을 더했다. 가상 OS 바탕화면은 `/desktop`으로 옮겨 그대로 두었다. 공개 목록·소개 API(`GET /v1/games`, `GET /v1/games/:id`)는 [시험 계약](../01-architecture/platform-api-trial.md)에, 고른 세부·검증·한계는 [2026-12 기록](../11-archive/2026-12.md)에 있다. 1~3단계가 모였으므로 「올리고, 다른 사람이 들어와 해 보는」 흐름을 소유자가 확인할 차례다. 다음은 DEC-0274 4단계(내 게임 관리: 공개 중단·다시 공개·삭제)이며 시작하지 않았다.

## 2026-12-03 검수 끄기와 소유자 직접 공개 (zm-docs DEC-0274 2단계) — ✅ 구현, 🔄 검토 대기

작업 브랜치 `feat/review-off-owner-publishes`(분기 기준 `main@f70ce33`)에 구현했으며 main 반영 전이다. 정책 정본은 zm-docs DEC-0252(게임 버전 검수는 운영자 설정이고 첫 버전은 꺼짐, 꺼진 동안 소유자가 올릴 때 유료 판매·광고 없음을 직접 확인하고 승인 없이 공개)이고, 금지 내용은 DEC-0237·DEC-0238, 권리 확인은 DEC-0265가 그대로 정한다. API는 [시험 계약](../01-architecture/platform-api-trial.md)에, 선택한 세부와 검증 결과는 [2026-12 기록](../11-archive/2026-12.md)에 있다. 다음 3단계는 위 항목이다.

## 2026-12-03 게임 올리기 규칙 (zm-docs DEC-0274 1단계) — ✅ main 반영(PR #1, `main@e6c5118`)

웹 게임 커뮤니티 전환의 첫 단계다. 작업 브랜치 `feat/game-upload-rules`(분기 기준 `main@f081f15`)에 구현했으며 main 반영 전이다. 정책 정본은 zm-docs DEC-0180(개발자 승인 없이 정상 회원이 게임 등록·제출), DEC-0264(맨 위 `index.html`만 필수·`manifest.json` 미사용·서버 버전 번호), DEC-0263(게임 번들 500 MB·풀었을 때 500 MB·파일 하나 200 MB·1,000개·240자, 운영 설정 값), DEC-0265(새 버전마다 권리 확인과 기록)다. 업로드 API는 [시험 계약](../01-architecture/platform-api-trial.md)에, 검증 결과는 [2026-12 기록](../11-archive/2026-12.md)에 있다. 다음 단계(검수 끄기와 소유자 공개, 유료 판매·광고 없음 확인)는 DEC-0274 2단계이며 시작하지 않았다.

## 2026-11-06 환경 동기화와 창 정렬·복원

소유자가 환경 동기화·창 정렬·복원까지 우선 완성하는 범위를 선택했다. 배경·시스템 아이콘은 계정별 서버에 저장하고 창 배치는 명시적으로 저장·복원한다. 충돌·응답 소실·계정 변경·실행 권한을 구분하는 [ADR-0049](../02-decisions/0049-workspace-sync-and-window-layouts.md)와 [확인 절차](../01-architecture/workspace.md)를 따른다. 아래 기본앱 변경 당시의 ‘후속’ 중 이 범위가 이어진 작업이며 새 기본앱·파일 관리는 계속 후속이다.

## 2026-11-06 개인 웹 작업공간과 기본앱

소유자가 로그인 사용자의 가상 웹 OS 작업공간을 제품 목적으로 명확히 했다. 기본앱·개발자 앱을 구분하고 메모장을 기존 앱 ID로 기본 제공한다. 정책과 구현 경계는 [ADR-0048](../02-decisions/0048-default-apps-and-web-workspace.md), 확인 절차는 [기본앱과 카테고리 확인](../01-architecture/platform-trial.md#기본앱과-카테고리-확인)을 따른다. 환경 동기화·창 복원·추가 기본앱·파일 관리는 후속이며 이번 제공 구분 변경과 혼동하지 않는다. 검증 ref는 [개발 기록](../11-archive/2026-11.md)에 기록한다.

## 2026-11-03 데스크톱과 앱 창

소유자 정정에 따라 첫 화면을 바탕화면·아이콘·작업표시줄로 바꾸고 Store·내 앱·계정·개발자·운영 기능을 시스템 앱 창에 넣었다. 일반·검수 인앱도 독립 창으로 실행한다. 구현 ref는 `5c9c4740f201e2c9f4073bbbe521435711437e01`이며 [ADR-0044](../02-decisions/0044-desktop-system-and-app-windows.md)와 [시험 기록](../11-archive/2026-11.md)을 따른다. 창 전환·최소화는 iframe과 SDK 연결을 유지한다. 기존 15개 웹 확인과 추가 데스크톱 8개, 전체 자동 시험 331개를 확인했다. 실제 OAuth·Android·공개 운영 보류는 유지한다. 아래 과거 전체 화면 선택은 현재 실행 방식이 아니다.

## 2026-11-02 독립 플랫폼 재구축

소유자가 **웹을 먼저 완성하고 Android 구현·시험은 이후로 미루도록 변경했다.** 현재 완료 대상은 웹·BE·worker·SDK·CLI와 두 유형 인앱이다. Android 미검증은 웹 완료를 막지 않는다. 실제 웹 OAuth와 남은 웹 인수 조건은 [웹 완료 검증 목록](../01-architecture/web-completion-checklist.md)에 연결한다. Android 코드는 보존하며 전용 구현·시험을 지금 재개하지 않는다. 웹 완료나 공개 운영 준비 완료를 선언한 것은 아니다.

기준 ref `25e4e92ed65cfe535983ac92688aa1b516bbac62`에서 구현한 로컬 개발본은 commit `81c4979c71967aa387be18839d51219b9447b590`으로 main에 반영했다. 전체 자동 시험 314개와 웹 브라우저 흐름의 범위·한계는 [검증 기록](../11-archive/2026-11.md)에 있다. 기존 REFAC-02의 후속을 자동 승계한 작업이 아니다. [ADR-0042](../02-decisions/0042-platform-rebuild-local-trial.md)와 [로컬 시험 안내](../01-architecture/platform-trial.md)를 따른다. 아래 과거 진행률은 새 플랫폼의 완료율이 아니다.

후속 구현 `402d592522fde774682e8d9d0a4aab9edd784c22`는 이용 앱 관리·로컬 저장 세대·현재 개발자 자격 표시와 복구 도구를 추가했다. 전체 자동 시험 331개·추가 브라우저 14개 흐름·별도 DB 복구 3개 시험을 통과했다. 실제 OAuth 설정은 로컬에 없었으며 [설정 안내](../01-architecture/web-oauth-local.md)와 [인수 대응표](../01-architecture/web-acceptance-evidence.md)에 남은 범위를 기록한다. 코드의 원격 반영 여부는 Git ref를 함께 확인한다.

최신 후속 구현 `3856a360d089bb1f252887f9ce7242c1a82b0773`은 외부 삭제 결과와 탈퇴 후 조회, 첫 동의 요청 중 취소 경합, 검수 안내를 보완했다. 독립 웹 시험의 13개 흐름과 전체 자동 시험 331개가 통과했다. 소유자가 실제 OAuth를 일시 보류했으므로 해당 제공자 시험을 진행하지 않는다. 웹 완료·공개 운영 준비 완료로 판정하지 않으며 새 정책 결정 없이 현재 웹 명세를 구현·검증한 변경이다.

추가 코드 `74fb3f544eeafc5b7e559f043c50d545c1b74c9a`는 AppRunner의 초기 빈 문서 탐색을 제거했다. 웹 13개 재확인과 실행 화면 회귀 2개를 통과했다. 초기 실행 40회와 실제 후속 문서 이동 종료를 확인했고 보안 경계는 유지했다. 앞선 Linux CI 간헐 timeout의 동일 원인까지 재현한 것은 아니므로 [조사 경과](../11-archive/2026-11.md)에 한계를 기록한다.

> 최종 갱신: 2026-09-03

## 🚀 v2 진입 — REFAC-02 진행 중
- **Phase 1~3 (POC)**: ✅ 완료 (M4 마일스톤 달성, POC 공식 종료)
- **Post-POC**: APP-04 ✅ + TEST-01 ✅ + DSK-05 ✅ + REFAC-01 8/8 ✅
- **v2 설계**: SRV-00 모노레포 + ADR-0016~0023 채택 + v2 plan v0.3.0 ✅
- **REFAC-02**: **P1 ✅ + P2 ✅ + P3 ✅ 완료** (P3: AppRepository Port + LocalRepo IDB 어댑터 `@zm/adapters-local/app-repository`, content-agnostic, cascade remove, contract test 14, vitest 104, build ✅ — 소비처 wrapper 흡수/reshape는 P5로 이관) → **다음: P4** (Auth/Sync/Moderation Local 어댑터)
- **협업 인프라**: sonix_docs 멀티 세션 협업 이식 ✅ 완료 (2026-06-07, commit c368b5e)
- **ADR 정리 (2026-09-03)**: 인덱스 머리에 경고 블록을 넣어 **ADR 본문 다수가 2026-08 전략 재정립 이전 상태**임을 28건에 한 번에 표시. `ADR-0004`(정적 헤더 CSP)가 코드와 정반대인 채 `accepted`였던 것을 `ADR-0041`(요청별 nonce + 동적 렌더링, 소급 기록)로 대체. `ADR-0034`의 D1·D4가 코드에서 뒤집힌 것을 정정(코드 주석이 인용하던 "ADR-0034 갱신"이 실재하지 않았다). 대상을 잃은 `ADR-0008`·`0011`·`0022`를 `deprecated`로. `ADR-0013/0014/0015`가 독자를 **소멸한 번호**(0024+/0025+/0026+)로 보내던 문장 정정. **`0010`은 예약이 아니라 유실**임을 명시. frontmatter에 `implementation`·`measured_at` 필드 도입 — `accepted`가 구현을 뜻한다고 읽혀 온 것이 이유다.
- **데스크탑 아이콘 (2026-09-03)**: TS-007 수정 — 설치되지 않은 앱이 좌측 열 위 다섯 칸을 예약해 좌상단 드롭이 막히던 문제. 배치를 순수 함수 `placeIcons`(`icon-grid.ts`)로 분리하고 점유 계산을 화면 기준으로 통일. 함께 **스토어 아이콘 기본 자리를 우상단 → 좌상단(격자 첫 칸)으로 이동**(2026-05-24 C-01 결정을 소유자 요청으로 되돌림), built-in 좌측 열 기본 좌표는 y=130부터로 하향. `anchor` prop 제거. 단위 88 ✅ / e2e 66 ✅

> ⚠️ 아래 "## ✅ Phase 1" 이후는 POC 당시 historical 작업 로그. 현재 다음 작업은 본 섹션 하단 "REFAC-02 진입" 참조.

### 작업 1 — APP-02 사용자 ZIP 업로드 (✅ 완료)
- **산출물**: 신규 4파일 + 수정 7파일 (총 11개 산출)
- **핵심 기능**: JSZip 3.10.1 기반 ZIP 파싱 + 보안 검증 6단계 (magic byte → 파싱 → path traversal → 압축비 → 필수 파일 → 매니페스트)
- **저장소**: IndexedDB DB_VERSION 2 + STORE_USER_APPS (UserAppRecord)
- **카탈로그 통합**: buildCatalog(builtInApps, userApps) — source: 'built-in' | 'user'
- **iframe 로드**: AppFrame.tsx source 분기 (built-in srcdoc vs user HTML inline)
- **자동 채택**: 10개 정책 결정 (P1=JSZip / P2=A / P3=α / P4~P10 임계치/저장소/상태)
- **검증**: 4명 + self-verifier ✅ PASS
- **ADR-0008 신규** + **PROD-05 신규 정책**
- **보안 위협 등록**: N-05/06/07 (CVE-2022-48285, HTML 크기, ZIP bomb)

### 작업 2 — 안정화 (✅ 완료)
- **산출물**: 신규 2파일 (e2e-pentest.mjs + phase-3-stabilization-audit-2026-05-25.md)
- **코드 변경**: 0건 (architect 목표 달성)
- **번들 측정**: `npm run build` → static chunks ~1.4MB (raw), gzip 추정 ~400-500KB (LCP 임계치 내)
- **iframe 셀프 페네스트**: Playwright 자동화 (14 항목 ALL PASS)
  - PT-a XSS: document.cookie/origin 격리 ✅
  - PT-b parent 접근: window.parent.localStorage/top.document.cookie ✅
  - PT-c 외부 fetch: evil.example 차단 ✅
  - PT-d 중첩 iframe: sandbox 토큰 상속 (격리 유지) ✅
  - PT-e eval/Function: 정상 동작 (iframe 격리라 호스트 무관) ✅
  - PT-g postMessage 폭주: 100건 전송 → DoS 방어 부재 (v2 후보) ⚠️
  - PT-h `__zmosIpc`: IPC 미주입 확인 ✅
  - ZP-C7 ZIP bomb (1028x 압축비): 거부 ✅
  - ZP-C8 HTML 6MB: 거부 ✅
  - CSP/Permissions-Policy 헤더: 확인 ✅
- **신규 위협**: N-08 (postMessage DoS, POC 수용, v2 후보)
- **검증**: 자동화 ALL PASS, 코드 검증 0건 (문서만)

## 🎯 Post-POC 완료 작업

| 작업 | 설명 | ADR | 상태 |
|------|------|-----|------|
| APP-04 | 사용자 앱 삭제/업데이트 UX (ConfirmDialog + semver) | ADR-0011 | ✅ 완료 |
| TEST-01 | Vitest 4.1.7 + 61개 단위 테스트 | — | ✅ 완료 |
| DSK-05 | 데스크탑 커스터마이징 (배경/테마/설정 UI) | ADR-0012 | ✅ 완료 |

| REFAC-01 | 설계 리팩토링 8/8 (Error Boundary + 에러 플러밍 + NS Registry + Manifest v2 + Persistence Hook + Validation Chain + ContentLoader + Desktop 분리) | — | ✅ 완료 |

### 설계 리팩토링 진행 상황 (8항목, 8/8 ✅ 전체 완료)

| 순서 | 항목 | 내용 | 상태 |
|------|------|------|------|
| 1 | C-1 | React Error Boundary (error.tsx + global-error.tsx) | ✅ 완료 |
| 2 | H-5 | Silent Catch → PersistenceErrorContext 구조화 에러 | ✅ 완료 |
| 3 | C-3 | Namespace Registry 통합 (3파일→1파일 등록) | ✅ 완료 |
| 4 | H-1 | Manifest v2 Schema (capabilities 개방형 모델) | ✅ 완료 |
| 5 | H-4 | Provider Persistence Hook 분리 (DI 가능) | ✅ 완료 |
| 6 | H-2 | ZIP Loader Validation Chain (플러그형 검증) | ✅ 완료 |
| 7 | H-3 | AppFrame Strategy Pattern (ContentLoader) | ✅ 완료 |
| 8 | C-2 | Desktop.tsx God Component 분리 | ✅ 완료 |

### v2 설계 단계 ✅ 완료 (2026-05-27)
- ✅ SRV-00 모노레포 마이그레이션 (apps/web + packages/{core,storage,ipc} + pnpm + Turborepo)
- ✅ ADR-0016 모노레포 + **ADR-0017~0023 일괄 채택** (Ports & Adapters + Local 어댑터 6건)
- ✅ ADR-0013/0014/0015 superseded by ADR-0017
- ✅ **v2 plan v0.3.0** — 10 Epic + 58 작업 + 24주 추정 (REFAC-02 3주 + M5~M10 21주)
- 📄 baseline: `docs/01-architecture/06-current-snapshot-2026-05-26.md`

### REFAC-02 진입 (2026-05-27)
- ✅ **P1 완료 (commit e602623)**: 5 Port 인터페이스 SSOT (`packages/core/src/ports/` 7 파일) + `@zm/adapters-local` 신규 패키지 골조 + namespace-registry adapterPolicies 배열 reshape + system namespace 5번째 엔트리 + indexeddb.ts DB_VERSION 4→5 + resolve-adapter.ts 호환 alias. turbo type-check 5/5 + test 5/5 PASS.
- ✅ **P2 완료**: BlobStorage Port + 어댑터 이전 + AbortSignal + `BlobStorageError extends PortError` + `@zm/storage` deprecation shell
- ✅ **P3 완료**: AppRepository Port + LocalRepo (소비처 wrapper 흡수는 P5로 이관)
- ⏳ **P4 (다음)**: AuthProvider + SyncProvider + ModerationProvider 3 어댑터 + patterns.ts (5일)
- ⏳ **P5**: Adapter Resolver + PortsContext + 5 Provider reshape + `@zm/storage` 삭제 (5일)
  — 선행 조건이던 데이터 모델 블로커는 ADR-0040으로 해소됨

### M5 진입 (REFAC-02 완료 후)
- SRV-01~02 + USR-01~04 (인프라 + 로컬 인증 기본, 3주)

### 보류 (CloudAdapter 트랙, ADR-0024+)
- CloudAuth-Supabase / CloudRepo-Supabase / CloudSync-LWW / CloudBlob / CloudModeration
- Migration / Permission / Hosting / API-Auth / IPC-02

---

## ✅ Phase 1 — 코어 샌드박싱 + 윈도우 매니저 (완료, 2026-05-24)

### 목표
신뢰할 수 없는 사용자 제출 앱(게임)을 격리해서 안전하게 실행하는 인프라를 코드로 구현. 그 위에 윈도우 매니저로 데스크탑 UX를 얹는다.

### 작업 단위

| # | 작업 | 산출물 | 상태 |
|---|------|--------|------|
| 1 | iframe 샌드박싱 PoC | manifest.ts + sandbox.ts + sample-game + sandbox-test 페이지 | ✅ 완료 |
| 2 | Comlink IPC 어댑터 | src/lib/apps/ipc/ | ✅ 완료 |
| 2.5 | TS-002 fix (host.ts:279 권한 게이트 결함) | host.ts | ✅ 완료 |
| 3 | CSP / Permissions-Policy 헤더 (SBX-02) | next.config.ts | ✅ 완료 |
| 4 | 윈도우 매니저 (DSK-01) | src/components/desktop/{types, Window, useWindowManager, WindowManagerProvider, windowReducer} | ✅ 완료 |
| 5 | 데스크탑 영역 (DSK-02) | src/components/desktop/Desktop.tsx + DesktopIcon.tsx + desktopApps.ts + AppFrame.tsx | ✅ 완료 |
| 6 | 작업표시줄 (DSK-03) | src/components/desktop/Taskbar.tsx + TaskbarButton.tsx + Clock.tsx | ✅ 완료 |
| 7 | `app-sandbox-auditor` agent 1회 감사 | docs/05-security/phase-1-audit-2026-05-24.md | ✅ 완료 |

### 최근 변경 (2026-05-24)
- **[작업 4]**: Phase 2 작업 4 완료 — GAME-01 (Phaser 3 Snake) ✅ PASS
  - 산출물: 2 신규 (snake-game HTML + phaser.min.js) + 2 수정 (desktopApps.ts, package.json)
  - 자동 채택: P1=A (스네이크) / P2=Host self origin / P3=A (IPC 미사용) / P4=A (procedural) / P5=auto
  - 검증: build-checker ✅ / code-reviewer ✅ / sandbox-auditor ✅ / constraint-checker ✅ / self-verifier ✅ PASS
  - 사용자 검증 deferred: 게임 화면 표시 + 게임플레이 + iframe 격리 (2026-05-24)
  - **Phase 2 진행률: 2/4 (50%)**
  - 다음: 작업 2 (STG-01) 또는 작업 3 (APP-03)
- **20:30**: Phase 2 작업 1 완료 — STR-01/02 (스토어 UI + 설치 흐름) ✅ PASS
  - 산출물: 9 파일 (신규 5 + 수정 4)
  - DesktopAppEntry STR 메타데이터 확장 (description, longDescription, category, screenshots, author, version)
  - InstalledAppsProvider (메모리 Context, 작업 3 IndexedDB reshape)
  - `/store` 라우트 + AppCard + AppDetail + 데스크탑 동기화
  - C-01 fix: 스토어 시스템 아이콘 좌표 우상단 분리 (left → right)
  - 검증: build-checker ✅ / code-reviewer ✅ / sandbox-auditor ✅ / constraint-checker ✅ / self-verifier ✅ PASS
  - **Phase 2 진행률: 1/4 (25%)**
  - 다음: 작업 2 (STG-01) 또는 작업 4 (GAME-01) 진입 가능
- **23:00**: Phase 1 작업 7 완료 — app-sandbox-auditor 전체 감사 ✅ PASS
  - 감사 범위: 25 파일 (코드 14, ADR 6, 정책/규칙 5)
  - 매트릭스: 8 항목 (7 PASS + 1 PARTIAL)
  - 신규 위협: N-1/N-2/N-3/N-4 (Medium/Low/Low/Info)
  - 즉시 fix 2건: src/lib/apps/ipc/runtime-iife.ts:59 (DANGEROUS_KEYS 패턴) + src/lib/apps/ipc/host.ts:162 (SANDBOX_ORIGIN 일관성)
  - 산출물: docs/05-security/phase-1-audit-2026-05-24.md (신규 감사 리포트)
  - **Phase 1 7/7 (100%) 완료** — Phase 2 진입 가능
  - 다음: Phase 2 plan (앱 스토어 STR-01/02 + APP-02/03 + 첫 게임 GAME-01 시연)
- **22:30**: Phase 1 작업 5+6 통합 완료 (데스크탑 DSK-02 + 작업표시줄 DSK-03 + ADR-0006)
  - 산출물: 9 파일 (신규 6 컴포넌트 + DesktopIcon + AppFrame + desktopApps + page.tsx 전면 교체 + tsconfig 자동 정렬 + ADR-0006)
  - 검증: build-checker ✅ / code-reviewer ✅ (Critical 0, Warning 5 비-블로커) / app-sandbox-auditor ✅ (Critical 0, High 0, AppFrame lifecycle PASS, IPC expose 순수성 PASS) / constraint-checker ✅ / self-verifier ✅ PASS
  - 사용자 직접 검증 deferred (9항목): 메인 페이지 데스크탑 표시 + 아이콘 더블클릭 + 윈도우 드래그/리사이즈 + 작업표시줄 동작 + 시계 + IPC 본문 표시 + bounds="parent" 침범 여부 등
  - 다음 작업: 작업 7 (app-sandbox-auditor 전체 감사 또는 APP-03 IndexedDB)
- **22:00**: Phase 1 작업 4 완료 (윈도우 매니저 DSK-01 + ADR-0005)
  - 산출물: 10개 파일 (신규 5 + 수정 4 + ADR 1)
  - 검증: build/code-reviewer/sandbox-auditor/constraint ✅ PASS + self-verifier ✅ PASS 조건부
  - Warning 2건 메인 직접 수정 (W-01 useRef guard, W-02 'use client' 제거)
  - 사용자 검증 deferred: 6항목 (드래그/리사이즈/포커스 동작, iframe 격리, z-index, close 순서, minimize)
  - 다음 작업: 작업 5 (데스크탑 영역 DSK-02)
- **17:30**: Phase 0 완료 — 첫 커밋 `efed152 chore(setup)`, push 완료 (origin/main)
- **19:00**: Phase 1 작업 1 완료 — iframe 샌드박싱 PoC (커밋 `127edcb feat(sandbox)`)
- **21:00**: Phase 1 작업 3 완료 (CSP/Permissions-Policy 헤더, SBX-02): csp.ts + next.config.ts + ADR-0004. 4명 검증 + self-verifier ✅ PASS
- **21:15**: ADR-0002 확정 (윈도우 매니저 = react-rnd v10.5.3, MIT). 작업 4 진입 조건 충족
  - `npm install zod`
  - `src/lib/apps/manifest.ts` — Zod 매니페스트 스키마 (APP-01) ✅
  - `src/lib/apps/sandbox.ts` — iframe + sandbox="allow-scripts" + srcdoc 격리 (SBX-01) ✅
  - `public/sample-game/index.html` — Bouncing Ball + 격리 자가 진단
  - `src/app/sandbox-test/page.tsx` — `/sandbox-test` 데모 페이지
  - `npx tsc --noEmit` 통과
  - 사용자 직접 검증 권장: `npm run dev` → http://localhost:3000/sandbox-test → 메시지에서 `canTouchParentStorage/Document/Cookies` 모두 `false` 확인
- **20:00**: 에이전트 팀 10명 재구성 (사용자 요구: 설계 안정/확장성 + 추측 금지 + 재검증 의무)
  - 신규 5명: architect / research-analyst / lib-developer / constraint-checker / self-verifier
  - 보강 4명: fe-developer / code-reviewer / build-checker / doc-updater
  - 신규 문서: `.claude/agents/_workflow.md` (표준 작업 흐름)
  - 모델 전략: architect+self-verifier=opus, 구현/리뷰/감사=sonnet, 빌드/문서/제약=haiku
- **20:30**: Phase 1 작업 2 완료 — Comlink IPC 어댑터 (예정 커밋)
  - `src/lib/apps/ipc/{types,protocol,host,app,runtime-iife,index}.ts` (6 신규)
  - `src/lib/apps/sandbox.ts` (확장, IPC 옵션 추가, onMessage @deprecated)
  - `src/app/sandbox-test/page.tsx` (확장, 섹션 2 IPC 데모)
  - `public/sample-game-ipc/index.html` (신규, ping/getTime/echo)
  - `docs/02-decisions/adr-0003-ipc-surface.md` (신규)
  - `docs/02-decisions/index.md` (수정, ADR-0003 등재)
  - POC v1 = 자체 wire-compatible RPC (srcdoc inline 호환, esbuild 회피)
  - 권한 v1 = allowedMethods 화이트리스트 (manifest 매핑은 v2)
  - 검증: build-checker ✅ / code-reviewer 재리뷰 ✅ / app-sandbox-auditor 재감사 ✅ / constraint-checker ✅ / self-verifier ✅ (조건부, 사용자 검증 deferred)
  - 사용자 직접 검증 deferred: `npm run dev` → `/sandbox-test` 섹션 2 핸드셰이크 + ping/getTime/echo 6단계 확인
  - **다음 작업 시작 시 우선 처리**: `src/lib/apps/ipc/host.ts:279` `_appMethods.length > 0` 게이트 결함 (앱 announce 없을 시 우회 가능, 보안 임팩트 0이나 명세 불일치)

### 블로커
- 없음

### 다음 작업 (Phase 1 당시 기록 — historical)

> ⚠️ 아래는 Phase 1 시점의 다음 작업 기록이며 모두 완료됨. 현재 다음 작업은 상단 "REFAC-02 진입 → P2" 참조.

남은 모든 작업은 **재구성된 10명 에이전트 팀** 워크플로(`.claude/agents/_workflow.md`)로 진행:

1. **작업 2 — Comlink IPC 어댑터**: architect → research-analyst(Comlink 사실) → lib-developer → 검증 4명 병렬 → self-verifier → doc-updater
2. **작업 3 — CSP/Permissions-Policy 헤더 (SBX-02)**: architect → research-analyst(CSP/Permissions-Policy 스펙) → fe-developer(next.config.ts) → 검증 → self-verifier → doc-updater
3. **ADR-0002 — 윈도우 매니저 라이브러리 선택**: architect → research-analyst(react-rnd/dnd-kit/자작 비교) → 사용자 결정 → 작업 4 진입

### 다음 진입 지점 (Phase 2 당시 — historical)
- 앱 패키지 포맷 (APP-02): itch.io식 ZIP 처리
- 설치한 앱 목록 (APP-03): IndexedDB CRUD
- 스토어 UI (STR-01, STR-02)
