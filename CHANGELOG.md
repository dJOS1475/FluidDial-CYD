# FluidDial-CYD: 

**ChangeLog:**

**2026-11-29**

v2.4.3
* Change: probe travel moves (back-offs, lowering beside the work, retracts, returns) now run at the **Seek rate** set on the Probe screen, instead of the controller's homing seek rate. Probing now uses just the two speeds you set: **Probe rate** for the slow re-probe, **Seek rate** for everything else. The pendant no longer asks the controller for its homing seek rates.
* Change: the XYZ Corner **Overshoot** default is now **5 mm** (was 2 mm). With a 2 mm ball the probe can now start up to about 4 mm in from both edges, rather than about 1 mm. A value you've already saved is kept.
* Simulator: a new **Probe 3D view** replays the real G-code of any probe routine (Z Surface, XYZ Corner, Bore, Boss and Deflection Cal) against a virtual workpiece for the selected probe type. It shows each move, the touch points and the resulting zero error, and flags any move into the work or alarm.

**2026-11-29**

v2.4.2
* Fix: **XYZ Corner probe sequence.** After touching Z it lowered the probe straight down into the top of the workpiece before moving off the edge, which left a 3D probe triggered and stopped the X probe with an alarm. It then probed Y from outside the X edge, where there is no wall to find. It now lifts, moves off each edge, lowers beside it and probes, and comes back over the corner between X and Y and at the end.
* Change: **probe routines no longer use rapid (G0) moves.** G0 ignores any feed rate, so the backoffs, the lowers beside the work, the retracts and the returns to start were all running at full rapid speed a few mm from the workpiece. Every non-probing move is now G1 at the controller's **homing seek rate** (`axes/<axis>/homing/seek_mm_per_min`; XY uses the slower of X and Y), capped at the max rate. If the controller doesn't report one, the probe Seek rate is used. Probing moves themselves are unchanged.
* Docs: the [Probing Guide](Probing.md) now says where to start the XYZ Corner probe (above the top surface, just inside the corner, within *Overshoot* of both edges) and explains the G1 travel moves.

**2026-11-26**

v2.4.1
* New: **experimental PiBot Pendant V4.2 build target** (`pio run -e pibot_v42`), contributed by @matteohoeren. It adds the PiBot's FT6336U touch panel, backlight, encoder and buttons, a 3-position selector that picks the jog axis, and a potentiometer that sets the jog speed. Hardware validation is still pending, so PiBot binaries are not on the web installer or the Releases page; see [PiBot notes](docs/PIBOT.md).
* No change for CYD pendants: the standard firmware behaves exactly as v2.4.0.
* Build: the GrblParser dependency is pinned by its full commit hash (same library version), and a CI workflow builds both targets and runs host tests on pull requests.

**2026-11-17**

v2.4.0
* New: **a refreshed look across every screen.**
  * **Title bar:** a framed, subtly shaded bar with an icon for each screen on the left and a status box on the right. A wireless pendant shows its signal bars and a battery gauge there, now without the percentage number. A wired (UART) pendant shows a power-plug icon instead.
  * **Buttons:** bright blue with a subtle 3D bevel, and bold text in FreeSansBold. The Main Menu and Probe routine buttons have icons beside their labels.
  * **Colours:** panels are navy with a blue outline and labels are light blue. Selected is now yellow, go/home is green and stop is red.
* New: **redesigned Jog & Homing screen.** A panel shows every axis in both machine (MPos) and work (WPos) coordinates, with the axis being jogged highlighted. HOME, JOG AXIS and JOG INCREMENT sit underneath with large axis letters, above Main Menu | SPEED | Work Area.
* Change: **Work Area** shows Machine Pos and Work Pos together in one framed panel.
* Change: **Probe routines** each have their own colour and icon: Z Surface green, XYZ Corner teal, Bore sky blue, Boss violet.
* Change: probe and override values now read as one line with their unit, e.g. `150 mm/m`, and units are near-white instead of dim grey.
* Change: some long titles are shortened to fit beside the status box: SPINDLE, FEED/SPEED, CONFIG and PAIRING.

**2026-10-18**

v2.3.3
* Change: **new boot logo** — the Fluid Dial wordmark is now the chrome-and-flame design with a **CYD** badge, drawn on a pure black background so it sits seamlessly on the black boot screen.

**2026-10-17**

v2.3.2
* Fix: **Ethernet detection over ESP-NOW.** A wired controller connected to the pendant over ESP-NOW showed `WIFI SSID ---` with an IP of `0.0.0.0` instead of **Wired Ethernet**. ESP-NOW needs the controller's radio switched on, and FluidNC reports a WiFi station line in `$I` whenever the radio is in station mode — even with `$network/type` set to Ethernet — so the controller sent `Mode=STA:SSID=:Status=Not connected:IP=0.0.0.0`. The pendant took that as a WiFi report, which also stopped the Ethernet fallback from running. A station line that hasn't joined a network is now read as "radio on", not "on WiFi": it never overrides an Ethernet report (newer FluidNC sends both, in either order), and it leaves the fallback free to run. UART and ESP-NOW go through exactly the same code; only what the controller reports differs. `0.0.0.0` is also no longer shown as an address — a WiFi controller that is configured but not associated now shows its SSID with `---` — and an IP left over from before is cleared when the Ethernet link is reported down.
* Change: **the boot logo now holds for 10 seconds instead of 7.** A controller with an RS485 VFD configured takes noticeably longer to boot while it probes the spindle, and 7 seconds wasn't always enough for a pendant powering up alongside it. On a wired pendant first contact now lands roughly 13 seconds after a shared power-on. (Added to v2.3.2 after its first publication, without a version bump.)

**2026-10-16**

v2.3.1
* New: **wired Ethernet support.** The FluidNC screen's network row was hardcoded to `WIFI SSID`, so on a wired controller such as the Greyhound it read `---` forever. It now shows **Wired Ethernet** with the controller's wired IP, or **Ethernet (no link)** in amber when the cable is out. WiFi controllers still show their SSID as before. It works on current FluidNC releases as well as newer ones: FluidNC only began reporting Ethernet in its `$I` reply after v4.1.1 shipped, so on those releases the pendant reads `$network/type` and `$Ethernet/Status` instead, when the FluidNC screen is opened. On newer FluidNC the `Mode=Ethernet` line in `$I` carries everything and is always preferred.
* Fix: **wired pendants and cold boots.** When the controller and a wired pendant powered up together, the controller could fail to finish booting (WebUI never up, pendant stuck on "Connecting") or the pendant could reset; plugging the pendant in afterwards was always fine. The pendant opened its link with XON/XOFF flow control on but didn't read it for several seconds, so a booting controller filled its buffer and was XOFF'd mid-boot. Flow control now stays off until the pendant is actually reading, a wired pendant discards the controller's boot output for 3 seconds before talking, and the boot logo holds for 7 seconds on every pendant.
* Fix: the `$I` retry no longer re-sends four times on every connect to a wired controller or one with no network — it was waiting for an SSID that only a WiFi station ever reports.
* Fix: network details now appear even when the controller is already Idle at connect; previously they were only picked up on a state change.
* Fix: a controller moved from WiFi to Ethernet no longer keeps showing its old SSID until the pendant reboots.
* Change: the FluidNC screen's title reads **FluidNC** rather than **FLUIDNC**.

**2026-10-15**

v2.3.0
* New: **folder navigation on the SD Card screen.** The pendant previously listed only the root of the card and threw directories away entirely, so anything filed in a subfolder was unreachable. Folders are now listed first (in cyan, with a trailing `/`), tapping one opens it, and a `..` row at the top of every subfolder walks back up — the same `$Files/ListGCode=<path>` request the controller has always supported, just asked for one folder at a time. Only the open folder is loaded, which also keeps each reply small over ESP-NOW. Running a file now sends its full path (`$SD/Run=/sd/jobs/part.nc`), matching what the original FluidDial file browser has always sent; previously only a bare filename was sent, which could not have worked outside the root.
* New: **the jog dial pages both the SD Card and Macros lists** — one detent per screen of five rows, clamped at both ends rather than wrapping, like every other dial-driven control. The `<<` / `>>` buttons that stepped a single row are gone, replaced by a three-column footer: a teal **JOG − / +** hint making it obvious the dial is what scrolls, a **PAGE 3/20** readout, and Refresh. Tapping either the hint or the readout also advances a page, so the list is fully reachable by touch alone; with only one page both go plain grey and do nothing. Refresh now re-lists the folder you are in rather than jumping back to the root.
* Change: **both lists now hold 100 entries instead of 20.** A card with more than 20 gcode files silently showed the first 20 with no indication the rest existed — 95 taps would have been needed to reach the hundredth file, which is why paging landed in the same release. When a folder holds more than 100 entries the page readout shows a trailing `+` (e.g. `20/20+`) rather than hiding the truncation. Entries are stored in fixed character buffers rather than `String`: 100 small heap allocations on a screen entered *after* the radio is up is precisely the fragmentation pattern behind the v2.2.1 ESP-NOW pairing failure (45 KB free, 564-byte largest block). RAM use rises from 22.7% to 28.4%.
* Fix: **a directory listing that arrived after you had navigated elsewhere could populate the wrong folder.** Replies carry no indication of which directory they belong to, so descending into a folder and immediately going back up could leave the second folder showing the first one's contents. Requests are now tagged with a generation counter and stale replies are discarded. The same exposure exists in the original file browser; it was simply unreachable before folders.
* Fix: **a failed SD listing left the screen on "Loading…" until the 10-second deadline expired** — the error path only ever handled the Macros screen. It now clears the SD screen too and offers Refresh immediately.
* Fix: long filenames are truncated to fit their row instead of overflowing it, and the loaded-file line on the Status screen trims from the left so the filename survives now that it carries a full path.
* Fix: **the page count and the jog hint stayed in their empty-list state until you turned the dial.** The listing arrives asynchronously, and the event that delivers it repaints only the list panel — the footer sits below that panel and was painted just once, on screen entry, when the list was still empty. So a card with more than one page of entries opened showing a greyed-out hint and no usable page count until something else happened to repaint it. The footer now carries its own change check and refreshes on the ordinary 100 ms tick, so it updates the instant the listing lands and still costs nothing when idle. Applied to both the SD Card and Macros screens.
* Fix: **opening a folder could immediately bounce you back out of it.** Touch is sampled on a 200 ms *repeating* debounce while a finger is down rather than on press/release, and the 350 ms bounce guard that absorbs the repeat only armed on a screen *change*. Folder navigation replaces the entire list but stays on the SD Card screen, so a tap held much past 200 ms fired twice — the second landing on row 0 of the folder just opened, which is `..`. Any action that redraws the list under the finger now arms the same guard. Also: row touch targets span the full row pitch rather than only the drawn row, so the 4 px gap between rows no longer swallows taps (36 px targets, matching what the list had before the breadcrumb shortened the rows), and the JOG hint and PAGE readout are one continuous touch region since they do the same thing.

