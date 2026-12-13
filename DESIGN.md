# Design & engineering decisions

A record of the judgement calls in this build — what was decided and why — so future changes can
be made with the reasoning in hand rather than against it. (Current: the reference rebuild,
2026-12-12. Before it, v2 "The Lab" world build — kept below as superseded history. v1 was the
engineering-drawing system; its bones — tokens, type, accessibility discipline — carry forward.)

## Current direction: the reference rebuild (2026-12-12)

**The order.** Taha set <https://cherupil.com/> as the reference: «عايزه زي ده بالضبط» + «بالحرف» — “exactly like it, literally” — using his own content. Match its structure, motion and design language. Never reuse the reference site’s text, assets or code.

**The one idea.** A type-only opening leads into a pinned act where each claim is demonstrated by its own animation. The site then quietens into selected work and print-like documents. Motion must explain the statement, not merely decorate it.

**Homepage anatomy.**

- A pure-black `#000`, type-only stage. Absolute nav: TM monogram in a rounded-rectangle outline, long hairline, and Work / Resume / Contact links; it scrolls away.
- A `100vh` hero with the two-line headline “Meet your next / mechatronics engineer.” at roughly `6.25vw`, clamped to `44–120px`. One word carries an iridescent, hue-cycling gradient; five hairlines recede under it. Scroll scrubs a vanishing-point exit.
- A pinned, scroll-scrubbed statement act follows, using the eight scenes below.
- After the act: a light-grey `#f7f7f7` **Selected work** section. Flat colour cards contain cover, title, tagline and category, and link to project detail pages. A tiny footer closes the page with the © line, GitHub and Contact.

**Statement scenes.** Order is fixed; statement wording remains draft pending Taha’s approval.

1. **Pixel lens — “Precision is my default setting.”** A dot grid and green lens circle reveal RGB sub-pixel blocks.
2. **Easing — “Motion should feel like mass, not magic.”** An onion-skin ghost circle and red block-wipe word reveal demonstrate the motion.
3. **Interactive — “Built to be touched, tested, trusted.”** A coral selection frame expands full-bleed around outline balloons.
4. **Accessible — “Good engineering includes everyone.”** Huge outline hand, eye and ear icons are line-drawn.
5. **Dimensions — “From sketch to silicon to steel.”** Squares become wireframe cubes, then tesseracts, alongside the 2D / 3D / 4D word progression.
6. **Free-time — “Off the bench, I still build.”** Tilted photo cards drift. Owner photos are pending through `profile.freeTimePhotos`; existing project covers are the fallback.
7. **Photo-word.** Giant “TAHA” uses a layered gradient fill until the real photo is available, then scroll-zooms past the viewport. Caption: “That’s me. Taha Mohammed.”
8. **Finale — “Let’s build something real.”** The background morphs black → charcoal → white. A pale-blue Contact me button sits offset over a dashed-outline twin and slides into that outline on hover.

**Motion and loading.** GSAP 3.15 + ScrollTrigger provide pinning and scrubbing; Lenis provides inertial scrolling. Scrubbed scenes are reversible and pure functions of scroll progress. Hero and nav render statically first. `reference-boot` defers the engine bundle, lazy-loading it at idle (`800ms`) or on first user intent. Reduced-motion and no-JS visitors receive static stacked statements with all content readable; reduced-motion visitors never download the engine. Initial hidden states are set by JavaScript only.

**Type.** Archivo variable, self-hosted, is the neo-grotesque sans; the display-font swap slot remains wired in `BaseLayout`. Display copy uses sentence case, tight tracking and approximately `1.0–1.1` line-height. Scale stays dramatic: hero about `120px`, statements `110px`, giant word `320px`, section headings `64px`, body `17–18px`. Uppercase is for tiny letterspaced labels. Keep the default cursor; no marquee or custom cursor.

**Palette.** Black/white for the opening stage, `#f7f7f7` for light sections and near-black `#111` text on light. Use one saturated accent per scene: green lens, blue/teal easing, coral frame, mint/cyan/blue dimensions, and pale blue `#a8c8dc` for the contact button. Work cards remain flat colour blocks without borders or shadows.

**Light document pages.** Project detail, projects index, about, contact, certificates, resume (nav target; page lands in its own PR) and 404 use the `RefPage` shell. They are calm, print-like documents with hairline rules and letterspaced caps labels, speaking the same design language without reproducing the homepage act.

**Honesty rules.** No fabricated projects, metrics or testimonials; sample content must never be
presented as real (unpublish or remove it — the admin marks and purges samples). Placeholders
are allowed only for pending owner assets: free-time photos, the TAHA photo fill, profile
photo, résumé, LinkedIn and facts. Designed absence is preferable to fake content.

**What carries over.** The Astro 5 static site, React admin island at `/admin`, GitHub Contents API workflow, JSON content in `src/content/`, media in `public/media/`, and GitHub Pages deployment remain unchanged. Project detail pages stay behind the work cards.

**Superseded.** See **The Lab** section below. Its procedural maker-district skyline and day/night direction are retained as marked-superseded history, not deleted; they no longer govern the site.

## Superseded history: The Lab (v2)

Everything from here to the end of this file documents the previous direction. It is retained
for the reasoning, not as current guidance — do not build against it.

## The one idea

