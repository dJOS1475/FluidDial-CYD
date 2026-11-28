/*
 * controls.js — the side "bench" panel that drives the simulated machine and
 * comms state (the things a real FluidNC controller + the pendant hardware
 * would supply).  Changing any control updates the shared state globals and
 * repaints the active screen, so you can see how the UI reacts to live data.
 */

const _ctl = {}; // id -> element

function _el(tag, props = {}, children = []) {
  const e = document.createElement(tag);
  for (const k in props) {
    if (k === "class") e.className = props[k];
    else if (k === "html") e.innerHTML = props[k];
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), props[k]);
    else e.setAttribute(k, props[k]);
  }
  for (const c of [].concat(children)) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  return e;
}

function _row(label, input) {
  return _el("label", { class: "ctl-row" }, [_el("span", { class: "ctl-label" }, label), input]);
}

function _select(id, options, onchange) {
  const s = _el("select", { id, onchange });
  for (const o of options) {
    const opt = _el("option", { value: o.v }, o.t);
    s.appendChild(opt);
  }
  _ctl[id] = s;
  return s;
}

function _num(id, step, onchange) {
  const i = _el("input", { id, type: "number", step: String(step), oninput: onchange });
  _ctl[id] = i;
  return i;
}

function _range(id, min, max, step, oninput) {
  const i = _el("input", { id, type: "range", min: String(min), max: String(max), step: String(step), oninput });
  _ctl[id] = i;
  return i;
}

function _check(id, onchange) {
  const i = _el("input", { id, type: "checkbox", onchange });
  _ctl[id] = i;
  return i;
}

function applyLink() {
  const v = _ctl["link"].value;
  if (v === "off") {
    pendantConnected = false; pendantSynced = false;
    pendantMachine.connectionStatus = "N/C";
    pendantMachine.status = "N/C";
  } else if (v === "connecting") {
    pendantConnected = false; pendantSynced = false;
    pendantMachine.connectionStatus = "Connecting";
  } else {
    pendantConnected = true; pendantSynced = true;
    pendantMachine.connectionStatus = "Connected";
    if (pendantMachine.status === "N/C") pendantMachine.status = _ctl["status"].value;
  }
  syncControlsFromState();
  drawCurrentPendantScreen();
}

function repaint() { drawCurrentPendantScreen(); }

