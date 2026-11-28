/*
 * state.js — the pendant's runtime state, mirrored from the structs in
 * src/screens/pendant_shared.h.  These are plain globals (like the firmware's
 * extern objects) so every screen port and the control panel share them.
 */

// ===== Axis count — the single source of truth (firmware: pendant_shared.h) =====
// GrblParser reports up to 6 axes.  Every axis-indexed array is sized from this
// and every axis loop bounded by it; per-screen { "X","Y","Z","A" } tables are
// exactly what let a 5/6-axis controller run off the end and panic the firmware.
const PENDANT_MAX_AXES = 6;
const AXIS_NAMES = ["X", "Y", "Z", "A", "B", "C"];

// ===== Screen enum (order matches PendantScreen in pendant_shared.h) =====
const PSCREEN_BOOT          = "BOOT";        // sim-only: the boot logo, as setup() shows it
const PSCREEN_POWER_OFF     = "POWER_OFF";   // sim-only: the HwEvent::POWER_OFF shutdown screen
const PSCREEN_MAIN_MENU     = "MAIN_MENU";
const PSCREEN_STATUS        = "STATUS";
const PSCREEN_JOG_HOMING    = "JOG_HOMING";
const PSCREEN_PROBING_WORK  = "PROBING_WORK";
const PSCREEN_PROBE         = "PROBE";
const PSCREEN_PROBE_CFG_3D  = "PROBE_CFG_3D";
const PSCREEN_PROBE_CFG_PLATE = "PROBE_CFG_PLATE";
const PSCREEN_PROBE_Z       = "PROBE_Z";
const PSCREEN_PROBE_CORNER  = "PROBE_CORNER";
const PSCREEN_PROBE_BORE    = "PROBE_BORE";
const PSCREEN_PROBE_BOSS    = "PROBE_BOSS";
const PSCREEN_FEEDS_SPEEDS  = "FEEDS_SPEEDS";
const PSCREEN_SPINDLE_CONTROL = "SPINDLE_CONTROL";
const PSCREEN_MACROS        = "MACROS";
const PSCREEN_SD_CARD       = "SD_CARD";
const PSCREEN_FLUIDNC       = "FLUIDNC";
const PSCREEN_CONNECTION       = "CONNECTION";
const PSCREEN_ESPNOW_PAIR      = "ESPNOW_PAIR";
const PSCREEN_ESPNOW_MACHINES  = "ESPNOW_MACHINES";
const PSCREEN_SLEEP         = "SLEEP";   // hidden — display blank after idle; touch-to-wake

// ===== Machine state =====
const pendantMachine = {
  status: "N/C",
  currentFile: "",
  jobPercent: 0,
  // Canonical per-axis positions, named for FluidNC's own status-report terms
  // so they cannot be read the wrong way round. Previously pos[] (work) and
  // work[] (machine) plus a parallel set of posX../workX.. scalars — that
  // inversion swapped both Work Area DRO panels in v2.2.2.
  wpos: [0, 0, 0, 0, 0, 0],   // WPos — work coordinates (DRO)
  mpos: [0, 0, 0, 0, 0, 0],   // MPos — machine coordinates
  feedRate: 0,
  spindleRPM: 0,
  feedOverride: 100,
  spindleOverride: 100,
  spindleDir: "Fwd",
  spindleRunning: false,
  displayRotation: "Normal",
  rotation: 2,
  spindleMaxRPM: 24000,
  spindleMinRPM: 0,
  fluidDialVersion: "v2.4.2",
  // Empty until a [VER:] report arrives — a plausible-looking default rendered
  // exactly like a real reading.  Screens show "---" while empty, as for IP/SSID.
  fluidNCVersion: "",
  baudRate: "1000000",
  port: "UART0",
  connectionStatus: "N/C",
  freeHeap: 148000,
  // Clamped to PENDANT_MAX_AXES — never index an array with a raw value.
  numAxes: 3,
  inInches: false,
  workCoordSystem: "G54",
  ipAddress: "---",
  wifiSSID: "---",
  // From the controller's $I "Mode=" line — "Ethernet", "STA", "AP", "No Wifi".
  // netStatus is that line's Status field ("Link up"/"Link down" on Ethernet).
  netMode: "",
  netStatus: "",
  rotationDirty: false,
  batteryPercent: -1,
  batteryMv: 0,
  batteryCharging: false,
  linkSignalBars: -1,
};

