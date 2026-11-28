# FluidDial-CYD — Probing Guide

A per-screen reference for the probing workflow: what each screen shows, what every
option does, and how each routine actually moves the machine.

Probing is reached from **Main Menu → Probing**. You land on the **Probe hub**,
pick a **probe type**, optionally open **Configure** to set up that probe, then
launch one of the **routines** (Z Surface, XYZ Corner, Bore, Boss). Each routine
generates its own G-code on the pendant and runs it on the controller — no probe
macro files need to live on the FluidNC SD card.

---

## Concepts to know first

These apply across all the routine screens.

**Probe types.** Three are supported, chosen on the hub:
- **Z-Height Touch Plate** — a conductive plate of known thickness laid on the work.
- **XYZ Touch Plate** — an L-shaped corner block that wraps a corner of the stock.
- **3D Touch Probe** — a spindle-mounted probe with a ruby ball on a stylus.

The probe type gates which routines are offered (see the hub, below).

**Trigger compensation.** When a probe triggers, the machine position is the
*contact* point, not the workpiece surface/edge. The pendant offsets the zero it
writes so the WCS lands on the real surface:
- **3D probe** → offset = **ball radius + deflection** (`Ball dia ÷ 2 + Deflection`;
  deflection defaults to 0, so out of the box the offset is simply the ball radius).
- **Touch plate** → offset = **plate thickness**.

> The **XYZ-plate XY offsets** are also applied — they compensate the corner probe
> for the plate's wall thickness on each axis (see [Calibration](#calibration)).
> Plate **width** is saved for reference only and is not applied to the moves.

**Deceleration overshoot is removed.** `G38.2` records the exact position where the
probe input fired, but the machine keeps moving while it decelerates and comes to
rest slightly *past* that point (typically 0.2–0.3 mm, more at higher probe feed
rates) unless FluidNC's `hard_stop` is enabled. Zeroing where the machine stopped
would bake that overshoot straight into the work offset. Every routine therefore
returns to the true trigger point — `G53 G1` to the probe-result parameters
`#5061`/`#5062`/`#5063` — *before* it writes the zero. The corrective move is always
a retreat away from the work, and you do **not** need `hard_stop` for accurate zeros.

**Two-pass, crash-safe probing.** Every wall/surface is found with two moves:
a **fast seek** (at *Seek rate*) to make first contact, a small back-off, then a
**slow re-probe** (at *Probe rate*) for an accurate trigger. Crucially, *every*
approach toward material is a `G38.2` probing move that **stops on contact** —
there are no blind rapids into a wall, so a wrong "nominal diameter" can't crash
the tip (it just changes how far the seek travels).

**No rapids near the work.** Every move that isn't a probe (the back-off between
the two passes, lowering beside the work, retracts, returns to the start or the
centre) is a `G1` feed move, never `G0`. `G0` ignores any feed rate and runs at the
machine's full rapid speed, which leaves no time to stop if the setup is wrong. The
feed used is the controller's **homing seek rate** (`axes/<axis>/homing/seek_mm_per_min`,
read when you open the Probe screen; XY moves use the slower of X and Y), capped at
the controller's max rate (`$110`). If the controller reports no homing seek rate,
the probe **Seek rate** is used instead.

**Confirm before it moves.** On every routine screen, tapping **Probe** raises a
confirmation overlay (Cancel / Confirm). Nothing moves until you confirm. When the
routine starts, the pendant switches to the **Status** screen so you can watch it.

**Work Area button (which WCS gets zeroed).** Every routine screen has a **WORK
AREA** button (bottom-right) showing **G54–G57**. Tap it to choose the coordinate
system the probe will zero. Tapping is *selection only* — it doesn't switch the
active WCS while you're choosing (no surprise DRO jumps). When you actually
**probe**, the routine **activates** that system and writes the zero into it
(`G54…G57` then `G10 L20 P1…P4`), so the result is immediately live in the system
shown on screen — you don't need to re-zero by hand.

**Sequence list + diagram.** The left column of each routine screen shows a
numbered **sequence** of what the routine will do, and a small **diagram** of the
probe move (a probe descending onto the feature, with arrows showing the probe
directions).

**Shared settings** (set once on the hub, used by every routine):

| Setting | Units | Meaning |
|---|---|---|
| **Probe rate** | mm/min | Feed for the slow, accurate *re-probe* pass. |
| **Seek rate** | mm/min | Feed for the initial fast *seek*. Default **500 mm/min**. |
| **Retract** | mm | How far the probe backs off / lifts after a touch. |
| **Max Z travel** | mm | Maximum distance a Z probe searches before giving up (a safety limit — the probe alarms if it finds nothing within this distance). |

---

## 1. Probe hub — the **PROBE** screen

The entry point. Top to bottom:

