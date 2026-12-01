"use strict";

// QR Code Generator — a thin interface over the public goQR service (https://goqr.me/api/).

const API = "https://api.qrserver.com/v1/create-qr-code/";
const SIZE = 300;
const MARGIN = 10;
const TIMEOUT_MS = 15000;

const form = document.getElementById("qr-form");
const input = document.getElementById("qr-text");
const submit = document.getElementById("qr-submit");
const preview = document.getElementById("qr-preview");
const image = document.getElementById("qr-image");
const statusEl = document.getElementById("qr-status");
const actions = document.getElementById("qr-actions");
const download = document.getElementById("qr-download");
const reset = document.getElementById("qr-reset");
const themeToggle = document.getElementById("theme-toggle");
const swatches = document.querySelectorAll(".swatch");

// Keys and palette names must match the bootstrap script in index.html.
const THEME_KEY = "qr-theme";
const PALETTE_KEY = "qr-palette";
const PALETTES = ["indigo", "emerald", "amber"];
const DEFAULT_PALETTE = "indigo";
const MODES = ["dark", "light"];
const CYCLE_MS = 10000;

const root = document.documentElement;
const prefersLight = window.matchMedia("(prefers-color-scheme: light)");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let objectUrl = null;
let cycleTimer = null;
let autoCycle = false;

// ---------- QR generation ----------

function setStatus(message, kind) {
    statusEl.textContent = message;
    statusEl.hidden = !message;
    statusEl.className = "status" + (kind ? ` status--${kind}` : "");
}

// The disabled attribute, not a pointer-events rule, is what stops a keyboard resubmit.
function setBusy(busy) {
    submit.disabled = busy;
}

function shake() {
    input.classList.add("error");
    setTimeout(() => input.classList.remove("error"), 600);
}

function describeFailure(error) {
    // Strictly === false: a missing onLine must not be read as "offline".
    if (navigator.onLine === false) return "You appear to be offline.";
    if (error.name === "TimeoutError") return "The QR service took too long to respond. Try again.";
    return `Couldn't reach the QR service (${error.message}).`;
}

// removeAttribute rather than src = "", which would resolve to the page URL and re-request it.
function clearResult() {
    if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
    }
    image.removeAttribute("src");
    image.alt = "";
    download.removeAttribute("href");
    preview.classList.remove("is-visible");
    actions.hidden = true;
}

async function generate(text) {
    const url = `${API}?size=${SIZE}x${SIZE}&margin=${MARGIN}&data=${encodeURIComponent(text)}`;

    setStatus("Generating…", "busy");
    setBusy(true);

    try {
        // Without a timeout a hung request would leave the form disabled forever.
        const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) throw new Error(`service responded ${response.status}`);

        // goQR answers malformed requests with text/plain, which would become a broken <img>.
        const type = response.headers.get("Content-Type") || "";
        if (!type.startsWith("image/")) throw new Error("service did not return an image");

        // A blob rather than a direct img.src: failures are catchable, and one URL backs both preview and download.
        const blob = await response.blob();

        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(blob);

        image.src = objectUrl;
        image.alt = `QR code for ${text}`;
        download.href = objectUrl;

        preview.classList.add("is-visible");
        actions.hidden = false;
        setStatus("");
    } catch (error) {
        clearResult();
        setStatus(describeFailure(error), "error");
    } finally {
        setBusy(false);
    }
}

form.addEventListener("submit", (event) => {
    event.preventDefault();

    const text = input.value.trim();
    if (!text) {
        shake();
        setStatus("Enter some text or a URL first.", "error");
        return;
    }

    generate(text);
});

reset.addEventListener("click", () => {
    clearResult();
    setStatus("");
    input.value = "";
    input.focus();
});

input.addEventListener("input", () => {
    if (statusEl.classList.contains("status--error")) setStatus("");
});

window.addEventListener("pagehide", () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
});

// ---------- Theme: day / night mode plus a colour palette ----------

// localStorage throws in some private-browsing modes, so every access is guarded.
function read(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function write(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Persisting is a nicety; the controls still work for this session.
    }
}

// Null means no explicit choice has been made, which is what keeps the OS in charge.
function storedMode() {
    const value = read(THEME_KEY);
    return value === "light" || value === "dark" ? value : null;
}

function storedPalette() {
    const value = read(PALETTE_KEY);
    return PALETTES.includes(value) ? value : null;
}

function osMode() {
    return prefersLight.matches ? "light" : "dark";
}

function activeMode() {
    return root.getAttribute("data-theme") || osMode();
}

function applyMode(mode) {
    root.setAttribute("data-theme", mode);
    themeToggle.title =
        mode === "dark" ? "Night theme — switch to day" : "Day theme — switch to night";
}

function applyPalette(palette) {
    root.setAttribute("data-palette", palette);
    swatches.forEach((swatch) => {
        const selected = swatch.getAttribute("data-palette") === palette;
        swatch.setAttribute("aria-pressed", String(selected));
    });
}

themeToggle.addEventListener("click", () => {
    const next = activeMode() === "dark" ? "light" : "dark";
    applyMode(next);
    write(THEME_KEY, next);
    stopCycle();
});

swatches.forEach((swatch) => {
    swatch.addEventListener("click", () => {
        const palette = swatch.getAttribute("data-palette");
        applyPalette(palette);
        write(PALETTE_KEY, palette);
        stopCycle();
    });
});

// Track the OS only while no explicit mode has been chosen.
prefersLight.addEventListener("change", () => {
    if (!storedMode()) applyMode(osMode());
});

// ---------- Automatic theme cycling ----------

// Walks all six mode x palette combinations, changing palette each step and mode every third.
function nextTheme() {
    const modeIndex = Math.max(0, MODES.indexOf(activeMode()));
    const hueIndex = Math.max(0, PALETTES.indexOf(root.getAttribute("data-palette")));
    const step = (modeIndex * PALETTES.length + hueIndex + 1) % (MODES.length * PALETTES.length);
    return {
        mode: MODES[Math.floor(step / PALETTES.length)],
        palette: PALETTES[step % PALETTES.length],
    };
}

// Deliberately does not persist: cycling must not overwrite the mode and palette the user chose.
function advanceTheme() {
    const next = nextTheme();
    applyMode(next.mode);
    applyPalette(next.palette);
}

function armTimer() {
    disarmTimer();
    cycleTimer = setInterval(advanceTheme, CYCLE_MS);
}

function disarmTimer() {
    if (cycleTimer !== null) {
        clearInterval(cycleTimer);
        cycleTimer = null;
    }
}

// Skipped under a reduced-motion preference, since it is an unprompted colour change.
function startCycle() {
    if (prefersReducedMotion.matches) return;
    autoCycle = true;
    armTimer();
}

// Touching any theme control hands control back to the user for the rest of the session.
function stopCycle() {
    autoCycle = false;
    disarmTimer();
}

// A background tab should not keep repainting.
document.addEventListener("visibilitychange", () => {
    if (document.hidden) disarmTimer();
    else if (autoCycle) armTimer();
});

// The bootstrap script already set both attributes; this syncs the tooltip and swatch states.
applyMode(storedMode() || osMode());
applyPalette(storedPalette() || DEFAULT_PALETTE);
startCycle();
