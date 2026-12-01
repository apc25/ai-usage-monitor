# AI Usage Monitor — Troubleshooting & Reference

Chrome 확장 "AI Usage Monitor" 의 동작 원리와 사이트 개편 시 복구 가이드.
2026-05-20 작성, 2026-12-01 Gemini 추가. Claude(Pro/Max) + ChatGPT(Plus/Pro) + Gemini(Google AI Pro/Ultra) 정액제 기준.

## 프로젝트 위치
`<확장 폴더>` — `git clone`으로 받은 `AI-Usage-Monitor` 폴더. `chrome://extensions`에서 압축해제 확장으로 로드한 폴더와 같다.

파일 구조:
- `manifest.json` — MV3 + Side Panel + permissions
- `background.js` — 5분 폴링 + 두 endpoint 호출
- `sidepanel.html / .css / .js` — 세로 막대그래프 UI
- `icons/` — 막대 모티프 아이콘 16/48/128
- `README.md` — 설치 안내

## 동작 방식과 설정
- 브라우저에 이미 로그인된 세션 쿠키를 사용해 claude.ai / chatgpt.com / gemini.google.com 의 내부 사용량 API를 호출
- 5분마다 자동 갱신 + 수동 새로고침 버튼
- 데이터는 로컬(chrome.storage.local)에만 저장, 외부 전송 없음
- 사전 조건: claude.ai, chatgpt.com, gemini.google.com 에 로그인된 상태(세션 쿠키가 살아 있어야 함). 로그인이 끊기면 사이드 패널에 "로그인이 필요합니다" 안내가 뜸
- 폴링 주기 변경: `background.js` 상단의 `POLL_MINUTES` 값을 수정 후 `chrome://extensions` 에서 새로고침. 약관상 자동화 호출이 명시적으로 금지된 것은 아니지만 과도한 폴링은 피할 것(기본 5분 간격 유지 권장)

표시 항목:
- **Claude**: 5시간 / 7일 전체 / 7일 model-scoped
  - 세 번째 막대는 주간 model-scoped 한도(`limits[].weekly_scoped`). 라벨은 API가 주는 `scope.model.display_name`을 그대로 사용 → Anthropic이 명칭을 바꾸면(예: Sonnet↔Fable) 다음 자동 갱신 때 코드 수정 없이 따라감
- **ChatGPT**: 5시간(primary) / 7일(secondary)
- **Gemini**: 5시간(`GXU_FIVE_HOURLY`) / 7일(`GXU_WEEKLY`)
- 색상: ~70% 초록, 70~90% 노랑, 90%+ 빨강
- 정액제(Claude Pro/Max, ChatGPT Plus/Pro, Gemini 유료 구독) 기준. 응답 스키마는 Claude 2026-07, Gemini 2026-12 기준 (Claude usage API의 `seven_day_sonnet` 필드가 폐기되고 `limits[].weekly_scoped`로 이동)