function buildControls() {
  const root = document.getElementById("controls");
  root.innerHTML = "";

  // -- Navigation --
  root.appendChild(_el("h3", {}, "View"));
  const screenOpts = Object.keys(SCREEN_LABELS).map((k) => ({ v: k, t: SCREEN_LABELS[k] }));
  root.appendChild(_row("Screen", (() => {
    const s = _select("ctl-screen", screenOpts, (e) => navigateTo(e.target.value));
    return s;
  })()));

  // -- Connection --
  root.appendChild(_el("h3", {}, "Connection"));
  root.appendChild(_row("Link", _select("link", [
    { v: "off", t: "Disconnected (N/C)" }, { v: "connecting", t: "Connecting" }, { v: "connected", t: "Connected" },
  ], applyLink)));
  // Sets the transport the device is RUNNING (and its stored choice).  The
  // Connection screen still models the real path: change it there and it
  // restarts to apply it.  The title-bar link and battery icons appear only on
  // a wireless pendant, so this is the switch that shows or hides them.
  root.appendChild(_row("Transport", _select("transport", [
    { v: COMMS_MODE_UART, t: "UART (wired)" }, { v: COMMS_MODE_ESPNOW, t: "ESP-NOW (wireless)" },
  ], (e) => {
    simTransport = simActiveTransport = e.target.value;
    if (e.target.value === COMMS_MODE_ESPNOW) pendantMachine.linkSignalBars = espnow_signal_bars();
    repaint();
  })));
  root.appendChild(_row("Status", _select("status", [
    "Idle", "Run", "Jog", "Hold:0", "Home", "Door:0", "Check", "Sleep", "Alarm:1", "Alarm:2", "Alarm:4", "Alarm:6", "N/C",
  ].map((s) => ({ v: s, t: s })), (e) => { pendantMachine.status = e.target.value; repaint(); })));

  // -- Machine --
  root.appendChild(_el("h3", {}, "Machine"));
  root.appendChild(_row("Axes", _select("axes", [{ v: "3", t: "3 (XYZ)" }, { v: "4", t: "4 (XYZA)" },
                     { v: "5", t: "5 (+B)" }, { v: "6", t: "6 (+C)" }],
    (e) => { pendantMachine.numAxes = +e.target.value; repaint(); })));
  root.appendChild(_row("Units", _select("units", [{ v: "mm", t: "mm (G21)" }, { v: "in", t: "inch (G20)" }],
    (e) => { pendantMachine.inInches = e.target.value === "in"; repaint(); })));
  root.appendChild(_row("WCS", _select("wcs", ["G54", "G55", "G56", "G57"].map((s, i) => ({ v: String(i), t: s })),
    (e) => { pendantProbing.selectedCoordIndex = +e.target.value; pendantProbing.selectedCoordSystem = ["G54", "G55", "G56", "G57"][+e.target.value]; repaint(); })));

  // -- Positions (machine / work) --
  // One field per axis up to PENDANT_MAX_AXES, writing the canonical arrays.
  root.appendChild(_el("h3", {}, "Position (work)"));
  AXIS_NAMES.forEach((ax, i) => {
    root.appendChild(_row(ax, _num("wpos" + ax, 0.1, (e) => {
      pendantMachine.wpos[i] = +e.target.value || 0;
      repaint();
    })));
  });
  root.appendChild(_el("h3", {}, "Position (machine)"));
  AXIS_NAMES.forEach((ax, i) => {
    root.appendChild(_row(ax, _num("mpos" + ax, 0.1, (e) => {
      pendantMachine.mpos[i] = +e.target.value || 0;
      repaint();
    })));
  });

  // -- Feeds / spindle --
  root.appendChild(_el("h3", {}, "Feeds / Spindle"));
  root.appendChild(_row("Feed rate", _num("feedRate", 10, (e) => { pendantMachine.feedRate = +e.target.value || 0; repaint(); })));
  root.appendChild(_row("Spindle RPM", _num("spindleRPM", 100, (e) => { pendantMachine.spindleRPM = +e.target.value || 0; repaint(); })));
  root.appendChild(_row("Max RPM", _num("spindleMaxRPM", 1000, (e) => { pendantMachine.spindleMaxRPM = +e.target.value || 0; repaint(); })));
  // Controller settings the probe routines read: homing seek rates (their G1
  // travel feed, fetched on Probe entry) and $110 (cap).  0 = not configured.
  ["X", "Y", "Z"].forEach((ax, i) => {
    root.appendChild(_row(`Homing seek ${ax}`, _num("homeSeek" + ax, 50, (e) => {
      simControllerCfg.homeSeek[i] = +e.target.value || 0;
      pendantProbeV2.homeSeek[i] = simControllerCfg.homeSeek[i];   // as if re-fetched
      repaint();
    })));
  });
  root.appendChild(_row("Max rate ($110)", _num("maxFeedRate", 500, (e) => { pendantJog.maxFeedRate = +e.target.value || 0; repaint(); })));

  // -- Job --
  root.appendChild(_el("h3", {}, "Job"));
  root.appendChild(_row("Current file", (() => {
    const i = _el("input", { id: "currentFile", type: "text", oninput: (e) => { pendantMachine.currentFile = e.target.value; repaint(); } });
    _ctl["currentFile"] = i; return i;
  })()));
  root.appendChild(_row("Progress %", _range("jobPercent", 0, 100, 1, (e) => { pendantMachine.jobPercent = +e.target.value; repaint(); })));

  // -- Wireless pendant (ESP-NOW transport only) --
  // Drives the simulated PeerLink (screens/espnow_stub.js) and the battery.
  // None of it shows on a wired (UART) pendant — switch Transport above.
  root.appendChild(_el("h3", {}, "Wireless pendant (ESP-NOW)"));
  root.appendChild(_row("Signal (dBm)", _range("rssi", -95, -40, 1, (e) => {
    simEspNow.rssi = +e.target.value;
    pendantMachine.linkSignalBars = espnow_signal_bars();   // don't wait for the 500 ms sample
    _ctl["rssiVal"].textContent = `${simEspNow.rssi} dBm = ${espnow_signal_bars()}/4`;
    repaint();
  })));
  root.appendChild(_row("", (() => { const e = _el("span", { id: "rssiVal", class: "ctl-note" }); _ctl["rssiVal"] = e; return e; })()));
  root.appendChild(_row("Link up", _check("espLink", (e) => { simEspNow.connected = e.target.checked; repaint(); })));
  root.appendChild(_row("Pairing", _select("espPair", [
    { v: "idle", t: "Idle" }, { v: "waiting", t: "Waiting for machine" },
    { v: "working", t: "Working / reconnecting" }, { v: "ok", t: "Paired OK" }, { v: "fail", t: "Failed" },
  ], (e) => { simEspNow.pairing = e.target.value; repaint(); })));
  root.appendChild(_row("Radio ready", _check("espRadio", (e) => { simEspNow.radioReady = e.target.checked; repaint(); })));
  root.appendChild(_row("Battery %", _range("battery", -1, 100, 1, (e) => { pendantMachine.batteryPercent = +e.target.value; repaint(); })));
  root.appendChild(_row("Charging", _check("charging", (e) => { pendantMachine.batteryCharging = e.target.checked; repaint(); })));

  // -- Controller network (what FluidNC reports about ITS network) --
  root.appendChild(_el("h3", {}, "Controller network"));
  // The controller's $I "Mode=" line decides this row: $network/type selects one
  // network type, so exactly one Mode= line ever arrives.
  root.appendChild(_row("Network", _select("netMode", [
    { v: "sta",     t: "WiFi station (STA)" },
    { v: "eth_up",  t: "Ethernet - link up" },
    { v: "eth_cfg", t: "Ethernet - type only, no status" },
    { v: "eth_down",t: "Ethernet - link down" },
    { v: "none",    t: "No Wifi" },
  ], (e) => {
    const v = e.target.value;
    if (v === "eth_up")        { pendantMachine.netMode = "Ethernet"; pendantMachine.netStatus = "Link up"; }
    // Degraded case: the pendant knows the type from $network/type but got no
    // link state or IP — i.e. $Ethernet/Status went unanswered too.
    else if (v === "eth_cfg")  { pendantMachine.netMode = "Ethernet"; pendantMachine.netStatus = "";
                                 pendantMachine.ipAddress = "---"; }
    else if (v === "eth_down") { pendantMachine.netMode = "Ethernet"; pendantMachine.netStatus = "Link down";
                                 pendantMachine.ipAddress = "---"; }   // link down sends no IP
    else if (v === "none")     { pendantMachine.netMode = "No Wifi";  pendantMachine.netStatus = "";
                                 pendantMachine.ipAddress = "---"; pendantMachine.wifiSSID = "---"; }
    else                       { pendantMachine.netMode = "STA";      pendantMachine.netStatus = "Connected"; }
    syncControlsFromState();
    repaint();
  })));

  root.appendChild(_row("SSID", (() => {
    const i = _el("input", { id: "ssid", type: "text", oninput: (e) => { pendantMachine.wifiSSID = e.target.value || "---"; repaint(); } });
    _ctl["ssid"] = i; return i;
  })()));
  root.appendChild(_row("FluidNC IP", (() => {
    const i = _el("input", { id: "ip", type: "text", oninput: (e) => { pendantMachine.ipAddress = e.target.value || "---"; repaint(); } });
    _ctl["ip"] = i; return i;
  })()));

  // -- Lists (SD card / macros) --
  // The pendant caps its SD list at SD_MAX_FILES and drops the rest, so these
  // values exercise every case: empty, a short last page, an exact fill, and a
  // listing the controller returned MORE of than the pendant can hold.
  root.appendChild(_el("h3", {}, "Lists"));
  root.appendChild(_row("SD files", _select("sdFiles", [
    { v: "0",   t: "0 (empty)" },
    { v: "7",   t: "7 (2 pages)" },
    { v: "23",  t: "23 (5 pages, short last)" },
    { v: "100", t: "100 (20 pages, exact)" },
    { v: "137", t: "137 (truncated to 100)" },
  ], (e) => {
    simSetSdFileCount(+e.target.value);
    if (currentPendantScreen === PSCREEN_SD_CARD) {
      pendantSdCard.scrollOffset = 0;
      pendantSdCard.selectedFile = 0;
      pendantSdCard.pendingRun   = false;
      pendantSdCard.loading      = true;
      pendantSdCard.loadFailed   = false;
      pendantSdCard.loadStartMs  = millis();
      request_file_list("/sd");
    }
    repaint();
  })));

  // Mock-up only: footer variant + folder-tree seed, so the layout options can
  // be compared side by side before one is chosen.
  root.appendChild(_row("SD source", _select("sdSource", [
    { v: "flat", t: "Flat list (no folders)" },
    { v: "tree", t: "Folder tree" },
  ], (e) => {
    simSdUseTree = e.target.value === "tree";
    pendantSdCard.curPath = "/sd"; pendantSdCard.dirLevel = 0;
    pendantSdCard.scrollOffset = 0; pendantSdCard.selectedFile = 0;
    pendantSdCard.pendingRun = false;
    request_file_list("/sd");
  })));

  root.appendChild(_row("Jump to folder", _select("sdJump", [
    { v: "/sd", t: "/sd (root)" },
    { v: "/sd/jobs", t: "/sd/jobs" },
    { v: "/sd/jobs/weekend", t: "/sd/jobs/weekend" },
    { v: "/sd/jobs/weekend/parts", t: "/sd/jobs/weekend/parts (deep)" },
    { v: "/sd/jobs/weekend/parts/revision_b_final", t: "...revision_b_final (very deep)" },
  ], (e) => {
    simSdUseTree = true;
    _ctl["sdSource"].value = "tree";
    pendantSdCard.curPath = e.target.value;
    pendantSdCard.dirLevel = e.target.value.split("/").filter(Boolean).length - 1;
    pendantSdCard.scrollOffset = 0; pendantSdCard.selectedFile = 0;
    pendantSdCard.pendingRun = false;
    request_file_list(e.target.value);
  })));

  // -- Actions --
  root.appendChild(_el("h3", {}, "Actions"));
  const actions = _el("div", { class: "ctl-actions" }, [
    _el("button", { type: "button", onclick: () => simBoot() }, "Boot"),
    _el("button", { type: "button", onclick: () => { drawCurrentPendantScreen(); } }, "Redraw"),
    _el("button", { type: "button", onclick: () => { simLog.length = 0; renderLog(); } }, "Clear log"),
    _el("button", { type: "button", onclick: resetSimState }, "Reset state"),
  ]);
  root.appendChild(actions);

  syncControlsFromState();
}

