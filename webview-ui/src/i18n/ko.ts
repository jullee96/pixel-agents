/**
 * Korean strings for the 한국어 mode (koreanMode.ts). Keys are the English text
 * exactly as it reaches the DOM (trimmed). A string missing here simply stays
 * English. DOM-free, Node-tested.
 */

export const KO: Record<string, string> = {
  // Usage bars (Claude plan limits left)
  'Weekly limit': '주간 한도',
  'Session (5 hours)': '세션 (5시간)',
  'Weekly (7 days)': '주간 (7일)',
  '5-hour limit': '5시간 한도',
  'Spend limit': '사용 금액 한도',
  'resets in <1m': '곧 초기화',
  'no data yet': '아직 데이터 없음',
  'reset since the last report': '마지막 보고 뒤 초기화됨',
  'Updated just now': '방금 갱신',

  // Cats and the Google-style office (fork feature)
  'Cheese Tabby Cat': '치즈태비',
  'Mackerel Tabby Cat': '고등어',
  'Calico Cat': '삼색이',
  'Tortoiseshell Cat': '카오스',
  'Tuxedo Cat': '턱시도',
  'Ragdoll Cat': '랙돌',
  'British Shorthair Cat': '브리티시 숏헤어',
  'Black Cat': '올블랙',
  'White Cat': '흰둥이',
  'White Desk': '화이트 책상',
  'All-in-one (Blue)': '올인원 PC (블루)',
  'All-in-one (Green)': '올인원 PC (그린)',
  'All-in-one (Yellow)': '올인원 PC (옐로)',
  'All-in-one (Red)': '올인원 PC (레드)',
  Laptop: '노트북',
  'Compact Desktop': '컴팩트 데스크톱',
  'Mesh Chair': '메시 의자',
  'Green Sofa': '그린 소파',
  'Beanbag (Red)': '빈백 (레드)',
  'Beanbag (Yellow)': '빈백 (옐로)',
  'Beanbag (Blue)': '빈백 (블루)',
  Monstera: '몬스테라',
  'Floor Lamp': '플로어 램프',
  'Round Table': '원형 테이블',
  'Kitchen Counter': '탕비실 카운터',
  'Note Board': '메모 보드',
  Window: '창문',
  'Wall Clock': '벽시계',
  'Color Stripe 1': '컬러 띠 1',
  'Color Stripe 2': '컬러 띠 2',

  // YouTube Music (fork feature)
  'Use YouTube Music': 'YouTube Music 사용',
  'Sign in with Google': '구글 로그인',
  'Sign in to YouTube Music': 'YouTube Music 로그인',
  "Sign-in isn't set up on this computer": '이 컴퓨터에는 로그인 설정이 없습니다',
  'Change music': '음악 바꾸기',
  'Sign out': '로그아웃',
  'My playlists…': '내 재생목록…',
  'Liked videos': '좋아요 표시한 동영상',
  'Paste a playlist or video link': '재생목록이나 동영상 링크 붙여넣기',
  'Not a YouTube link': 'YouTube 링크가 아닙니다',
  'Empty playlist': '빈 재생목록',
  "Skipped a video that can't play here": '외부 재생이 막힌 영상이라 건너뛰었습니다',

  // Roles and team panel (fork feature)
  Role: '역할',
  'e.g. reviewer, researcher': '예: 리뷰어, 조사 담당',
  'Tell the agent too': '에이전트에게도 알리기',
  'Save role': '역할 저장',
  Default: '기본',
  'Organization setup': '조직 설정',
  'Company name': '회사 이름',
  'Your role': '내 직급',
  'Division head': '부문장',
  'Team lead': '팀장',
  'Part lead': '파트장',
  'Team member': '팀원',
  'Your team': '내 팀',
  'Teams under you, one per line': '하위 팀 (한 줄에 하나씩)',
  'parts, one per line': '파트 (한 줄에 하나씩)',
  Later: '나중에',
  Nickname: '닉네임',
  // The agent menu (a right-click on a character)
  'Open chat': '대화 열기',
  'Change nickname': '닉네임 바꾸기',
  'Change role': '역할 바꾸기',
  'Stop work (rest)': '작업 멈추기 (휴식)',
  'Stop answering (Esc in its terminal)': '답변 멈추기 (터미널에 Esc)',
  'Take this teammate off the screen? It goes on running: to stop it, ask its lead.':
    '이 팀원을 화면에서 지울까요? 실제로는 계속 일합니다. 멈추려면 팀장에게 시키세요.',
  "End this agent's session and take it out of the office? Its conversation stays in Recent conversations, to resume.":
    "이 에이전트의 세션을 끝내고 사무실에서 뺄까요? 대화는 사이드바 '최근 대화'에서 다시 열 수 있습니다.",
  'Switch to Codex': 'Codex로 바꾸기',
  // Claude accounts (the usage card's chips, the agent menu)
  'Claude account': 'Claude 계정',
  Model: '모델',
  'Change model': '모델 변경',
  "A teammate's model is its lead's to pick: the lead is asked to start it again on this one.":
    '팀원 모델은 팀장이 띄울 때 정합니다. 이 모델로 다시 띄워 달라고 팀장에게 요청합니다.',
  'Typed into its terminal as /model: from its next reply on.':
    '터미널에 /model 로 입력합니다. 다음 응답부터 바뀝니다.',
  'Close this terminal and resume the same conversation on another Claude account.':
    '터미널을 닫고 같은 대화를 다른 Claude 계정으로 이어 갑니다.',
  now: '지금',
  'Log in needed': '로그인 필요',
  'Limit reached': '한도 참',
  'Available again': '다시 사용 가능',
  'Account name': '계정 이름',
  'Right-click: rename': '우클릭: 이름 바꾸기',
  'Click: run every agent on this account (one that began on another goes on in a new session, with a handoff) · Right-click: rename':
    '클릭: 모든 에이전트를 이 계정으로 (다른 계정에서 시작한 세션은 인계 문서와 함께 새 세션으로 이어 가요) · 우클릭: 이름 바꾸기',
  '+ Account': '+ 계정',
  'Add a Claude account: log it in from the page shown here':
    'Claude 계정 추가: 여기 뜨는 로그인 페이지에서 로그인합니다',
  '1. Open the login page': '1. 로그인 페이지 열기',
  '2. Paste the code here': '2. 페이지에 나온 코드 붙여넣기',
  'Checking…': '확인 중…',
  "Login didn't finish: click its chip to try again":
    '로그인이 끝나지 않았습니다. 칩을 눌러 다시 하세요',
  'Switch to Claude Code': 'Claude Code로 바꾸기',
  'Close this terminal and run the agent on Codex: it gets the recent conversation to carry on, or the Codex session it had before.':
    '지금 터미널을 닫고 Codex로 다시 띄웁니다. 최근 대화를 정리해 넘기고, 전에 Codex로 일한 세션이 있으면 그 세션을 이어서 엽니다.',
  'Close this terminal and run the agent on Claude Code: it gets the recent conversation to carry on, or the Claude Code session it had before.':
    '지금 터미널을 닫고 Claude Code로 다시 띄웁니다. 최근 대화를 정리해 넘기고, 전에 Claude Code로 일한 세션이 있으면 그 세션을 이어서 엽니다.',
  'Change look': '모양 바꾸기',
  'Team status': '팀 현황',
  'Solo agents': '개별 에이전트',
  Working: '작업 중',

  // Chat window (fork feature)
  'Loading…': '불러오는 중…',
  'Read only: this agent has no terminal in the office':
    '보기 전용: 사무실에 이 에이전트의 터미널이 없습니다',
  'Answer the permission prompt in the terminal first': '터미널의 권한 요청에 먼저 답해 주세요',
  'Sent through the team lead': '팀장을 거쳐 전달됩니다',
  'Enter to send, Shift+Enter for a new line': 'Enter로 보내기, Shift+Enter로 줄바꿈',
  'No messages yet': '아직 대화가 없습니다',
  Message: '메시지',
  Send: '보내기',

  'Done · check the result': '완료 · 결과를 확인하세요',
  // Chat window and notices (fork)
  Quote: '인용',
  'Other: type your own answer': '기타: 직접 입력',
  'Answer here or in the terminal': '여기서 고르거나 터미널에서 답해도 돼요',
  Next: '다음',
  '(this message only)': '(이 메시지만)',
  answered: '답함',
  'unanswered ones are skipped': '안 고른 질문은 건너뜀',
  'This agent has no terminal here: answer it in its own window':
    '이 에이전트는 여기 터미널이 없어요. 원래 창에서 답해 주세요',
  Answer: '답하기',
  Attach: '첨부',
  Thought: '생각',
  'Handed to the team lead: it passes it on when its current turn ends':
    '팀장에게 전달을 맡겼어요. 팀장이 지금 하던 일을 마치면 전달돼요',
  'Open the terminal': '터미널 열기',
  "Today's summary": '오늘 요약',
  Today: '오늘',
  'tokens today': '오늘 토큰',
  'cache reads': '캐시 읽기',
  'tool calls': '도구 사용',
  'members at work': '일한 파트원',
  'Share of the work (tokens)': '파트원 작업량 비중 (토큰)',
  tools: '도구',
  'Nothing recorded today': '오늘 기록 없음',
  'Asked to': '받은 일',
  'Files changed': '고친 파일',
  Ran: '한 작업',
  'Last report': '마지막 보고',
  'Hide the panel': '패널 접기',
  Terminal: '터미널',
  'Summary of the earlier conversation': '이전 대화 요약',
  'Attach files (or paste / drop them into the box)':
    '파일 첨부 (입력칸에 붙여넣거나 끌어다 놓아도 돼요)',
  'Uploading…': '올리는 중…',
  "Couldn't upload that file": '파일을 올리지 못했어요',
  'Enter to send, Shift+Enter for a new line · paste or drop files to attach':
    'Enter로 보내기, Shift+Enter로 줄바꿈 · 파일은 붙여넣거나 끌어다 놓으면 첨부돼요',
  'Needs your OK in the terminal': '터미널에서 승인이 필요해요',
  'Needs your OK': '확인 요청',
  'just now': '방금',
  Dismiss: '닫기',
  LEAD: '팀장',

  // Notices, connection, intro extras
  'Your agents now respond in real-time.': '이제 에이전트가 실시간으로 반응합니다.',
  'Connecting…': '연결 중…',
  'Connecting...': '연결 중…',
  'Reconnecting…': '다시 연결 중…',
  Disconnected: '연결 끊김',
  'Welcome to Pixel Agents!': 'Pixel Agents에 오신 걸 환영합니다!',
  'Powered by Claude Code': 'Claude Code 기반',
  'Track your usage': '사용량 보기',
  'Show Usage': '사용량 표시',
  'Installing...': '설치 중…',
  'Install Hooks': '훅 설치',
  'Something went wrong writing to your Claude Code settings, so the office will watch your sessions the slower way instead. No worries, everything still works and you can retry activating them any time from Settings.':
    'Claude Code 설정 파일에 쓰는 중 문제가 생겨, 사무실이 조금 느린 방식으로 세션을 지켜봅니다. 기능은 모두 그대로 동작하고, 설정에서 언제든 다시 켤 수 있습니다.',
  'We owe you an apology!': '죄송합니다!',
  "We've just migrated to fully open-source assets, all built from scratch with love. Unfortunately, this means your previous layout had to be reset.":
    '에셋을 전부 직접 만든 오픈소스 에셋으로 바꾸면서, 아쉽게도 이전 사무실 배치를 초기화해야 했습니다.',
  "We're really sorry about that.": '정말 죄송합니다.',
  'The good news? This was a one-time thing, and it paves the way for some genuinely exciting updates ahead.':
    '좋은 소식은 이번 한 번뿐이라는 것, 그리고 앞으로 나올 업데이트의 바탕이 된다는 것입니다.',
  'Stay tuned, and thanks for using Pixel Agents!':
    '기대해 주세요. Pixel Agents를 써 주셔서 고맙습니다!',
  Contributors: '기여자',
  'View on GitHub': 'GitHub에서 보기',
  'Join our Discord!': 'Discord 참여하기!',

  // Toolbar, terminal, panels
  'Terminal unavailable on this server.': '이 서버에서는 터미널을 쓸 수 없습니다.',
  'Terminal unavailable': '터미널 사용 불가',
  'Hide roster': '캐릭터 목록 숨기기',
  'Launch an agent as one of your characters, or edit them':
    '캐릭터를 골라 에이전트를 실행하거나 캐릭터를 편집합니다',
  'Add a new character': '새 캐릭터 추가',
  'Hide conversations': '대화 목록 숨기기',
  'Show conversations': '대화 목록 보기',
  'Show terminal': '터미널 보기',
  'Show office': '사무실 보기',
  'Edit Directory': '폴더 편집',
  'Add Directory': '폴더 추가',
  Priority: '우선순위',
  Random: '무작위',
  'None: agents launched here wear a random character no one is wearing.':
    '없음: 여기서 실행한 에이전트는 아무도 안 쓰는 캐릭터를 무작위로 입습니다.',
  'No Directories yet.': '아직 폴더가 없습니다.',
  'Searching…': '검색 중…',
  'No conversation matches.': '일치하는 대화가 없습니다.',
  'No conversations yet.': '아직 대화가 없습니다.',
  'The office radio': '사무실 라디오',
  Weekly: '주간',

  // Music
  'Pause music': '음악 일시정지',
  'Play music': '음악 재생',
  'Mute music': '음악 음소거',
  'Unmute music': '음소거 해제',
  Mute: '음소거',
  Unmute: '음소거 해제',
  Auto: '자동',
  Copied: '복사됨',
  'Not a song code. They look like TOWN-5-8F3A21C0.':
    '곡 코드가 아닙니다. TOWN-5-8F3A21C0 같은 형태입니다.',

  // Layout editor extras
  'Adjust carpet main + accent colors': '카펫 주 색과 포인트 색 조정',
  'Adjust color for new furniture': '새 가구 색 조정',
  'All folders already mapped': '모든 폴더가 이미 연결됨',
  'Map a folder…': '폴더 연결…',

  // Agent status (ToolOverlay, DebugView, cards)
  Idle: '쉬는 중',
  'Needs approval': '승인 필요',
  'Waiting for input': '입력 기다리는 중',
  'Waiting for your answer': '답변 기다리는 중',
  Subtask: '하위 작업',
  'Running subtask': '하위 작업 실행 중',
  'Searching files': '파일 찾는 중',
  'Searching code': '코드 검색 중',
  'Fetching web content': '웹 페이지 읽는 중',
  'Searching the web': '웹 검색 중',
  Planning: '계획 세우는 중',
  'Running command': '명령 실행 중',
  'Running script': '스크립트 실행 중',
  'Editing files': '파일 수정 중',
  'Viewing image': '이미지 보는 중',
  'Editing notebook': '노트북 수정 중',
  'Creating team': '팀 만드는 중',
  'Sending message': '메시지 보내는 중',
  'Close agent': '에이전트 닫기',

  // Bottom toolbar, zoom, version
  Layout: '배치',
  Settings: '설정',
  'New agent': '새 에이전트',
  'Launch agent': '에이전트 실행',
  'Edit office layout': '사무실 배치 편집',
  'Zoom in (Ctrl+Scroll)': '확대 (Ctrl+스크롤)',
  'Zoom out (Ctrl+Scroll)': '축소 (Ctrl+스크롤)',
  'Thinking…': '생각 중…',
  'Record meeting': '회의 녹음',
  'Stop recording': '녹음 끝내기',
  'Recording failed: share a tab or screen with audio':
    '녹음 실패: 탭이나 화면을 소리와 함께 공유해 주세요',
  "See what's new": '새 소식 보기',
  "See what's new!": '새 소식 보기!',
  'View more': '더 보기',
  'View only': '보기 전용',
  'Rotate (R)': '회전 (R)',
  'Loading the office': '사무실 불러오는 중',

  // Settings
  'Open Sessions Folder': '세션 폴더 열기',
  'Export Layout': '배치 내보내기',
  'Import Layout': '배치 가져오기',
  Add: '추가',
  'Add Asset Directory': '에셋 폴더 추가',
  'Absolute asset directory path': '에셋 폴더 절대 경로',
  'Skip Permissions': '권한 확인 건너뛰기',
  Connect: '연결',
  'Sound Notifications': '알림 소리',
  'Music Player': '음악 플레이어',
  "The office radio's player, bottom of the office": '사무실 아래쪽 라디오 플레이어',
  'Watch All Sessions': '모든 세션 보기',
  'Instant Detection (Hooks)': '즉시 감지 (훅)',
  'Codex Hooks': 'Codex 훅',
  'Codex hooks, too?': 'Codex 훅도 설치할까요?',
  'Usage Bars': '사용량 막대',
  'Show usage bars?': '사용량 막대를 표시할까요?',
  'Always Show Labels': '이름표 항상 표시',
  'Display Headless as Ghosts': '터미널 없는 에이전트는 유령으로',
  'Show Areas': '구역 표시',
  'Show Start Directory': '시작 폴더 표시',
  'Show Workspace Folders': '작업 폴더 표시',
  'Debug View': '디버그 보기',

  // Hooks notice (App)
  'Your Pixel Agents office now reacts in real-time:': '이제 사무실이 실시간으로 반응합니다:',
  'Permission prompts appear instantly': '권한 요청이 바로 보입니다',
  'Turn completions detected the moment they happen': '작업이 끝나는 순간 알아챕니다',
  'Sound notifications play immediately': '알림 소리가 바로 울립니다',
  'This works through Claude Code Hooks, small event listeners that notify Pixel Agents whenever something happens in your Claude sessions.':
    'Claude Code 훅으로 동작합니다. Claude 세션에서 무슨 일이 생길 때마다 Pixel Agents에 알려 주는 작은 이벤트 리스너입니다.',
  'Got it': '알겠어요',
  'Instant Detection Active': '즉시 감지 켜짐',
  'Instant Detection is ON': '즉시 감지가 켜져 있습니다',

  // Intro tour
  "In this office, your AI agents become tiny pixel characters: they type at their desks while they work, wander off when they're done, and speak up when they need you.":
    '이 사무실에서는 AI 에이전트가 작은 픽셀 캐릭터가 됩니다. 일할 때는 책상에서 타자를 치고, 끝나면 돌아다니고, 도움이 필요하면 말을 겁니다.',
  'The office watches your Claude Code sessions and brings them to life in here. New to Claude Code? Download it first:':
    '사무실은 Claude Code 세션을 지켜보다가 여기에 보여 줍니다. Claude Code가 처음이라면 먼저 설치하세요:',
  'Your usage now shows in the top-left corner.': '이제 왼쪽 위에 사용량이 보입니다.',
  'Enjoy your new office! Questions, ideas, or pixel art to show off? Come hang out in our Discord.':
    '새 사무실을 즐기세요! 질문이나 아이디어, 자랑할 픽셀 아트가 있으면 Discord에 놀러 오세요.',
  Back: '뒤로',
  Skip: '건너뛰기',
  "Don't Ask Again": '다시 묻지 않기',
  'Not Now': '나중에',
  "Let's Go": '시작하기',
  Continue: '계속',
  Close: '닫기',

  // Launch drawer, directories, characters on cards
  'Edit directory': '폴더 편집',
  '+ Directory': '+ 폴더',
  host: '시작 폴더',
  'Edit character': '캐릭터 편집',
  'Show all': '모두 보기',
  Characters: '캐릭터',
  'Add a default character': '기본 캐릭터 추가',
  Path: '경로',
  'Recent working directories': '최근 작업 폴더',
  Areas: '구역',
  Delete: '삭제',
  Cancel: '취소',
  'Project name': '프로젝트 이름',

  // Conversations
  'Recent conversations': '최근 대화',
  'See all': '모두 보기',
  Recent: '최근',
  'No conversations': '대화 없음',
  'By Directory': '폴더별',
  'Search conversations': '대화 검색',
  'Loading more…': '더 불러오는 중…',
  Conversations: '대화',
  'Search every Directory': '모든 폴더에서 검색',

  // Terminal
  'Drag to resize': '끌어서 크기 조절',
  'Hide terminal': '터미널 숨기기',
  'No agent terminals yet': '아직 에이전트 터미널이 없습니다',
  'Tap + in the bar below to launch one': '아래 막대의 +를 눌러 실행하세요',

  // Mobile menu
  Menu: '메뉴',
  'Close menu': '메뉴 닫기',

  // Music
  'Swipe up for music': '위로 밀어 음악 열기',
  'Next tune': '다음 곡',
  'Music settings': '음악 설정',
  'Mood and song code': '분위기와 곡 코드',
  'Show music player': '음악 플레이어 보기',
  Mood: '분위기',
  'Song code': '곡 코드',
  Play: '재생',
  'Bring it back from Settings.': '설정에서 다시 켤 수 있습니다.',
  'Hide player': '플레이어 숨기기',
  'Paste a song code': '곡 코드 붙여넣기',
  'Song code to play': '재생할 곡 코드',
  'Music volume': '음악 볼륨',

  // Layout editor
  Furniture: '가구',
  Floor: '바닥',
  Walls: '벽',
  Pets: '반려동물',
  Erase: '지우기',
  Color: '색',
  Carpet: '카펫',
  Main: '주 색',
  Accent: '포인트 색',
  'Add Area': '구역 추가',
  "Paint areas on the map, then assign workspace folders. Agents will sit in their folder's area.":
    '지도에 구역을 칠한 뒤 작업 폴더를 연결하세요. 에이전트가 자기 폴더의 구역에 앉습니다.',
  'No areas yet — add one above': '아직 구역이 없습니다. 위에서 추가하세요',
  'No folders mapped': '연결된 폴더 없음',
  'Add folder…': '폴더 추가…',
  'Place furniture': '가구 놓기',
  'Paint floor tiles': '바닥 칠하기',
  'Paint walls (click to toggle)': '벽 칠하기 (클릭해서 켜고 끄기)',
  'Place pets': '반려동물 놓기',
  'Define folder-bound areas — agents spawn in their folder':
    '폴더별 구역 정하기: 에이전트가 자기 폴더 구역에 나타납니다',
  'Erase tiles to void': '타일 지우기',
  'Copy floor pattern + color from existing tile': '기존 타일의 바닥 무늬와 색 복사',
  'Adjust floor color': '바닥 색 조정',
  'Adjust wall color': '벽 색 조정',
  'Paint carpets': '카펫 칠하기',
  'Copy carpet variant + colors from existing tile (P)': '기존 타일의 카펫 모양과 색 복사 (P)',
  'Copy furniture type from placed item': '놓인 가구 종류 복사',
  'Area name…': '구역 이름…',
  'Add a new Area': '새 구역 추가',
  'Area color': '구역 색',
  'Remove area': '구역 삭제',
  'Unmap folder': '폴더 연결 해제',
  Reset: '초기화',
  'Reset?': '초기화할까요?',
  Yes: '예',
  No: '아니요',
  'Undo (Ctrl+Z)': '실행 취소 (Ctrl+Z)',
  'Redo (Ctrl+Y)': '다시 실행 (Ctrl+Y)',
  'Save layout': '배치 저장',
  'Reset to last saved layout': '마지막 저장 상태로 되돌리기',

  // Color picker
  Copy: '복사',
  Hue: '색조',
  Saturation: '채도',
  Brightness: '밝기',
  Contrast: '대비',
  Colorize: '색 입히기',
  'Toggle colorize mode': '색 입히기 켜고 끄기',
  'Copy color from another item — click one in the office':
    '다른 물건의 색 복사: 사무실에서 하나를 클릭하세요',
  'Reset to default': '기본값으로',

  // Characters view (main actions only)
  'Loading characters…': '캐릭터 불러오는 중…',
  "Your changes to the characters aren't saved. Save them before closing?":
    '캐릭터 변경 사항이 저장되지 않았습니다. 닫기 전에 저장할까요?',
  'Keep editing': '계속 편집',
  Discard: '버리기',
  Save: '저장',
  History: '기록',
  'Close characters': '캐릭터 닫기',
  'Unsaved changes': '저장 안 된 변경 사항',
  Roster: '캐릭터 목록',
  Name: '이름',
  New: '새로 만들기',
  More: '더 보기',
  Duplicate: '복제',
  'New random': '무작위로 새로 만들기',
  Randomize: '무작위로 바꾸기',
  'Save PNG': 'PNG 저장',
  'Save config': '설정 파일 저장',
  'Load config': '설정 파일 불러오기',
  Remove: '삭제',
  Edit: '편집',
  Done: '완료',
  Undo: '실행 취소',
  Redo: '다시 실행',
  Preview: '미리보기',
  Animation: '동작',
  Facing: '방향',
  Wardrobe: '옷장',
  None: '없음',
};

