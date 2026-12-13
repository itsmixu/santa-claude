# Demo video plan (Tim, video lead)

Status: **draft, waiting for Miko's greenlight.** Featured account: `live-demo`. Nothing captured yet. Final footage only after the
Chief of Staff says the visuals are frozen (Jeff's pass lands about 4:30).

## Hook

> **Type a GitHub username. Santa Claude reads your code and tells you if you're naughty or nice,
> and the keys it finds never reach the AI.**

Spoken or on-screen line one, then the product is on screen by 0:05.

## Where it gets shown, and therefore what we make

We don't know where the video will be shown. My recommendation: one master that works in every case.

| Use | What it needs |
|---|---|
| Stage fallback (Wi-Fi dies) | Miko talks over it live, so **no voiceover baked in**. Burned-in captions carry the story, music sits low. Must make sense with the sound off. |
| Finalist selection / submission form | The same cut, with the voiceover track mixed in. |
| Social (X) | A 30 s cut-down, square or 16:9, captions on, ends on the URL. Nice-to-have, after the master. |

**Versions (in this order, stop wherever time runs out):**
1. **A: Master, 75 s, 16:9, captions, music + scene SFX, no VO.** This is the stage fallback. Ship by 6:00.
2. **B: Master + VO.** Same picture, voiceover mixed on top (only if Miko wants a voice). +15 min.
3. **C: Social, 30 s.** Hook, typewriter, stamp, card, URL. +20 min.

Challenge to the 60–90 s brief: I agree on length, but the stage fallback must **not** have baked-in
narration, or it fights Miko's live voice. That's why A has no VO and B is separate.

## Script (A, 75 s)

Times are targets. "CAP" is a burned-in caption (Courier Prime on a Manila strip, per `design.md`),
each on screen at least 3.5 s. "SND" is the scene's own synthesised sound. Every quoted UI word is
taken from the live site (checked 12 Dec, after Bob's plain-language pass); re-check after the freeze.

| # | Time | Picture (real screen) | CAP / SND |
|---|---|---|---|
| 1 | 0:00–0:05 | Plain black screen with the "Loading" bar, then the dark night landing; torches ignite. | CAP: "Santa's workshop is offline. Santa Claude is auditing developers for him." |
| 2 | 0:05–0:12 | **Wow 1:** the sign on the snowy landing, "Naughty or nice?". `live-demo` typed in (real keystrokes), "Get my verdict" pressed. | CAP: "Give him a GitHub username." Then: "live-demo: a real run on a repo we planted with fake keys." SND: key clacks. |
| 3 | 0:12–0:16 | Camera flies from the sign into the cabin. | (no caption, let it breathe) |
| 4 | 0:16–0:24 | **Wow 2, the typewriter wait:** the real ~20 s scan, lightly compressed to ~8 s. | CAP: "An agent reads the 10 latest public repos for leaked secrets and code slop. About 20 seconds." SND: clacks, bell. |
| 5 | 0:24–0:35 | **Wow 3, the mark:** the letter arrives, camera settles, 0.35 s later the COAL mark thumps into the corner with a shake. Hold 2 s. Then a slow read of one evidence quote from the planted repo. | CAP: "The verdict quotes the code itself." SND: stamp thump. |
| 6 | 0:35–0:43 | **Wow 4, the zero counter:** push in on "Secrets Santa saw: 0 · Secrets found and kept from Santa: N". | CAP 1 (4 s): "Secrets Santa saw: 0. Keys are redacted before the model, logs, database or page." CAP 2 (4 s): "His own keys come from 1Password via op run. The agent uses the credential but never sees it." |
| 7 | 0:43–0:52 | Owner view: "This is me, show me the details" → Sign in with GitHub → "Your full report": file and line, "Rotate this key", "Hand this to your coding agent", "Copy prompt". Locations only, never values. | CAP: "The owner signs in and gets one prompt for their coding agent: rotate the key, move it into 1Password." |
| 8 | 0:52–1:01 | **Wow 5, the card:** the 1200×630 card image, then "Post on X" opening the composer prefilled (not posted). | CAP: "One shareable card per verdict." |
| 9 | 1:01–1:09 | **Wow 6, the leaderboard:** the leaderboard card beside the letter on the verdict (no navigation), "Naughtiest" now with the planted account at the top. | CAP: "And a live leaderboard for the room." |
| 10 | 1:09–1:15 | End card on Night: URL big; under it "1Password Environments + service account + op run"; small model line. | "verycoolproject.com" |

Notes:
- The honest limitation lives in Miko's live talk, not the video, unless he wants it on screen. Candidate: "Public repos only, 10 most recent; the fix is a prompt, not an automatic pull request."
- Model line: only what is true at render time, small (today "Judged by Claude"). No "Grok swap ready" unless Miko wants it.
- Retakes of the mark: verdicts arrive by in-place swap after a scan; ask Jeff how to replay the mark (reload of `/u/<user>` or a URL flag).

## Which account we feature (decided)

GitHub blocked a throwaway account, so the demo name is the reserved username **`live-demo`**:
typing it runs the real pipeline (scanner, redaction guard, real judge, card) on the planted
"plantbuddy" repo bundled with the app. No GitHub account behind it. Expect NAUGHTY, COAL,
3 exposed secrets. Not deployed yet (Bob building; the Chief of Staff confirms when live).

- Presented honestly, in Miko's words "a real run on a planted repo": shot 2 caption reads
  "live-demo: a real run on a repo we planted with fake keys."
- Owner view (shot 7): for this name only, any signed-in GitHub user can open it (a banner
  explains), so Miko signs in as himself.

## Capture

- **Real-time, real GPU.** Headless Chromium falls back to software GL and drops the animation, so
  capture in headed Google Chrome on this laptop (Wayland, Radeon 780M).
- **Window size:** a size Jeff tuned the cameras for (1176×745, 1440×900, 1024×768), matched to the
  projector. Default 1440×900 (16:10), output pillarboxed or cropped to 16:9; settle with Jeff
  and whoever knows the stage projector before final takes.
- **Method:** a small Playwright script in `video/capture/` (Node, browsers already in
  `~/.cache/ms-playwright`) drives the real site: open, wait for the torches, type the username into the sign,
  press "Get my verdict", wait for the verdict, owner view, card, Post on X. Recording via in-page tab capture
  (`getDisplayMedia` + `MediaRecorder`, VP9, 30 fps, high bitrate, Chrome flag to auto-accept the
  current tab), which is much sharper than Playwright's built-in `recordVideo`. Jeff can advise on
  selectors and camera timing.
- **Fallback:** GNOME's built-in screen recorder (Ctrl+Shift+Alt+R) while the script drives, or
  Miko drives by hand.
- **Order of takes:** (1) landing + intro reveal, 3 takes; (2) scan of the featured account, full
  wait recorded once; (3) verdict + COAL mark, replay method from Jeff; (4) counter close-up; (5) owner view (needs the featured
  account's owner signed in, so only works for `itsmixu` or the seeded account); (6) card + Post on X
  composer (don't post); (7) leaderboard card beside the letter.
- Sound: the scene synthesises its own SFX; capture tab audio in the same recording.
- **Proven 12 Dec 3:15 PM:** `video/capture/capture.mjs` records 1920×1080 from a 1280×720 viewport
  (taller viewports get clipped by this laptop's screen), ~22 fps effective, across navigations.
- Test captures now on the current visuals, to prove the pipeline. Framing is not locked until the
  freeze: Jeff is removing the top-left title plate and most floating buttons for in-scene
  navigation; the "Secrets Santa saw: 0" counter stays on every screen.

## Edit

- **ffmpeg** (installed, libx264, AAC, Opus) scripted in `video/build.sh`: trim takes, time-lapse
  the wait (`setpts`), push-in on the counter (`zoompan`/crop), burn captions from an `.ass` file
  styled in Courier Prime / Special Elite / Stardos Stencil from `design.md`, mix music under SFX.
  A script means a re-render after a late change is one command.
- No GUI editor installed; not needed.

## Sound and voice

- **Music:** one quiet, royalty-free/CC0 track (music box or slow jazz-piano, fits the deadpan
  clerk), ducked under the stamp thump. If I can't find a licensed one quickly, no music: the
  scene's clacks, bell and thump are enough.
- **VO (version B only):** Miko's voice is best (30 s of lines, I'll write them). Synthetic voice
  (espeak-ng is installed) sounds robotic and I'd rather have none. Tone per `design.md`: deadpan,
  no exclamation marks, no "Ho ho ho".

## What I need from Miko

1. **Greenlight** on hook, script and the 75 s A / B / C plan.
2. **Where it's shown:** stage fallback only, a submission form too, or social too?
3. **Voice:** none (captions only), or Miko records the VO for B?
4. **Face:** no face (my default), or a 3 s selfie intro?
5. ~~Featured account~~: decided, seeded account.
6. **Owner view:** OK to film you signed in as yourself on the `live-demo` report?

## Output specs

- 1920×1080 (upscaled from the capture size), 30 fps (the scene is capped at 30), H.264 High, yuv420p, CRF 18, `+faststart`, AAC
  192 kbps stereo, loudness about −16 LUFS. MP4, under 100 MB.
- Files: `video/out/santa-claude-75s.mp4` (A), `-75s-vo.mp4` (B), `-30s.mp4` (C). Raw takes in
  `video/raw/` (git-ignored).
- Stage copy on Miko's laptop desktop and a USB stick, playable offline.

## Timeline

| Time | Step |
|---|---|
| now–4:30 | Greenlight; capture script + test capture on current visuals; captions file; music |
| ~4:30 | Visuals frozen (Chief of Staff confirms) |
| 4:30–5:15 | Final takes |
| 5:15–5:50 | Edit A, review with Miko |
| 6:00 | **A shipped** |
| 6:00–6:30 | B and C if wanted |
