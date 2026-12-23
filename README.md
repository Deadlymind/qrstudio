![QRStudio's start page: the words "Type a link" on road-sign yellow, and beside them a QR code as high as the screen](.github/screenshot.jpg)

# QRStudio

Type a link and get a QR code that says from how far away it reads. Give it colours, shapes and a logo, photograph it the hard way before you print it, and take it home as a picture, a poster, a table tent or a sheet of stickers.

[Open QRStudio](https://qrstudio.deadlymind.com/?look=new) or look at [the other free tools](https://deadlymind.com/loadout).

## What it does

- **Codes that never expire.** The content itself is in the squares: links, text, Wi-Fi, email, phone, SMS, WhatsApp, contacts, places and events. No forwarding service in between, no account, no watermark.
- **An honest line under every code.** "Reads from about 3 m when printed 12 cm wide." Both figures can be set, and each moves the other. They are measured, not guessed: a computed phone camera photographs the code smaller and smaller until a decoder no longer reads it.
- **Six hard photographs.** Far away, blurred, tilted, in the dark, round a cup, dirty. For each one it shows whether the code still reads and how much further it could go. When one fails, the app tries out changes and offers only those that really pass.
- **A look of your own.** Eight patterns, corners of their own, gradients, transparent ground, twelve templates, nine palettes, and a logo. It comes in at a size the code can repair; when you make it larger, the page says how much of that repair it uses and warns you when it is too much.
- **Things to print.** Poster, table tent and sticker sheet on A3, A4, A5 or Letter with your own words, as PDF or SVG. Words become outlines, so they look the same on every computer and in every script.
- **Many at once.** Paste a table or open a CSV file, say which column holds what, and get up to 2000 codes as a ZIP or on sticker sheets. Every code is read back first, and the page says which rows are left out and why. Dates, times and separators may be written the way they are in your country.
- **Old codes, new clothes.** Read a code from a photograph or a screenshot and restyle it.
- **Files:** PNG, SVG, PDF, JPEG and WebP. Undo and redo, designs kept under a name, a draft that survives closing the page, and keys for almost everything (press `?`).

The interface speaks 20 languages, also from right to left.

## How it is built

A static Next.js site without a server. The parts that matter have no framework in them:

| Folder | What is in it |
| --- | --- |
| `src/qr` | The encoder after ISO/IEC 18004 (`encode.ts`), its squares as one merged outline (`outline.ts`, `scene.ts`), a rasteriser that needs no canvas (`raster.ts`), the phone camera (`camera.ts`), the measurement (`reach.ts`), the six photographs and what to change (`bench.ts`), and the way back from a code to its fields (`payload.ts`) |
| `src/print` | Posters, tents and stickers in millimetres, words fitted to their boxes and traced to outlines |
| `src/files` | Small writers and readers for PDF, ZIP and CSV |
| `src/many` | Turns the rows of a table into contents |
| `src/work` | The worker in which the decoder looks at photographs, so that typing never waits |
| `src/studio` | The tool itself: one document for undo, draft and saved designs, and four ways to look at it |
| `src/home` | The street at true scale and the ten posters |
| `src/kit` | Undo, drafts, shortcuts and file handling shared with the other tools |

Screen, SVG, pixels and PDF are all drawn from the same scene, so they cannot differ. The decoder is [jsQR](https://github.com/cozmo/jsQR), which shares no code with the encoder; when it returns the bytes that went in, the code is right.

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of this design. Designs saved in the classic one arrive here by themselves, and its own list stays as it is.

## Working on it

Use Node.js 26 and npm 11 or newer.

```sh
npm ci
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm test           # the encoder against another one, every payload through the decoder, files, sheets
npm run build      # writes the site to out/
npm run e2e        # the built site in a browser
```

Set `NEXT_PUBLIC_SITE_URL` to the address the site will have: it is used for link previews, and it is what the first code on the page leads to (with `?look=new`, so that a phone opens this design). The workflow on `main` builds both designs and publishes them together.

## Privacy

Everything happens in the browser. Content, logos and tables are not sent anywhere, and there is no analytics. The only cookie remembers which design you have chosen. The code you are working on, your table and your saved designs are kept in the browser's storage and can be cleared on the privacy page.

QR Code is a registered trademark of DENSO WAVE INCORPORATED.