/** Labels with a variable part (file names, commands, recipients). First match wins. */
export const KO_PATTERNS: Array<[RegExp, string]> = [
  [/^Reading (.+)$/, '$1 읽는 중'],
  [/^Editing (.+)$/, '$1 수정 중'],
  [/^Writing (.+)$/, '$1 작성 중'],
  [/^Viewing (.+)$/, '$1 보는 중'],
  [/^Running: (.+)$/s, '실행: $1'],
  [/^Subtask: (.+)$/s, '하위 작업: $1'],
  [/^Creating team: (.+)$/, '팀 만드는 중: $1'],
  [/^-> (.+)$/, '→ $1에게 메시지'],
  [/^Using (.+)$/, '$1 사용 중'],
  [/^Agent (\d+)$/, '에이전트 $1'],
  [/^Show (\d+) more$/, '$1개 더 보기'],
  [/^resets in (\d+)d (\d+)h$/, '$1일 $2시간 후 초기화'],
  [/^resets in (\d+)d$/, '$1일 후 초기화'],
  [/^resets in (\d+)h (\d+)m$/, '$1시간 $2분 후 초기화'],
  [/^resets in (\d+)h$/, '$1시간 후 초기화'],
  [/^resets in (\d+)m$/, '$1분 후 초기화'],
  [/^Updated (\d+)m ago$/, '$1분 전 갱신'],
  [/^(\d+)m ago$/, '$1분 전'],
  [/^Updated (\d+)h (\d+)m ago$/, '$1시간 $2분 전 갱신'],
  [/^Updates once a (.+) session replies$/, '$1 세션이 응답하면 갱신됩니다'],
  [/^YouTube player error (\d+)$/, 'YouTube 플레이어 오류 $1'],
  [/^Launch (.+) in$/, '$1 캐릭터로 띄울 폴더'],
];

/** Korean for one piece of UI text, or null when there is none. Keeps surrounding whitespace. */
export function translateKo(text: string): string | null {
  const core = text.trim();
  if (!core) return null;
  let out: string | undefined = KO[core];
  if (out === undefined) {
    const hit = KO_PATTERNS.find(([re]) => re.test(core));
    if (hit) out = core.replace(hit[0], hit[1]);
  }
  if (out === undefined) return null;
  const ko = out;
  return text.replace(core, () => ko);
}