**2026-09-15**

v2.2.6
* Fix: **every probe routine set its work zero at the point the machine *stopped*, not the point the probe *triggered*** — so the deceleration overshoot went straight into the work offset. `G38.2` records the exact position where the probe input fired, but unless FluidNC's `hard_stop` is enabled the machine coasts past it while decelerating, typically 0.2-0.3 mm and more at higher probe feeds. The pendant then issued `G10 L20 P# Z<offset>` from wherever the axis had come to rest, so a Z zero landed consistently *below* the touch-plate surface by the overshoot distance. Reported by a user probing with a router bit on an aluminium plate — the bit left a witness mark from the overtravel on every probe, and their workaround was to set `hard_stop = true`, which works only by removing the overshoot rather than accounting for it. Every routine now returns to the true trigger point — a `G53 G0` to the probe-result parameters `#5061`/`#5062`/`#5063` — before writing the zero. This affects **Z Surface** (Z), **XYZ Corner** (all three axes) and the **Boss** top-surface touch. Bore and Boss *XY* centre-finding were already correct: they read `#5061`/`#5062` and `G53`-move to the computed centre before zeroing, and that proven pattern is what the other routines now share. The corrective move is always a retreat away from the work, so it is safe at rapid and needs no extra clearance. `hard_stop` is no longer needed for accurate zeros and can be returned to its default.

**2026-08-25**

v2.2.5
* Fix: **an axis could get stranded a fraction short of its limit — typically ~0.2 mm — and refuse to jog any closer until you jogged away and came back.** The pendant predicts where an axis will end up, so a fast spin cannot over-commit while the reported position lags behind the queued moves. That prediction is only allowed to run ahead of the real position by moves that are actually queued — but a jog FluidNC *rejects* (`error:15`, travel exceeded) never executes, while the prediction had already counted it. From then on the clamp saw no room left and blocked every further move toward that limit, even though the axis was still short of it. The old re-seed only happened after a gap of more than 400 ms, which is precisely why jogging away and back cleared it. The prediction now resynchronises from the real machine position on any tick where the machine is idle with nothing in flight, so it self-corrects whatever caused the drift. Continuous jogging is unaffected — the machine reports "Jog" for the whole spin, so the prediction still leads while moves are genuinely queued.
* Change: **the default jog increment on a fresh install is now 1 mm** instead of 0.1 mm. Existing pendants keep whatever they last selected; only a fresh flash or Factory Reset picks up the new default.
* Internal: the two position fields in `MachineState` were named opposite to the terms the UI uses — `pos[]` held WORK coordinates and `work[]` held MACHINE coordinates (`work*` was named after the Work Area *screen* that consumed it). That inversion is what swapped both DRO panels in v2.2.2. They are now `wpos[]` and `mpos[]`, matching FluidNC's own status-report terms, and the parallel set of `posX..posA` / `workX..workA` scalars is gone — one representation, named for what it holds, so the panels cannot be wired backwards again. No user-visible change. Also removes dead locals in the Work Area screen and closes a gap where its position snapshot was read outside the state mutex.

**2026-08-25**

v2.2.4
* Fix: **the Work Area screen had its two DRO panels swapped** — MACHINE POS showed work coordinates and WORK POS showed machine coordinates. Introduced in v2.2.2: `MachineState` names these fields inversely (`.pos[]` holds WORK coordinates, `.work[]` holds MACHINE coordinates), so wiring the MACHINE POS panel to `.pos[]` read naturally and was exactly backwards. The Status and Jog screens were unaffected — both already read the right set.
* Fix: **jogging can now reach the full travel of every axis.** The soft-limit clamp added in v2.1.3 held back 0.5 mm from *both* ends of travel to "stay off the switch", but there is only one switch and the opposite end is a pure soft limit with no hardware behind it. The practical effect was that an axis could never be jogged onto its own zero — it stopped roughly half a millimetre short and the only way to get there was to re-home. Both bounds are now reachable exactly. The clamp still does the job it was added for: an oversized jog is truncated to land precisely on the limit rather than past it, and once at a limit further jogs in that direction are dropped instead of being sent as no-ops. FluidNC's own soft limits (`$20=1`, `$22=1`) remain the authoritative backstop, as originally recommended.

**2026-08-24**

v2.2.3
* Fix: **jogging toward one end of an axis silently did nothing — no error, just no motion — on a machine whose homing switch is not at MPos 0.** FluidNC's `homing/mpos_mm` setting lets a switch be assigned any MPos on homing (default 0, but a real per-axis setting — e.g. a switch mounted at the far end of travel, configured with `mpos_mm` equal to `max_travel`). The pendant's jog clamp assumed every switch sits at MPos 0 and derived the safe travel envelope from that assumption alone. On an axis using a non-default `mpos_mm`, the pendant believed the axis was already at its limit while it was still mid-travel, and silently reduced every jog tick toward the far end to zero distance before a `$J` command was ever sent — so FluidNC never even saw the move, and never had the chance to report an error. Found via a user report on a Z axis homed at the top of travel (`mpos_mm: 64`, `max_travel_mm: 64`); confirmed against FluidNC's source and reproduced exactly in the simulator. The pendant now reads `homing/mpos_mm` for X, Y and Z and anchors the envelope on it, so the fix is exact for any configuration rather than tuned to this one case. A machine using the default `mpos_mm: 0` (the vast majority) sees no change in behaviour — the math is algebraically identical to before at that value. Does not apply to A/B/C: those axes have never been subject to this clamp (X/Y/Z-only by design, since a rotary A/B/C has no linear travel envelope to protect).

**2026-08-21**

v2.2.2
* Fix: **random disconnections and restarts on wired (UART) pendants.** Software flow control was never actually enabled: ESP-IDF requires both XON/XOFF thresholds to be below the 128-byte hardware FIFO length, the code passed 128 and 250, so the call was rejected before it touched the hardware — and its return value was discarded, so nothing reported it. The link has therefore been running at 1 Mbaud with no flow-control backstop and roughly 41 ms of buffer headroom: when the pendant could not drain fast enough the controller kept transmitting, bytes were lost, and the result surfaced as a garbled reply, a dropped connection or a restart. Thresholds are now 64/120 (valid, and late enough that XOFF still rarely fires) and the result is checked. Confirmed by a user who could reproduce the fault reliably and has seen no crashes since.
* Fix: **the pendant rebooted the moment it connected, on machines with more than four axes.** GrblParser reports up to six axes, but every axis display built its own four-entry `{ "X", "Y", "Z", "A" }` table and looped to the reported axis count — so a five- or six-axis controller read a `const char*` off the end of the array and the first dereference panicked the ESP32. It hit exactly the three screens that show positions (Jog, Status, Work Area) and only once status reports began flowing, which is why the pendant looked stable until the link finished syncing and why every other menu was fine. Present since v2.1.7; whether it crashed instantly or intermittently depended on what happened to sit next to the array on the stack, which is why it worsened between releases. Axis labels now come from one shared `AXIS_NAMES[]` sized `PENDANT_MAX_AXES`, positions from per-axis arrays, and the reported count is clamped before anything indexes on it. B and C axes now display rather than being dropped. The old (pre-new-UI) build never had this — it used `"XYZABC"[axis]`.
* Fix: **UART receive overflow was invisible.** The driver was installed with no event queue, so a FIFO or ring-buffer overrun silently discarded bytes and surfaced only as a garbled reply. An event queue is now installed and drained from the comms poll hook, overflows are counted, and the first one is reported.
* Fix: **a UART configuration failure caused a silent reboot loop.** The error path was `while (1) {}`, which starves the idle task until the 15 s task watchdog panics and resets — and its one log line compiles out of the shipped build. It now returns and leaves the UI running, so a dead serial link presents as a dead link rather than a rebooting pendant.
* Fix: **`register_peer()` failing is no longer silent.** Four of its ten call sites discard the result, and a peer that never registers is a link that never works. The failure now reports the `esp_err` name along with free heap and largest free block, so an allocation failure caused by fragmentation is distinguishable from a logic error.

**2026-08-20**

