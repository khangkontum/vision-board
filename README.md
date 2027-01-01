# Vision board

Make a cut-and-paste vision board in the browser and share it with a link. No account.

![The editor: a board made of torn paper, a cut-out pug, tape and stickers](docs/editor.webp)

## What it does

- Drop, paste or pick photos, then drag, turn and resize them like paper.
- Cut an object out of a photo: tap it, or press once if the background is plain. This runs in your browser; the photo is not sent anywhere for it.
- Words in nine styles, torn paper, tape, little drawings, shapes to write on, a pen, flags, and any color by its code.
- **Shuffle** rearranges the board when you are stuck.
- Share a link that can only be looked at. The edit link stays with you.
- Download the board as a picture, or as a **PNG you can reopen**: it looks like a normal image, and dropping it back on the site opens the whole board for editing.

| Cut something out | Take things from the tray |
| --- | --- |
| ![A pug outlined by the scissors, the rest of the photo darkened](docs/cut.webp) | ![The sticker tray with shapes and little drawings](docs/stickers.webp) |

## Run it on your computer

You need [Go](https://go.dev/dl/) 1.25 or newer and 2 GB of free disk.

```sh
git clone https://github.com/khangkontum/vision-board
cd vision-board
go build -o visionboard .
./visionboard
```

Open http://127.0.0.1:8000. Everything is one program: no database, no other dependencies. Boards and photos are plain files in the `data` folder.

| Option | Default | Meaning |
| --- | --- | --- |
| `-data` | `data` | folder for boards and photos |
| `-addr` | `127.0.0.1:8000` | address to listen on |
| `-base` | `http://127.0.0.1:8000` | public address, used in shared links |
| `-rm` | | delete one board, then exit |

Size limits are constants at the top of `main.go`. New boards and photos are refused when the disk has less than 2 GB free.

## Put it on a server

These steps are for Linux with systemd. Replace `board.example.com` with your own domain.

1. Build for the server and copy the program over:

   ```sh
   CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags=-s -o visionboard .
   scp visionboard you@your-server:/tmp/
   ```

2. On the server, install it with its own user and data folder:

   ```sh
   sudo useradd --system --shell /usr/sbin/nologin visionboard
   sudo install -d -o visionboard -g visionboard -m 750 /var/lib/visionboard
   sudo install -m 755 /tmp/visionboard /usr/local/bin/visionboard
   ```

3. Create `/etc/systemd/system/visionboard.service`:

   ```ini
   [Unit]
   Description=Vision board
   After=network-online.target
   Wants=network-online.target

   [Service]
   User=visionboard
   ExecStart=/usr/local/bin/visionboard -data /var/lib/visionboard -addr 127.0.0.1:8000 -base https://board.example.com
   Restart=always
   NoNewPrivileges=true
   ProtectSystem=strict
   ProtectHome=true
   PrivateTmp=true
   ReadWritePaths=/var/lib/visionboard

   [Install]
   WantedBy=multi-user.target
   ```

   ```sh
   sudo systemctl daemon-reload
   sudo systemctl enable --now visionboard
   curl http://127.0.0.1:8000/healthz   # prints: ok
   ```

4. Put a reverse proxy with HTTPS in front. With [Caddy](https://caddyserver.com), the whole `Caddyfile` is:

   ```
   board.example.com {
       reverse_proxy 127.0.0.1:8000
   }
   ```

   With another proxy, pass the visitor's address in `X-Forwarded-For` and allow request bodies of at least 10 MB. Keep the program on `127.0.0.1`: its rate limits trust that header, so it should not be reachable directly.

**Update:** build again, replace `/usr/local/bin/visionboard`, then `sudo systemctl restart visionboard`.

**Back up:** copy `/var/lib/visionboard`.

**Take a board down** (the id is the last part of its `/v/` link):

```sh
sudo systemctl stop visionboard
sudo -u visionboard visionboard -data /var/lib/visionboard -rm <id>
sudo systemctl start visionboard
```

There are no accounts: anyone who can open the site can make boards. To keep it to yourself, ask for a password in the proxy. Pages load their fonts from Google Fonts, and the cutting tool first tries jsDelivr, then the copy in this repository.

## Good to know

- Whoever has an edit link (the part after `#` is the key) can change the board. The server stores only a hash of the key, so a lost link cannot be recovered.
- A reopenable PNG holds the original photos, including parts cropped away on the board. To show a board to others, send the normal picture or the share link.

How the code is laid out is in [AGENTS.md](AGENTS.md).

## License

The code is under the [MIT License](LICENSE). Two things in this repository have their own terms:

- `web/m`: [MediaPipe](https://github.com/google-ai-edge/mediapipe) and its model, under [Apache 2.0](web/m/LICENSE).
- `web/s` and the photos in the pictures above: from [Unsplash](https://unsplash.com), under the [Unsplash License](https://unsplash.com/license).
