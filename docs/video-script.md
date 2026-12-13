# Video script: Miko's screen + webcam recording

About 90 s at a relaxed pace (~220 words). **For the 60-second cut, say only the bold lines** (~150 words).
Button text checked against the live site after `live-demo` and Jeff's v=14 went live. `live-demo` scans one planted repo, plantbuddy, in about 11 s: NAUGHTY 88, COAL, 3 exposed keys (Fly.io, Telegram, Etsy).

| On screen | Say |
|---|---|
| **1.** Site already loaded on the landing: the sign on the snowy mountain, "Naughty or nice?" | **"This is Santa Claude's Naughty List. Give it a GitHub username, an agent reads your code, and Santa says naughty or nice."** |
| **2.** Click the GitHub username field, type `live-demo`. | **"I'll use live-demo. This is a real run on a repo we planted with fake keys."** |
| **3.** Click **Get my verdict**. Camera flies into the cabin. | "And we go into Santa's records office." |
| **4.** Typewriter running (~11 s). Hands off, let it type. | **"The agent is reading the code now. For a real user that's their ten latest repos. Two charges: leaked secrets, and slop."** "Like narrating comments, or commits called 'Update'." |
| **5.** Letter lands, NAUGHTY 88, COAL mark thumps in. Point at the evidence "final final": "Narrator: it was not final." | **"Coal. Naughty, three exposed keys. And it quotes the actual code."** |
| **6.** Point at the small pill bottom-left: "Secrets Santa saw: 0". | **"Down here: secrets Santa saw, zero. Every key it finds is redacted before it reaches the model."** "Or the logs, or the page. A guard enforces it." |
| **7.** Still on the pill. | **"Santa's own keys come from a 1Password Environment, through a service account and op run. The agent uses the credential but never sees it."** |
| **8.** Click **This is me, show me the details** → **Sign in with GitHub**. | "If it's your account, you sign in with GitHub. It asks for no permissions." "Real reports open only for their owner." |
| **9.** "Your full report": point at file and line, **Rotate this key**, then **Copy prompt** under "Hand this to your coding agent". | **"Now I see the exact file and line, and one prompt for my coding agent: rotate the key, move it into 1Password."** "Locations only. Never the values." |
| **10.** Back to the verdict, click **Share your verdict**. Card image, then **Post on X** (don't post). | **"Everyone gets a card to share."** "Not posting it." |
| **11.** Click **Back to Santa's letter**; the leaderboard card is beside it (or **View the leaderboard**). | **"And a live leaderboard for the room."** |
| **12.** Stay on the letter. | "Honest limits: public repos only, the ten most recent. And the fix is a prompt, not an automatic pull request." |
| **13.** Back on the landing, or the URL bar in view. | **"It's live at verycoolproject.com."** |

## Before you hit record

- Tell the Chief of Staff you're about to record: they clear the cached `live-demo` verdict so the scan runs fresh (a cached verdict skips the typewriter).
- Signed in to GitHub in this browser, so step 8 is one click.
- Start recording, then open verycoolproject.com in a **new tab**: the torch intro (black bar, fade, torches, about 2.5 s) only plays on a tab's first visit to the home page. Retake: new tab again.
- Missed the COAL thump? Click **Share your verdict**, then **Back to Santa's letter**: it stamps again.
- Don't resize the window mid-take (the camera snaps). 1280×720 is checked by Jeff: everything framed.
- Browser at 100% zoom, a 16:9 window, the URL bar visible for the last line.
- Notifications off (GNOME: Do Not Disturb), other tabs closed.
- Click once on the page before recording, so the typewriter and stamp sounds play.
- One dry run. Check in OBS that the mic level moves and the webcam doesn't cover the bottom-left counter (put it bottom-right).

## True claims only

- The judge is Claude today. Don't say Grok unless the swap goes live.
- There's no automated pull request. The fix is a copy-paste prompt.
- `live-demo` is a planted repo with fake keys, not a real developer.
