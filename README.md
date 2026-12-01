# AI Usage Monitor

Claude, ChatGPT, Gemini 사용량(5시간·7일 한도)을 손쉽게 확인하려고 만든 Chrome 확장. 브라우저 오른쪽 사이드 패널에 막대그래프로 보여 준다.

<img src="docs/images/sidepanel.png" alt="AI Usage Monitor 사이드 패널 화면" width="320">

Windows 작업표시줄에도 띄우려면 [AI-Usage-Widget](https://github.com/apc25/ai-usage-widget)을 함께 설치한다.

![작업표시줄 왼쪽에 붙은 AI Usage Widget](docs/images/widget-taskbar.png)

화면의 숫자는 예시 값이다.

## 설치
1. 이 저장소를 내려받는다. `git clone https://github.com/apc25/ai-usage-monitor.git`을 하거나, GitHub의 **Code → Download ZIP**으로 받아 압축을 푼다.
2. Chrome 주소창에 `chrome://extensions`를 입력한다.
3. 오른쪽 위 **개발자 모드**를 켠다.
4. 왼쪽 위 **압축해제된 확장 프로그램을 로드합니다**를 누르고, 내려받은 폴더를 선택한다.
5. 툴바의 퍼즐 아이콘을 누르고 AI Usage Monitor 옆 핀을 눌러 고정한다.
6. claude.ai, chatgpt.com, gemini.google.com에 로그인한 상태에서 툴바의 AI Usage Monitor 아이콘을 누르면 오른쪽에 사이드 패널이 열린다.

### Google 계정이 여러 개일 때 (Gemini)
Chrome에 Google 계정이 여러 개 로그인돼 있으면 Gemini 사용량은 기본 계정 것으로 나온다. Gemini를 다른 계정으로 쓰면 계정 번호를 지정한다.
1. Gemini를 그 계정으로 연다. 주소창의 `gemini.google.com/u/1/app`처럼 `/u/` 뒤의 숫자가 계정 번호다.
2. `config.local.example.js`를 복사해 이름을 `config.local.js`로 바꾸고, `GEMINI_AUTH_USER` 값을 그 번호로 바꾼다. 이 파일은 git에 올라가지 않는다.
3. `chrome://extensions`에서 AI Usage Monitor의 🔄를 누른다.

코드를 바꾼 뒤 반영이 안 되거나 사용량이 나오지 않으면 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)를 본다.

## License
MIT License — [LICENSE](LICENSE)

Copyright (c) 2026 apc25

저장소 전체(코드, 문서, 아이콘)에 적용된다. 제3자 자료는 포함돼 있지 않다.
