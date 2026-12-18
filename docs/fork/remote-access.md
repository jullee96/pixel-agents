# 다른 PC와 휴대폰에서 쓰기 (Tailscale)

사무실 서버는 띄운 PC 안(`127.0.0.1`)에서만 접속을 받고, Tailscale이 같은 tailnet에 들어온 기기에만 HTTPS 주소로 이어 줘요. 인터넷에는 열리지 않아요. 한 번 설정해 두면 다른 PC의 브라우저나 휴대폰에서 북마크 하나로 들어올 수 있어요.

```mermaid
flowchart LR
  pc["다른 PC 브라우저"] --> net
  phone["휴대폰"] --> net
  net["tailnet (암호화된 사설망)"] --> serve["서버 PC: tailscale serve (HTTPS 443)"]
  serve --> office["Pixel Agents (127.0.0.1:3101)"]
```

아래 예시에서 서버 PC의 tailnet 주소는 `office-pc.tail1234.ts.net`, 포트는 `3101`이에요. 자기 값으로 바꿔 쓰세요.

## 1. 서버 PC 준비 (한 번만)

1. Tailscale을 설치하고 로그인해요. Linux는 아래처럼, Mac과 Windows는 [다운로드 페이지](https://tailscale.com/download)의 앱을 써요.

   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up
   ```

2. [관리 콘솔의 DNS 화면](https://login.tailscale.com/admin/dns)에서 MagicDNS와 HTTPS Certificates를 켜요. 그래야 `<기기 이름>.<tailnet>.ts.net` 주소와 그 주소의 인증서가 생겨요.

3. 서버 PC의 주소를 확인해요. 끝에 붙은 점은 빼고 써요.

   ```bash
   tailscale status --json | python3 -c "import json,sys; print(json.load(sys.stdin)['Self']['DNSName'])"
   # office-pc.tail1234.ts.net.
   ```

4. 매번 sudo 없이 `tailscale serve`를 쓰려면 한 번만 이렇게 해 둬요.

   ```bash
   sudo tailscale set --operator=$USER
   ```

## 2. 사무실 서버 띄우기

```bash
pixel-agents --host 127.0.0.1 --port 3101 --allowed-host office-pc.tail1234.ts.net
```

소스에서 돌릴 때는 저장소 폴더에서 `node dist/cli.js`에 같은 옵션을 붙여요.

- `--host 127.0.0.1`은 그대로 둬요. 서버가 PC 안에서 오는 접속만 받고, 밖에서 오는 접속은 Tailscale이 대신 받아 넘겨요. `0.0.0.0`으로 바꾸지 마세요.
- `--port`를 정해 두면 재시작해도 주소가 바뀌지 않아서 북마크와 휴대폰 홈 화면 아이콘이 계속 동작해요.
- `--allowed-host`는 이 이름으로 들어온 토큰 주소를 PC 안에서 연 것처럼 믿게 해요. 빠지면 토큰을 붙여도 보기 전용 모드로 열려요. 이름이 여러 개면 옵션을 여러 번 써요.

## 3. tailnet에 HTTPS로 열기

```bash
tailscale serve --bg 3101
tailscale serve status
```

`tailscale serve status`가 아래처럼 나오면 된 거예요. `--bg`라서 터미널을 닫거나 재부팅해도 유지돼요.

```
https://office-pc.tail1234.ts.net (tailnet only)
|-- / proxy http://127.0.0.1:3101
```

그만 열어 두려면 `tailscale serve reset`을 실행해요.

## 4. 접속 주소 만들기

접속 주소는 `https://office-pc.tail1234.ts.net/?token=<토큰>` 모양이에요.

- 토큰은 서버가 시작할 때 터미널에 찍는 주소 끝에 붙어 있어요. 서버 PC의 `~/.pixel-agents/standalone-token` 파일에도 있어요.
- 토큰 없이 열면 보기 전용 모드예요. 사무실은 보이지만 에이전트를 띄우거나, 터미널을 보거나, 배치와 설정을 바꾸거나, 파일과 녹음을 올릴 수 없어요.
- 토큰은 비밀번호와 같아요. 가진 사람은 이 PC에서 에이전트를 띄우고 터미널에 입력할 수 있어요. 메신저나 메일로 보냈다면 다 쓴 뒤 토큰을 바꾸세요.
- 토큰을 바꾸려면 서버를 한 번 `--rotate-token`을 붙여 띄워요. 예전 주소는 모두 막히고, 새 주소를 다시 북마크해야 해요.

## 5. 다른 PC에서 쓰기

1. 그 PC에도 Tailscale을 설치하고 같은 tailnet으로 로그인해요. 다른 사람의 PC라면 관리 콘솔의 [Machines](https://login.tailscale.com/admin/machines) 화면에서 서버 PC를 그 사람에게 공유(Share)하거나 tailnet에 초대해요.
2. 크롬이나 엣지에서 토큰 주소를 열고 북마크해요. 창 하나로 띄워 두고 싶으면 크롬 메뉴에서 "바로가기 만들기"를 고르고 "창으로 열기"를 켜요.
3. 회의 녹음도 이 주소에서 돼요. 브라우저는 HTTPS 주소나 `localhost`에서만 화면과 소리 공유를 허락해서, Tailscale 주소로 들어와야 해요. 자세한 건 [회의 녹음](meeting-recorder.md)을 보세요.

## 6. 휴대폰에서 쓰기

1. App Store나 Play 스토어에서 Tailscale 앱을 설치하고, 같은 tailnet으로 로그인한 뒤 연결을 켜요.
2. 토큰 주소를 열어요. iPhone은 사파리의 공유 버튼에서 "홈 화면에 추가", Android는 크롬 메뉴에서 "홈 화면에 추가"를 고르면 앱처럼 열려요.
3. 휴대폰 화면은 이렇게 써요.
   - 아래 카드 줄에서 에이전트 카드를 누르면 그 에이전트의 대화창이 열려요. `+` 카드는 새 에이전트를 띄워요.
   - 화면 오른쪽 끝에서 안쪽으로 밀면 터미널, 왼쪽 끝에서 밀면 메뉴가 나와요. 터미널에서는 왼쪽 끝에서 밀어 사무실로 돌아와요.
   - 사무실 확대와 축소는 두 손가락으로 해요.
   - 회의 녹음, 접힌 사용량, 건물 아이콘 같은 왼쪽 모서리 버튼은 휴대폰 화면에 없어요.

## 7. 보안

- `tailscale funnel`은 쓰지 마세요. funnel은 tailnet 밖의 인터넷 전체에 주소를 열어요. 이 문서의 설정은 모두 `serve`(tailnet 안에서만)예요.
- tailnet에 다른 사람도 있다면 관리 콘솔의 [Access controls](https://login.tailscale.com/admin/acls)에서 서버 PC의 443 포트에 들어올 수 있는 사람을 제한해요.
- 서버 로그와 터미널 출력에는 토큰이 붙은 주소가 찍혀요. 로그를 남에게 보여 줄 때는 토큰을 가려요.

## 8. 접속이 안 될 때

| 증상                                                 | 확인할 것                                                                                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 주소가 열리지 않고 시간이 초과됨                     | 두 기기 모두 `tailscale status`에서 연결돼 있는지, 휴대폰의 Tailscale 연결이 켜져 있는지 |
| 인증서 오류가 남                                     | 관리 콘솔에서 HTTPS Certificates를 켰는지. 처음 접속할 때는 인증서를 받느라 몇 초 걸려요 |
| 사무실은 보이는데 에이전트를 못 띄우고 터미널이 없음 | 주소에 `?token=`이 빠졌거나 틀렸는지, 서버의 `--allowed-host`가 주소의 이름과 같은지     |
| 파일을 올리면 "Open this from the office" 오류       | 토큰 없는 주소로 열었는지                                                                |
| 재시작한 뒤 북마크가 안 맞음                         | `--port`를 고정했는지, `--rotate-token`으로 토큰을 바꾸지 않았는지                       |
| 녹음 버튼이 경고 모양으로 바뀜                       | 공유 창에서 오디오 공유를 껐는지. [회의 녹음](meeting-recorder.md) 참고                  |