v2.2.1
* Fix: **ESP-NOW pairing failed on some pendants — no discovery packet was ever sent.** `init_system()` allocated a 240x240 8-bit offscreen canvas (57,600 bytes) at boot on every build. Only `refreshDisplay()` ever puts that buffer on screen, and it is called exclusively from the old Scene classes — the new UI draws to the display directly and through the shared panel sprites, so under `USE_NEW_UI` the canvas was allocated, never drawn, and never freed. Together with the panel scratch it left the heap small and badly fragmented: measured on a resistive pendant at 45 KB free with a **largest free block of 564 bytes**, at which point `esp_now_add_peer()` cannot allocate. The beacon then silently skipped its broadcast, so the pairing screen sat on "Waiting..." indefinitely with nothing on the wire. The canvas is now allocated only for old-UI builds. Capacitive boards had slightly more headroom and usually stayed just above the cliff, which is why this looked like a timing or board-specific fault.
* Fix: **resistive CYD pendants shut down about 5 seconds after boot** ("POWERING OFF"), repeatedly, and sent an unwanted soft reset to the controller each time. The three physical-button pins were assigned but never configured on the resistive board — the capacitive init pulls them up, the resistive one did not. That matters on this variant specifically: the resistive CYD has no connector for those pins, so the RGB LED stays in circuit and users solder buttons straight onto its legs. Left as a bare input, GPIO4 (red) floats at roughly Vcc minus the LED's forward drop — about 1.3 V, inside the ESP32's indeterminate band — and reads LOW more often than not. The button handler reads that as "red held", which fires `Reset` + `$X` at the controller immediately and the red long-press power-off 5 s later. The pins are now pulled up, so an unwired (or partly wired) board reads them as inert.
* Fix: **GPIO4 is left under RTC control after a deep sleep.** It is the ext0 wake source, so `deep_sleep()` hands the pad to the RTC controller and nothing ever hands it back. It is now released before the buttons are configured, so the fix above holds on a wake-from-sleep boot and not only a cold one.
* Fix: **the controller config burst was sent three times** in the seconds after an ESP-NOW link came up. Two separate places posted the connect event — the parser's receive-timing edge and the radio link-up edge added in v2.2.0 — on top of the query burst `onStateChange()` already issues. The parser edge is now UART-only; on ESP-NOW the radio link-up edge is the single trigger.
* Fix: **heavy panel flicker after connecting.** Six different places post a screen-refresh event — every status report, state changes, several parser callbacks and the ESP-NOW link tick — and each one forced an immediate repaint. They arrive in bursts, most visibly right after pairing, driving the redraw far past the display's useful rate. Refreshes are now coalesced with an 80 ms floor and the existing 100 ms periodic tick renders the latest state; these events carry no data, so nothing is lost.
* Diagnostics: the boot log now reports the **largest free heap block** alongside free heap, and a discovery beacon the radio refuses is logged instead of being skipped silently. Free heap alone hid the fault above completely — 45 KB free looks healthy until you see the largest block is 564 bytes. A `cyd_new_ui_combined_debug` build environment was added for this (the shipped build compiles all debug output out, which is why the serial monitor is silent on it).
* Note: the button and RTC fixes are inside the resistive board init — capacitive pendants are untouched. Resistive boards have no Li-Ion PMIC, so they still show no battery indicator; that is by design, not a missing feature.

**2026-08-15**

v2.2.0
* **The WiFi transport has been removed.** It was unreliable in practice — the CYD's small antenna plus FluidNC serving its WebUI and the pendant WebSocket on the same port 80 made it the least dependable way to talk to a controller. **If you rely on WiFi, stay on v2.1.11**, which remains installable from the Releases page. The pendant now offers **UART** (wired, unchanged) and **ESP-NOW** (new).
* Add: **ESP-NOW transport.** A direct, encrypted peer-to-peer radio link to the controller — no access point, no DHCP, no TCP. Requires **FluidNC v4.0.4 or newer**, which ships ESP-NOW in the stock release (no custom controller build needed). Pairing uses P-256 ECDH so each pendant/controller pair gets its own key. Up to **5 machines** can be paired and switched between from the new Machines screen.
  * **Feature parity with UART.** ESP-NOW is a byte-stream transport exactly like UART, so probing, jogging, homing, overrides, SD job streaming, the DRO and macros all work identically — there is no ESP-NOW-specific behaviour to learn.
* Add: **Connection screen** (replaces WiFi Setup). Pick UART or ESP-NOW, see live link state, machine name, peer MAC/channel, signal strength and the receive-path counters (**RX BYTES / LOST / DROP**). Changing transport **reboots the pendant automatically** after a 5-second countdown — the transport is only read at boot, so the restart is required rather than optional. Tapping the other transport during the countdown restarts the timer, so a mis-tap costs nothing.
* Add: **ESP-NOW Pairing screen.** The pairing action happens on the *controller* (`$espnow/pair`, or WebUI > Settings > ESP-NOW), so the screen leads with the steps and ticks them off as they complete. Reached from **Connection > Pair New** — pairing starts when you're ready for it, not automatically at boot. The window times out after 90 s with Retry/Cancel rather than waiting indefinitely.
* Add: **Machines screen.** Lists paired controllers with signal and an ACTIVE marker; tap to switch, Forget (with confirmation) to remove.
* **Change: macros must now be in `macrocfg.json`.** The WebUI v3 `preferences.json` format is **no longer supported** — put your macros in `macrocfg.json` (WebUI v2 format) on the controller. v2.1.x read `preferences.json` first and fell back to `macrocfg.json`; the pendant now uses `macrocfg.json` only.
* Fix: **Macros and the SD card listing never loaded over ESP-NOW** ("loading", then "couldn't load"). Two independent faults, both invisible to the packet-loss counters:
  * FluidNC enables **200 ms auto-reporting** on an ESP-NOW channel as soon as a peer pairs, so ~5 status reports a second are interleaved into the same byte stream as the reply. The pendant streamed *every* byte into the JSON parser while a request was in flight, which fed those `<Idle|MPos:...>` lines into the document — killing the parse *and* stopping the reports ever reaching the line parser, which is why the DRO went stale at the same time. Incoming data is now demultiplexed **per line**: `<` and `[` lines go to the normal parser, everything else is reply payload. The decision is made on each line's first byte with nothing buffered.
  * Fragment reassembly had **one slot**. Every outgoing message carries its own sequence number, so a multi-line reply is a burst of separate messages, and ESP-NOW gives no cross-message ordering. A fragment of a new message silently destroyed the one in progress, so any multi-fragment message that got overlapped was lost — while short single-fragment ones (the version string, status reports) always survived. There are now four slots, and each message is emitted as soon as it completes. (Releasing them in strict sequence order was tried and is wrong: it assumes the sequence numbers observed are contiguous, and one gap stalls the cursor for its whole timeout while later messages fill the slots and are evicted — which loses everything after the first message of a multi-line reply, e.g. `$I` returning the firmware version but never the IP/SSID line that follows it.)
* Fix: **the pendant stayed on "Syncing" until a command was sent, and status/DRO were stale.** GRBL realtime bytes (`?` status poll, `!`, `~`) are out-of-band and must bypass the outgoing line buffer, but the ESP-NOW send path only treated them that way when the buffer happened to be empty. Core 0 emits the `?` poll while Core 1 pushes line commands, so whenever a partial line was buffered the `?` was appended *into* that command — losing the status request and corrupting the command. Sending a newline-terminated command such as `$H` flushed the buffer and made it briefly work, which is what made the fault look like "homing fixes it". Realtime bytes now bypass the line buffer unconditionally.
* Fix: **settings queries asked the controller eight questions and could not read the answers.** `parse_dollar()` matches replies only against items registered in `configRequests`, but the connect-edge burst sent `$110`, `$130`-`$133` and `$23` as raw text without registering them — so those items were permanently "unknown" and their consumers silently kept compiled-in defaults (per-axis jog travel stuck at 0, jog max feed at 10000 mm/min, homing direction mask at its default). Present since the queries were made non-blocking; it affects UART as well as ESP-NOW. They now go through a registering, non-blocking `ConfigItem::request()`.
* Add: **the rest of the startup queries are verified and retried too.** Following the status/`$I` retry, the same treatment now covers the settings burst and the homing cycle/allow items — `configRequests` is emptied entry by entry as replies arrive, so a non-empty list is an exact "still unanswered" set and only outstanding queries are re-sent — and the `$A` alarm-code request, whose `awaiting_alarm` flag is already its own completeness check. All are bounded to four attempts and reset on the next reconnect, so nothing polls forever if a controller genuinely never answers.
* Fix: **the startup exchange is now verified and retried instead of fire-and-forget.** The pendant asked for status once every 4 s and fetched the controller config with a single one-shot burst, and nothing checked that either reply arrived. ESP-NOW does lose data on the boot burst — receive-path loss shows up at close range with full signal, so packets are being dropped after the radio hands them over (ring/queue overflow) rather than lost over the air — and a lost reply meant the pendant simply waited forever. That is the "stuck on Syncing until you home" fault: homing was just the next thing that happened to provoke a reply. The pendant now re-polls for status every 500 ms until a report is actually parsed, and re-requests the config (up to four times) if the `$I` reply came back incomplete — the firmware version arriving without the Mode/IP/SSID line that follows it in the same reply. Both checks stop the moment their data is in, so steady-state traffic is unchanged. The ISR-to-poll packet queue also goes back to 48 entries after being briefly cut to 24; the observed loss showed the smaller depth was genuinely overflowing.
* Fix: **nothing arrived from the controller after boot until you homed** — no status, and intermittently no firmware version, IP or SSID either. Outgoing ESP-NOW messages are discarded unless the link has reached its Connected state, but the pendant's connect edge is driven by GrblParser's receive timing, which the controller's keepalives satisfy *while the link is still synchronising*. The one-shot `$G`/`$I`/`$A` config burst could therefore be issued into that window and vanish silently, with nothing to retry it — until some later command (homing) happened to be sent after the link was up, at which point everything appeared at once. It was a race, which is why the symptom came and went between boots. The config fetch is now re-issued on the real radio link-up edge.
* Fix: **the pendant sat on "Syncing" after boot until you pressed Reset or Home.** Two things combined. FluidNC's `Channel::autoReport()` gates its periodic status report on `motionState()`, so an **idle machine emits no status reports at all** no matter what the report interval is — the `?` poll is the only source of status while the machine sits still, and homing was simply the first thing that changed state enough to force a report out. And the poll itself was sent as an out-of-band ESP-NOW realtime packet, which was not reaching the controller even though ordinary commands and their replies were flowing normally in both directions. `?` is now sent as a plain byte in the data stream — exactly how UART sends it, and FluidNC extracts realtime characters out of the incoming stream identically on both. It goes as its own message, never appended to a partial command, so it still cannot be spliced into one. The pendant also polls once on the link-up edge instead of waiting up to 4 s, and a poll issued while the link is still coming up is replayed rather than dropped.
* Fix: **a macro request that got an `error:` reply gave up silently.** The fallback chain is driven from the end of the JSON document, and an error reply produces no document — so the request simply stopped and the screen sat until its own timeout. Errors now advance the chain.
* Fix: **noticeably more screen flicker on ESP-NOW than UART.** Three separate causes:
  * The shared panel scratch was created at the *common* panel size (230x65) but several screens draw taller panels. `beginPanelSprite()` grew it on demand with `deleteSprite()` **then** `createSprite()` — a ~30 KB free-and-reallocate at runtime. With the radio up the heap is fragmented enough that this intermittently failed, and because the delete happened first a failure destroyed the working buffer and dropped **every panel on every screen** into the direct-draw path. The scratch is now sized once to the largest panel and never grown, shrunk or freed.
  * When a panel *did* fall back to direct drawing, `endPanelSprite()` still pushed the scratch over it — painting the last panel that used the scratch (typically from a different screen) straight over the one just drawn, as a rapid alternation between two unrelated panels.
  * The Connection screen's LINK panel was drawn straight to the display on every 100 ms tick, so the background wipe and the text redraw were two visible steps. It is now sprite-backed like every other panel — and because at 116 px tall it would need 53 KB of scratch (heap the radio needs, and when the allocation lost the panel silently went back to direct-drawing), it renders as two atomically-pushed horizontal bands instead of one oversized buffer.
