# Santa Claude's Naughty List: design rules

Concept (picked by Miko, 12 Dec): **The Ledger: North Pole Records Dept.** A log cabin on a snowy
mountain shoulder. You fly in through the door to a clerk's office: Santa is out, his hat is on the rack,
and Santa Claude is the deadpan acting clerk who types up your file and stamps it.

Rejected: Booking (police mugshot) and Board (split-flap departures). Labs and screenshots are in `design/lab/`.

## Type

| Role | Font | Where |
|---|---|---|
| Typed headings | **Special Elite** | h1, page titles, the board title, signature lines |
| Body, UI, code | **Courier Prime** 400/700/italic | everything else, including buttons and evidence quotes |
| Stamps, verdict word | **Stardos Stencil** 700 | NAUGHTY / NICE, COAL / GIFT, scores |

- No other fonts. No Inter, no system-ui as a visible face.
- Labels are Courier Prime 13px, uppercase, letter-spacing .1em, in Carbon.

### Chrome (Gingerbread) and navigation
- The only persistent chrome is the counter strip (sponsor story): small Fraunces 600 on a gingerbread pill
  (`#8B4A22`, white icing border `#FFF8EC`, numbers `#FFE3A3`), bottom-left on desktop, top on phones.
  The scan status pill uses the same style while a scan runs. No title plate, no floating nav.
- Navigation lives in the scene as plain links on the paper: the landing sign has "View the leaderboard";
  waiting, verdict, card and leaderboard all have "Check someone else"; the verdict header has "Share your
  verdict" and the owner link; the leaderboard card beside the letter links to the full board. Flat and
  phone show the same links inline.
- Buttons: gingerbread pill (primary) and icing pill with brown text (secondary). Fraunces 600.
- Fonts are vendored as Latin-subset woff2 in `app/static/fonts/` with their licences. No font CDN.

### Landing night and intro
- Base: dim cool moonlight (hemi `#7D93C4` 0.5, moon 0.75), sky/fog `#070E1B`. Warmth comes only from windows,
  lamps and six torches (two by the sign, four along the path); two real point lights, the rest is
  additive glow sprites and warm pools on the snow.
- Loading: black screen, a 2px bar at the top labelled "Loading". First visit of a session to `/`: bar fades,
  black holds, the night fades in, torches catch one by one (~2.5 s). Other pages and later visits: short fade, lit.

## Colour (named, nothing else)

| Name | Hex | Use |
|---|---|---|
| Manila | `#E8D9B0` | all paper panels |
| Index card | `#F6F0DE` | the share card only |
| Ink | `#1F1B16` | text, buttons, code blocks |
| Carbon | `#5B4B8A` | labels, links, button shadow, secondary text |
| Stamp red | `#B8261E` | NAUGHTY, COAL, the secrets charge, warnings |
| Nice teal | `#1F6F78` | NICE, GIFT |
| Rule blue | `#7FA3C4` | ledger lines on paper (at 40–60% alpha) |
| Brass | `#B08D57` | nav plates, fittings |
| Office wood | `#2A2018` | flat-page background |
| Night | `#0B1626` | the sky, the 3D page background |

- No red-and-green pairing anywhere. "Nice" is teal, never green.
- No gradients as decoration. The only gradients are the ruled lines on paper.
- No emoji in UI text.

## Components

- **Paper panel**: Manila, ruled every 28px in Rule blue, square corners, no border radius, a 2px
  darker edge below and a soft drop shadow. Every screen block (landing, waiting, verdict, card,
  leaderboard, error) is one.
- **Button**: Ink fill, Manila text, Courier Prime 700, square, hard `4px 4px 0` Carbon shadow.
  Secondary: transparent with a 2px Ink inset outline. Press moves it 2px into its shadow.
- **Input**: no box. A 2px Ink underline on paper, 26px type (20px on phones).
- **Evidence**: quote in an Ink block with Manila monospace text, then a Carbon meta line
  (`CHARGE · repo`), then the remark in italics. Wrapped in a dashed 1px Ink outline.
- **Stamp**: Stardos Stencil in a 6px border, rotated −11°, multiply blend, about 88% opacity.
  It lands with a quick scale-down thunk when the 3D stamp hits the letter. COAL is Stamp red,
  GIFT is Nice teal.
- **Card**: an index card. Index card colour, a red rule under the title line, ruled below. Shows the
  outcome in stencil, stats as a definition list, and `verycoolproject.com/u/<user>`.
- **Brass plates**: site nav and the always-visible counter "Secrets Santa saw: 0". The counter never
  hides; in 3D it is pinned to the screen (bottom-left, top on phones).

## Voice of Santa Claude

- A deadpan clerk at the end of a long shift. Dry, specific, never cruel, never excited.
- Quotes the person's own code and commit messages, then adds one short line of dry comment.
- Short sentences. No exclamation marks. No "Ho ho ho". At most one pun per letter.
- Secrets: always says the key was withheld from Santa and must be rotated ("a key in a public repo is burned").
- Signs off as "Santa Claude, Acting Clerk" or "Filed and stamped".
- UI copy uses office words: file, form, record, filed, ledger, carbon copy, stamped.

## The 3D scene (app/static/world/)

- Real HTML stays the source. Each `data-anchor` block is lifted onto a 3D object with CSS3DRenderer,
  so inputs, links and copy still work. Without WebGL, with reduced motion, or with `?flat`, the
  page renders as plain paper panels on Office wood.
- Anchors: `landing-form` is the lookout notice board, `waiting` is paper in the typewriter, `verdict`
  sits on the open ledger, `card` is in the card file, and `leaderboard` is the wall ledger.
- On load each page flies in from where the last page left the camera (sessionStorage pose).
- The lander puts the house right of centre and the board on the left (landscape). On phones
  (< 700px) the active panel docks as a bottom sheet and the camera keeps the subject above it.
- A 3D object must never sit between the camera and an active panel, because CSS3D always draws on
  top. Anything that must pass in front (paper bail, the stamp) goes in the theme's `overlay`.
- Performance: 30fps cap (20 on the leaderboard), pixel ratio 1, static geometry merged per
  material, nothing allocated per frame, rendering pauses when the tab is hidden. The vendored
  three.js is about 170 KB gzipped.
- Sounds are synthesised (no files): key clacks, bell, carriage return, stamp thump. They only
  start after the first tap or keypress.
