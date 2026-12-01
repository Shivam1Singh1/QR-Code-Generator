# QR Code Generator

A single-page web app that turns any text or URL into a scannable QR code and offers it as a PNG download. The code image itself is rendered by the public **goQR** web service; this app is the interface, validation and error handling around it.

No build step, no dependencies, no API key — three static files served from the repository root.

---

## Features

| Feature | Detail |
|---|---|
| QR generation | 300×300 PNG from arbitrary text or a URL |
| Correct encoding | The payload is percent-encoded, so `&`, `#`, `?` and `+` survive intact |
| PNG download | The image is fetched as a blob, so it can be saved directly |
| Error handling | Offline, timeout, HTTP error and non-image responses each get their own message |
| Request timeout | Requests abort after 15 s instead of hanging indefinitely |
| Keyboard support | Real `<form>` semantics — <kbd>Enter</kbd> submits; the button is `disabled` while busy |
| Empty-input guard | Refused with a shake animation and a message; no request is sent |
| Accessibility | Labelled input, `role="status"` live region, descriptive `alt` text, visible focus rings, reduced-motion support |
| Day / night theme | Toggle that defaults to the OS setting and remembers an explicit choice |
| Three palettes | Indigo, emerald and amber, each tuned separately for day and night; the hue survives a mode switch |
| Audited contrast | All six mode x hue combinations meet WCAG AA for text and UI boundaries |
| Responsive | Fluid layout down to small phones |

---

## Technology stack

