/*
 * screen_probe_corner.cpp  —  SCR2: XYZ Corner Probe
 *
 * Probes the X, Y, and/or Z axes of a workpiece corner.
 * User pre-positions the probe above the workpiece, just inside the corner:
 * within `cornerOver` of both edges, less the probe tip/plate offset.
 *
 * Corner options (cornerIdx): 0=Bot-Left  1=Bot-Right  2=Top-Left  3=Top-Right
 * Axes options  (axesIdx):    0=X+Y+Z     1=X+Y        2=Z
 *
 * focusedField: 0=cornerDepth  1=cornerOver  2=cornerRetXY
 *
 * Sequence: Z touch (saves the start XY from it) -> lift -> move off the X edge
 * -> drop -> probe X -> lift -> back over the start -> move off the Y edge ->
 * drop -> probe Y -> lift -> back over the start.  Every non-probing move is G1
 * at the controller's homing seek rate (probeTravelXY/Z), never G0.
 * G-code generated internally using G91 (relative) mode, G90 for G53 moves.
 * Ball radius / plate-edge compensation applied to G10 L20.
 * Each axis returns to its G38.2 trigger point (G53 G1 to #5061/#5062/#5063)
 * before being zeroed, so the deceleration overshoot never enters the offset.
 */

#include "pendant_shared.h"
#include "screen_probe.h"
#include "screen_probe_corner.h"

void enterProbeCorner() {
    spriteStatusBar.deleteSprite();
    spriteAxisDisplay.deleteSprite();
    spriteValueDisplay.deleteSprite();
    spriteFileDisplay.deleteSprite();
    pendantProbeV2.focusedField   = 0;
    pendantProbeV2.confirmActive  = false;
    pendantProbeV2.dialAccelCount = 0;
}

void exitProbeCorner() {}

// ── G-code execution ─────────────────────────────────────────────────────────