const pendantJog = {
  selectedAxis: 0,
  homingAxis: -1,
  increment: 1.0,          // matches selectedIncrement (slot 2 = 1 mm)
  selectedIncrement: 2,    // slots are 0.01 / 0.1 / 1 / dial
  // Slot 3 of the increment row is a dial box holding the coarse increments
  // (10/50/100 mm, .5/2.0/4.0 in); coarseIdx picks which one.
  coarseIdx: 0,
  incDialMode: false,
  speedDialMode: false,
  jogSpeedMm: 5000,
  jogSpeedIn: 200,
  maxFeedRate: 10000,
  maxTravel: [0, 0, 0, 0],
  homingDirMask: -1,   // $23 homing direction mask; -1 = unknown (see sim.js jog clamp)
  // MPos the switch is assigned on homing (homing/mpos_mm), 0 = FluidNC default.
  // Anchors the jog-clamp envelope — see the note in sim.js.
  homeMpos: [0, 0, 0, 0],
};

const pendantSdCard = {
  selectedFile: 0,
  scrollOffset: 0,
  files: [],
  isDir: [],       // parallel to files[]; index 0 may be the synthesised ".." row
  curPath: "/sd",  // directory currently listed
  dirLevel: 0,     // 0 = at /sd; >0 means ".." is offered
  listGen: 0,      // bumped per request; replies tagged with a stale value are dropped
  fileCount: 0,
  totalFiles: 0,   // what the controller reported BEFORE the cap; > fileCount => list truncated
  loading: false,
  pendingRun: false,
  loadedFile: "",
  loadFailed: false,
  loadStartMs: 0,
};

const pendantMacros = {
  content: [],
  filename: [],
  count: 0,
  scrollOffset: 0,
  selected: -1,
  loading: true,
  pendingRun: false,
  cacheValid: false,
  loadFailed: false,
  loadStartMs: 0,
};

const pendantSpindle = {
  selectedPreset: 1,
  directionFwd: true,
  dialMode: false,
  targetRPM: 0,
};

const pendantFeeds = {
  selectedFeedOverride: 2,
  selectedSpindleOverride: 2,
  dialMode: 0,
};

const pendantProbing = {
  selectedCoordSystem: "G54",
  selectedCoordIndex: 0,
};

const pendantProbeV2 = {
  probeTypeIdx: 0,
  probeRate: 150.0,
  seekRate: 500.0,
  retractDist: 5.0,
  maxZTravel: 40.0,
  homeSeek: [0, 0, 0],   // controller homing seek X/Y/Z (mm/min, 0 = unknown) -> probe travel feed
  ballDia: 2.0,
  deflection: 0.0,
  plateThick: 10.0,
  plateWidth: 50.0,
  plateOffX: 0.0,
  plateOffY: 0.0,
  cornerIdx: 0,
  axesIdx: 0,
  cornerDepth: 5.0,
  cornerOver: 2.0,
  cornerRetXY: 3.0,
  boreDia: 60.0,
  boreDepth: 8.0,
  boreOffset: 5.0,
  borePasses: 2,
  bossDia: 60.0,
  bossDepth: 5.0,
  bossClear: 5.0,
  bossPasses: 2,
  bossRect: false,   // false = circular boss, true = rectangular (X size + Y size)
  bossSizeY: 60.0,   // mm — rect-boss Y size (X size reuses bossDia)
  calGaugeWidth: 50.8,  // mm — deflection-cal reference (2" face of a 1-2-3 block)
  calState: 0,          // 0 idle, 1 running, 2 result, 3 error
  calResult: 0.0,       // measured deflection pending Apply
  calStartMs: 0,
  focusedField: -1,
  confirmActive: false,
  returnScreen: PSCREEN_PROBE,
  dialAccelCount: 0,
  dialLastMs: 0,
};

// Connection flags — set by the control panel (Core 0 callbacks in firmware).
let pendantConnected = false;
let pendantSynced = false;

// Current screen.
let currentPendantScreen = PSCREEN_MAIN_MENU;

// ===== Shared sprite stubs =====
// The firmware double-buffers some panels into LGFX sprites.  In the sim we
// always take the screens' "direct draw" fallback path (which draws to the
// same absolute coordinates and is visually identical, with no flicker on a
// canvas).  These stubs make getBuffer() return null so that path is chosen.
const _spriteStub = {
  getBuffer: () => null,
  createSprite() {},
  deleteSprite() {},
  fillSprite() {},
  pushSprite() {},
};
const spriteAxisDisplay = _spriteStub;
const spriteValueDisplay = _spriteStub;
const spriteStatusBar = _spriteStub;
const spriteFileDisplay = _spriteStub;

function allocPanelSprite() {
  return false;
}
function releasePanelSprites() {}

// beginPanelSprite/endPanelSprite: take the direct-draw branch — return the
// display and place drawing at the on-screen (px,py).  Matches the firmware's
// allocation-failure fallback exactly.
// JS convenience wrapper used by the screen ports in place of the firmware's
// `LovyanGFX* g = beginPanelSprite(w,h,ox,oy,px,py)` (which uses C++ output
// params).  Always direct-draws onto `display` at (px,py).
function panel(w, h, px, py) {
  return { g: display, ox: px, oy: py };
}
