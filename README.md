# QR Code Generator

## Application Overview

A single-page web application that turns any text or URL into a scannable QR
code and offers it as a downloadable PNG. Codes are rendered by the public goQR
service; the page itself is a static front end over that API, with no backend,
no build step and no third-party code.

## Key Features

- **Generate a QR code** from any text or URL, rendered at 300 × 300 px.
- **Download as PNG** and **Reset**, both driven from the same in-memory blob.
- **Day and night themes** plus three colour palettes (indigo, emerald, amber),
  each persisted in `localStorage`.
- **Automatic theme cycling** — the page walks all six theme-and-palette
  combinations every ten seconds until the visitor touches any theme control, at
  which point it stops for the session. Skipped entirely under
  `prefers-reduced-motion`.
- **No flash of the wrong theme** — a small bootstrap script resolves the stored
  mode and palette before first paint.
- **Request timeout** — a hung request is aborted after 15 seconds rather than
  leaving the form disabled indefinitely.
- **Distinct failure messages** for offline, timeout, a non-OK response, and a
  response that is not an image.
- **Stable layout** — the result panel keeps its size whether empty or filled,
  so revealing a code shifts nothing on the page.
- **Accessible** — labelled form controls, `role="status"` with `aria-live` for
  progress and errors, `aria-pressed` on the palette swatches, and a
  `<noscript>` notice.
- **Restricted egress** via a Content Security Policy limiting `connect-src` to
  the QR service.

## Technology Stack

| Layer | Technology |
|---|---|
| Markup | HTML5, inline SVG icons |
| Styling | CSS3 — custom properties, attribute selectors for theming, `clamp()` |
| Logic | Vanilla JavaScript (ES2020+), strict mode |
| Browser APIs | `fetch`, `AbortSignal.timeout`, `URL.createObjectURL`, `localStorage`, `matchMedia`, Page Visibility |
| External service | [goQR](https://goqr.me/api/) — `api.qrserver.com` |
| Dependencies | None |
| Build tooling | None |

## Technical Implementation

**Blob-backed images.** Rather than assigning the API URL straight to
`img.src`, the response is fetched, validated and converted to a blob, and one
object URL backs both the preview and the download link. This makes failures
catchable in JavaScript — a direct `src` assignment only surfaces an opaque
`onerror` — and gives the download a real file rather than a cross-origin
navigation. Object URLs are revoked when replaced, when the result is cleared,
and on `pagehide`, so nothing leaks.

**Response validation.** A non-OK status throws, and the `Content-Type` is
checked to start with `image/`: goQR answers malformed requests with
`text/plain`, which would otherwise become a broken image. Every request carries
`AbortSignal.timeout(15000)`.

**Failure classification.** `describeFailure()` distinguishes offline (checked
as `navigator.onLine === false`, strictly, so a missing property is not read as
offline), a `TimeoutError`, and everything else, which reports the underlying
message.

**Theme bootstrap.** Mode and palette are resolved by an inline script in
`<head>` that reads `localStorage` and stamps `data-theme` and `data-palette` on
`<html>` before the stylesheet paints, so a saved choice never flashes. The main
script then re-reads the same keys to sync the toggle tooltip and swatch
`aria-pressed` states. Storage access is guarded throughout, since
`localStorage` throws in some private-browsing modes.

**System preference tracking.** A `prefers-color-scheme` change updates the mode
only while no explicit choice has been stored — storing `null` is what keeps the
operating system in charge.

**Automatic cycling.** `nextTheme()` treats the current mode and palette as a
single index into the six combinations and advances by one, changing palette each
step and mode every third. Cycling deliberately does not persist, so it cannot
overwrite a chosen theme, and the interval is disarmed while the tab is hidden.

**Input handling.** Empty submissions are blocked with a shake animation and a
message. Resubmission during a request is prevented with the `disabled`
attribute rather than a `pointer-events` rule, so a keyboard resubmit is also
stopped.

## Installation & Execution

No dependencies and no build. An internet connection is required, since codes
are rendered by a remote service.

```bash
# Serve it (recommended — the context the CSP is written for)
npx serve .                      # or: python3 -m http.server 8000
```

Opening `index.html` directly also works.

To deploy, publish the directory as a static site; no configuration is needed.

---

## API reference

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
