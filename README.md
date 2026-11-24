# AI Usage Monitor

Chrome 사이드 패널에 Claude / ChatGPT 사용량을 세로 막대그래프로 표시하는 비공식 확장.

<img src="docs/images/sidepanel.png" alt="AI Usage Monitor 사이드 패널 화면" width="320">

사이드 패널 화면(숫자는 예시 값). 막대마다 사용률, 카드 아래에 리셋까지 남은 시간, 맨 아래에 새로고침 버튼과 마지막 갱신 시각 표시.

## 동작 방식
- 브라우저에 이미 로그인된 세션 쿠키를 사용해 claude.ai / chatgpt.com 의 내부 사용량 API를 호출
- 5분마다 자동 갱신 + 수동 새로고침 버튼
- 데이터는 로컬(chrome.storage.local)에만 저장, 외부 전송 없음

## 표시 항목
- **Claude**: 5시간 / 7일 전체 / 7일 model-scoped
  - 세 번째 막대는 주간 model-scoped 한도(`limits[].weekly_scoped`). 라벨은 API가 주는 `scope.model.display_name`을 그대로 사용 → Anthropic이 명칭을 바꾸면(예: Sonnet↔Fable) 다음 자동 갱신 때 코드 수정 없이 따라감
- **ChatGPT**: 5시간(primary) / 7일(secondary)
- 색상: ~70% 초록, 70~90% 노랑, 90%+ 빨강

## 데스크톱 위젯 연동 (선택)
[AI-Usage-Widget](https://github.com/apc25/ai-usage-widget)를 설치하면 같은 데이터가 Windows 작업표시줄 위젯에도 표시됨.

![작업표시줄 왼쪽에 붙은 AI Usage Widget (숫자는 예시 값)](docs/images/widget-taskbar.png)
- 확장이 가져온 결과를 사이드 패널과 위젯에 동시에 넘김 → 사이트 호출은 지금과 같은 5분마다 1회
- 위젯 우클릭 "새로고침"이 이 확장의 갱신을 바로 실행 (30초에 1회 제한)
- Chrome native messaging(`nativeMessaging` 권한, host 이름 `com.apc25.ai_usage_widget`)으로 연결
- 위젯이 설치돼 있지 않으면 연결만 조용히 실패하고 확장은 그대로 동작

## 설치
1. Chrome 주소창에 `chrome://extensions` 입력
2. 우측 상단 **개발자 모드** 켜기
3. **압축해제된 확장 프로그램을 로드합니다** 클릭
4. 이 폴더(`AI-Usage-Monitor`) 선택
5. 확장 목록에서 AI Usage Monitor 옆 핀 아이콘으로 툴바에 고정
6. 툴바 아이콘 클릭 → 사이드 패널이 우측에 열림

## 새 컴퓨터에 설치
1. Git 설치 (https://git-scm.com)
2. 원하는 위치에서 clone:
   ```
   git clone https://github.com/apc25/ai-usage-monitor.git
   ```
3. 위 "설치" 절차 1~6 그대로 진행 (clone 받은 폴더 선택)
4. claude.ai / chatgpt.com 에 로그인 (세션 쿠키는 컴퓨터마다 별도)

## 코드 수정 후 동기화
이 컴퓨터에서 수정 → 다른 컴퓨터에 반영:
```
# 이 컴퓨터에서
git add .
git commit -m "변경 내용 요약"
git push

# 다른 컴퓨터에서
git pull
```
push/pull 후에는 `chrome://extensions` 에서 확장 카드의 🔄 새로고침 버튼 누르기.

> `background.js`(서비스 워커)나 `manifest.json`(권한)을 수정한 경우 🔄 만으로는 옛 코드가 캐시돼 반영이 안 될 수 있음.
> 이땐 확장을 **제거 후 "압축해제된 확장 프로그램 로드"로 재설치**하면 확실히 새 코드로 올라옴
> (오래된 `chrome.storage.local` 캐시도 함께 초기화됨). 순서는 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)의 "🔄 로 반영이 안 될 때".

## 사전 조건
- claude.ai 와 chatgpt.com 에 **로그인된 상태**여야 함 (한 번이라도 브라우저에서 로그인 → 세션 쿠키 살아있어야 함)
- 로그인 끊기면 사이드 패널에 "로그인이 필요합니다" 안내가 뜸

## 주의사항
- 두 endpoint 모두 **비공식 내부 API**입니다. 사이트 개편 시 깨질 수 있음
- 정액제(Claude Pro/Max, ChatGPT Plus/Pro) 기준으로 만들어졌고, 응답 스키마는 2026-07 기준 (Claude usage API의 `seven_day_sonnet` 필드가 폐기되고 `limits[].weekly_scoped`로 이동)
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
├── docs/
│   ├── TROUBLESHOOTING.md  # 사이트 개편 시 endpoint 복구 가이드
│   └── images/             # README 화면 이미지 (예시 값)
├── .gitignore
├── LICENSE
└── README.md
```

## License
MIT License — [LICENSE](LICENSE)

Copyright (c) 2026 apc25

저장소 전체(코드, 문서, 아이콘)에 적용된다. 제3자 자료는 포함돼 있지 않다.