데스크톱 위젯([AI-Usage-Widget](https://github.com/apc25/ai-usage-widget)) 연동:
- 확장이 가져온 결과를 사이드 패널과 위젯에 동시에 넘김 → 사이트 호출은 지금과 같은 5분마다 1회
- 위젯 우클릭 "새로고침"이 이 확장의 갱신을 바로 실행 (30초에 1회 제한)
- Chrome native messaging(`nativeMessaging` 권한, host 이름 `com.apc25.ai_usage_widget`)으로 연결
- 위젯이 설치돼 있지 않으면 연결만 조용히 실패하고 확장은 그대로 동작

## 사용 중인 endpoint

### Claude
```
GET https://claude.ai/api/organizations
  → 응답 배열의 첫 항목에서 uuid 추출
GET https://claude.ai/api/organizations/{uuid}/usage
  → 쿠키 인증만으로 OK
```

응답 핵심 필드 (2026-05 기준):
```json
{
  "five_hour":         { "utilization": 9.0,  "resets_at": "..." },
  "seven_day":         { "utilization": 1.0,  "resets_at": "..." },
  "seven_day_sonnet":  { "utilization": 0.0,  "resets_at": null },
  "seven_day_opus":    null
}
```

표시: `five_hour.utilization`, `seven_day.utilization`, `seven_day_sonnet.utilization`

### ChatGPT (⚠️ 함정 있음)
```
GET https://chatgpt.com/api/auth/session
  → 응답의 accessToken 추출
GET https://chatgpt.com/backend-api/wham/usage
  → Authorization: Bearer <accessToken> 헤더 필수
  → 쿠키만으로는 401
```

응답 핵심 필드 (2026-05 기준):
```json
{
  "plan_type": "plus",
  "rate_limit": {
    "primary_window":   { "used_percent": 100, "reset_after_seconds": 2050 },
    "secondary_window": { "used_percent": 16,  "reset_after_seconds": 588850 }
  }
}
```

표시: `rate_limit.primary_window.used_percent` (5h),
      `rate_limit.secondary_window.used_percent` (7d)

### Gemini (⚠️ persisted query signature 변경 가능)
```
GET https://gemini.google.com[/u/<번호>]/_/BardChatUi/graphql/schemas/GEMINI_WEB_GRAPHQL/executeQuery
  ?query_signature=2/dWbCvkVB0X16r9NPnxifeOAAqdCqMf0xeWvau9yPy7g=
  &variables={"g1Request":{"entrypoints":["GEMINI_USAGE_SETTINGS_UPGRADE_BANNER"]},"workspaceRequest":{"recommendationsForSurfaceRequests":[]}}
  → 쿠키 인증만으로 OK (XSRF 토큰 불필요)
  → Google 계정이 여러 개면 `/u/<번호>`를 붙여 계정을 고름. 번호는 `config.local.js`의 `GEMINI_AUTH_USER`
    (없으면 0 = 기본 계정, `/u/` 없이 요청). 설정 방법은 README의 "Google 계정이 여러 개일 때"
```

응답 핵심 필드 (2026-12 기준, 본문 앞의 `)]}'` prefix 제거 후 JSON 배열 파싱):
```json
[
  {
    "data": {
      "viewer": {
        "rpcs": {
          "getUsageInfo": {
            "pools": [
              {
                "poolType": "GXU_FIVE_HOURLY",
                "percentageUsed": 0.24,
                "gxu": { "windowRefreshesAt": "2026-12-01T05:43:53.558200Z" }
              },
              {
                "poolType": "GXU_WEEKLY",
                "percentageUsed": 0.0178,
                "gxu": { "windowRefreshesAt": "2026-12-07T04:43:53.558273Z" }
              }
            ]
          }
        }
      }
    }
  }
]
```

표시: `GXU_FIVE_HOURLY.percentageUsed * 100` (5h),
      `GXU_WEEKLY.percentageUsed * 100` (7d)

## 디버깅 절차

### 1단계 — 어느 쪽이 깨졌나
사이드 패널에서:
- Claude 카드만 빔 → Claude endpoint 문제
- ChatGPT 카드만 빔 → ChatGPT endpoint 문제
- Gemini 카드만 빔 → Gemini endpoint 또는 `query_signature` 변경 문제
- 셋 다 빔 → 보통 Chrome 업데이트 / 네트워크 이슈

### 2단계 — Service Worker Console
1. `chrome://extensions` → AI Usage Monitor → "서비스 워커" 링크 클릭
2. Console 탭의 에러 메시지 확인

증상별 원인:
| 메시지 | 원인 |
|---|---|
| `HTTP 401` 또는 `HTTP 403` | 인증 방식 변경 (Bearer 토큰 추가 필요할 수도) |
| `HTTP 404` | URL 자체가 바뀜 |
| `Failed to fetch` | CORS / 네트워크 / host_permissions 누락 |
| `organization을 찾을 수 없습니다` | Claude /api/organizations 응답 구조 변경 |

### 3단계 — Console 에서 직접 fetch 테스트
첫 사용 시 "allow pasting" 을 키보드로 직접 타이핑 후 Enter (한 번만).

**Claude 테스트** (claude.ai 탭의 Console 또는 background.js Console):
```js
fetch('https://claude.ai/api/organizations',{credentials:'include'}).then(r=>console.log('orgs:',r.status))
fetch('https://claude.ai/api/organizations',{credentials:'include'}).then(r=>r.json()).then(d=>console.log(d))
```

**ChatGPT 테스트**:
```js
// 1) 토큰 발급 확인
fetch('https://chatgpt.com/api/auth/session',{credentials:'include'}).then(r=>r.json()).then(d=>console.log('hasToken:',!!d.accessToken))

// 2) 토큰 붙여서 usage 호출
fetch('https://chatgpt.com/api/auth/session',{credentials:'include'}).then(r=>r.json()).then(s=>fetch('https://chatgpt.com/backend-api/wham/usage',{credentials:'include',headers:{'Authorization':'Bearer '+s.accessToken}})).then(r=>console.log('STATUS:',r.status))
```

**Gemini 테스트** (`/u/0/`의 0을 본인 계정 번호로 바꿔서 실행):
```js
fetch('https://gemini.google.com/u/0/_/BardChatUi/graphql/schemas/GEMINI_WEB_GRAPHQL/executeQuery?query_signature=' + encodeURIComponent('2/dWbCvkVB0X16r9NPnxifeOAAqdCqMf0xeWvau9yPy7g=') + '&variables=' + encodeURIComponent(JSON.stringify({g1Request:{entrypoints:['GEMINI_USAGE_SETTINGS_UPGRADE_BANNER']},workspaceRequest:{recommendationsForSurfaceRequests:[]}})), {credentials:'include'}).then(r=>r.text()).then(t=>console.log(t.slice(0,500)))
```

→ 200 이 나오면 endpoint 자체는 살아있음. 깨진 건 응답 스키마.

### 4단계 — 새 endpoint 찾기
사이트 사용량 페이지에서:
1. F12 → Network → Fetch/XHR 필터
2. F5 새로고침
3. `usage`, `analytics`, `quota`, `limit`, `rate` 들어간 요청 클릭
4. Headers → Request URL, Response → 본문 확인

`google-analytics.com`, `*.gstatic.com`, `play.google.com` 같은 건 텔레메트리/공통 인프라이므로 무시.

## 확장 자체 재로드
코드 수정 후에는 반드시:
1. `chrome://extensions` 이동
2. AI Usage Monitor 카드의 🔄 새로고침 아이콘 클릭
3. 사이드 패널 다시 열기

### 🔄 로 반영이 안 될 때 — 삭제 후 다시 로드
`background.js`(서비스 워커)나 `manifest.json`(권한)을 바꾼 뒤에는 🔄 만으로 옛 코드가 계속 돌 수 있음.
실제로 두 번 겪음: `background.js` 수정 때, `nativeMessaging` 권한 추가 때(데스크톱 위젯에 "Chrome 연결 안 됨"이 계속 뜸).
삭제 후 다시 로드하면 해결됨.

1. `chrome://extensions` → AI Usage Monitor 카드의 **삭제** → 확인 창에서 다시 **삭제**
2. 오른쪽 위 **개발자 모드**가 켜져 있는지 확인
3. 왼쪽 위 **압축해제된 확장 프로그램을 로드합니다** → 이 저장소 폴더(`AI-Usage-Monitor`) 자체를 선택
4. 툴바 고정이 풀리므로 퍼즐 아이콘 → AI Usage Monitor 핀 다시 클릭

알아둘 점:
- 같은 폴더를 다시 로드하면 확장 ID가 그대로라서 데스크톱 위젯을 다시 설치할 필요 없음. 압축해제 확장의 ID는 폴더 경로에서 정해지기 때문
- 다른 폴더에서 로드했거나 ID가 바뀌었으면 AI-Usage-Widget의 `install.ps1`을 다시 실행
- claude.ai·chatgpt.com·gemini.google.com 로그인은 브라우저에 있어서 유지됨. 확장에 저장된 마지막 사용량(`chrome.storage.local`)만 지워지고 바로 다시 가져옴
- 반영 여부 확인: 서비스 워커 Console에서 새 코드의 동작을 보거나, 위젯 연동이면 위젯이 흐린 상태에서 선명해지는지 봄

## Claude에게 도움 요청 시 첨부할 정보
새 세션에서 이 확장 관련 도움이 필요하면 아래를 보낼 것:
1. 이 문서 파일 전체
2. Service Worker Console 에러 스크린샷
3. 위 3단계 fetch 테스트 결과 (status 숫자)
4. 새 endpoint 찾았다면 그 Response 본문 (개인정보 마스킹)

## 제외 결정 사항
- **데스크톱 앱·웹 별도 추적**: 정액제는 서버가 통합 카운팅하므로 위 endpoint들이 이미 전체 사용량을 반환 → 별도 처리 불필요

## 알려진 한계
- 정액제 한도 외의 토큰 수/비용 추적은 불가능 (정액제 API에서 노출 안 함)
- 비공식 내부 API라 사이트 개편 시 깨질 수 있음 (보통 6개월~1년 빈도)
- 세 사이트 로그인 세션이 살아있어야 동작