static void runProbeCorner() {
    if (!pendantConnected) return;

    int   pNum    = pendantProbing.selectedCoordIndex + 1;
    float rate    = pendantProbeV2.probeRate;   // fine (slow) re-probe feed
    float seekF   = pendantProbeV2.seekRate;    // fast seek feed
    float depth   = pendantProbeV2.cornerDepth;    // positive mm below surface
    float over    = pendantProbeV2.cornerOver;     // overshoot approach distance
    float retXY   = pendantProbeV2.cornerRetXY;
    float retZ    = pendantProbeV2.retractDist;
    float maxZ    = pendantProbeV2.maxZTravel;
    bool  is3D    = probeIs3D();
    float platZ   = is3D ? probeTipOffset3D() : pendantProbeV2.plateThick;
    // XY edge compensation: the contact point sits outside the true workpiece
    // edge by the ball radius (3D probe) or the XYZ plate's wall thickness on
    // each axis (plate).  Both shift the edge the same way in the approach
    // direction, so they use the same sign convention below.
    float edgeOfsX = is3D ? probeTipOffset3D() : pendantProbeV2.plateOffX;
    float edgeOfsY = is3D ? probeTipOffset3D() : pendantProbeV2.plateOffY;

    int   cIdx    = pendantProbeV2.cornerIdx;   // 0=BotL 1=BotR 2=TopL 3=TopR

    // Direction signs: X probe direction (+1 or -1), Y probe direction
    // Bot-Left:  probe toward +X (+1), toward +Y (+1) — we approach from outside (left/below)
    // Bot-Right: probe toward -X (-1), toward +Y (+1)
    // Top-Left:  probe toward +X (+1), toward -Y (-1)
    // Top-Right: probe toward -X (-1), toward -Y (-1)
    int xDir = (cIdx == 0 || cIdx == 2) ? +1 : -1;
    int yDir = (cIdx == 0 || cIdx == 1) ? +1 : -1;

    char buf[80];
    float tXY = probeTravelXY();   // every non-probing move: G1 at the homing
    float tZ  = probeTravelZ();    // seek rate, never a rapid (G0 ignores F)
    float dropZ = depth + retZ;    // safe height (surface + retZ) -> XY probe depth

    probeActivateWcs();          // zero into the system shown on screen

    // ── Z probe (surface, via plate or 3D probe) ─────────────────────────
    send_line("G91 G21");
    probeSeekFine("Z", -maxZ, seekF, rate);   // two-pass surface touch
    // G38.2 records every axis, and the Z touch makes no XY move, so its X/Y
    // trigger values ARE the start position in machine coords.  Saved here so
    // the Y phase can come back over the work after the X phase has moved off it
    // (work coords can't be used: X is re-zeroed in between).
    send_line("#<sxm> = #5061");
    send_line("#<sym> = #5062");
    send_line("G90");
    probeReturnToTrigger("Z");   // undo the deceleration overshoot before zeroing
    snprintf(buf, sizeof(buf), "G10 L20 P%d Z%.3f", pNum, platZ);
    send_line(buf);
    send_line("G91");
    snprintf(buf, sizeof(buf), "G1 Z%.3f F%.0f", retZ, tZ);    // to safe height
    send_line(buf);

    // ── X probe ──────────────────────────────────────────────────────────
    // Off the work FIRST (at safe height), then down beside the X wall.  Dropping
    // before moving out drove the probe into the top surface, leaving it
    // triggered for the next G38.2 (Alarm 4).
    snprintf(buf, sizeof(buf), "G1 X%.3f F%.0f", -xDir * over, tXY);   send_line(buf);
    snprintf(buf, sizeof(buf), "G1 Z-%.3f F%.0f", dropZ, tZ);          send_line(buf);
    probeSeekFine("X", xDir * (over + 20.0f), seekF, rate);
    // Set X WCS: when probing toward +X, edge is +edgeOfs past probe trigger
    //   G10 L20 gives: current machine pos = WCS value supplied
    //   We want WCS X=0 at the workpiece edge:
    //     probing +X: edge is edgeOfs ahead of trigger → supply -edgeOfs
    //     probing -X: edge is edgeOfs behind trigger   → supply +edgeOfs
    send_line("G90");
    probeReturnToTrigger("X");   // undo the deceleration overshoot before zeroing
    float xWCS = xDir > 0 ? -edgeOfsX : +edgeOfsX;
    snprintf(buf, sizeof(buf), "G10 L20 P%d X%.3f", pNum, xWCS);
    send_line(buf);
    send_line("G91");
    snprintf(buf, sizeof(buf), "G1 X%.3f F%.0f", -xDir * retXY, tXY);  send_line(buf);  // off the wall
    snprintf(buf, sizeof(buf), "G1 Z%.3f F%.0f", dropZ, tZ);           send_line(buf);  // back to safe height

    // ── Y probe ──────────────────────────────────────────────────────────
    // Back over the start point first: the X phase left the probe outside the
    // X edge, where a Y probe would find no wall at all (Alarm 5).
    send_line("G90");
    snprintf(buf, sizeof(buf), "G53 G1 X#<sxm> Y#<sym> F%.0f", tXY);  send_line(buf);
    send_line("G91");
    snprintf(buf, sizeof(buf), "G1 Y%.3f F%.0f", -yDir * over, tXY);   send_line(buf);
    snprintf(buf, sizeof(buf), "G1 Z-%.3f F%.0f", dropZ, tZ);          send_line(buf);
    probeSeekFine("Y", yDir * (over + 20.0f), seekF, rate);
    send_line("G90");
    probeReturnToTrigger("Y");   // undo the deceleration overshoot before zeroing
    float yWCS = yDir > 0 ? -edgeOfsY : +edgeOfsY;
    snprintf(buf, sizeof(buf), "G10 L20 P%d Y%.3f", pNum, yWCS);
    send_line(buf);
    send_line("G91");
    snprintf(buf, sizeof(buf), "G1 Y%.3f F%.0f", -yDir * retXY, tXY);  send_line(buf);  // off the wall
    snprintf(buf, sizeof(buf), "G1 Z%.3f F%.0f", dropZ, tZ);           send_line(buf);  // back to safe height

    // Finish above the corner, at safe height.
    send_line("G90");
    snprintf(buf, sizeof(buf), "G53 G1 X#<sxm> Y#<sym> F%.0f", tXY);  send_line(buf);
}

