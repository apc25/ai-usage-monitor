# AI Usage Monitor

Chrome 사이드 패널에 Claude / ChatGPT 사용량을 세로 막대그래프로 표시하는 비공식 확장.

## 동작 방식
- 브라우저에 이미 로그인된 세션 쿠키를 사용해 claude.ai / chatgpt.com 의 내부 사용량 API를 호출
- 5분마다 자동 갱신 + 수동 새로고침 버튼
- 데이터는 로컬(chrome.storage.local)에만 저장, 외부 전송 없음

## 표시 항목
- **Claude**: 5시간 / 7일 전체 / 7일 Sonnet
- **ChatGPT**: 5시간(primary) / 7일(secondary)
- 색상: ~70% 초록, 70~90% 노랑, 90%+ 빨강

## 설치
1. Chrome 주소창에 `chrome://extensions` 입력
2. 우측 상단 **개발자 모드** 켜기
3. **압축해제된 확장 프로그램을 로드합니다** 클릭
4. 이 폴더(`AI-Usage-Monitor`) 선택
5. 확장 목록에서 AI Usage Monitor 옆 핀 아이콘으로 툴바에 고정
6. 툴바 아이콘 클릭 → 사이드 패널이 우측에 열림

## 사전 조건
- claude.ai 와 chatgpt.com 에 **로그인된 상태**여야 함 (한 번이라도 브라우저에서 로그인 → 세션 쿠키 살아있어야 함)
- 로그인 끊기면 사이드 패널에 "로그인이 필요합니다" 안내가 뜸

## 주의사항
- 두 endpoint 모두 **비공식 내부 API**입니다. 사이트 개편 시 깨질 수 있음
- 정액제(Claude Pro/Max, ChatGPT Plus/Pro) 기준으로 만들어졌고, 응답 스키마는 2026-05 기준
- claude.ai/chatgpt.com 약관상 자동화 호출이 명시적으로 금지된 것은 아니지만, 과도한 폴링은 피하세요 (기본 5분 간격 유지 권장)

## 폴링 주기 변경
`background.js` 상단의 `POLL_MINUTES` 값을 수정 후 `chrome://extensions` 에서 새로고침.

## 파일 구조
```
AI-Usage-Monitor/
├── manifest.json
├── background.js       # 폴링 + API 호출
├── sidepanel.html
├── sidepanel.css
├── sidepanel.js        # UI 렌더링
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```