* Fix: **a failed radio looked like a peer that was merely out of range.** `espnow_init()` has several failure paths (queue allocation, `esp_now_init`, PMK, callback registration) that left the pendant showing "Reconnecting" or "Waiting..." forever. The Connection and Pairing screens and the main-menu status panel now say **"Radio down — ESP-NOW failed to start"**. The panel scratch is also allocated *after* the radio rather than before it, so a cosmetic buffer can never starve `esp_now_init()`, and it falls back to a smaller size rather than failing outright.
* Fix: **Forget and machine-switching did nothing when the radio was down.** Both were gated on the radio being up, but the machine list lives in NVS and needs no radio — so a failed radio made the Machines screen silently read-only, which reads as a broken button rather than a broken radio. Only the radio-side teardown is gated now.
* Fix: **the FluidNC screen reported a controller firmware version it had never read.** The field defaulted to a plausible-looking `v3.7.16` and rendered in the same green as a genuine reading. It now shows `---` until a `[VER:]` report actually arrives, and unread `IP ADDRESS` / `WIFI SSID` placeholders are dimmed so they cannot be mistaken for real values either.
* Fix: **the battery icon showed "charging" on battery power alone.** Charging is inferred from the cell voltage, and the old test compared a fast and a slow moving average, tripping on 3 mV of divergence. Measured on hardware the cell hops +/-10-20 mV between samples, and a 20 mV hop produces almost exactly 3 mV of divergence — the threshold sat right on the noise floor. Raising it was not an option either: a real Li-Ion charge moves only ~0.2 mV per sample, far below the noise, so no rate-of-change threshold can separate the two. Detection now uses a **50 mV deadband on total travel** from a reference point instead: noise is bounded and can never accumulate past the band, while a real charge or discharge crosses it every 50 mV and re-baselines. An absolute "pinned near full = on charger" rule was also removed — it could not tell a full pack on the charger from a full pack resting on the bench, because by voltage they are identical.
* Hardening: incoming lines are truncated just short of GrblParser's unchecked 1024-byte line buffer, so an oversized reply is lost rather than corrupting adjacent memory; and a JSON reply that never completes releases the parser after 20 s rather than latching and leaving the pendant deaf to status reports.
* Upgrade note: a pendant upgrading from v2.1.x with WiFi selected will come up on **UART** — any stored transport the firmware no longer recognises falls back to the wired path rather than booting into a dead link with no way out.
* Size: the firmware is **212 KB smaller** (1,336,480 -> 1,119,405 bytes; 51.0% -> 42.7% of the app partition) and uses ~10 KB less RAM, with the WebSocket client, TLS stack, and Arduino WiFi/TCP layers all gone.

**2026-07-27**

v2.1.11
* Change: **the jog increment DIAL box now takes two taps to reach adjust mode.** Tapping it used to hand the encoder straight over to stepping the coarse value, which took the dial away from jogging the moment you selected it. Now the first tap just **selects** the coarse increment — you keep jogging with it, exactly like the other three slots — and a **second tap** switches the encoder to stepping 10/50/100. A further tap hands the encoder back to jogging and **restores the axis you were on**, so you can change the coarse increment and carry on without reaching for an axis button. Tapping an axis is still the other way out. (Once the slot is selected it simply toggles jog ↔ adjust, so returning to the screen with it already selected means the first tap adjusts.)
* UI: **button rows now span the full width evenly.** The HOME, JOG AXIS and jog-increment rows, and the coordinate-system row on the Work Area screen, each used their own hardcoded pitch and all ended short — 5 px of margin on the left but 11-15 px on the right. They now share one layout grid (5..235, 2 px gaps) so every row ends flush on both sides and the rows line up with each other. Buttons are a few pixels wider as a result, so the touch targets grew slightly.
* Fix: **resuming a spin straight after a dial-stop needed an extra detent to re-arm.** The watchdog reset its rapid-tick counter to 0 after cancelling, while a fresh spin starts from 1 — so a resumed spin armed on its 3rd detent instead of its 2nd, and if you stopped again inside that window the axis coasted. Both paths now seed identically. A single deliberate detent (>100 ms gap) is still never cancelled.
* Improve: **continuous jogging stops sooner when you stop turning the dial.** The dial-stop watchdog used a fixed 150 ms of silence before sending JogCancel. That figure had to be sized for the *slowest* spin — gaps between detents can legitimately reach 100 ms, and firing sooner would cancel a jog you were still commanding — but the margin was then paid on every spin, including fast ones with 20 ms gaps. The timeout now scales with the measured tick rate (2.5x the running average, clamped to 60–150 ms): a slow spin keeps the old protection, a fast spin stops in **60 ms instead of 150 ms**. At 5000 mm/min that cuts the latency component of overshoot from ~12.5 mm to ~5 mm. The remainder is FluidNC's own deceleration ramp (`$120`/`$121`/`$122`), which no pendant-side change can shorten.

**2026-07-26**

