# Vision board

Web app: anyone makes a cut-and-paste vision board and shares it by link. No accounts.

- `main.go`: one Go binary, standard library only, pages and assets embedded. Data: `boards/<id>.json`, `img/<id>/*`, `thumb/<id>.jpg`.
- `web/plain.js`: one-press background removal for pictures on a plain ground.
- `web/pack.js`: a board kept in a picture. The export is a normal PNG with one extra chunk (`vbRd`) that holds the document and its photos; opening it always makes a new board. The edit key and board id are never in the file. Keep reading old files if the format changes (`VB1`).
- Colours in a document are an index into a list or a typed `#rrggbb`.
- `web/core.js`: document format, drawing of every piece (used for editing, viewing and export). `web/board.js`: framed board in the page, sounds, confetti. `web/edit.js`: editor. `web/cut.js`: scissors. `web/app.js`: start page. `web/look.js`: shared view, a camera over the board (tap, swipe, pinch). `web/demo.js`: sample board. `web/s`: free photos from Unsplash. `web/m`: MediaPipe tasks-vision 0.10.14 and its magic_touch model (Apache 2.0).
- Edit key: in the part of the edit link after `#`, sent as `X-Key`, only its SHA-256 is stored. `/v/<share>` works only while the owner keeps sharing on.
- Pictures never leave the browser for cutting; uploads are shrunk and lose their EXIF data in the browser.
- Limits are constants at the top of `main.go`. `/api/b/{id}/fetch` loads pictures from other sites: keep its address check (`publicAddr`).

Build: `CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags=-s -o visionboard .`
Run locally: `./visionboard -data data -addr 127.0.0.1:8010 -base http://127.0.0.1:8010`
Running it on a server, updating, backing up and taking a board down: see DEPLOY.md. Keep addresses, machine names and keys of real installations out of this repository.