**The site is a place: an invented maker-district, seen from the owner's terrace.** The home page
opens on a procedurally generated skyline of workshops, sawtooth factories, silos, water tanks
and a portal gantry holding a crate mid-lift — generated at build time from a fixed seed, as pure
SVG, with zero client JavaScript required to *see* it. Warm windows in a cold teal night say
"someone is still building." Sections are places in that world (the invention floor, the workshop
wall, the proving ground, the workshop door), the copy walks you around it, and machines — the
project cards — wake up when approached.

## The world, technically

- **Depth = fog.** Three skyline bands (far/mid/near) plus sky and celestial layers; each band's
  colour steps toward the sky value, and gradient veils sit between bands. Every form is shaded
  by a per-shape gradient lit from the sun/moon side; a grain overlay keeps it painted, not
  vector-crisp.
- **Seeded generation.** `src/world/parts.ts` is the parts kit (workshop, rowhouse, sawtooth,
  tower, silo, water tank, mast, tree, small gantry, roof arm); `src/world/generate.ts` composes
  bands with a fixed-seed RNG — layout varies along the band but is identical on every build.
  The near band is composed, not random: terrace, owner's workshop with smoking chimney, trees,
  lamp post, and the big gantry.
- **Day/night are the two themes** — the same town at two hours. Dark (night) is default. The
  toggle is a sky animation: sun and moon rise/set on the swing spring, gradients tween, windows
  catch alight in three staggered waves. All colour lives in CSS custom properties, so the
  animation tweens tokens, never markup.
- **Ambient life:** chimney smoke, three flickering windows, one blinking mast beacon, drifting
  clouds, twinkling stars — all slow, peripheral, and killed by `prefers-reduced-motion`, which
  gets the world as a still painting.
- **Parallax:** cursor drift and scroll separation per band (transform-only, rAF, paused
  off-screen). The first visit gets a sub-2s assembly (bands far→near, windows light, title
  resolves), skippable on any input, remembered in localStorage.

## Palette (contrast verified per pair)

| Token | Night (default) | Day | Job |
|---|---|---|---|
| page / sky | `#0B1E28` (`#06141C→#16394A` gradient) | `#C5ECF0` (`#7CD6E4→#C5ECF0`) | the world's air |
| panel | `#142E3A` | `#FBF8EF` | plaques, cards, content |
| text | `#EAF2F5` | `#1E2E36` | ≥12:1 on panels |
| muted | `#9DB4BF` | `#4E6470` | ≥4.5:1 everywhere it appears |
| accent (the hero colour) | `#F0A63C` | `#B57B1E` UI / `#7A4E0B` as text | **one job: anything that asks to be pressed** — and the warm windows share its family |
| bands far/mid/near | `#1A3F51 / #143243 / #0A1A22` (+lit variants) | `#8FCDD6 / #6A9DAA / #3E5D6B` | aerial perspective |

Warm colour is rationed by design: windows, lamp pools, one beacon, and the actions.

## Motion: three springs, machines with mass

CSS `linear()` approximations, used everywhere and nowhere else:
`--spring-snap` (~200ms, small UI), `--spring-pop` (~420ms, cards/reveals),
`--spring-swing` (~700ms, camera/page/sky). Page transitions are camera moves: Astro view
transitions with shared cover/title elements — a card *becomes* its page. Filtering is FLIP:
departing machines power down, survivors travel, arrivals rise. Never more than two things
animate at once; the ambient layer is exempt and slow.

## Machines (the cards)

Physical housings: thickness via a machined bottom edge, powered-down covers (desaturated) that
wake on hover/focus — lift, tilt toward the cursor (fine pointers only), indicator LED lights,
one technical detail (the first real metric) slides out of the plaque. Status is machine state:
in-progress wears warning tape and a breathing LED; retired sits dusty at 82% opacity; featured
machines are edge-lit at rest. All of it collapses to a clean still card under reduced motion.

## The asset system

Every visual has a procedural default and an optional file override (see `SWAP.md`): hero GLB
(`public/media/models/hero.glb` summons a 3D stage on the home page), display face
(`public/fonts/display*.woff2`), grain texture (`public/media/textures/grain.png`), ambience
(`public/media/audio/ambience.mp3` — no file, no button, no sound). Project models flow through
the admin as before; the viewer auto-frames wrong-scale/off-origin exports (verified with a
100×-scaled test model) and applies a slow idle so nothing sits frozen.

## Honest cuts

- **Procedural per-project 3D machines (brief §12 B2 fallback) — attempted in design, cut at the
  quality gate.** A convincing procedural machine per project is weeks of art; a toy-looking one
  cheapens real work. Projects without models simply have no 3D section, which was already a
  designed state; real GLBs get the full treatment.
- **Pinned scroll-jacking sections — cut.** The journey uses parallax separation and staggered
  reveals; native scroll always wins. Two pins that fight a laptop trackpad cost more than they
  pay.
- **Custom glowing cursor — cut.** With tilt physics, wake states, lamp glow and a live sky, a
  replaced cursor crossed the "two things animating" budget and added a failure mode on every
  input modality. The brief's own taste guardrails outrank its feature list.
- **Letter-by-letter headline animation — cut** for the same reason; the hero resolves as part of
  the world assembly instead.

## Quality tier shipped (brief §15)

**Tier 1 — the full layered world** (generated town, fog, ambient life, day/night sky animation),
with the 3D layer scoped to real supplied models rather than procedural fakes.