v2.1.10
* Fix: **turning the jog dial while the "CONFIRM PROBE?" prompt was up corrupted the prompt and silently changed the probe settings underneath it.** Introduced in v2.1.8: the flicker fix redrew only the settings fields on each detent, and those fields overlap the dialog, so they painted straight over it — while the value you were about to confirm moved without you seeing it. On Bore/Boss a nominal diameter that drifted mid-prompt could drive the probe into the part. The dial is now inert whenever the prompt is showing (Z Surface, XYZ Corner, Bore, Boss), matching the existing behaviour of the calibration overlay.
* Change: **the jog increment row drops the hidden triple-tap.** The fine/coarse sets are gone; the first three slots are fixed and the fourth is a **DIAL box** holding the coarse values — **10 / 50 / 100 mm** (metric) or **.5 / 2.0 / 4.0 in** (imperial). Tap it to hand the encoder over to stepping that value (the DRO reads "JOG INCREMENT" while it's live), then tap any axis to go back to jogging with the coarse value still selected. Same pattern as the Speed field, so nothing is hidden behind a gesture and the 600 ms tap window is gone.
* Fix: **the Status screen's position readout was wrong in inch mode.** It printed one decimal regardless of units — 0.1" is 2.54 mm, far too coarse to read a position from — and carried no unit label at all. It now shows 3 decimals in inches (0.025 mm, the same real-world grain as 0.1 mm) and adds a dim **mm**/**in** hint, matching the probe screens' position panel. Metric stays at 1 decimal.
* UI: **colour cleanup.** The **XYZ Corner** routine button was drawn in the exact colour that means "selected" everywhere else, so it read as active when it wasn't — it's now indigo. The **main menu** is grouped by what each destination is for (machine · cutting parameters · jobs) so you can land on the right button without reading it; nothing moved. On **Feeds & Speeds** the DIAL box moves to the end of each row so the presets read 50 → 150 in order, matching Spindle Control.
* UI: **probe settings no longer show decimals they can't produce.** Fields the dial steps in 0.1 mm displayed three decimals, so the last two digits were always zeros — now one decimal. **Deflection** keeps its three (it steps in 0.001 mm and the calibration routine writes a measured value).

**2026-07-19**

v2.1.9
* Fix: **the pendant now reports its own version correctly.** v2.1.8 shipped with `FIRMWARE_VERSION` left at `v2.1.7`, so the FluidNC screen read v2.1.7 on an otherwise-correct v2.1.8 build. The firmware itself was unaffected — the probe-screen flicker fix and everything else in v2.1.8 were present and working; only the displayed label was wrong. No functional changes in this release.

**2026-07-11**

v2.1.8
* Fix: **probe screens no longer flash when you turn the jog-dial.** Adjusting a focused setting (probe rate, retract, corner depth, bore/boss dimensions, etc.) previously redrew the entire screen on every encoder detent, blanking and repainting the whole display each tick. Dial input now redraws only the affected field boxes in place, across all 7 probe screens (hub, Z Surface, Corner, Bore, Boss, and both Config screens).

**2026-07-06**

v2.1.7
* Change: **Boss shape is now toggled by tapping the diagram** (a single tap cycles Circular ↔ Rectangular), replacing the hidden triple-tap on the first settings field. The diagram is bordered like a button with a "Tap: shape" hint — since the diagram is itself the mode indicator, tapping it to change the shape reads naturally, and the first settings field goes back to plain single-tap-to-focus (no more fighting the focus toggle).

**2026-07-05**

v2.1.6
* Fix: **handwheel jog-stop now works at every increment.** In v2.1.5 the dial-stop JogCancel only fired for coarse (10 mm+) jogs; at **1 mm and finer** the axis kept coasting after the dial stopped. Cause: a fast fine-increment spin produces more jog sends than FluidNC's planner accepts, so many were dropped by the flow-control gate *before* the continuous-spin detector ran — making the spin look intermittent and never arming the stop. The dial cadence is now recorded for **every** detent (before the flow-control drop), so a continuous spin is recognised and stopped on dial-stop regardless of increment. Single deliberate detents still complete their full move.

**2026-07-05**

v2.1.5
* Safety: **jogging now stops when the dial stops (handwheel/MPG behaviour).** A single deliberate detent completes its full move as before, but a **continuous spin** is halted the instant you stop turning — the pendant sends a real-time **JogCancel** (0x85) after ~150 ms of dial silence, which flushes FluidNC's queued jog moves so the axis stops where you stopped, instead of coasting through the commanded distance. Tunable via `JOG_CONTINUOUS_MS` / `JOG_STOP_MS`.
* Fix: **spindle/feed override no longer floods the controller.** Reaching a target % previously reset to 100% and fired up to ~25–50 real-time bytes in a tight loop, which could overrun a Modbus VFD's queue (`VFD Queue Full`, wrong landing) or starve FluidNC into a task-watchdog reboot. It now **anchors off the current reported %** and walks to the target with **coarse (±10%) + fine (±1%)** steps, **one byte every 60 ms** — e.g. 100→75% is 7 gentle bytes instead of 26, with no jump to 100% first. Works during a running job (realtime bytes only). Applies to both spindle and feed, buttons and dial.
* Add: **3D-probe deflection calibration on the Probe Config screen.** A new **Deflection Cal** panel with a **Gauge width** field (default 50.8 mm = the 2″ face of a 1-2-3 block) and a **Calibrate** button (with a confirm prompt). It touches the gauge top for a safe depth, probes the ±X faces from outside (10 mm clear, 5 mm below top — never plunging onto the part), and computes the deflection, showing the result to Apply/Cancel. It **never changes your work zero**. Deflection is now **added** to the ball radius (may be negative) and can also be entered manually.
* Change: **the Jog & Homing and Status DROs now show MACHINE coordinates** (MPos), matching the Work Area screen — homing and travel reasoning live in machine space. The Status position panel is relabelled **MACHINE POSITION**.

**2026-07-04**

v2.1.4
* Add: **Rectangular / square boss probing.** The Boss screen now handles rectangular features as well as round ones. **Triple-tap the first settings field** to switch between **Circular** boss (one *Nominal dia.*) and **Rectangular** boss (independent **X size** / **Y size**); the field labels and the diagram change to confirm the mode (rectangular shows a top-down view of the boss with inward ±X/±Y arrows and a Z0 centre mark). Centre-finding is the same opposed-pair midpoint (exact for a rectangle too) with X re-centred before the Y pair; the only difference is each axis's seek/clear distances are sized from its own half-dimension. Sets **X0/Y0/Z0** as before.
* Change: the boss **Probe depth** field is relabelled **Probe depth Z** to distinguish it from the new horizontal size fields (it always meant the Z depth below the boss top).

**2026-07-04**

v2.1.3
* Safety: **jogging can no longer be driven past the machine's soft limits.** The old per-tick distance cap only bounded a single encoder detent, so cumulative `$J=G91` jogs could still walk an axis into a hard stop. The pendant now clamps every jog so the resulting **absolute machine position** stays inside the homed travel envelope. The per-axis envelope sign is read from the controller's **`$23`** homing-direction mask (home = MPos 0; homes + → `[-$13x, 0]`, homes − → `[0, +$13x]`), so mixed homing directions are handled correctly with nothing assumed. A 0.5 mm margin keeps the tip off the switch at both ends. The clamp works against a **predicted** position that leads the reported MPos by queued-but-unexecuted jogs (re-seeded from the real MPos when a jog burst ends and the machine idles), so a fast continuous spin can't over-commit while FluidNC's status lags. Engages only for X/Y/Z once travel + `$23` are known and the machine isn't in Alarm; otherwise it falls through to FluidNC's own soft limits unchanged. **Recommended companion setting: enable FluidNC soft limits (`$20=1`, with homing `$22=1`) as the authoritative backstop.**
* Improve: **Bore/Boss now probe 4 points at 90° (±X, ±Y)** instead of 3 at 120°. The centre is the midpoint of each opposed pair — division-free, and it cancels the tip radius per axis. The **X pair is probed first and the tool re-centres in X before the Y pair**, so the Y touches run through the true vertical diameter and contact each wall head-on even from a well off-centre start. Same probe count as before (one extra re-centre move).
* Improve: **3D-probe Deflection is now applied.** The Probe Config screen drops the unused *Stylus length* and *Pre-travel* fields; the remaining **Deflection** value (default 0) is subtracted from the ball radius in every 3D-probe offset (Z Surface, Corner edges, Boss top) as an optional accuracy tune. Centre-finding (Bore/Boss) is unaffected — deflection cancels radially.
* UI: **colour + affordance cleanup.** Red is now reserved for warnings/alarms — editable field values use one consistent palette (cyan editable / yellow focused). Every tappable field gets a visible border (borderless = read-only, yellow border = focused), so buttons like the Work-Area chip no longer look read-only. The XYZ Corner screen was rebalanced (taller, evenly spaced fields). The Bore screen's positioning warning now matches the Boss screen's amber (was red).

**2026-07-01**

v2.1.2
* Fix: **Bore/Boss centre-finding was broken** — the centre-average expression used curly braces `{ }`, which FluidNC's parser rejects (it only groups with square brackets), so the final centre move errored out. Corrected to valid nested `[ ]`.
* Fix: **Bore/Boss computed the centre in the wrong coordinate frame** — FluidNC returns G38 probe results in **machine** coordinates, but the routines were treating them as work coordinates, so the found centre was off by the active work offset. The maths and the final move are now done in machine coordinates (`G53`).
* Improve: **Bore/Boss now use radial 3-point probing** — three points 120° apart, each approached **perpendicular to the wall** (no tangential skid), fitted to a circle (circumcentre). More accurate than the old ±X/±Y sweep, and exact even when you don't start dead-centre.
* Fix: **automatic work-zeroing now takes effect** — every routine (Z Surface, XYZ Corner, Bore, Boss) now **activates** the selected work coordinate system (G54–G57) before it probes, so the zero it sets is live in the system shown on screen; no manual re-zero.

**2026-06-27**

v2.1.1
* Fix: the **XYZ touch-plate corner probe now compensates for the plate's wall thickness** — previously the X/Y zero landed on the plate's outer face instead of the true workpiece edge. The **XY offset X/Y** config fields are now applied (in the approach direction, the same way the 3D probe's ball radius is), so the corner zeroes on the workpiece edge. The 3D-probe corner is unchanged.
* Docs: added a **Calibration** section to the [Probing guide](Probing.md) — how to dial in the effective ball radius (3D probe) and the plate offsets (touch plate) against a known reference.

**2026-06-26**

v2.1.0
* Probing — **crash-safe two-pass probing across all routines** (Z Surface, XYZ Corner, Bore, Boss): every wall/surface is reached with a **fast seek + slow re-probe** `G38.2` move — never a blind rapid — so a wrong nominal size can no longer drive the tip into a wall, and the slow second pass improves repeatability. The default **seek rate is now 500 mm/min** (≈19.7 in/min).
* Probing — **Bore** reworked: probes the walls with no Z motion at all (place the tip inside at any depth), **re-centres on X before the Y pair** so Y runs through the true diameter, and sets **X0/Y0 only** — Z work-zero is done separately with the Z Surface routine. Also fixed a latent **Boss** crash where the tip could be carried back over the feature between sides (now lifts straight up). Boss still touches the flat top to set **Z0**.
* Probing — **XYZ Corner now always probes X/Y/Z** (the Axes selector was removed).
* UI — **all four probe routine screens share one consistent layout**: a combined Sequence/Settings panel, a **probe-sequence list** and an at-a-glance **probe diagram** on the left, and a **Work Area (WCS) selector** on each screen — tap to cycle **G54→G57** for the system the probe will zero. The Z Surface, Corner, Bore and Boss screens were all brought in line with this style.

**2026-06-25**

v2.0.6
* Feature: **screen sleep** — battery (WiFi) pendants now blank the display (backlight off) after **15 minutes of inactivity** while the CNC is **Idle**, or while the pendant has been stuck **"Connecting"** that long. A **touch anywhere wakes it** back to the exact screen you left, and the waking touch sends **no command** to the controller. It never sleeps mid-job: any active machine state (Run/Jog/Hold/Home/Alarm) keeps it awake and resets the timer, and it wakes automatically if a job starts or an alarm fires while blanked. The WiFi Setup screen is excluded. **Wired (UART) pendants never sleep** — they're powered by the controller and have no battery, so they switch off with it.
* Fix: the **charging indicator no longer false-triggers for minutes after boot** on a battery-only pendant — the boot load spike sags the cell, and the recovery as that load eased was being misread as a charging trend. A post-boot settling window now holds the trend detector off until the cell voltage stops climbing (or a 3-minute cap), so the lightning bolt only appears when actually on charge.

**2026-06-14**

v2.0.5
* Feature: the **A axis (4th axis)** is treated as rotary on the Jog & Homing screen — the DRO shows a **degree symbol** (°, drawn as a small ring) instead of "mm"/"in", and the **"JOG INCREMENT (mm)" label reads "JOG INCREMENT (deg)"** when A is selected. X/Y/Z still show mm/in, and the alarm state still takes precedence over the unit.

**2026-06-14**

v2.0.4
* Fix: **wired (UART) pendants no longer have their feed rate drift down mid-job** — `dbg_printf()` wrote debug output to UART0 via `vprintf`, which on a wired build is the same port the pendant uses to reach FluidNC, so debug text was injected into the control stream (and read by the controller as feed-override realtime commands). `dbg_printf()` now routes through the gated debug path — silent in the shipped firmware and never on the controller UART; two stray raw `printf` calls were cleaned up the same way.

**2026-06-14**

v2.0.3
* Feature: **charging detection + indicator reworked** — charging is now inferred from the battery-voltage trend (a fast/slow EMA crossover, tuned for Li-Ion cells) instead of the IP5306's status bits, which proved unreliable on these boards; it reacts within ~30 s of plugging in. The indicator is now a **full-height yellow lightning bolt** overlaid on the battery icon, replacing the previous red outline.
* Docs: README WiFi transport corrected to **WebSocket** (was described as Telnet/TCP); added a battery **"off"-mode drain** note — deep sleep still draws a few mA, so charge after use.

**2026-06-14**

v2.0.2
* Fix: the WiFi **captive portal again starts on a clean build** — `comms_init()` was defaulting to UART whenever no transport override was stored in NVS (i.e. every fresh flash / factory reset), so a battery pendant silently picked UART and never raised the setup AP. It now autodetects from hardware when no override is stored (battery/IP5306 pendant → WiFi + captive portal, wired → UART); an explicit UART/WiFi choice from the WiFi Setup screen still overrides and persists. The transport toggle now flips the *active* transport so it points the right way after an autodetected default.
* Fix: the captive-portal **soft-AP now hands out DHCP leases** — `softAPConfig()` was called *after* `softAP()`, which left the on-AP DHCP server not serving, so a connecting phone/PC got a `169.254.x.x` (APIPA) address and couldn't reach `192.168.4.1`. The AP IP/subnet is now configured before `softAP()` brings the AP up.

v2.0.1
* UX: the probe-type label on the Probe config screens ("3D Touch Probe" / "Z-Height Touch Plate" / "XYZ Touch Plate") is now green instead of dim grey, for better legibility
* Fix: the web installer's **Update** path no longer silently wipes saved WiFi credentials — the manifest's `new_install_prompt_erase` was `false`, which (for a non-Improv device) makes ESP Web Tools full-chip-erase by default; set to `true` so Update routes to the erase prompt with the box unchecked, preserving NVS. The installer page and README now note to leave "Erase device" unchecked on an update

v2.0.0
* Feature: **probing rebuilt around three probe types** — the Probe screen now opens on a hub with a segmented type selector: **Z-Height Touch Plate**, **XYZ Touch Plate**, and **3D Touch Probe**; the routines on offer are gated by the selected type — Z-Height Plate exposes Z Surface only, XYZ Plate adds XYZ Corner, and the 3D Probe adds Bore and Boss
* Feature: probe routines now **generate their G-code on the pendant** (G38.2 straight-probe moves, with named-parameter arithmetic for circle centre-finding) instead of running pre-written `.nc` macro files from the controller; the trigger offset is computed per type — touch-plate thickness for plates, ball radius for the 3D probe — so the same routine zeroes correctly regardless of probe hardware
* Feature: new routine screens — **Z Surface** (Z-only zero), **XYZ Corner** (with cycle selectors for which corner and which of X/Y/Z to set), **Bore** (inside-circle centre find) and **Boss** (outside-circle centre find), each with a live sequence outline and tap-to-edit settings
* Feature: per-type **Configure** screen — 3D-probe stylus parameters (ball dia, stylus length, deflection, pre-travel) or touch-plate dimensions (thickness, plus width and XY offsets for the XYZ plate); a schematic illustration of the selected probe type is drawn on each config screen for reference
* Feature: a **shared settings** panel on the hub (probe rate, seek rate, retract, max Z travel) applies to every routine
* UX: probe routine screens share a consistent full-width **Back** button placement and drop the redundant "Probe" word from their titles; the hub's **Configure** button is teal so it stands apart from the blue navigation buttons; with the XYZ Plate type selected, the two routines are shown as full-width stacked buttons
* UX: probe warnings are **type-aware** — a 3D probe is reminded to verify the probe is connected, a touch plate to verify the plate clip; the touch-plate config screens no longer carry the clip warning (it now lives on the routine screen, where it matters)
* UX: **connection status is now staged** — the Main Menu and Status screens show "Connecting" while the link comes up, then "Syncing" while the controller's static configuration is fetched, then live machine state; previously the UI could sit on a bare "Connecting" indefinitely
* Fix: **random WiFi alarms, garbled commands and ~20 s input lag** eliminated — the transmit drain was folding realtime bytes (`?` `!` `~`) into the middle of a pending line command when one was mid-flight, corrupting both; realtime bytes are now always extracted and sent immediately
* Fix: **stuck "Connecting" when the controller was already idle** — sync completion was gated on a state-change report that never fires if the machine is already Idle; it now keys off DRO reports, which arrive on every status push
* Fix: **false "N/C" (not-connected) flashes** — a `[MSG:RST]` from the controller cleared the cached state without refreshing the human-readable status string; the status line is now kept in step on every DRO update
* Fix: **freeze / stuck connect on WiFi reconnect** — the post-reconnect setup block used blocking ack-waited sends; it now uses non-blocking sends so the UI never stalls on a flaky link
* Fix: **macros and SD file lists load reliably after a sync** — the controller file fetch was rewritten as a raw HTTP GET with a hard-bounded connect timeout and explicit error codes, replacing the client that could hang the connect
* Display: **panel backgrounds no longer have a green tint** — transient panels are now composited through a single 16-bit (rgb565) scratch sprite; the previous 8-bit (rgb332) path had only two bits of blue and crushed the near-neutral dark-gray panels toward green, and also tended to fail allocation on the heap-tight WiFi build (causing flicker)
* Feature: **WiFi signal-strength icon** in the top-left of the title bar (battery pendants) — four ascending bars dimmed to the current RSSI level, with "AP" shown while the captive portal is active
* UX: **battery charging indicator is now red** (was cyan) — a charging LiPo is far more obvious at a glance
* Reliability: WiFi reconnect hardened against router rate-limiting and dropped flow-control ACKs; a TCP staleness watchdog with a post-connect grace period recovers a silently-dead socket; small realtime sends are retried so jog flow control isn't lost
* UX: the adjustable on-screen controls now share one **consistent field style** — the Jog & Homing speed control, the Feeds & Speeds feed/spindle override dials, and the Spindle Control "Dial" toggle all use the same bordered tap-to-edit treatment as the Probe screens, highlighting yellow while their dial is active
* Feature: the pendant firmware version shown on the FluidNC screen now tracks a single `FIRMWARE_VERSION` constant (bumped per release) instead of the latest git tag, so it updates correctly with every release
* Internal: added a **browser-based UI simulator** (`simulator/`) that mirrors every screen's draw/touch code line-for-line for layout work without flashing hardware, plus a `sync.py` hash tracker that flags any firmware screen whose JS port has drifted

**2026-05-27**

v1.7.1
* Architecture: **modular Comms layer** — transport-specific code split into three files: `Comms.h` / `Comms.cpp` (facade that picks one backend at boot), `CommsUart.h` / `CommsUart.cpp` (UART hardware only — ESP-IDF UART driver, XON/XOFF flow control), and `WiFiConnection.h` / `WiFiConnection.cpp` (TCP/Telnet only); the two backends share no symbols and have no awareness of each other; `Comms.cpp` is the only translation unit that includes both `CommsUart.h` and `WiFiConnection.h`
* Architecture: `fnc_putchar` / `fnc_getchar` in `SystemArduino.cpp` reduced to one-line forwarders to `comms_putchar` / `comms_getchar`; per-character `wifi_use_uart_mode()` checks eliminated — the active backend is selected once by `comms_init()` and dispatched via a function pointer for the lifetime of the run; zero NVS reads, zero mode checks, zero branches in the hot path after init
* Feature: **hardware-driven transport selection** — `comms_init()` picks the active backend by autodetecting battery hardware: IP5306 PMIC present → WiFi backend, absent → UART backend; battery presence is the definitive signal of a mobile/wireless pendant, so the firmware no longer asks the user (or relies on an NVS preference) to pick the right transport
* Fix: SD card and macro loading no longer break on capacitive CYD builds where stale NVS held `uart_mode=false` — the new autodetect supersedes the NVS key entirely, eliminating the class of bug where a pendant could boot into WiFi mode without working credentials and silently swallow every UART-bound byte
* UX: WiFi setup screen rewritten — no more UART/WiFi toggle row (there is nothing to toggle); shows the auto-detected transport at the top, then either WiFi status + a "Reconfigure WiFi" action (battery pendants) or a short note explaining UART is in use (wired pendants); the "Cancel AP Setup" action now just stops the captive portal in place rather than switching transport modes
* UX: FluidNC screen's CONNECTION panel only shows the cyan tappable border and "WiFi >" affordance on battery pendants; wired pendants still see the panel as tappable for diagnostic info, but without the misleading WiFi hint
* Removal: deprecated `wifi_use_uart_mode()`, `wifi_set_uart_mode()`, `wifi_is_first_boot()` and the NVS keys `uart_mode` / `setup_done` — none of them have a role in a hardware-detected design; saved WiFi credentials (`ssid` / `pass` / `ip`) remain the only persisted state in the `fluidwifi` namespace
* Removal: `transport_init()` (introduced earlier this release) replaced by `comms_init()` which both decides the transport AND brings up the chosen backend in one call
* Diagnostic: `pendant_hw_task` now prints `Comms: active transport = UART|WiFi` over the USB serial console on every boot so the active backend is unambiguous

**2026-05-26**

v1.7.0
* Feature: **battery status icon** (capacitive CYD only) — a 25×13 pixel battery icon appears in the top-right corner of every screen title bar when a LiPo battery is connected via the GPIO 39 voltage divider; icon colour is green above 50 %, orange at 20–50 %, and red below 20 %; the icon is hidden on resistive CYDs or when no battery hardware is detected; uses sprite rendering for flicker-free updates
* Feature: **IP5306 charging detection** — on boards with an IP5306 PMIC (I²C address 0x75, shared bus with the capacitive touch controller), the battery icon outline turns cyan while charging; charging status is sampled every 60 seconds (low-priority I²C read to minimise bus contention)
* Feature: **power off via red button hold** — holding the red button for 5 seconds draws a "POWERING OFF" shutdown screen, dims the backlight, and enters ESP32 deep sleep; pressing red once wakes the device (full reboot — not a resume); short-press red still sends soft-reset as normal
* Architecture: battery sampling runs on Core 0 (`pendant_hw_task`) every 5 seconds under `stateMutex`; Core 1 reads battery fields without a mutex (int/bool are 32-bit atomic on Xtensa LX6); `POWER_OFF` hardware event added to the Core 0 → Core 1 event queue
* Feature: **WiFi transport layer** (capacitive CYD, opt-in) — raw TCP/Telnet connection to FluidNC on port 23 replaces the UART cable; default transport remains UART (no disruption to existing installs); enabled by `-DUSE_WIFI` in `cyd_new_ui` / `cyd_new_ui_combined` environments
* Feature: **WiFi captive-portal setup** — on first WiFi-mode boot the pendant broadcasts an open WiFi network named "FluidDial"; connect a phone and browse to 192.168.4.1 to enter SSID, password, and FluidNC IP/hostname; saving restarts the pendant and connects automatically; captive portal includes a Scan button to list nearby networks
* Feature: **WiFi mDNS support** — `hostname.local` addresses are resolved via ESP-IDF `mdns_query_a()`, bypassing misconfigured upstream DNS resolvers that can return wrong addresses for `.local` names
* Architecture: WiFi polling (`wifi_poll()`) and all transport I/O (`fnc_putchar` / `fnc_getchar`) run on Core 0 — the TCP RX ring buffer is never accessed from two cores simultaneously; `wifi_init()` is called in `pendant_hw_task`'s preamble before the event loop starts
* Architecture: transport routing in `SystemArduino.cpp` — `fnc_putchar` / `fnc_getchar` check `wifi_use_uart_mode()` (NVS-cached) and dispatch to either the UART driver or `ws_putchar` / `ws_getchar`; the GrblParser connection-detection and ping logic is transport-agnostic
* Polish: `wifi_save_config()` sets `uart_mode = false` and clears the first-boot flag in one NVS write, so a captive-portal save immediately switches the pendant to WiFi mode on the next boot

**2026-05-09**

v1.6.0
* Feature: combined firmware now supports both resistive (XPT2046) and capacitive (CST816S) CYD screens in a single binary "cyd_new_ui_combined".
* Feature: first-boot screen-type detection — on initial power-up the pendant tests each touch controller in turn, displaying "Capacitive — Tap the Screen" then "Resistive — Tap the Screen"; whichever responds first is saved to flash and used on every subsequent boot without repeating the detection
* Feature: to re-detect (e.g. after swapping the CYD board), hold the GPIO 0 / BOOT button during the 1-second window at startup; the saved screen type is cleared and the detection sequence runs again
* Architecture: new `[env:cyd_new_ui_combined]` PlatformIO environment with both `-DRESISTIVE_CYD` and `-DCAPACITIVE_CYD` build flags; the `[env:cyd_new_ui]` capacitive-only environment is retained for development use; the combined binary is what the web installer and Releases page ship
* Polish: FluidNC info screen — pendant firmware panel label changed from "FLUIDDIAL" to "FluidDial-CYD", clearly distinguishing it from the "FLUIDNC" row which shows the connected controller's firmware version

**2026-04-28**

v1.5.6
* Fix: demo mode (pendant not connected to a controller) now responds to touch immediately — eliminated a 10–16 second UI freeze caused by `fnc_send_line()` busy-waiting for UART acks that never arrive; a new `rxEverSeen` flag in the hardware task prevents the CONNECTED event from firing until at least one real UART byte is received from the controller
* Fix: triple-tap fine/coarse increment toggle on the Jog & Homing screen now resets reliably on screen exit — removed inner `static` variable shadows that were hiding the file-scope counters the reset code actually wrote to
* Feature: Spindle Control dial uses 100 RPM steps per encoder detent when the controller's max spindle RPM ($30) is 10 000 or below — larger spindles (> 10 k RPM) keep the existing 1 000 RPM step
* Architecture: all static controller information ($30/$31 spindle min/max RPM, $110 jog feed cap, $130-$133 per-axis travel limits, FluidNC version, IP address, WiFi SSID) is now fetched once on the connection edge and cached in pendant memory — no per-screen UART round-trip on Jog & Homing or FluidNC entry; reconnects auto-refresh
* Reliability: Spindle Control screen still re-queries $30/$31 on entry as a defensive measure — guarantees Min/Max RPM and preset values are current even if the connect-edge fetch was dropped (UART contention at connect time would otherwise leave them at compiled defaults of 0/24000)
* Safety: jog distance per encoder tick is now clamped to half the corresponding axis travel ($130-$133) — prevents a fast wheel turn at a coarse increment from queueing a $J move that would crash into a hard stop or trip soft limits; falls back to a hard-coded 100 mm / 4 in cap until the controller reports its limits
* Reliability: navigation handlers across Macros, Feeds & Speeds, SD Card, FluidNC, and Jog & Homing screens reworked to assign currentPendantScreen instead of calling navigateTo() directly — the central dispatcher now performs the screen exit/enter exactly once, eliminating the rare double-cycle that could leave a partially-drawn screen
* Reliability: the FluidNC screen rotation toggle no longer hammers NVS flash on every encoder detent — the new value is held in memory during the spin and written to flash exactly once when leaving the screen
* Reliability: ConfigItem.init() now deduplicates the configRequests vector — repeated init() calls on the same item no longer leak duplicate pointers
* Polish: triple-tap state on the rightmost jog increment button is now reset on screen entry, so a stale partial sequence from a prior visit doesn't count toward the next fine/coarse toggle
* Polish: saved jog increment index is constrained to the valid range on load — guards against a corrupted NVS entry indexing past the 4-element increment table
* Polish: periodic 100 ms sprite refresh is suppressed for one tick after a STATE_UPDATE-driven redraw — prevents the rare back-to-back redraw when DRO updates and the timer happen to overlap
* Internal: replaced the single global `spritesInitialized` flag with per-sprite `getBuffer()` guards in every update function — a failed sprite allocation on one buffer can no longer cause a different buffer to be used without being checked
* Internal: removed unused `previousPendantScreen` state, factored out a `refreshMacros()` helper, and replaced inline `display.color565()` calls on the Spindle Control Dial button with named `COLOR_TEAL` / `COLOR_TEAL_BRIGHT` constants

**2026-04-25**

v1.5.5
* Spindle Control screen: replaced "Direction" label with a two-column RPM display — left column shows live spindle RPM from the controller ("RPM"), right column shows the user-selected target RPM ("Target RPM") in green; target RPM is set independently via preset buttons or Dial mode and is what gets sent to the controller on Start
* Spindle Control screen: Start command now uses the target RPM value rather than the live RPM readback, preventing unintended speed changes
* FluidNC screen: bottom row split into two buttons — "Main Menu" (left) and "Status" (right) for quicker navigation

**2026-04-21**

v1.5.4
* Macros screen: now reads macros directly from FluidNC preferences.json (WebUI v3) or macrocfg.json (WebUI v2) via UART JSON streaming — no SD card folder or localfs files required; both formats supported automatically with preferences.json taking priority
* Macros screen: results cached after first successful load — navigating away and back shows the list instantly without a UART fetch; Refresh button forces a full re-fetch from the controller
* Macros/SD Card screens: file list area now rendered via offscreen sprite and pushed atomically — eliminates the fillScreen flicker that previously occurred on every STATUS_UPDATE DRO poll (~200 ms cycle)
* Performance: UART receive loop now drains the full hardware FIFO on every 2 ms tick instead of reading one byte per tick — throughput increased from ~500 B/s to ~50–80 KB/s; preferences.json now loads in under 2 seconds instead of 15+
* UART RX buffer increased from 256 to 4096 bytes to absorb full JSON response bursts without dropping bytes or triggering premature XON/XOFF flow control

**2026-04-19**

v1.5.3
* Macros screen: completely rewritten — reads macro0–macro9 directly from FluidNC config.yaml (no SD card folder required); macros display as "[N] content" with Cancel / Run confirmation; Run sends $Macro=N to the controller
* Status screen: when an SD job is running the Machine Status row splits into two columns — left shows the machine state (Run / Hold / etc.), right shows job progress as a live percentage in green
* Status screen: current filename now displays correctly while a job is running (filename read from FluidNC status reports each cycle)
* SD Card: fixed Run command — was incorrectly sending /sd/filename; now correctly sends $SD/Run=filename
* SD Card: Load queues the selected file on the pendant and navigates to the Status screen; the physical green button sends the run command; Status screen shows "READY — press green to run" with the filename in green until the job starts
* Jog smoothness: removed the 25 ms accumulator — each encoder tick now dispatches a $J command immediately with a minimum 1000 mm/min feed rate, eliminating the stop/start gaps between moves
* Physical buttons: debounce reduced from 100 ms to 30 ms and task tick from 5 ms to 2 ms for much faster response during a running job; red button reset is now non-blocking
* Jog & Homing screen: coarse increment set updated — metric: 1 / 10 / 50 / 100 mm; imperial: .05 / .5 / 2.0 / 4.0 in
* Fix: firmware version now correctly shows v1.5.3 on the FluidNC info screen

**2026-04-16**

v1.5.2
* SD Card screen: file confirmation buttons changed to "Load" and "Run"
* Run sends the file to the controller immediately and navigates to the Status screen
* Load queues the file on the pendant and navigates to the Status screen — the Status screen shows "READY — press green to run" with the filename highlighted in green; pressing the physical green button sends the run command
* Jog & Homing screen: Home buttons moved above Jog Axis buttons for quicker access
* Jog & Homing screen: two increment sets now available — fine (default) and coarse; triple-tap the rightmost increment button to switch between them
  * Fine metric: 0.01 / 0.1 / 1 / 10 mm
  * Coarse metric: 0.1 / 1 / 10 / 100 mm
  * Fine imperial: .0001 / .001 / .010 / .100 in
  * Coarse imperial: .001 / .010 / .100 / 1.00 in
* Increment set selection and active increment index are saved to flash and restored on reboot

v1.5.1
* Jog & Homing screen: default jog speed reduced to 100 mm/min (10 ipm) for safer initial movement

v1.5.0
* Work Area screen: Machine Position and Work Position labels and data sources corrected — Machine Pos now shows absolute machine coordinates and Work Pos shows the DRO (work coordinate) values
* Work Area screen: Work Position values now update live as the machine moves
* SD Card screen: file selection now requires a two-step confirmation — tapping a file highlights it in green and reveals CANCEL and RUN FILE buttons; tapping RUN FILE sends the run command and navigates to the Status screen
* Jogging: 25 ms accumulator batches encoder ticks into a single $J command per window, eliminating the repeated start/stop micro-moves that caused stuttering
* Jogging: velocity scaling — turning the dial faster sends a proportionally higher feed rate (up to 8× base speed), giving a natural acceleration feel
* Jog speed cap: pendant reads $110 (X-axis max rate) from the controller on entry to the Jog & Homing screen and uses that value as the upper limit for jog feed rate

**2026-04-07**

v1.4.1
* Jog & Homing screen: speed button now shows only the numeric value (e.g. 1000) instead of the prefixed label, fitting cleanly on the button
* Jog & Homing screen: "Main Menu" and "Work Area" button text reduced to fit correctly

**2026-03-31**

v1.4.0
* Alarm state now shows a human-readable description on the Main Menu and Status screens (e.g. "Hard limit triggered", "Homing fail - pull off") — alarm codes 1–10 covered
* Motion smoothness improvement: pendant hardware task priority reduced to avoid competing with FluidNC's Core 0 motion tasks
* Motion smoothness improvement: $? ping interval extended to 1000ms while the machine is Running (200ms when idle/stopped/alarm) to reduce UART load during active motion
* Jog & Homing screen: new Speed button in the bottom row displays current jog speed (e.g. F:1000) and allows the jog dial to set the speed in 100 mm/min or 10 ipm increments; the button highlights green when active and the jog axis is deselected — tap any axis button to return to jogging
* Jog commands now use the user-configured jog speed instead of the previous hardcoded values
* Feeds & Speeds screen: the feed and spindle override percentage readouts are now tappable buttons; tapping one activates dial mode (button highlights green) and the jog dial adjusts the override in 10% increments; only one can be active at a time — tapping the other or any preset button deactivates dial mode

**2026-03-30**

v1.3.0
* SD Card screen now reads GCode files live from the controller's SD card via UART
* File list loads automatically on entering the SD Card screen, with a Refresh button to reload
* Shows "Loading..." while waiting for the file list and a clear message if no files are found
* Macros screen now reads macro files live from the controller's local filesystem (localfs)
* Macro file list loads automatically on entry with the same scroll/Refresh navigation as the SD Card screen
* Selecting a macro runs it immediately via $Localfs/Run and navigates to the Status screen
* Jog & Homing screen displays alarm state (e.g. Alarm:1) in red where the unit label normally appears when a limit switch or other alarm is triggered
* Physical button behaviour updated:
  * Red: soft reset (cancels current program/move, stops spindle, clears alarm, position retained — no rehoming needed)
  * Yellow: pause current motion (Feed Hold)
  * Green: start or resume paused operation (Cycle Start)

**2026-03-29**

v1.2.0
* Automatic metric/imperial detection — pendant reads G20/G21 modal state from the controller and switches units throughout the UI without any manual configuration
* Jog increments switch automatically between mm (0.1 / 1 / 10 / 100) and imperial thou (.001 / .010 / .100 / 1.00)
* Jog commands include explicit G20/G21 to prevent unit mismatch, with appropriate feed rates for each unit system
* Position display on Jog & Homing screen shows mm or in with correct decimal places (2 for metric, 4 for imperial)
* Increment row label updates to show (mm) or (in) to match the active unit system

v1.1.0
* Button debounce increased to 100ms for improved reliability
* Pendant firmware version displayed as numeric only (e.g. v1.1.0) on the FluidNC screen
* Web installer published at https://djos1475.github.io/FluidDial-CYD/ — flash directly from Chrome/Edge with no software required

**2026-03-26**

v1.0.0
* Spindle screen now reads min/max RPM limits directly from the controller ($30/$31)
* RPM preset buttons are now calculated dynamically at 25%, 50% and 100% of the controller's max RPM
* RPM preset labels now display in short format (e.g. 6k instead of 6000)
* Added Dial mode button on spindle screen — when active, the jog dial sets RPM in 1000 RPM increments within the controller's valid min/max range
* Jog & Homing screen now shows an "ALL" home button when 3 axes are detected, replacing the unused A-axis home button
* Probe screen now respects the number of axes detected — 4th axis is hidden on 3-axis machines
* FluidNC screen flickering fixed using sprite rendering
* All screens that display or interact with axis positions now use live axis count from the controller


**2026-03-23**

v0.3.2
* minor Bug fixes
* fixed encoder reading - manual jogging now sends the right values.

v0.3
* Feed and spindle override preset buttons now send real commands to the controller
* Work zero buttons now correctly target the selected coordinate system (G54–G57)
* Faster connection to controller on startup
* Only axes available on the connected machine are shown throughout the UI
* FluidNC screen now shows live firmware version, IP address and WiFi SSID from the controller
* Spindle Start button now correctly sends M3 (forward) or M4 (reverse) based on direction selection
* Probe screen buttons now run macro files from the controller (probe_work_z.nc / probe_tool_height.nc)
* Probe screen shows "Running..." confirmation or "Not connected" if no controller is present


**2026-03-22**

v0.2
* Fixed the FluidNC Status screen - it now reports controller info correctly

v0.1

* Rebuilt with Hardware control now running on CPU Core 0 and the UI on CPU Core 1
* Fixed UART boot loop, now talks to FluidNC controllers properly
* Broke one large screen file into separate files per screen to reduce memory use
* Fixed position display showing wrong decimal place
* Fixed boot screen rotation
* Fixed button assignments (Red=E-stop, Yellow=pause/alarm clear, Green=cycle start)
* Fixed upload speed to reliably flash the device
* Fixed UI freezing when turning the encoder with no controller connected
* There are still a lot of things needing fixing, but core functionality is working.


**2025-01-15**
* Properly debounced the physical buttons
* Moved to using cyd_new_ui for the PlatformIO tasks to keep the original cyd_buttons project intact
* Changed to sprite based rendering to remove as much screen flicker as possible
* Made the Yellow button context sensitive
* remove axis coordinates from the Main Menu screen

**2025-01-13**
* FluidNC Screen now accessible via the Status page
* Probe Screen created and button added to Main Menu
* Screen can be rotated 180 degress via the Jog Dial from the FluidNC
* Screen Rotation is saved and will be recalled on restart
