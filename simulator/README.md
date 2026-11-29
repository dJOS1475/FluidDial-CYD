# FluidDial-CYD UI Simulator

A browser-based simulator for the FluidDial-CYD pendant's **new UI** (the
per-screen `src/screens/*` build, env `cyd_new_ui`). It lets you iterate on the
UI without flashing a physical pendant — every screen, touch target, encoder
behaviour and navigation path is reproduced in JavaScript.

It runs entirely client-side (no build step, no toolchain) and lives in this
isolated `simulator/` folder so it never touches the firmware build.

## Running it

**Recommended — live reload.** A tiny zero-dependency dev server watches every
file under `simulator/` and auto-refreshes the browser whenever you edit a
screen `.js`, the CSS, or `index.html`:

```bash
python3 simulator/dev_server.py 8777   # then open http://localhost:8777
```

Edit any file → the page reloads itself, and you stay on the same screen with
the same simulated state (it's snapshotted to `sessionStorage`). Hit **Reset
state** in the bench panel to clear that and start fresh.

**Plain static** also works (no live reload) — any static server, or open
`simulator/index.html` directly (file:// is fine):

```bash
python3 -m http.server 8777 --directory simulator
```

If you use Claude Code's preview, a launch config is already provided
(`.claude/launch.json`, server name `simulator`) and it uses the live-reload
server.

## Using it

- **Touch** — click anywhere on the screen; taps hit the same rectangles the
  firmware's `handle*Touch()` functions test.
- **Encoder / handwheel** — drag the silver knob, scroll over it, use the
  **−/＋** buttons, or the **arrow keys**. Emits the same encoder deltas the
  firmware's `handleEncoderDelta()` consumes (jog, spindle RPM dial, probe
  field adjust, feed/spindle override, FluidNC screen rotate).
- **Buttons** — the red/yellow/green hardware buttons (E-Stop / Pause /
  Cycle-Start). *These are sim approximations* — the real button handler lives
  in `ardmain.cpp`, which isn't ported; they log the realtime byte they'd send.
  **Hold red for 5 s** to power off, as on the device: the shutdown screen,
  then dark. Only the red button wakes it, and waking is a full reboot. Pick
  **Powering Off** in the Screen dropdown to view the shutdown screen directly.
- **Bench panel (right)** — drives the simulated machine + comms state a real
  FluidNC controller and the pendant hardware would supply: connection/link
  state, transport (**UART** wired or **ESP-NOW** wireless), machine status
  (`Idle`, `Run`, `Alarm:n`, …), axis count, units, work/machine positions,
  feed & spindle, and current job + progress. Change any control and the
  active screen repaints.
- **Wireless pendant (ESP-NOW)** bench section — signal strength (dBm, shown
  as bars), link up, pairing state, radio ready, battery % and charging. The
  title-bar signal and battery icons, and screen sleep, exist only on a
  wireless pendant — exactly as in the firmware — so set **Transport** to
  ESP-NOW to see them. The signal bars are sampled every 500 ms from the
  simulated radio, as Core 0 does on the device.
- **Controller network** bench section — what FluidNC reports about its own
  network: WiFi station, wired Ethernet (link up / down / type only) or none,
  plus its SSID and IP.
- **Boot logo** — a fresh tab opens on the boot screen, as the pendant does:
  the logo held for 10 s (`delay_ms(10000)` in `ardmain.cpp`), then the main
  menu; a tap or knob turn skips ahead. Pick **Boot Logo** in the Screen
  dropdown to keep it on screen for inspection, or press **Boot** to replay a
  real boot. The image is `data/fluid_dial.png`, which `sync.py` copies into
  `img/`, so it is always the logo the firmware ships. A live-reload skips it.
- **v2.4.0 look** — the framed title bar (per-screen icon; signal + battery,
  or a plug on a wired pendant), bevelled buttons with icons and FreeSansBold
  text are ported from `src/screens/ui_style.cpp` into `js/uistyle.js`. Fonts
  are rendered from LovyanGFX's own FreeSansBold and Font2 tables
  (`gen_fonts.py` → `js/gfxfonts.js`). The firmware swaps `setTextSize()` for
  `uiText()`; the sim models that in the renderer (`lgfx.js`, `UI_THEME`), so
  the screen ports keep their `setTextSize()` calls.
- **Probe 3D view** — replays a probe routine's real G-code in 3D. Pick a routine
  and press **Run** (Link must be connected), or run one from the pendant as usual
  (Probe → routine → Probe → Confirm); every `runProbe*()` call is captured.
  `js/probe3d.js` interprets the lines against a virtual workpiece that matches the
  routine and probe type (stock, touch plate, bore, round or rectangular boss,
  gauge block) with a ball of the tip radius, or a point tool for the plates.
  `G38.2` stops at first contact plus 0.25 mm of deceleration overshoot, so you
  can see each move, every touch point and the zero error the routine leaves.
  A travel move into the work, or Alarm 4/5, is shown in red. Drag to rotate,
  scroll to zoom. It needs three.js from cdnjs; offline, the panel says so and the
  rest of the sim still works.
- **Controller Log (bottom)** — every G-code line, realtime override and
  request the UI emits (`send_line`, `fnc_realtime`, file/macro requests).

## How faithful is it?

This is a **pixel-faithful re-implementation**, not the compiled firmware, but
it's built to reproduce hardware rendering quirks — especially **text sizing,
overflow and clipping**:

- **Real fonts.** `js/font.js` embeds the actual Adafruit GLCD 5×7 bitmap (the
  same table LovyanGFX uses as its built-in Font 0), and `js/gfxfonts.js` holds
  LovyanGFX's FreeSansBold 9/12/18pt and Font2 tables, extracted from its own
  headers by `gen_fonts.py`. Metrics, cursor placement and the lack of word
  wrapping match the device, so a string that's too wide for its panel
  overflows and gets clipped exactly as it does on the panel.
- **No anti-aliasing.** `js/lgfx.js` renders at 1:1 device pixels and rasterises
  every primitive with integer fills. `fillRoundRect` / `drawRoundRect` /
  circles use the Adafruit-GFX midpoint algorithms, so corner pixels land where
  they do on hardware. The canvas is CSS-upscaled with nearest-neighbour, so
  you see the actual LCD pixel grid.
- **Hard 240×320 clipping.** Anything drawn past the panel edge is cut off here
  too.
- **Exact colours.** Colour constants are the firmware's raw RGB565 values
  (`js/colors.js`), converted to CSS the same way the panel converts them.

What it does **not** model: the real touch-controller calibration/jitter, exact
LovyanGFX sprite double-buffering (the sim always takes the direct-draw path,
which is what the firmware falls back to under heap pressure — visually
identical), FreeRTOS timing, and the actual button-handler logic in
`ardmain.cpp`.

## Layout / structure

```
simulator/
  index.html            page shell: chassis, screen canvas, buttons, wheel, bench, log
  css/style.css         chassis + bench styling
  js/
    colors.js           RGB565 constants  (mirrors cnc_pendant_config.h + screen_probe.h)
    font.js             Adafruit GLCD 5×7 bitmap font (= LovyanGFX Font 0)
    gfxfonts.js         FreeSansBold + Font2 tables (generated by gen_fonts.py)
    lgfx.js             LovyanGFX-compatible canvas engine (no AA, real metrics)
    state.js            machine/jog/probe/... state  (mirrors pendant_shared.h structs)
    stubs.js            platform/comms stand-ins (send_line, ESP, transport constants, NVS via localStorage)
    helpers.js          drawButton/drawTitle + probe helpers (CNC_Pendant_UI.cpp, screen_probe.cpp)
    uistyle.js          title bar, 3D buttons, icons, panels, text centring (screens/ui_style.cpp)
    screens/*.js        one file per screen, a direct port of each src/screens/screen_*.cpp
    controls.js         the bench control panel
    sim.js              screen routing + touch/encoder dispatch (ports CNC_Pendant_UI.cpp)
    probe3d.js          3D replay of the probe routines' G-code (bench tool, not a port)
```

## Keeping it in sync with the firmware

Each `js/screens/<name>.js` is a near-line-for-line port of the matching
`src/screens/screen_<name>.cpp`, using the same coordinates, colours and touch
rectangles. Two helpers keep the sim aligned with firmware code changes:

### `sync.py` — trigger an update from firmware code

```bash
python3 simulator/sync.py            # regen colours + report what drifted
python3 simulator/sync.py --accept   # ...and mark firmware as reviewed
```

- **Colours are regenerated automatically.** It re-reads the colour `#define`s
  from `src/cnc_pendant_config.h` and `src/screens/screen_probe.h` and rewrites
  the generated block in `js/colors.js`. Tweak a colour in the firmware → it
  shows up in the sim with zero manual work. (Don't hand-edit between the
  `// === BEGIN/END GENERATED COLORS ===` markers.)
- **Screen logic can't be auto-transpiled**, so instead `sync.py` tracks a
  content hash of every firmware screen file and reports exactly which ones
  changed since the last `--accept` — i.e. which JS ports you need to update,
  paired with their file paths. After you update the port(s), run
  `--accept` to clear the report.

### Live, while the dev server runs

When you run `dev_server.py`, it also **watches the firmware files** under
`src/`. Edit a `screen_*.cpp` (or the colour headers) and:

- colours regenerate and the page reloads automatically, and
- a **banner** appears at the top of the sim listing exactly which firmware
  files changed and which JS port each one feeds — so you always know when a
  sim screen has fallen behind the firmware. Run `python3 simulator/sync.py
  --accept` once you've reconciled them and the banner clears.

### Typical workflow

1. Prototype a layout change in the JS port and check it in the sim (live reload).
2. Mirror the same coordinate changes into the matching `src/screens/screen_*.cpp`.
   (Colour changes only need to be made in the firmware — `sync.py` pulls them
   into the sim.)
3. `python3 simulator/sync.py --accept` to record that the port matches.

Because both sides use the same constants and metrics, a layout that fits in the
sim fits on the device (and one that overflows in the sim overflows there too).

Persistent settings (probe config, jog prefs) are saved to `localStorage`;
**Reset state** in the bench panel clears them and reloads. The firmware-sync
baseline lives in `simulator/.sync_manifest.json`.