- **Probe-type selector** (3 segmented buttons): **Z Plate · XYZ Plate · 3D Probe**.
  Tap one to select it (it highlights yellow). The available routines change to
  match the selected type.
- **SHARED SETTINGS** panel — the 2×2 grid of *Probe rate · Seek rate · Retract ·
  Max Z travel*. Tap a field to focus it (it highlights), then turn the dial to
  adjust; tap again to release. These values apply to every routine.
- **PROBE ROUTINES** panel — the routines available for the selected type:
  - **Z-Height Plate** → **Z Surface** only.
  - **XYZ Plate** → **Z Surface**, **XYZ Corner**.
  - **3D Probe** → **Z Surface**, **XYZ Corner**, **Bore**, **Boss**.
- **Bottom row**: **Main Menu** (left) · **Configure** (right). *Configure* opens
  the setup screen for the currently-selected probe type.

---

## 2. Configure screens

Opened with **Configure** on the hub. Which one appears depends on the selected
probe type. Each shows a diagram of the probe for reference. Tap a field to focus,
dial to adjust.

### 3D Touch Probe config (**PROBE CONFIG**)

| Field | Meaning |
|---|---|
| **Ball dia.** | Diameter of the ruby ball. Its **radius** is the trigger offset applied to every routine — set it accurately. |
| **Deflection** | Stylus flex measured at an edge. It is **added to the ball radius** in every edge offset the routines apply (Z surface, corner edges, boss top). Default **0** (off), may be negative; measure it with **Deflection Cal** (see [Calibration](#calibration)). Centre-finding (Bore/Boss XY) is unaffected: it cancels across opposed faces. |

### Touch Plate config (**PROBE CONFIG**)

| Field | Applies to | Meaning |
|---|---|---|
| **Thickness** | both plate types | Plate thickness — used as the Z trigger offset so Z0 lands on the work surface *under* the plate. |
| **Width** | XYZ plate only | Plate dimension. Recorded; not applied to moves. |
| **XY offset X** | XYZ plate only | The plate's wall thickness on the X face. **Applied** to the corner probe so X0 lands on the workpiece edge, not the plate face. |
| **XY offset Y** | XYZ plate only | The plate's wall thickness on the Y face. **Applied** to the corner probe so Y0 lands on the workpiece edge. |

---

## 3. Z Surface

Zeroes **Z** on a flat surface (works with any probe type).

**Position before probing:** jog the probe/tool a little above the surface (or the
plate) you want to zero on.

**Left column** — Sequence: ① *Fast seek -Z* → ② *Slow re-probe* → ③ *Set Z0*,
with a diagram of the probe descending onto a surface.

**Right column — SETTINGS:**

| Field | Meaning |
|---|---|
| **Max Z travel** | How far down to search for the surface before giving up. |
| **Retract dist** | How far to lift after setting Z0. |

**Result line:** *Sets Z0* (into the selected Work Area).

**How it works:** seeks down (fast) until contact, backs off, re-probes down
(slow), returns to the exact trigger point (`G53 G1 Z#5063`), then
`G10 L20 P# Z<offset>` sets Z0 with the ball-radius / plate-thickness offset
applied, and lifts by *Retract dist*.

---

## 4. XYZ Corner

Finds a workpiece **corner** and sets **X0, Y0 and Z0** there. (Always probes all
three axes.) Available for the XYZ plate and the 3D probe.

**Position before probing:** place the probe a little **above the top surface**
(the stock, or the top of the XYZ plate), **just inside the corner**: within
*Overshoot* of both edges, less the ball radius or plate offset. The routine
steps out by *Overshoot* before lowering beside each edge, so if you start further
in than that it will lower onto the top surface. Increase *Overshoot* if you'd
rather start further in.

**Left column** — Sequence: ① *Touch top→Z0* → ② *Probe X & Y* → ③ *Set X0 Y0 Z0*,
with a top-down diagram of the corner and the X/Y probe arrows.

**Right column — SETTINGS:**

| Field | Meaning |
|---|---|
| **CORNER** (selector) | Tap to cycle **Bot-Left · Bot-Right · Top-Left · Top-Right** — which corner you're on. This sets the directions the probe approaches the two edges. |
| **Probe depth** | How far *below the top surface* to drop before probing the side edges, so the ball is beside the material when it reaches across. |
| **Overshoot** | Extra approach distance past the nominal edge, so the seek reliably reaches the wall. The probe first steps out by this amount, then seeks back in. |
| **XY retract** | How far to back off an edge after probing it. |

**Result line:** *Sets X0 Y0 Z0*.

**How it works:** probes the **top** to set Z0 (with offset) and lifts by
*Retract dist*. It then steps **off the X edge** by *Overshoot*, lowers to *Probe
depth* below the top, probes the **X** edge (two-pass), sets X0, backs off by *XY
retract* and lifts. It moves back over the start point, steps **off the Y edge**,
lowers, probes the **Y** edge (two-pass), sets Y0, backs off and lifts, and
finishes back over the start point. Each edge gets edge compensation (ball radius
for the 3D probe, or the plate's XY-offset wall thickness for the XYZ plate). It
always lifts before moving across, and only lowers once it is off the edge.
Each of the three axes returns to its own trigger point (`#5063`/`#5061`/`#5062`)
before being zeroed, so no deceleration overshoot enters any of the three offsets.

---

## 5. Bore (3D probe only)

Finds the **centre of an inside circle / hole** and sets **X0/Y0** there. **No Z
motion at all** — set Z separately with the Z Surface routine.

**Position before probing:** lower the probe tip **inside the bore**, roughly
centred, at any comfortable depth. The warning on screen reads *"Place tip inside
the bore."*

**Left column** — Sequence: ① *Probe 4 points* → ② *Find centre* → ③ *Set X0 Y0*,
with a cross-section diagram of the probe inside a pocket and outward arrows.

**Right column — SETTINGS:**

| Field | Meaning |
|---|---|
| **Nominal dia.** | Approximate bore diameter. Only a **travel hint** for how far the seek reaches toward a wall — because every move is a `G38.2` probe, this doesn't have to be exact and a wrong value won't crash the tip. |
| **Wall offset** | Extra seek over-travel margin added to the nominal radius, so the seek comfortably reaches the wall. |

The right column also notes that **Z work-zero is set via the Z Surface routine**.

**Result line:** *Sets X0 Y0*.

**How it works:** probes **four points radially outward** at 90° (+X, +Y, −X, −Y),
each a two-pass move so contact is **perpendicular to the wall** (no tangential
skid). It probes the **±X pair first**, averages them to the centre X and
**re-centres in X**, then probes the **±Y pair through that centred X** so the Y
touches run through the true vertical diameter — accurate even from a well
off-centre start. The centre is the **midpoint of each opposed pair**; it moves
there and `G10 L20 P# X0 Y0`. Opposed pairs cancel the ball radius per axis (no
edge offset needed) and keep the maths division-free. The maths and the final move
are done in **machine coordinates** (FluidNC returns G38 results in machine
coords), so the result is correct under any work offset.

---

## 6. Boss (3D probe only)

Finds the **centre of a raised feature** and sets **X0, Y0 and Z0**. Handles both
a **circular boss / round stock** and a **rectangular / square boss** — see the
mode toggle below.

**Position before probing:** start with the probe **above the centre of the boss**.
The warning reads *"Start above centre of boss."*

**Left column** — Sequence: ① *Touch top→Z0* → ② *Probe 4 points* → ③ *Set X0 Y0*.
The diagram reflects the mode: **circular** shows a cross-section of the probe over
a raised boss with inward arrows; **rectangular** shows a **top-down** view of the
boss outline with four inward arrows (±X, ±Y) and a *Z0* mark at the centre.

**Shape toggle (tap the diagram):** tap the bordered diagram ("Tap: shape") to
switch between **Circular** and **Rectangular** boss. The diagram and the settings
labels change to confirm the active mode (the top-down rectangle diagram is the
tell you're in rectangular mode).

**Right column — SETTINGS (circular):**

| Field | Meaning |
|---|---|
| **Nominal dia.** | Approximate boss diameter — a travel hint for the inward seeks. |
| **Probe depth Z** | How far *below the boss top* to probe the side walls. |
| **Clearance** | How far *outside* the nominal radius to move before plunging down beside the boss. **Must exceed any under-estimate of the size** — this is the one number that has to be safe, because the downward plunge beside the boss can't be probe-protected. |

**Right column — SETTINGS (rectangular):** the same, except *Nominal dia.* splits
into **X size** (feature width along X) and **Y size** (along Y); *Probe depth Z*
and *Clearance* are unchanged. Each axis's seek/clear distances are sized from its
own half-dimension.

**Result line:** *Sets X0 Y0 Z0*.

**How it works:** touches the **flat top** to set **Z0** (with offset). Then, for
each of **four directions** at 90° (+X, +Y, −X, −Y), it moves clear of the boss by
*Clearance*, plunges to *Probe depth Z* beside it, and two-pass probes **radially
inward** to the wall (perpendicular contact), lifting straight up between points.
It does the **±X pair first**, **re-centres in X**, then probes the **±Y pair
through that centred X**. The centre is the **midpoint of each opposed pair** —
which is exact for a circle *and* a rectangle — so it moves there and
`G10 L20 P# X0 Y0`; Z0 from the top is preserved. In rectangular mode the only
difference is that the X pair is sized from *X size* and the Y pair from *Y size*.
The maths and final move use **machine coordinates** (what FluidNC returns for
G38), so the result is correct under any work offset.

---

## 7. Work Area — manual work-zero (the **Probing Work** screen)

Reached from **Main Menu → Work Area**. This is the manual companion to the probe
routines — use it to pick the coordinate system and zero axes by hand (e.g. after
jogging to a known point).

- **G54 · G55 · G56 · G57** buttons — tap to select the active coordinate system
  (the selected one is highlighted). This is the same WCS the probe routines'
  **Work Area** button selects. Selecting here also switches the machine's active
  system on the controller.
- Live **work-coordinate readout** for the current axes.
- **Set Work Zero** row — one button per axis (**X · Y · Z · A**) plus **ALL**.
  Tapping a button zeroes that axis (or all axes) in the selected WCS at the
  current position (`G10 L20 P# …0`).
- **Main Menu** · **Jog** at the bottom.

---

## Calibration

The config values that change *where a zero lands* are the **ball radius** and
**deflection** (3D probe), and the **plate thickness / XY offsets** (touch plate).
Get these right and every routine is accurate — plate width is reference-only.

> Centre-finding (**Bore**, **Boss**) is self-calibrating for radius *and*
> deflection: both cancel when the probed points are fitted to a circle, so their
> accuracy only matters for **Z Surface** and the **Corner** edges.

### 3D probe — effective tip offset (ball radius + deflection)

The offset an edge routine applies is **ball radius + deflection**. The stylus
flexes laterally before the probe triggers, so the reported edge position sits a
little *outside* the true face — **Deflection** adds that back. It defaults to **0**
(a plain ball radius) and may be **negative** for a probe that reads the other way.
Two ways to use it:

- **Simple (default):** leave **Deflection = 0** and calibrate **Ball dia.** alone —
  the calibrated diameter absorbs the flex. Perfectly fine in practice.
- **Separated:** keep **Ball dia.** at the nominal value and put the measured flex in
  **Deflection**. More transparent, and if you change stylus/feed you re-measure only
  the deflection.

#### Automatic calibration (on the pendant)

**Probe Config → Deflection Cal** measures deflection for you against a gauge of
known width — most people use the **2″ face of a 1-2-3 block** (the default
**Gauge width** = 50.8 mm):

1. Set **Ball dia.** first, and enter the **Gauge width** (default 2″).
2. Place the gauge on the table and jog the probe **roughly over its centre**, a few
   mm above the top.
3. Tap **Calibrate**. The routine touches the top (to find a safe depth), then probes
   the **+X and −X faces** from outside — moving 10 mm past each assumed face before
   lowering 5 mm and probing, so it never plunges onto the part. It computes
   `deflection = ((x2 − x1) − gauge width − ball dia) / 2` and shows the result.
4. Tap **Apply** to store it (or **Cancel**). Calibration **never changes your work
   zero** — it only measures.

> The final edge accuracy still depends on a good **Ball dia.** and a slow **Probe
> rate**. Because deflection is a lateral edge correction, **Bore/Boss centre-finding
> is unaffected** — it cancels across opposed faces.

#### Manual calibration (alternative)

1. Set **Ball dia.** to nominal (Deflection 0). Run **XYZ Corner** against a known edge.
2. Measure where **X0** landed versus the true edge — call the single-edge error **Δ**.
3. Enter **Δ as Deflection** (or adjust Ball dia. by 2 × Δ — pick one, not both).
4. Re-probe and confirm; keep the final pass slow.

### XYZ touch plate — plate offsets

The plate adds material between the tool and the true edge, so each offset is just a
physical thickness:

- **Thickness** (Z) — the plate's flat thickness. Measure it with calipers and enter it.
- **XY offset X / Y** — the thickness of each *vertical* wall of the L-block. Measure
  each wall with calipers and enter it, or calibrate exactly like the 3D probe above
  but adjust the offset by **1 × Δ** (the plate offset is applied directly, not halved).

---

## Quick reference — what each routine sets

| Routine | Probe types | Sets | Z motion |
|---|---|---|---|
| **Z Surface** | all | Z0 | probes down |
| **XYZ Corner** | XYZ plate, 3D | X0 Y0 Z0 | top touch + side edges |
| **Bore** | 3D | X0 Y0 | none — 4-point radial (Z via Z Surface) |
| **Boss** | 3D | X0 Y0 Z0 | top touch + 4-point radial |

Each routine **activates** the coordinate system shown on its **Work Area** button
(G54–G57) and writes the zero there, so it's live immediately — no manual re-zero.
Everything uses two-pass crash-safe probing; the circle routines (Bore/Boss) fit a
circle to three radial points, computed in machine coordinates.