// ── Draw helpers ─────────────────────────────────────────────────────────────

static const char* cornerLabels[] = { "Bot-Left", "Bot-Right", "Top-Left", "Top-Right" };

// Top-down diagram of corner probing: a workpiece corner with arrows probing the
// X and Y edges, and a dot marking the found corner.
static void drawCornerDiagram() {
    display.fillRect(20, 182, 38, 22, PROBE_C_DIMBLUE);   // workpiece (corner top-right)
    // Probe body/stem + stylus descending onto the corner
    display.fillRoundRect(53, 141, 10, 12, 2, PROBE_C_LBLUE);
    display.drawLine(58, 152, 58, 180, PROBE_C_YELLOW);
    display.fillCircle(58, 182, 2, PROBE_C_YELLOW);       // probe ball at the corner
    // X probe → toward the right edge
    display.drawLine(80, 192, 61, 192, PROBE_C_GREEN);
    display.drawLine(61, 192, 65, 189, PROBE_C_GREEN);
    display.drawLine(61, 192, 65, 195, PROBE_C_GREEN);
    // Y probe → toward the top edge
    display.drawLine(40, 164, 40, 177, PROBE_C_GREEN);
    display.drawLine(40, 177, 37, 173, PROBE_C_GREEN);
    display.drawLine(40, 177, 43, 173, PROBE_C_GREEN);
}

// Layout (boss style):
//   drawTitle    y=0   h=35
//   Pos panel    y=38  h=28
//   Combined     y=70  h=146  (left: sequence+diagram / right: settings)
//   Warn         y=220 h=14
//   Back         y=239 h=38
//   Btn pair     y=280 h=38

// Redraws ONLY the corner settings fields (opaque boxes) — used by the full draw
// and the dial handler so a jog-dial edit doesn't do a full-screen redraw.
void updateProbeCornerFields() {
    if (currentPendantScreen != PSCREEN_PROBE_CORNER) return;
    int fo = pendantProbeV2.focusedField;
    // 1 decimal — the dial steps these in 0.1 mm (see updateProbeSharedFields).
    probeDrawKVTouch(122, 117, 111, 31, "Probe depth", pendantProbeV2.cornerDepth, "mm", PROBE_C_BLUE, fo==0, 1);
    probeDrawKVTouch(122, 150, 111, 31, "Overshoot",   pendantProbeV2.cornerOver,  "mm", PROBE_C_BLUE, fo==1, 1);
    probeDrawKVTouch(122, 183, 111, 31, "XY retract",  pendantProbeV2.cornerRetXY, "mm", PROBE_C_BLUE, fo==2, 1);
}