| Layer | Technology |
|---|---|
| Markup | HTML5 |
| Styling | CSS3 — custom properties, `prefers-color-scheme`, `clamp()`, keyframe animation |
| Logic | Vanilla JavaScript (ES2022), no framework |
| External API | [goQR API](https://goqr.me/api/) — `https://api.qrserver.com/v1/create-qr-code/` (no key, no registration) |
| Browser APIs | `fetch`, `AbortSignal.timeout`, `Blob`, `URL.createObjectURL`, `navigator.onLine`, `matchMedia`, `localStorage` |
| Build tooling | None |

---

## Project structure

```
QR-Code-Generator/
├── index.html     Form, status region, preview, download link, theme controls, CSP
├── style.css      Six palettes, card layout, state styles, animations
├── script.js      Request building, blob handling, error classification, theme state
├── .gitignore     OS / editor / ad-hoc tooling artefacts
└── README.md      This file
```

Files sit at the repository root rather than in a subfolder so the project can be published with GitHub Pages as-is — Pages serves `index.html` from the root of the selected branch.

---

## Running the application

The app is static, so opening the file directly works:

```bash
start index.html          # Windows
open index.html           # macOS
xdg-open index.html       # Linux
```

Or serve the folder over HTTP, which is closer to production:

```bash
npx serve .
# or
python -m http.server 8000
```

An internet connection is required, since the QR image is produced by the remote service.

---

## How it works

1. **Submit** — the handler calls `preventDefault()`, trims the input, and returns early with a message if it is empty. No network call is made for empty input.

2. **Request** — `generate(text)` builds the URL:

   ```js
   `${API}?size=${SIZE}x${SIZE}&margin=${MARGIN}&data=${encodeURIComponent(text)}`
   ```

   `encodeURIComponent` is load-bearing. Concatenating raw text would terminate the `data` parameter at the first `&` and silently truncate the payload — `Tom & Jerry` would encode only `Tom `, and a URL with a query string would lose everything after the `?`.

3. **Timeout** — the request carries `AbortSignal.timeout(15000)`. Without it, a hung connection would leave the status stuck on "Generating…" and the submit button disabled with no way to recover.

4. **Response validation** — two checks before the response is trusted:
   - `response.ok`, which rejects HTTP errors.
   - `Content-Type` must start with `image/`. goQR answers a malformed request with **HTTP 400 and `text/plain`**, and some captive portals return an HTML page with HTTP 200; without this check either would be loaded into the `<img>` and shown as a broken-image icon with no explanation.

5. **Blob handling** — the body is read as a blob rather than assigned straight to `img.src`. This is what makes a failure catchable, and it lets a single object URL back both the preview and the download link. The previous object URL is revoked before a new one is created, and again on `pagehide`, so blobs are not leaked.

6. **Failure classification** — `describeFailure()` reports, in order: offline device, then timeout (`TimeoutError`), then the underlying error message.

### API reference

| Parameter | Value sent | Meaning |
|---|---|---|
| `size` | `300x300` | Output dimensions in pixels |
| `margin` | `10` | Quiet-zone margin around the code |
| `data` | percent-encoded text | The payload to encode |

The endpoint responds with `Content-Type: image/png` and `Access-Control-Allow-Origin: *`, so it is callable from the browser with no proxy. Long payloads are accepted — several thousand characters still return a valid PNG — so the app imposes no length limit of its own.

---

## Theming

Two independent axes, both exposed in the bar above the heading:

- **Mode** — a sun/moon button toggles day and night. The icon shows the mode you would
  switch *to*.
- **Palette** — three colour swatches pick the hue: **indigo**, **emerald** or **amber**.

The two are orthogonal, so there are six themes in total. The hue is shared between modes:
switching day/night keeps whichever hue you picked, and each hue has separately tuned
values for day and for night.

| | Indigo | Emerald | Amber |
|---|---|---|---|
| **Night** | slate ground, `#5a5de8` | deep green ground, `#10b981` | warm brown ground, `#f59e0b` |
| **Day** | cool grey ground, `#4f46e5` | mint ground, `#047857` | cream ground, `#b45309` |

Red is reserved for the error state in every palette, which is why the three hues are all
non-red — an amber accent beside an amber error would be ambiguous.

### State and persistence

| Stored key | Values | Meaning when absent |
|---|---|---|
| `qr-theme` | `light` / `dark` | No explicit mode chosen, so the OS decides and keeps deciding |
| `qr-palette` | `indigo` / `emerald` / `amber` | Falls back to `indigo` |

Both are mirrored onto `<html>` as `data-theme` and `data-palette`, which is what the CSS
selects on. The app starts matching the operating system; the first click on the toggle
commits an explicit mode, after which the OS is no longer consulted. Choosing a palette
never changes the mode.

### Implementation notes

- **No flash of the wrong theme.** A `defer`red script cannot set attributes before first
  paint, so a short inline script in `<head>` resolves both axes and applies them. It is
  the only place that duplicates the storage keys.
- **The sun/moon icon needs no JavaScript.** Both SVGs ship in the markup and CSS reveals
  whichever matches the mode, so the icon is correct on first paint.
- **Swatches are fixed hues**, not `var(--accent)`, so each one previews the hue it selects
  rather than all three showing the current accent.
- **Selection is conveyed by `aria-pressed`**, not colour alone, so the active swatch is
  announced to screen readers as well as ringed visually.
- **A no-JavaScript fallback is retained.** With no attributes set, `:root` plus a
  `prefers-color-scheme` query still yields day or night indigo.

### Changing a colour

Contrast was not chosen by eye. Every combination was measured against WCAG 2.1 and the
night indigo accent had to move from `#6366f1` to `#5a5de8`, because white-on-`#6366f1`
measured **4.47:1** — just under the 4.5 minimum for body text — while still needing to
stay above 3:1 against the card for the focus ring. If you change any token, re-check at
least these pairs:

| Pair | Minimum |
|---|---|
| `--text` on `--bg` and on `--card` | 4.5 |
| `--muted`, `--busy`, `--danger` on `--card` | 4.5 |
| `--accent-ink` on `--accent` (the button label) | 4.5 |
| `--accent` against `--card` (the focus ring) | 3.0 |
---

## Configuration

All tunables are constants at the top of [script.js](script.js):

| Constant | Default | Purpose |
|---|---|---|
| `API` | `https://api.qrserver.com/v1/create-qr-code/` | Service endpoint |
| `SIZE` | `300` | Width and height of the generated code, in pixels |
| `MARGIN` | `10` | Quiet-zone margin passed to the service |
| `TIMEOUT_MS` | `15000` | Request timeout before the attempt is aborted |
| `THEME_KEY` | `qr-theme` | `localStorage` key for the saved mode — must match the bootstrap script in [index.html](index.html) |
| `PALETTE_KEY` | `qr-palette` | `localStorage` key for the saved palette — likewise |
| `PALETTES` | `indigo`, `emerald`, `amber` | Accepted palette names; adding one needs matching CSS blocks and a swatch |
| `DEFAULT_PALETTE` | `indigo` | Used when nothing is stored |

Colours are driven by custom properties in the `:root` and `[data-theme][data-palette]` blocks at the top of [style.css](style.css).

> If you point `API` at a different host, update the `connect-src` directive in the Content-Security-Policy meta tag in [index.html](index.html) to match, or the request will be blocked.

---

## Security and privacy

**Data is sent to a third party.** Every generated code is produced by goQR, which means the text or URL being encoded leaves the browser and is transmitted to `api.qrserver.com`. Do not use this app for secrets, access tokens or private URLs. Generating codes locally would require bundling a QR library instead — a deliberate trade-off this project has not made, in favour of having zero dependencies.

**Content-Security-Policy.** [index.html](index.html) ships a CSP meta tag that limits network egress to the QR service:

```
connect-src https://api.qrserver.com;
img-src 'self' blob: data:;
object-src 'none';
base-uri 'none';
form-action 'none'
```

`default-src` and `script-src` are deliberately omitted. `'self'` does not match `file://` origins in Chromium, so including them would block `script.js` and break the app for anyone opening `index.html` by double-click. The directives that are present are the ones that matter for this threat model: they stop a tampered or injected script from posting the user's input to another host, prevent `<base>` tag hijacking, and disable plugin content.

Because `script-src` is absent, the inline theme bootstrap in `<head>` is permitted. That is the pre-existing posture rather than a relaxation of it, but note that adding a `script-src` directive later would require a hash or nonce for that script.

**Injection.** The payload is inserted into the request with `encodeURIComponent`, and the generated description is assigned via the `alt` *property* rather than parsed as HTML, so input cannot break out of either context.

**No secrets in the repository.** The service needs no API key, so there is no credential to leak. `.gitignore` nonetheless excludes `.env` files to prevent one being added by accident later.

---

## Browser support

Any current version of Chrome, Edge, Firefox or Safari. The floor is set by `AbortSignal.timeout()`: Chrome/Edge 103+, Firefox 100+, Safari 16+ (2022 and later). `fetch`, `URL.createObjectURL` and CSS custom properties are all older than that.

---

## Known limitations

- Requires network access and depends on the availability of a third-party service.
- The generated code itself is always black on white at a fixed size and error-correction level — the UI palettes restyle the page, not the QR image. The goQR API supports `size`, `ecc`, `color` and `bgcolor` parameters that are not currently exposed.
- Output is PNG only, though the API can also return SVG, EPS and PDF via `format`.
- No history of previously generated codes; each generation replaces the last.

---

## License

No license has been declared for this repository. Add a `LICENSE` file to state the terms under which the code may be reused.
