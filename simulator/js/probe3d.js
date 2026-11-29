/* probe3d.js — 3D replay of the probe routines' real G-code.
 *
 * Not a firmware port: a bench tool.  Every runProbe*() call is wrapped so the
 * lines it sends are captured, then replayed by a small G-code interpreter
 * against a virtual workpiece that matches the routine and probe type:
 *   Z Surface  — flat stock (plus the touch plate when a plate type is chosen)
 *   XYZ Corner — a stock corner (plus the XYZ plate's top and side walls)
 *   Bore       — a block with a hole of the nominal diameter
 *   Boss       — a round or rectangular boss on a base
 *   Deflection Cal — a gauge block of the configured width
 * The probe is a ball of the tip radius (3D probe) or a point tool (plates).
 * G38.2 stops at first contact (plus a little deceleration overshoot) and
 * records #5061-#5063; non-probing moves that enter the material are flagged,
 * and a probe that starts triggered / never touches raises Alarm 4 / 5 — the
 * same failures the controller would report.  The result panel compares the
 * work zero the routine set with the true feature position.
 *
 * Needs three.js (loaded from cdnjs in index.html).  Without it the panel says
 * so and the rest of the sim is unaffected.
 */
(function () {
  "use strict";

  // ---------- capture ----------------------------------------------------
  const cap = { on: false, buf: [] };
  const _send = window.send_line;
  window.send_line = function (l) { if (cap.on) cap.buf.push(String(l)); return _send.apply(this, arguments); };

  const ROUTINES = {
    runProbeZ: "z", runProbeCorner: "corner", runProbeBore: "bore",
    runProbeBoss: "boss", runProbeCalibration: "cal",
  };
  const NAMES = { z: "Z Surface", corner: "XYZ Corner", bore: "Bore", boss: "Boss", cal: "Deflection Cal" };
  for (const fn in ROUTINES) {
    const orig = window[fn];
    if (typeof orig !== "function") continue;
    window[fn] = function () {
      cap.on = true; cap.buf = [];
      const snap = snapshot();
      try { return orig.apply(this, arguments); }
      finally {
        cap.on = false;
        if (cap.buf.length) show(ROUTINES[fn], cap.buf.slice(), snap);
      }
    };
  }

  function snapshot() {
    const p = pendantProbeV2;
    const is3D = probeIs3D();
    return {
      type: p.probeTypeIdx, is3D, r: is3D ? p.ballDia / 2 : 0,
      ballDia: p.ballDia, plateThick: p.plateThick, plateWidth: p.plateWidth,
      plateOffX: p.plateOffX, plateOffY: p.plateOffY,
      cornerIdx: p.cornerIdx, over: p.cornerOver,
      boreDia: p.boreDia, bossDia: p.bossDia, bossRect: p.bossRect, bossSizeY: p.bossSizeY,
      bossDepth: p.bossDepth, gauge: p.calGaugeWidth, probeRate: p.probeRate,
    };
  }

  // ---------- geometry (signed distance) ---------------------------------
  function sdBox(p, b) {   // b = {min:[..], max:[..]}
    const q = [0, 1, 2].map((i) => Math.max(b.min[i] - p[i], p[i] - b.max[i]));
    const out = Math.hypot(...q.map((v) => Math.max(v, 0)));
    return out + Math.min(Math.max(q[0], q[1], q[2]), 0);
  }
  function sdCyl(p, c) {   // vertical cylinder {cx,cy,r,z0,z1}
    const dx = Math.hypot(p[0] - c.cx, p[1] - c.cy) - c.r;
    const dz = Math.max(c.z0 - p[2], p[2] - c.z1);
    return Math.min(Math.max(dx, dz), 0) + Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
  }
  function sdPart(p, s) {
    if (s.kind === "box") return sdBox(p, s);
    if (s.kind === "cyl") return sdCyl(p, s);
    if (s.kind === "holed") return Math.max(sdBox(p, s), -sdCyl(p, s.hole));
    return 1e9;
  }
  const sdScene = (sc, p) => Math.min(...sc.parts.map((s) => sdPart(p, s)));
  const box = (x0, y0, z0, x1, y1, z1, col) => ({
    kind: "box", min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)],
    max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], col,
  });
  const STOCK = 0xb4b2a9, PLATE = 0xbc9a5c;

  function makeScene(kind, s) {
    const sc = { parts: [], start: [0, 0, 0], expect: {}, focus: [0, 0, 0], size: 40, r: s.r };
    if (kind === "z") {
      sc.parts.push(box(-30, -30, -20, 30, 30, 0, STOCK));
      let top = 0;
      if (!s.is3D) { sc.parts.push(box(-12, -12, 0, 12, 12, s.plateThick, PLATE)); top = s.plateThick; }
      sc.start = [0, 0, top + 8 + s.r];
      sc.expect = { Z: 0 };
      sc.focus = [0, 0, top]; sc.size = 34;
    } else if (kind === "corner") {
      const xd = s.cornerIdx === 0 || s.cornerIdx === 2 ? 1 : -1;
      const yd = s.cornerIdx === 0 || s.cornerIdx === 1 ? 1 : -1;
      sc.parts.push(box(0, 0, -15, 30 * xd, 30 * yd, 0, STOCK));
      let top = 0;
      const ex = s.is3D ? s.r : s.plateOffX, ey = s.is3D ? s.r : s.plateOffY;
      if (s.type === PROBE_TYPE_XYZPLATE) {
        const w = Math.max(s.plateWidth / 2, 12);
        sc.parts.push(box(-s.plateOffX * xd, -s.plateOffY * yd, 0, w * xd, w * yd, s.plateThick, PLATE));
        if (s.plateOffX > 0) sc.parts.push(box(-s.plateOffX * xd, -s.plateOffY * yd, -8, 0, w * yd, 0, PLATE));
        if (s.plateOffY > 0) sc.parts.push(box(-s.plateOffX * xd, -s.plateOffY * yd, -8, w * xd, 0, 0, PLATE));
        top = s.plateThick;
      }
      // Start just inside the corner: half the room Overshoot allows.
      const inset = Math.max(0.5, (s.over - Math.max(ex, ey)) * 0.5);
      sc.start = [inset * xd, inset * yd, top + 5 + s.r];
      sc.expect = { X: 0, Y: 0, Z: 0 };
      sc.focus = [4 * xd, 4 * yd, 0]; sc.size = 34;
    } else if (kind === "bore") {
      const R = s.boreDia / 2, h = R + 15;
      sc.parts.push({ kind: "holed", min: [-h, -h, -25], max: [h, h, 0], col: STOCK,
                      hole: { cx: 0, cy: 0, r: R, z0: -40, z1: 10 } });
      sc.start = [R * 0.12, -R * 0.08, -6];
      sc.expect = { X: 0, Y: 0 };
      sc.focus = [0, 0, -6]; sc.size = 2.2 * R + 30;
    } else if (kind === "boss") {
      const rx = s.bossDia / 2, ry = (s.bossRect ? s.bossSizeY : s.bossDia) / 2;
      const base = -(s.bossDepth + 8);
      const ext = Math.max(rx, ry) + 25;
      sc.parts.push(box(-ext, -ext, base - 10, ext, ext, base, STOCK));
      if (s.bossRect) sc.parts.push(box(-rx, -ry, base, rx, ry, 0, STOCK));
      else sc.parts.push({ kind: "cyl", cx: 0, cy: 0, r: rx, z0: base, z1: 0, col: STOCK });
      sc.start = [rx * 0.1, ry * 0.08, 6 + s.r];
      sc.expect = { X: 0, Y: 0, Z: 0 };
      sc.focus = [0, 0, base / 2]; sc.size = 2.2 * Math.max(rx, ry) + 30;
    } else if (kind === "cal") {
      const W = s.gauge / 2;
      sc.parts.push(box(-W, -20, -30, W, 20, 0, STOCK));
      sc.start = [0.6, 0, 6 + s.r];
      sc.expect = {};
      sc.focus = [0, 0, -5]; sc.size = s.gauge + 40;
    }
    return sc;
  }

  // ---------- interpreter -------------------------------------------------
  const AX = { X: 0, Y: 1, Z: 2 };
  const RAPID = 4000, OVR = 0.25;
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  function run(lines, sc, s) {
    let pos = sc.start.slice(), rel = false;
    const off = [0, 0, 0];                       // active WCS offset (machine of work 0)
    const par = { 5061: 0, 5062: 0, 5063: 0 };
    const vars = {};
    const zero = {}, touches = [], touchKind = [];
    const steps = [];
    let alarm = null;
    const r = sc.r;
    const work = (a) => pos[a] - off[a];
    const param = (n) => {
      n = +n;
      if (n >= 5420 && n <= 5422) return work(n - 5420);
      return par[n] !== undefined ? par[n] : 0;
    };
    const evalExpr = (e) => {
      const t = e.replace(/#<(\w+)>/g, (_, v) => "(" + (vars[v] ?? 0) + ")")
                 .replace(/#(\d+)/g, (_, n) => "(" + param(n) + ")")
                 .replace(/\[/g, "(").replace(/\]/g, ")");
      if (!/^[\d\s.+\-*/()eE]+$/.test(t)) return NaN;
      try { return Function("return (" + t + ")")(); } catch (_) { return NaN; }
    };
    const words = (L) => {
      const out = {}; const re = /([XYZ])(#<\w+>|#\d+|\[[^\]]*\]+|-?[\d.]+)/g; let w;
      while ((w = re.exec(L))) out[w[1]] = evalExpr(w[2]);
      return out;
    };
    const touching = (p) => sdScene(sc, p) <= r + 1e-6;
    // Deeper than the modelled deceleration overshoot = a real collision (the
    // back-off and return-to-trigger moves legitimately start OVR inside).
    const insideMat = (p) => sdScene(sc, p) < r - OVR - 0.05;

    for (const L of lines) {
      if (alarm) break;
      const st = { line: L, from: pos.slice(), to: pos.slice(), kind: "none", desc: "", feed: 0 };
      let m;
      if ((m = L.match(/^#<(\w+)>\s*=\s*(.+)$/))) {
        vars[m[1]] = evalExpr(m[2]);
        st.desc = /#50(6[123])/.test(m[2]) ? `Store the touch position as #<${m[1]}>`
                : /#542/.test(m[2]) ? `Remember the start position (#<${m[1]}>)`
                : `Work out #<${m[1]}> (midpoint of the two touches)`;
      } else if (/^G10\b/.test(L)) {
        const w = words(L);
        for (const k in w) { off[AX[k]] = pos[AX[k]] - w[k]; zero[k] = off[AX[k]]; }
        st.kind = "zero";
        st.desc = "Set " + Object.keys(w).map((k) => k + "0").join(" ") + " here" +
                  (Object.values(w).some((v) => Math.abs(v) > 1e-6) ? " (allowing for the tip or plate)" : "");
      } else if (/G38\.2/.test(L)) {
        if (/G91/.test(L)) rel = true;
        if (/G90/.test(L) && !/G91/.test(L)) rel = false;
        const w = words(L), fm = L.match(/F(\d+(?:\.\d+)?)/), f = fm ? +fm[1] : 100;
        const tgt = pos.slice();
        for (const k in w) tgt[AX[k]] = rel ? pos[AX[k]] + w[k] : w[k] + off[AX[k]];
        const dist = Math.hypot(...tgt.map((v, i) => v - pos[i]));
        st.feed = f; st.kind = Math.abs(f - s.probeRate) < 0.5 ? "fine" : "seek";
        const dir = Object.keys(w).filter((k) => Math.abs(w[k]) > 1e-6)
                      .map((k) => (rel ? (w[k] < 0 ? "−" : "+") : "") + k).join("");
        if (sdScene(sc, pos) < r - 0.01) {
          alarm = "Alarm 4: the probe was already triggered when the probe move started";
          st.kind = "alarm"; st.desc = alarm;
        } else {
          const n = Math.max(1, Math.ceil(dist / 0.01));
          let hit = -1;
          for (let k = 1; k <= n; k++) if (touching(lerp(pos, tgt, k / n))) { hit = k; break; }
          if (hit < 0) {
            st.to = tgt; pos = tgt; st.kind = "alarmmove";
            alarm = "Alarm 5: the probe travelled its full distance without touching anything";
            st.desc = alarm;
          } else {
            const tp = lerp(pos, tgt, hit / n);
            par[5061] = tp[0]; par[5062] = tp[1]; par[5063] = tp[2];
            const u = tgt.map((v, i) => (v - pos[i]) / dist);
            touches.push(tp.map((v, i) => v + u[i] * r));
            touchKind.push(st.kind + ":" + Object.keys(w).filter((k) => Math.abs(w[k]) > 1e-6).join(""));
            st.to = tp.map((v, i) => v + u[i] * OVR); pos = st.to;
            st.desc = (st.kind === "fine" ? "Slow re-probe" : "Fast seek") + " toward " + dir + " at F" + f + ": touches";
          }
        }
      } else if (/(^|\s)G[01](\s|$)/.test(L)) {
        if (/G91/.test(L)) rel = true;
        if (/G90/.test(L)) rel = false;
        const g53 = /G53/.test(L), rapid = /(^|\s)G0(\s|$)/.test(L);
        const w = words(L), tgt = pos.slice();
        for (const k in w) {
          const a = AX[k];
          tgt[a] = g53 ? w[k] : rel ? pos[a] + w[k] : w[k] + off[a];
        }
        const fm = L.match(/F(\d+(?:\.\d+)?)/);
        st.kind = rapid ? "rapid" : "travel"; st.feed = rapid ? RAPID : fm ? +fm[1] : 500;
        st.to = tgt;
        for (let k = 1; k <= 200; k++) if (insideMat(lerp(pos, tgt, k / 200))) { st.crash = true; break; }
        const d = tgt.map((v, i) => v - pos[i]), mv = (i) => Math.abs(d[i]) > 1e-6;
        let what;
        if (g53 && /#50/.test(L)) what = "Back to the exact touch point";
        else if (g53) what = "Move to the found centre / start";
        else if (mv(2) && !mv(0) && !mv(1)) what = d[2] > 0 ? "Lift" : "Lower";
        else what = "Move " + ["X", "Y", "Z"].filter((_, i) => mv(i)).join("");
        st.desc = (rapid ? "RAPID (G0, full speed): " : "Travel at F" + st.feed + ": ") + what +
                  (st.crash ? " — drives the probe into the workpiece!" : "");
        pos = tgt;
      } else {
        if (/G91/.test(L)) rel = true;
        if (/G90/.test(L)) rel = false;
        st.desc = /^G5[4-9]/.test(L) ? "Select work area " + L.trim()
                : /G91/.test(L) ? "Relative moves" : /G90/.test(L) ? "Absolute moves" : "";
      }
      const len = Math.hypot(...st.to.map((v, k) => v - st.from[k]));
      st.dur = st.feed ? Math.max((len / st.feed) * 60, 0.06) : 0.25;
      steps.push(st);
    }
    return { steps, zero, alarm, touches, touchKind, total: steps.reduce((a, x) => a + x.dur, 0) };
  }

  // ---------- view ----------------------------------------------------------
  const panel = document.getElementById("probe3d");
  if (!panel) return;
  panel.innerHTML = `
    <h3>Probe 3D view <small id="p3-name">— run a probe routine to see it here</small></h3>
    <div class="p3-bar">
      <select id="p3-pick" title="Run a routine with the current probe settings">
        <option value="runProbeZ">Z Surface</option>
        <option value="runProbeCorner" selected>XYZ Corner</option>
        <option value="runProbeBore">Bore</option>
        <option value="runProbeBoss">Boss</option>
      </select>
      <button id="p3-run" title="Run this routine now (same as Probe → Confirm on the pendant)">Run</button>
      <button id="p3-play" title="Play / pause">❚❚</button>
      <button id="p3-restart" title="Replay">↺</button>
      <input id="p3-scrub" type="range" min="0" max="1000" value="0" step="1">
      <select id="p3-speed"><option value="1">1x</option><option value="3" selected>3x</option><option value="8">8x</option></select>
    </div>
    <div id="p3-stage" class="p3-stage"><div class="p3-empty" id="p3-empty">Pick a routine and press Run, or run one from the pendant
      (Probe → routine → Probe → Confirm).<br>Drag to rotate, scroll to zoom.</div></div>
    <div class="p3-legend">
      <span><i style="border-color:#1D9E75"></i>Travel (G1)</span>
      <span><i style="border-color:#9FE1CB"></i>Rapid (G0)</span>
      <span><i style="border-color:#EF9F27"></i>Fast seek</span>
      <span><i style="border-color:#7F77DD"></i>Slow re-probe</span>
      <span><i style="border-color:#E24B4A"></i>Into the work / alarm</span>
      <span><i style="border-color:#FAC775"></i>Touch point</span>
    </div>
    <div class="p3-info">
      <div class="p3-step"><div class="p3-muted">Step <span id="p3-sn">–</span> of <span id="p3-st">–</span></div>
        <div id="p3-line" class="p3-mono"></div><div id="p3-desc" class="p3-muted"></div></div>
      <div id="p3-res" class="p3-res"></div>
    </div>`;

  const $ = (id) => document.getElementById(id);
  $("p3-run").onclick = () => {
    if (!pendantConnected) { $("p3-res").innerHTML = '<b class="bad">Not connected</b><div>Set Link to connected in the bench panel first.</div>'; return; }
    window[$("p3-pick").value]();
  };

  if (typeof THREE === "undefined") {
    $("p3-empty").textContent = "The 3D view needs three.js, which loads from cdnjs.cloudflare.com — it couldn't be loaded (offline?). The rest of the simulator works without it.";
    return;
  }

  const stage = $("p3-stage");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const dl = new THREE.DirectionalLight(0xffffff, 0.8); dl.position.set(-30, 60, 40); scene.add(dl);
  const world = new THREE.Group(); scene.add(world);
  const pathG = new THREE.Group(); scene.add(pathG);
  const W3 = (p) => new THREE.Vector3(p[0], p[2], -p[1]);

  // orbit (drag) + zoom (wheel)
  const orbit = { th: -0.75, ph: 0.95, dist: 60, tgt: new THREE.Vector3() };
  function placeCam() {
    const o = orbit, sp = Math.sin(o.ph);
    camera.position.set(o.tgt.x + o.dist * sp * Math.sin(o.th), o.tgt.y + o.dist * Math.cos(o.ph), o.tgt.z + o.dist * sp * Math.cos(o.th));
    camera.lookAt(o.tgt);
  }
  let drag = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!drag) return;
    orbit.th -= (e.clientX - drag[0]) * 0.01;
    orbit.ph = Math.min(1.5, Math.max(0.15, orbit.ph - (e.clientY - drag[1]) * 0.01));
    drag = [e.clientX, e.clientY];
  });
  renderer.domElement.addEventListener("pointerup", () => { drag = null; });
  renderer.domElement.addEventListener("wheel", (e) => { e.preventDefault(); orbit.dist = Math.min(600, Math.max(8, orbit.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });

  const lam = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  function partMesh(s) {
    let g, pos;
    if (s.kind === "box") {
      const sz = [0, 1, 2].map((i) => s.max[i] - s.min[i]);
      g = new THREE.BoxGeometry(sz[0], sz[2], sz[1]);
      pos = W3([0, 1, 2].map((i) => (s.max[i] + s.min[i]) / 2));
    } else if (s.kind === "cyl") {
      g = new THREE.CylinderGeometry(s.r, s.r, s.z1 - s.z0, 64);
      pos = W3([s.cx, s.cy, (s.z0 + s.z1) / 2]);
    } else {
      const sh = new THREE.Shape();
      sh.moveTo(s.min[0], s.min[1]); sh.lineTo(s.max[0], s.min[1]); sh.lineTo(s.max[0], s.max[1]); sh.lineTo(s.min[0], s.max[1]); sh.lineTo(s.min[0], s.min[1]);
      const hole = new THREE.Path(); hole.absarc(s.hole.cx, s.hole.cy, s.hole.r, 0, Math.PI * 2, true); sh.holes.push(hole);
      g = new THREE.ExtrudeGeometry(sh, { depth: s.max[2] - s.min[2], bevelEnabled: false, curveSegments: 64 });
      g.rotateX(-Math.PI / 2);
      pos = new THREE.Vector3(0, s.min[2], 0);
    }
    const grp = new THREE.Group();
    const mesh = new THREE.Mesh(g, lam(s.col, s.col === PLATE ? { transparent: true, opacity: 0.85 } : {}));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: 0x5f5e5a }));
    grp.add(mesh, edges); grp.position.copy(pos);
    return grp;
  }

  // probe: 3D = ball + stem + body; plate types = a tool, tip at the point
  const probe = new THREE.Group(); scene.add(probe);
  function buildProbe(r, is3D) {
    while (probe.children.length) probe.remove(probe.children[0]);
    if (is3D) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), lam(0x378add)); ball.name = "tip";
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(r * 0.3, 0.2), Math.max(r * 0.3, 0.2), 10, 12), lam(0x888780)); stem.position.y = r + 5;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 6, 24), lam(0x5f5e5a)); body.position.y = r + 13;
      probe.add(ball, stem, body);
    } else {
      const bit = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 14, 20), lam(0x378add)); bit.position.y = 7; bit.name = "tip";
      const col = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 8, 24), lam(0x5f5e5a)); col.position.y = 18;
      probe.add(bit, col);
    }
  }

  const COL = { travel: 0x1d9e75, rapid: 0x9fe1cb, seek: 0xef9f27, fine: 0x7f77dd, alarmmove: 0xe24b4a };
  function tube(a, b, col, rad) {
    const A = W3(a), B = W3(b), len = A.distanceTo(B);
    if (len < 1e-4) return null;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 8), lam(col));
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    return m;
  }

  let sim = null, kind = null, snap = null, t = 0, playing = false, last = null, built = -1, live = null, tubeR = 0.12;
  const clearPath = () => { while (pathG.children.length) pathG.remove(pathG.children[0]); built = -1; live = null; };

  function show(k, lines, s) {
    kind = k; snap = s;
    const sc = makeScene(k, s);
    sim = run(lines, sc, s);
    sim.scene = sc;
    while (world.children.length) world.remove(world.children[0]);
    sc.parts.forEach((p) => world.add(partMesh(p)));
    [[0xe24b4a, [1, 0, 0]], [0x639922, [0, 0, -1]], [0x378add, [0, 1, 0]]].forEach(([c, d]) =>
      world.add(new THREE.ArrowHelper(new THREE.Vector3(...d), W3([0, 0, 0.02]), sc.size * 0.15, c, 1, 0.6)));
    const sd = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: 0x888780 }));
    sd.position.copy(W3(sc.start)); world.add(sd);
    buildProbe(Math.max(sc.r, 0.01), s.is3D);
    tubeR = Math.max(0.12, sc.size / 300);
    orbit.tgt.copy(W3(sc.focus)); orbit.dist = sc.size * 1.6;
    $("p3-empty").style.display = "none";
    $("p3-name").textContent = "— " + NAMES[k] + " · " + (s.is3D ? "3D probe, Ø" + s.ballDia + " mm ball" : s.type === PROBE_TYPE_XYZPLATE ? "XYZ touch plate" : "Z touch plate");
    clearPath(); t = 0; playing = true; setPlay();
  }

  function addSeg(s, end) {
    const c = s.crash ? 0xe24b4a : COL[s.kind];
    if (c === undefined) return null;
    const m = tube(s.from, end, c, s.crash ? tubeR * 1.7 : tubeR);
    if (m) pathG.add(m);
    return m;
  }

  function fmt(v) { return (Math.abs(v) < 0.005 ? "0.00" : v.toFixed(2)) + " mm"; }
  function result() {
    const { zero, alarm, steps, scene: sc, touches } = sim;
    if (alarm) {
      return '<b class="bad">Routine stopped</b><div class="bad">' + alarm + "</div>" +
             (steps.some((x) => x.crash) ? "<div>A non-probing move also went into the workpiece.</div>" : "");
    }
    const crash = steps.some((x) => x.crash), rapid = steps.some((x) => x.kind === "rapid");
    let html;
    if (kind === "cal") {
      const xs = touches.filter((_, i) => sim.touchKind[i] === "fine:X").map((p) => p[0]);   // the slow X re-probes
      const w = xs.length >= 2 ? Math.abs(xs[1] - xs[0]) : NaN;
      html = '<b class="good">Gauge measured</b><div>Width ' + (isFinite(w) ? w.toFixed(2) : "?") + " mm (true " + snap.gauge + " mm)</div>";
    } else {
      const rows = Object.keys(sc.expect).map((k) =>
        k + "0 " + (zero[k] === undefined ? "not set" : fmt(zero[k] - sc.expect[k])));
      const ok = Object.keys(sc.expect).every((k) => zero[k] !== undefined && Math.abs(zero[k] - sc.expect[k]) < 0.01);
      html = (ok ? '<b class="good">' + (kind === "z" ? "Surface found" : kind === "corner" ? "Corner found" : "Centre found") + "</b>"
                 : '<b class="bad">Zero is off</b>') +
             "<div>Error from the true " + (kind === "z" ? "surface" : kind === "corner" ? "corner" : "centre") + ":</div>" +
             '<div class="p3-mono">' + rows.join(" · ") + "</div>";
    }
    html += "<div>" + (crash ? '<span class="bad">A move went into the workpiece.</span> ' : "No move enters the workpiece. ") +
            (rapid ? '<span class="bad">Uses rapids.</span>' : "No rapids.") + "</div>";
    return html;
  }

  function frame() {
    if (!sim) return;
    const st = sim.steps; if (!st.length) return;
    let acc = 0, si = st.length - 1, prog = 1;
    for (let k = 0; k < st.length; k++) { if (t < acc + st[k].dur) { si = k; prog = (t - acc) / st[k].dur; break; } acc += st[k].dur; }
    if (si < built) clearPath();
    while (built < si - 1) {
      built++; const s = st[built]; addSeg(s, s.to);
    }
    // touch dots for every touch reached so far
    if (live) { pathG.remove(live); live = null; }
    const s = st[si], p = lerp(s.from, s.to, Math.min(prog, 1));
    live = addSeg(s, p);
    probe.position.copy(W3(p));
    const bad = s.crash || /alarm/.test(s.kind);
    const tip = probe.getObjectByName("tip"); if (tip) tip.material.color.setHex(bad ? 0xe24b4a : 0x378add);
    $("p3-sn").textContent = si + 1; $("p3-st").textContent = st.length;
    $("p3-line").textContent = s.line;
    const d = $("p3-desc"); d.textContent = s.desc; d.className = bad ? "bad" : "p3-muted";
    $("p3-res").innerHTML = t >= sim.total ? result() : '<span class="p3-muted">Result</span><div>Running…</div>';
    $("p3-scrub").value = Math.round(Math.min(t / sim.total, 1) * 1000);
  }
  // touch markers are rebuilt with the path (cheap: a few per routine)
  function syncTouches(upto) {
    let n = 0;
    for (let k = 0; k <= upto && k < sim.steps.length; k++) if (/seek|fine/.test(sim.steps[k].kind) && sim.steps[k].desc.endsWith("touches")) n++;
    const have = pathG.children.filter((c) => c.userData.touch).length;
    for (let i = have; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(tubeR * 2.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfac775 }));
      m.position.copy(W3(sim.touches[i])); m.userData.touch = true; pathG.add(m);
    }
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage); resize();

  let spd = 3;
  $("p3-speed").onchange = (e) => { spd = +e.target.value; };
  function setPlay() { $("p3-play").textContent = playing ? "❚❚" : "▶"; }
  $("p3-play").onclick = () => { if (!sim) return; if (!playing && t >= sim.total) { t = 0; clearPath(); } playing = !playing; setPlay(); };
  $("p3-restart").onclick = () => { if (!sim) return; t = 0; clearPath(); playing = true; setPlay(); };
  $("p3-scrub").oninput = (e) => { if (!sim) return; t = (e.target.value / 1000) * sim.total; playing = false; setPlay(); };

  function loop(ts) {
    if (sim && last !== null && playing) {
      t += ((ts - last) / 1000) * spd;
      if (t >= sim.total) { t = sim.total; playing = false; setPlay(); }
    }
    last = ts;
    if (sim) {
      frame();
      let acc = 0, si = 0;
      for (let k = 0; k < sim.steps.length; k++) { acc += sim.steps[k].dur; if (t < acc) { si = k - 1; break; } si = k; }
      syncTouches(si);
    }
    placeCam();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
