<h1 align="center">
  <a href="https://github.com/pixel-agents-hq/pixel-agents/discussions">
    <img src="webview-ui/public/banner.png" alt="Pixel Agents" width="728">
  </a>
</h1>
<div align="center">

[![version](https://img.shields.io/endpoint?url=https%3A%2F%2Fgist.githubusercontent.com%2Fpablodelucca%2F3cd28398fa4a2c0a636e1d51d41aee39%2Fraw%2Fversion.json)](https://github.com/pixel-agents-hq/pixel-agents/releases)
[![marketplaces](https://img.shields.io/endpoint?url=https%3A%2F%2Fgist.githubusercontent.com%2Fpablodelucca%2F3cd28398fa4a2c0a636e1d51d41aee39%2Fraw%2Finstalls.json)](https://marketplace.visualstudio.com/items?itemName=pablodelucca.pixel-agents)
[![npm downloads](https://img.shields.io/endpoint?url=https%3A%2F%2Fgist.githubusercontent.com%2Fpablodelucca%2F3cd28398fa4a2c0a636e1d51d41aee39%2Fraw%2Fnpm-downloads.json)](https://www.npmjs.com/package/pixel-agents)
[![stars](https://img.shields.io/github/stars/pixel-agents-hq/pixel-agents?logo=github&color=0183ff&style=flat)](https://github.com/pixel-agents-hq/pixel-agents/stargazers)
[![license](https://img.shields.io/github/license/pixel-agents-hq/pixel-agents?color=0183ff&style=flat)](https://github.com/pixel-agents-hq/pixel-agents/blob/main/LICENSE)
[![discord](https://img.shields.io/badge/Discord-Join-5865F2?logo=discord&logoColor=white&style=flat)](https://discord.gg/Yk7jXebv9H)

</div>

<div align="center">
<a href="https://pixel-agents.com">🌐 Website</a> • <a href="https://marketplace.visualstudio.com/items?itemName=pablodelucca.pixel-agents">🛒 VS Code</a> • <a href="https://open-vsx.org/extension/pablodelucca/pixel-agents">🛒 Open VSX</a> • <a href="https://www.npmjs.com/package/pixel-agents">📦 npm</a> • <a href="https://discord.gg/Yk7jXebv9H">👾 Discord</a> • <a href="CONTRIBUTING.md">🤝 Contributing</a> • <a href="CHANGELOG.md">📋 Changelog</a>
</div>

<br/>

## 이 포크에서 바뀐 것 (`custom-v1.6`)

이 브랜치는 Pixel Agents v1.6.0 위에, 한 팀이 Claude Code 에이전트 여러 명을 사무실에 띄워 놓고 매일 쓰면서 더한 기능을 모은 것이에요. 원본의 기능과 사용법은 아래 원래 README에 그대로 있어요. 캡처는 이름과 대화를 예시로 바꿔 찍었어요.

![사무실 전체: 왼쪽 팀 현황, 사용량 카드, 건물 미니맵, 층별 사무실](docs/fork/office.png)

![오른쪽에 붙는 대화창: 대화가 시간순으로 이어지고, 에이전트가 일하는 동안 맨 아래에서 별이 돌아요](docs/fork/chat.png)

![왼쪽 모서리 버튼(녹음, 접힌 사용량, 접힌 건물)과 방 이름표를 눌렀을 때 뜨는 띄우기 창](docs/fork/corner-tools.png)

### 화면

- 사무실 오른쪽에 붙는 대화창. 사용자 질문, 생각, 도구 호출(입력·출력), 답변이 한 줄 타임라인으로 이어져요. 파일 첨부, `@`로 다른 에이전트 지정, `/` 명령 메뉴, 권한 요청과 질문에 대한 답도 여기서 해요.
- 에이전트가 일하는 동안 대화창 맨 아래에 Claude Code처럼 별이 돌고, 지금 하는 일과 경과 시간이 나와요.
- 한국어 모드. 화면 문구 전체를 한국어로 바꿔요.
- 왼쪽 모서리 버튼 줄에 회의 녹음 버튼을 넣었어요. 탭이나 화면 소리를 마이크와 섞어 서버 PC에 10분 단위로 저장해요.
- 사용량 카드와 건물 미니맵은 제목을 누르면 모서리 버튼 줄의 작은 아이콘으로 접혀요.
- 건물 미니맵. 층(`floors`)이 있는 배치를 비스듬한 건물로 보여 주고, 층을 눌러 그 층만 볼 수 있어요.
- 방 이름표, 파트별 "오늘 요약" 보드, 서로 메시지를 주고받는 에이전트가 회의실에 모이는 동작을 넣었어요.
- 방 이름표를 누르면 그 방 주인의 대화창이 열려요. 주인이 꺼져 있으면 모델을 골라 마지막 대화를 이어서 띄우거나, 팀원이면 팀장에게 띄워 달라고 요청해요.
- 턴이 끝난 에이전트 알림, 팀 현황 패널, 휴대폰에서 아래 카드로 대화창 열기를 넣었어요.
- 창이 좁을 때(화면 분할)도 오른쪽 패널 폭을 끌어서 바꿀 수 있어요.

### 사용법

- [다른 PC와 휴대폰에서 쓰기 (Tailscale)](docs/fork/remote-access.md): 사무실을 띄운 PC 밖에서 브라우저나 휴대폰으로 들어오는 방법이에요. Tailscale 설치, `tailscale serve`로 HTTPS 주소 열기, `--allowed-host` 설정, 토큰이 붙은 주소 만들기, 휴대폰 홈 화면에 추가하기, 접속이 안 될 때 확인할 것을 다뤄요.
- [회의 녹음](docs/fork/meeting-recorder.md): 모서리의 ● 버튼으로 회의 탭 소리와 마이크를 함께 녹음해 서버 PC에 10분 단위로 저장해요. 데스크톱 크롬과 엣지에서만 되고, 다른 PC에서 쓸 때는 Tailscale의 HTTPS 주소로 들어와야 해요. 공유 창에서 고를 것, 되는 환경, 녹음에 소리가 없을 때 확인할 것을 적었어요.
- [우리 사무실 값 넣기](#우리-사무실-값-넣기-sitejson): 방 이름, 방 주인, 링크를 `site.json`에 넣는 방법이에요.

### 캐릭터와 그림

- 고양이 9종. 원본의 Gitcat 펫을 바탕으로 품종별 색을 입히고, 앉기·낮잠·기지개 같은 자세를 더했어요. 캣타워와 방석도 있어요.
- 사무실 가구(책상, 메시 의자, 소파, 빈백, 화분, 유리창, 엘리베이터, 탕비실, 파트 보드 등)와 한국어 글꼴(Pretendard, Galmuri, 둘 다 SIL OFL)을 넣었어요.
- 그림은 `tools/fork-art/`의 스크립트로 다시 그릴 수 있어요.

### 서버

- 에이전트별 대화 기록을 읽어 대화창에 보내요. 팀원 메시지와 다른 세션에서 온 메시지도 포함돼요.
- Claude 계정을 여러 개 등록해 계정마다 따로 로그인(`CLAUDE_CONFIG_DIR`)하고, 계정별 사용량을 보여 줘요. 에이전트를 계정 사이에서 옮길 수 있어요.
- 에이전트가 쓰는 모델을 마지막 답변에서 읽어 보여 주고, 사무실에서 바꿀 수 있어요.
- Claude Code 말고 Codex 에이전트도 사무실에 띄울 수 있어요.
- 역할, 별명, 겉모습을 세션별로 기억해요. 같은 역할의 팀원은 캐릭터 하나로 묶어요.
- 대화창에 붙인 파일은 `~/.pixel-agents/uploads/`에 저장돼요.

### 우리 사무실 값 넣기 (`site.json`)

팀 이름, 방 이름, 방 주인 세션 같은 값은 코드에 넣지 않고 `webview-ui/site/site.json`에서 읽어요. 이 파일은 git에 올라가지 않아요. 없으면 방 이름표 버튼, 파트별 자리, 회의, 도서관 링크 기능이 꺼진 채로 동작해요.

```bash
cp webview-ui/site/site.example.json webview-ui/site/site.json   # 값 채우기
npm run build:webview                                             # 서버 재시작은 필요 없음
```

| 필드                          | 하는 일                                                              |
| ----------------------------- | -------------------------------------------------------------------- |
| `parts`                       | 역할이나 팀원 이름이 `match`(정규식)에 걸리면 그 방(`area`)에 앉혀요 |
| `leadArea`, `meetingArea`     | 팀장 자리와 회의실로 쓸 방 이름                                      |
| `seats`                       | 방 이름표를 눌렀을 때 열 주인. 세션(`sessionId`)이나 팀원(`name`)    |
| `teamLead`, `teammateRequest` | 팀원을 띄워 달라고 부탁할 팀장과 그 문구                             |
| `library`                     | 이 방을 누르면 열 링크                                               |

### 더 할 수 있는 것

- 원본 v1.7.0 반영. 포크의 `main`은 원본 최신이고, 이 브랜치는 v1.6.0 기준이라 합칠 때 충돌 정리가 필요해요.
- 회의록 자동화. 녹음 파일을 받아쓰기(Whisper 등)하고 요약해 알림까지 보내는 단계는 아직 사람이 손으로 해요. 녹음 자체는 공유 탭 소리와 마이크가 함께 저장되는 것까지 확인했어요.
- `site.json`을 빌드 없이 읽기. 서버가 `~/.pixel-agents/site.json`을 내려주면 값을 고칠 때마다 다시 빌드하지 않아도 돼요.
- 방 주인을 세션 번호 대신 별명으로 찾기. 지금은 주인이 새 대화로 갈아타면 `site.json`의 `sessionId`를 고쳐야 해요.
- 방 이름표 띄우기 창의 문구는 아직 한국어만 있어요. 영어 문구를 더하면 한국어 모드가 아닐 때도 자연스러워요.
- 알려진 문제: 화면을 분할했을 때 카드 줄 아래에 노란 사각형이 가끔 보인다는 제보가 있는데, 아직 재현하지 못했어요.

원본은 Pablo De Lucca의 [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents)(MIT)예요. 이 포크도 같은 MIT 라이선스를 따르고, 추가한 글꼴은 `webview-ui/public/fonts/`에 OFL 라이선스 파일을 같이 두었어요.

---

Pixel Agents turns the AI coding agents running in your terminals into animated pixel-art characters working in a tiny office. They walk to their desks, sit down, type when they're editing files, read when they're searching, and flag you visually when they're stuck waiting for input. The office is also where you run them: launch an agent into a project, pick its character, and see how much context it has left.

It ships in two forms from the same codebase:

- **Standalone CLI** — `npx pixel-agents` starts a local server and serves the same office as a browser app, useful for tmux, remote, and non-VS Code workflows.
- **VS Code extension** — [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=pablodelucca.pixel-agents) and [Open VSX](https://open-vsx.org/extension/pablodelucca/pixel-agents). Agents launch into VS Code terminals; characters render in the panel area.

Claude Code is supported today; Codex, Gemini, Cursor, and others are on the roadmap. Want to add support for your favourite CLI? Join our [Discord](https://discord.gg/Yk7jXebv9H) and let us know!

![Pixel Agents screenshot](webview-ui/public/office.png)

## Features

- **One agent, one character** — every agent terminal gets its own animated character
- **Live activity tracking** — characters animate based on what the agent is actually doing (writing, reading, running commands). Sub-agents and teammates show up as their own characters
- **Notifications** — speech bubbles, plus optional chimes, when an agent needs input or permission or finishes its turn
- **Office layout editor** — design your office with floors, walls, furniture, and named Areas; layouts are saved across windows, export as JSON, and take external asset packs
- **Your own team** — design your agents: a wardrobe of bodies, hair, clothes and accessories, colour pickers, a pixel editor, and custom items. The pixel art is based on the amazing work of [JIK-A-4, Metro City](https://jik-a-4.itch.io/metrocity-free-topdown-character-pack).
- **In the browser and on your phone** — the standalone office launches agents into an embedded terminal. On a phone, via Tailscale, it can become an app with the office and the terminal a swipe apart
- **Recent conversations** — past sessions listed per Directory, resumed with one click as the character they had
- **Usage and context bars** — health bars for your plan limits, and one on every agent for the context it has left
- **Office radio** — procedural 8-bit background music with moods and shareable song codes

<p align="center">
  <img src="webview-ui/public/characters.png" alt="Pixel Agents characters" width="600" style="image-rendering: pixelated;">
</p>

## Requirements

- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) installed and configured
- **VS Code extension:** VS Code 1.105.0 or later
- **Standalone CLI:** Node.js 20 or later
- Windows, Linux, or macOS

## Getting Started

The VS Code extension and the standalone CLI can run side by side: both share the office layout but keep separate agents and settings.

### VS Code extension

1. Install Pixel Agents from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=pablodelucca.pixel-agents) or [Open VSX](https://open-vsx.org/extension/pablodelucca/pixel-agents).
2. Open the **Pixel Agents** panel beside the terminal.
3. Click **+** (bottom left) to open its drawer of **Directories**, then click one to launch Claude Code in it. The drawer is empty at first: turn on **Settings → Show Workspace Folders**, or add a folder with **+ Directory** (see [Directories](#directories) below).

To use Claude with `--dangerously-skip-permissions`, turn on **Settings → Skip Permissions**. It stays on for every agent launched from that host until you turn it off. Only use this when you accept the security implications.

Pixel Agents also detects Claude sessions started outside the extension. Turn on **Settings → Watch All Sessions** to include sessions from other workspaces.

### Standalone CLI

Run Pixel Agents from anywhere:

```bash
npx pixel-agents
```

The CLI prints a local URL. Click **+** to open the drawer of Directories: add one with **+ Directory**, or turn on **Settings → Show Start Directory** to list the folder you started in. Pick a Directory to launch Claude Code in the browser's embedded terminal (on a phone, tap the **+** card). Sessions started in your own terminal show up too. To install globally:

```bash
npm install --global pixel-agents
pixel-agents
```

Use a fixed address or port when needed:

```bash
pixel-agents --port 3100
pixel-agents --host 127.0.0.1 --port 3100
pixel-agents --no-terminal
pixel-agents --help
```

The printed URL carries a `?token=`. Without it you can watch the office in a sort of read-only mode: no agents can be launched, terminals are not shown, and layout and settings cannot be edited. The token is kept in `~/.pixel-agents/standalone-token`, so a bookmark keeps working if you also fix `--port`. Treat the URL as a secret: whoever holds it can do all of the above.

### On your phone, via Tailscale

1. Install [Tailscale](https://tailscale.com/download) on the computer running Pixel Agents and on your phone, both signed in to the same tailnet.
2. Start the server on a fixed port, allowing the computer's tailnet name:

   ```bash
   pixel-agents --port 3100 --allowed-host my-computer.my-tailnet.ts.net
   ```

3. Serve it to your tailnet over HTTPS:

   ```bash
   tailscale serve --bg 3100
   ```

4. On your phone, open `https://my-computer.my-tailnet.ts.net/?token=…` (the `?token=` from the URL the CLI printed) and add it to the home screen. The fixed port keeps that shortcut working across restarts.

Only devices on your tailnet can reach it.

## Customizing the Office

### Layout

Click **Layout** to edit the office: paint floors, walls and carpets, place and recolour furniture, add pets you can click on, and paint named **Areas** that a Directory's agents prefer to sit in. Layouts can be exported and imported as JSON.

### Office assets

Use **Settings → Add Asset Directory** to load external characters, pets, and furniture. See [docs/external-assets.md](docs/external-assets.md) for furniture directory structure and manifest details. The visual asset manager at `scripts/asset-manager.html` helps create furniture manifests.

### Directories

A Directory is a folder you launch agents into. Click **+** to open the drawer, then **+ Directory** to add one: a name, a path (suggested from your past Claude Code sessions), and optionally the Areas its agents should sit in and the characters they wear by default. The pencil on a row you added edits or deletes it; on a phone, long-press the row.

Your workspace folders (VS Code) or the directory the CLI started in (standalone) are listed too once you turn on **Settings → Show Workspace Folders** or **Show Start Directory**.

### Characters

Open the roster from the arrow beside **+** and press a character's pencil (or **+ New**) to open the **Characters** view. Dress a character from the wardrobe tabs, recolour any piece, and touch up pixels in the editor; a piece you redraw can be saved as a custom item for the rest of the cast. Nothing changes in the office until you press **Save**. Characters export as a PNG or a config file, and the whole roster as a zip.

Picking a character in the roster and then a Directory launches an agent as that character. In a Directory's settings you can also list its default characters, so its agents are recognisable at a glance.

## Where This Is Going

The vision is to play a game and build a product. Two goals follow from it: to build a familiar, intuitive interface for running and orchestrating a lot of agents; and to make the hours you spend doing it feel less like administration and more like play.

Three things get there, and they are happening in parallel, not in sequence:

- **Actually a game.** Scores for whatever you care about. Furniture that _does_ things. Offices you open like save files, one per project.
- **Expand the orchestration frontier.** Embedded orchestration. Form a team by dragging a box around them. Hand work between agents. Point them at a board and let them pick up tasks themselves.
- **Everywhere, with everything.** Today it's Claude Code in VS Code or the browser. It should be whatever agent you run, wherever you work. A new CLI is a subdirectory, not a rewrite — this is where help is most useful right now.

Most of this is still ahead. See [Issues](https://github.com/pixel-agents-hq/pixel-agents/issues) and [Discussions](https://github.com/pixel-agents-hq/pixel-agents/discussions) for what's open, and [CONTRIBUTING.md](CONTRIBUTING.md) to jump in.

## How It Works

Pixel Agents uses two Claude Code detection paths:

- **Hooks mode** (default) — a hook script receives Claude events such as `SessionStart`, `PreToolUse`, `PermissionRequest`, and `Stop`. It discovers active Pixel Agents servers and sends authenticated events to each one.
- **Heuristic mode** (fallback) — when hooks are unavailable, the runtime infers agent status by scanning Claude's JSONL session transcripts under `~/.claude/projects/`. Transcripts are also read in hooks mode for details not present in an event.

Pixel Agents does not modify Claude Code. Its hook configuration and persistent data live under `~/.claude/` and `~/.pixel-agents/` respectively. The usage bars are opt-in (**Settings → Usage Bars**): Claude Code reports plan limits only to its status line, so turning them on wraps your `statusLine` command in `~/.claude/settings.json` (yours keeps running unchanged), and turning them off restores it.

## Development

To build from source, run the tests, or add support for another agent CLI, see [CONTRIBUTING.md](CONTRIBUTING.md). It covers setup, the project structure, how an event reaches the office, the asset format, and the hosted test reports. The end-to-end suite is described in [e2e/README.md](e2e/README.md).

## Troubleshooting

- **Standalone will not start:** verify Node.js 20+, omit `--port` to choose a free port, or select another fixed port.
- **An agent is missing:** confirm **Settings → Instant Detection (Hooks)** is on and that the session belongs to the current workspace. Enable **Watch All Sessions** if needed.
- **The UI looks disconnected:** open **Settings → Debug View** to inspect the server connection, transcript path, and latest agent data.
- **Extension and standalone are both running:** this is supported. Current versions create separate files under `~/.pixel-agents/servers/`; stopping one does not remove the other.

Still stuck? Ask in [Discord](https://discord.gg/Yk7jXebv9H) or open an [issue](https://github.com/pixel-agents-hq/pixel-agents/issues).

## Community & Contributing

Join the [Discord](https://discord.gg/Yk7jXebv9H) to chat with other users and follow development. Use [Issues](https://github.com/pixel-agents-hq/pixel-agents/issues) to report bugs or request features, and [Discussions](https://github.com/pixel-agents-hq/pixel-agents/discussions) for questions and ideas.

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request and read our [Code of Conduct](CODE_OF_CONDUCT.md) before participating.

## Supporting the Project

<a href="https://github.com/sponsors/pablodelucca">
  <img src="https://img.shields.io/badge/Sponsor-GitHub-ea4aaa?logo=github" alt="GitHub Sponsors">
</a>
<a href="https://ko-fi.com/pablodelucca">
  <img src="https://img.shields.io/badge/Support-Ko--fi-ff5e5b?logo=ko-fi" alt="Ko-fi">
</a>

## Star History

<a href="https://www.star-history.com/?repos=pixel-agents-hq%2Fpixel-agents&type=date&legend=bottom-right">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=pixel-agents-hq/pixel-agents&type=date&theme=dark&legend=bottom-right&sealed_token=Vn3YGMuZ_HFZAf56zIUQGCBJDYtDq38sOReKlcxWklxR_ilwVLynb7CPraf5uPhnAU7fwHXXoO88tzLkq9tpEYIExl4N8tcXOmu0ehAXPu5DdXNwjixYsxb00LSfeJ25f_jLkcZcTpRKLKYOb9p4_dR1jjAyrWDs7aicdbqejaDtLcVyj-oSoKkBfrS5" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=pixel-agents-hq/pixel-agents&type=date&legend=bottom-right&sealed_token=Vn3YGMuZ_HFZAf56zIUQGCBJDYtDq38sOReKlcxWklxR_ilwVLynb7CPraf5uPhnAU7fwHXXoO88tzLkq9tpEYIExl4N8tcXOmu0ehAXPu5DdXNwjixYsxb00LSfeJ25f_jLkcZcTpRKLKYOb9p4_dR1jjAyrWDs7aicdbqejaDtLcVyj-oSoKkBfrS5" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=pixel-agents-hq/pixel-agents&type=date&legend=bottom-right&sealed_token=Vn3YGMuZ_HFZAf56zIUQGCBJDYtDq38sOReKlcxWklxR_ilwVLynb7CPraf5uPhnAU7fwHXXoO88tzLkq9tpEYIExl4N8tcXOmu0ehAXPu5DdXNwjixYsxb00LSfeJ25f_jLkcZcTpRKLKYOb9p4_dR1jjAyrWDs7aicdbqejaDtLcVyj-oSoKkBfrS5" />
 </picture>
</a>

## License

Pixel Agents is available under the [MIT License](LICENSE).