// Push current state values into the control widgets (used on boot and after
// the UI itself changes state, e.g. encoder jog, transport toggle).
function syncControlsFromState() {
  const set = (id, v) => { if (_ctl[id]) _ctl[id].value = v; };
  const chk = (id, v) => { if (_ctl[id]) _ctl[id].checked = v; };
  set("ctl-screen", currentPendantScreen);
  set("link", pendantConnected ? "connected" : pendantMachine.connectionStatus === "Connecting" ? "connecting" : "off");
  set("transport", comms_active_mode());
  set("status", pendantMachine.status);
  set("axes", String(pendantMachine.numAxes));
  set("units", pendantMachine.inInches ? "in" : "mm");
  set("wcs", String(pendantProbing.selectedCoordIndex));
  AXIS_NAMES.forEach((ax, i) => {
    set("wpos" + ax, pendantMachine.wpos[i]);
    set("mpos" + ax, pendantMachine.mpos[i]);
  });
  set("feedRate", pendantMachine.feedRate);
  set("spindleRPM", pendantMachine.spindleRPM);
  set("spindleMaxRPM", pendantMachine.spindleMaxRPM);
  ["X", "Y", "Z"].forEach((ax, i) => set("homeSeek" + ax, simControllerCfg.homeSeek[i]));
  set("maxFeedRate", pendantJog.maxFeedRate);
  set("currentFile", pendantMachine.currentFile);
  set("jobPercent", pendantMachine.jobPercent);
  set("battery", pendantMachine.batteryPercent);
  chk("charging", pendantMachine.batteryCharging);
  set("rssi", simEspNow.rssi);
  if (_ctl["rssiVal"]) _ctl["rssiVal"].textContent = `${simEspNow.rssi} dBm = ${espnow_signal_bars()}/4`;
  chk("espLink", simEspNow.connected);
  set("espPair", simEspNow.pairing);
  chk("espRadio", simEspNow.radioReady);
  set("sdFiles", String(simSdTotal));
  set("netMode", pendantMachine.netMode === "Ethernet"
                   ? ((pendantMachine.netStatus || "").startsWith("Link down") ? "eth_down"
                      : (pendantMachine.netStatus || "") === "" ? "eth_cfg" : "eth_up")
                 : pendantMachine.netMode === "No Wifi" ? "none" : "sta");
  set("ssid", pendantMachine.wifiSSID === "---" ? "" : pendantMachine.wifiSSID);
  set("ip", pendantMachine.ipAddress === "---" ? "" : pendantMachine.ipAddress);
}

function resetSimState() {
  localStorage.removeItem("sim.probe");
  localStorage.removeItem("sim.jog");
  sessionStorage.removeItem("sim.session");
  location.reload();
}
