# Vision board

Make a cut-and-paste vision board in the browser and share it with a link. No account.

![The editor: a board made of torn paper, a cut-out pug, tape and stickers](docs/editor.webp)

- Drop in photos and **cut objects out** of them with a tap, right in your browser.
- Add words, torn paper, tape, stickers, drawings and any color.
- Share a view-only link, or save a **PNG you can reopen** and keep editing.

| Cut something out | Take things from the tray |
| --- | --- |
| ![A pug outlined by the scissors, the rest of the photo darkened](docs/cut.webp) | ![The sticker tray with shapes and little drawings](docs/stickers.webp) |

## Run it

With [Go](https://go.dev/dl/) 1.25 or newer and 2 GB of free disk:

```sh
git clone https://github.com/khangkontum/vision-board
cd vision-board
go build -o visionboard .
./visionboard
```

Open http://127.0.0.1:8000. Boards and photos are plain files in the `data` folder.

An edit link (with `#` in it) lets anyone change the board and cannot be recovered if lost. A reopenable PNG contains the original photos, including cropped parts.

More: [putting it on a server](DEPLOY.md) · [how the code is laid out](AGENTS.md)

## License

[MIT](LICENSE). `web/m` is [MediaPipe](https://github.com/google-ai-edge/mediapipe) under [Apache 2.0](web/m/LICENSE). Photos are from Unsplash under the [Unsplash License](https://unsplash.com/license).
