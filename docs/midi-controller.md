# MIDI footswitches in Live Mode

## Set up before playing

1. Connect the controller to the device running ClickCue. Choose a momentary switch preset that sends both a press and a release.
2. Open **Live Mode** over HTTPS or localhost. In **MIDI controller**, choose **Connect MIDI**, allow site access and select an input. ClickCue requests input access without system-exclusive messages. It sends no MIDI output.
3. Choose **Learn** beside **Play / Stop**, **Play**, **Stop**, **Previous section** or **Next section**. Press and release one switch. While learning, MIDI commands are paused. If a switch already controls another action, try a different switch or cancel and clear the old assignment with **×**.
4. Check your input and channel. Use **Reset mappings** to clear all five actions for the selected input. Mappings stay in this browser under the MIDI input ID, outside the project file. A changed ID can require learning again. If browser storage is blocked, changes last until reload.
5. At low volume, use **Start** and **Stop** on screen before testing the pedal. A browser can require a direct tap or click to unlock audio. If a pedal start fails, tap **Start** and check the output before trying again.

![Live Mode with a simulated pedal mapped to Play / Stop and two section controls](assets/screenshot-midi.png)

A held switch triggers once until released. Section controls select while stopped and restart with the current count-in setting while playing. A missing input does not stop an existing run. Use **Stop** or Escape, reconnect the device and select its input again. **Disconnect MIDI**, leaving Live Mode or leaving the page releases the input. Manage the site's permission separately in the browser.

## Browser and hardware compatibility

These are setup requirements. The automated tests simulate MIDI ports. Check the actual browser, operating system, cables and controller before a performance.

| Setup | What to check | Fallback |
| --- | --- | --- |
| Desktop Chrome or Edge | Look for **Connect MIDI** in a secure context. Allow the site to use MIDI and check that the OS lists the device. | Use keyboard or touch if a site or system policy blocks access. |
| Firefox | Availability depends on browser version, site permission and any site-specific MIDI extension required by the browser. | Use the on-screen transport if access is unavailable. |
| Safari, iOS and mobile browsers | Web MIDI may be missing. USB host support and OS drivers also vary on Android. | Use touch or a keyboard pedal. |
| MIDI Note switch | Note On with velocity 1–127 presses. Note Off or Note On with velocity 0 releases. | Enable momentary Note or CC mode. |
| MIDI Control Change (CC) switch | Values 64–127 press and 0–63 release. Channel, message type and number must match. A latching switch can take two taps per command. | Choose a preset with a release. Program Change and MIDI clock are ignored. |
| Keyboard pedal | Skip MIDI setup. Focus the Live view away from fields and buttons. Space toggles playback, Escape stops and left/right arrows select sections. | Use the on-screen controls. |
| Audio interface and mixer | MIDI controls transport. Use the [stereo mixer check](live-preflight.md#physical-mixer-check) to verify left and right audio separately. | Keep stereo output and monitor at low level until routing is confirmed. |

## Physical controller smoke test

Hardware verification for MIDI is pending. Record the controller model, preset, browser and OS version, connection type and any missed, delayed or duplicate actions. Keep recordings local.

1. Deny access once. Verify silence, keyboard navigation and manual Start and Stop. Allow access, connect and confirm that selecting or learning a switch stays silent.
2. Map a note and a CC. Press, hold, release and press again. Check one action per press, including during count-in. Test a collision and confirm the original control still works after cancel.
3. Try separate Play and Stop switches in quick succession. Jump both ways while stopped and playing. Confirm the selected section, count-in and audible timing.
4. Unplug during playback. Stop manually, reconnect and verify silence until a fresh selection and press. Check another input, switch back and verify saved assignments.
5. Leave Live Mode and try the pedal in the Editor. Confirm it has no effect. Reopen Live Mode, reconnect and test clear and reset. Rehearse offline with the planned hardware.