void drawProbeCornerScreen() {
    display.fillScreen(PROBE_BG_SCREEN);
    drawTitle("XYZ CORNER");
    probeDrawPosPanel(38);

    uiPanel(&display, 5, 70, 230, 146);

    // Left column: sequence + diagram
    uiText(&display, 1);
    display.setTextColor(PROBE_C_LBLUE);
    display.setCursor(10, 73);
    display.print("SEQUENCE");
    drawSeqStep( 8, 87,  1, "Touch top->Z0", true);
    drawSeqStep( 8, 105, 2, "Probe X & Y",   false);
    drawSeqStep( 8, 123, 3, "Set X0 Y0 Z0",  false);
    drawCornerDiagram();

    // Right column: settings
    uiText(&display, 1);
    display.setTextColor(PROBE_C_LBLUE);
    display.setCursor(122, 73);
    display.print("SETTINGS");

    // Corner selector (tap to cycle) — top of the right column, drawn in the
    // shared tappable-field style (TAPBDR border; yellow is reserved for focus).
    // The result line was removed: sequence step 3 already reads "Set X0 Y0 Z0",
    // freeing the space so all four controls get taller, evenly spaced targets.
    display.fillRoundRect(122, 84, 111, 31, 2, UI_FIELD_BG);
    display.drawRoundRect(122, 84, 111, 31, 2, PROBE_C_TAPBDR);
    display.setTextColor(PROBE_C_LBLUE);
    display.setCursor(125, 87);
    display.print("CORNER");
    display.setTextColor(PROBE_C_BLUE);
    display.setCursor(125, 101);
    display.print(cornerLabels[pendantProbeV2.cornerIdx]);

    updateProbeCornerFields();

    probeDrawWarn(220, "! Position probe above corner edge");

    // Bottom-nav row: Back (left) | work-area selector (right)
    drawButton(5, 239, 112, 38, "Back", PROBE_BTN_BLUE, COLOR_WHITE, 2);
    probeDrawWorkAreaButton(123, 239, 112, 38);

    drawButton(  5, 280, 112, 38, "Main Menu", PROBE_BTN_BLUE,  COLOR_WHITE, 2);
    drawButton(123, 280, 112, 38, "Probe",     PROBE_BTN_GREEN, COLOR_WHITE, 2);

    if (pendantProbeV2.confirmActive)
        probeDrawConfirmOverlay("XYZ CORNER");
}

void updateProbeCornerScreen() {
    if (currentPendantScreen != PSCREEN_PROBE_CORNER) return;
    probeDrawPosPanel(38);
}

void handleProbeCornerTouch(int x, int y) {
    if (pendantProbeV2.confirmActive) {
        if (isTouchInBounds(x, y, 28, 175, 78, 32)) {
            pendantProbeV2.confirmActive = false;
            drawProbeCornerScreen();
        } else if (isTouchInBounds(x, y, 114, 175, 98, 32)) {
            pendantProbeV2.confirmActive = false;
            runProbeCorner();
            currentPendantScreen = PSCREEN_STATUS;
        }
        return;
    }

    // CORNER cycle button (top of right column)
    if (isTouchInBounds(x, y, 122, 84, 111, 31)) {
        pendantProbeV2.cornerIdx = (pendantProbeV2.cornerIdx + 1) % 4;
        drawProbeCornerScreen();
        return;
    }

    // KV fields (right column)
    bool redraw = false;
    if (isTouchInBounds(x, y, 122, 117, 111, 31)) { pendantProbeV2.focusedField = (pendantProbeV2.focusedField==0)?-1:0; redraw=true; }
    if (isTouchInBounds(x, y, 122, 150, 111, 31)) { pendantProbeV2.focusedField = (pendantProbeV2.focusedField==1)?-1:1; redraw=true; }
    if (isTouchInBounds(x, y, 122, 183, 111, 31)) { pendantProbeV2.focusedField = (pendantProbeV2.focusedField==2)?-1:2; redraw=true; }
    if (redraw) { drawProbeCornerScreen(); return; }

    // Back → config hub
    if (isTouchInBounds(x, y, 5, 239, 112, 38)) {
        pendantProbeV2.returnScreen  = PSCREEN_PROBE_CORNER;
        currentPendantScreen = PSCREEN_PROBE;
        return;
    }
    // Work-area selector → cycle G54..G57
    if (isTouchInBounds(x, y, 123, 239, 112, 38)) {
        probeCycleWorkArea();
        drawProbeCornerScreen();
        return;
    }

    // Main Menu
    if (isTouchInBounds(x, y, 5, 280, 112, 38)) {
        currentPendantScreen = PSCREEN_MAIN_MENU;
        return;
    }
    // Probe
    if (isTouchInBounds(x, y, 123, 280, 112, 38)) {
        if (!pendantConnected) { probeDrawWarn(220, "! Not connected", true); return; }
        pendantProbeV2.confirmActive = true;
        drawProbeCornerScreen();
        return;
    }
}
