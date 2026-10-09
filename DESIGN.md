---
name: Kinora
description: "Một câu lệnh. Một thước phim." A film studio's own site and cutting room for a multi-agent n8n video pipeline.
colors:
  charcoal-ground: "#12110F"
  charcoal-panel: "#191815"
  charcoal-raised: "#211F1B"
  charcoal-well: "#2A2823"
  darkroom: "#0C0B0A"
  screen-black: "#0B0A09"
  hairline: "#2E2B26"
  hairline-strong: "#3D3932"
  paper: "#EFE9DD"
  ink-secondary: "#BDB6A7"
  ink-muted: "#8F8879"
  kodak-gold: "#F2B42E"
  kodak-gold-hover: "#F7C350"
  gold-ink: "#1B1405"
  gold-soft: "rgba(242, 180, 46, .14)"
  safelight-red: "#E8705C"
  red-soft: "rgba(232, 112, 92, .12)"
  red-ink: "#F6C3B8"
  pass-green: "#9CC79E"
  script-ink: "#24211C"
  script-rule: "#DCD4C4"
typography:
  display:
    fontFamily: "'Archivo', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "clamp(60px, 8.4vw, 96px)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.005em"
    fontVariation: "'wdth' 70"
  headline:
    fontFamily: "'Archivo', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "clamp(40px, 5.4vw, 72px)"
    fontWeight: 800
    lineHeight: 1.04
    fontVariation: "'wdth' 72"
  page-title:
    fontFamily: "'Archivo', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "56px"
    fontWeight: 800
    lineHeight: 1
    fontVariation: "'wdth' 72"
  title:
    fontFamily: "'Archivo', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "clamp(32px, 3.6vw, 46px)"
    fontWeight: 800
    lineHeight: 1.05
    fontVariation: "'wdth' 75"
  section:
    fontFamily: "'Archivo', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1
    fontVariation: "'wdth' 75"
  lead:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.65
  body:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "13.5px"
    fontWeight: 600
    lineHeight: 1.4
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0"
    fontFeature: "'tnum'"
rounded:
  tick: "2px"
  tag: "6px"
  frame: "7px"
  control: "10px"
  control-lg: "12px"
  panel: "14px"
  dialog: "16px"
  pill: "999px"
spacing:
  hair: "4px"
  xs: "8px"
  sm: "12px"
  md: "18px"
  lg: "28px"
  xl: "40px"
  section: "clamp(96px, 12vw, 160px)"
  gutter: "clamp(20px, 4vw, 56px)"
  page: "1360px"
components:
  button-gold:
    backgroundColor: "{colors.kodak-gold}"
    textColor: "{colors.gold-ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-gold-hover:
    backgroundColor: "{colors.kodak-gold-hover}"
    textColor: "{colors.gold-ink}"
  button-gold-disabled:
    backgroundColor: "{colors.charcoal-well}"
    textColor: "{colors.ink-muted}"
  button-gold-lg:
    backgroundColor: "{colors.kodak-gold}"
    textColor: "{colors.gold-ink}"
    rounded: "{rounded.control-lg}"
    padding: "0 22px"
    height: "50px"
  button-line:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-line-hover:
    backgroundColor: "{colors.charcoal-raised}"
    textColor: "{colors.paper}"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.pill}"
    padding: "7px 13px"
  prompt-bar:
    backgroundColor: "{colors.charcoal-panel}"
    textColor: "{colors.paper}"
    rounded: "{rounded.panel}"
    padding: "7px 7px 7px 20px"
  segment-selected:
    backgroundColor: "{colors.gold-soft}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "10px 6px 9px"
  voice-pick:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "10px 10px 10px 14px"
  voice-pick-selected:
    backgroundColor: "{colors.gold-soft}"
    textColor: "{colors.paper}"
  panel:
    backgroundColor: "{colors.charcoal-panel}"
    textColor: "{colors.paper}"
    rounded: "{rounded.panel}"
    padding: "28px 30px"
  reel-frame:
    backgroundColor: "{colors.charcoal-panel}"
    textColor: "{colors.paper}"
    rounded: "{rounded.frame}"
    padding: "11px 12px"
  script-sheet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.script-ink}"
    rounded: "{rounded.tag}"
    padding: "30px 34px"
  monitor-screen:
    backgroundColor: "{colors.screen-black}"
    textColor: "{colors.paper}"
    rounded: "{rounded.panel}"
---

# Design System: Kinora

## Overview

**Creative North Star: "The Contact Sheet"**

Kinora presents itself the way a film studio presents its own work: real films rolling on a contact sheet, the credits of the agents that made them, and a cutting room where the operator writes the brief and signs off the script. The ground is warm charcoal, not blue-black; text is paper, not white; and one Kodak gold carries every primary action and every selection. Everything else is hairline rules, condensed display type, and the films themselves.

The system is editorial rather than dashboard-like. Pages are built from ruled bands (a chapter head over a 1px rule, a product row over another rule) with asymmetric 7/5 and 5/7 columns. Depth comes from tonal steps of charcoal and from the films, never from glow, glass, or gradient. The landing persuades with working artefacts (a prompt bar that actually opens Studio, voices that play, aspect ratios that switch the real export), and the app screens reuse the same parts at operating density.

This world replaces the earlier neon-dark "Night Grading Suite", which the owner rejected as AI-looking. Aurora violet/teal, neon glow, glass panels, and gradient text are out of this system.

**Key Characteristics:**
- Warm charcoal ground in four tonal steps, separated by hairlines rather than shadows.
- Paper ink in three strengths; Kodak gold is the only accent.
- Archivo set condensed (font-stretch 70 to 80 percent, weight 800) for every display line; Be Vietnam Pro for all reading text; JetBrains Mono for timecodes, counts and stage numbers.
- Real Kinora films as the imagery: 9:16 video rolls, sample clips in the style picker, the stage reel in Studio.
- Motion borrowed from film: rolls drift, frames expose, the monitor develops, sections reveal once.

## Colors

A darkroom palette: warm charcoal and paper, one strip of Kodak gold, a safelight red reserved for faults.

### Primary
- **Kodak Gold** (`kodak-gold`): the primary action (gold buttons, "Dựng phim", "Mở Studio"), the selected state of every picker, the current nav underline, focus outlines, caret, `::selection`, the running/waiting state, and inline `<em>` emphasis inside display headlines. Hover lightens to `kodak-gold-hover`; text on gold is always `gold-ink`, never white or paper.
- **Gold Soft** (`gold-soft`, 14 percent gold): the fill of a selected segment, voice, or picker row, the human-review stage cell in the pipeline strip, and the waiting reel frame.

### Neutral
- **Charcoal Ground** (`charcoal-ground`): page background, theme-color, the fill behind sticky bars.
- **Charcoal Panel** (`charcoal-panel`): inputs, prompt boxes, cards, review panel, hover fills on rows.
- **Charcoal Raised** (`charcoal-raised`): video placeholders, poster backgrounds, done reel frames, score badges, secondary hover.
- **Charcoal Well** (`charcoal-well`): switch track off, empty ticks, disabled gold button, scene tags, film-strip sprockets.
- **Darkroom** (`darkroom`) and **Screen Black** (`screen-black`): the reel tray, log well, and monitor screen; darker than the ground so the film sits in a hole.
- **Hairline** (`hairline`) and **Hairline Strong** (`hairline-strong`): every rule, border, and divider. Strong is for control outlines (buttons, prompt box, segmented, voice picks).
- **Paper** (`paper`): primary text, headlines, the wordmark, and the script sheet's page.
- **Ink Secondary** (`ink-secondary`): leads, descriptions, nav at rest.
- **Ink Muted** (`ink-muted`): metadata, placeholders, mono counters, hints.

### Status
- **Safelight Red** (`safelight-red`) with **Red Soft** and **Red Ink**: failures only (failed runs, failed reel frame, offline service, alert text).
- **Pass Green** (`pass-green`): passed runs, done stage check, n8n-ready dot, good critic score. Muted sage, never neon.

### Named Rules
**The One Gold Rule.** Gold is the only accent. Selection is always gold-soft fill plus a 1px gold edge (inset box-shadow on segments, border on picks); action is solid gold with gold-ink text. No second hue may be introduced for emphasis.

**The Warm Dark Rule.** Neutrals carry a yellow-brown cast (hue around 40 degrees). No blue-black, no pure #000 outside the video element itself, no pure #fff anywhere.

**The Safelight Rule.** Red appears only when something failed or is offline. It never decorates.

## Typography

**Display Font:** Archivo (variable, wdth 62 to 125, wght 500 to 900), with Be Vietnam Pro fallback
**Body Font:** Be Vietnam Pro (400, 500, 600, 700)
**Label/Mono Font:** JetBrains Mono (400, 500), tabular numerals

**Character:** a condensed, heavy grotesque sets the headlines like a film title card, while Be Vietnam Pro keeps Vietnamese diacritics clean and readable at body sizes. Mono is the camera-slate voice: timecodes, stage numbers, character counts.

### Hierarchy
- **Display** (Archivo 800, font-stretch 70%, clamp 60 to 96px, line-height 1.02): the landing hero only, two stacked lines.
- **Headline** (Archivo 800, font-stretch 72%, clamp 40 to 72px, 1.04): chapter heads and the closing line.
- **Page Title** (Archivo 800, font-stretch 72%, 56px, 1; 44px under 720px): Studio, Thư viện, Lượt chạy.
- **Title** (Archivo 800, font-stretch 75%, clamp 32 to 46px): product names; 34px for the review heading, 28 to 32px for settings, empty states, viewer title (stretch 75 to 80%).
- **Lead** (Be Vietnam Pro 400, 17 to 18px, 1.65, max 46 to 54ch, ink-secondary): the paragraph under a headline.
- **Body** (Be Vietnam Pro 400, 16px, 1.6): reading text; script scenes max 70ch.
- **Label** (Be Vietnam Pro 600, 13.5 to 14.5px): legends, button text, segment labels, card titles at 15px.
- **Mono** (JetBrains Mono 400, 11.5 to 12.5px, tabular): timecodes on posters, stage numbers 01 to 08, counters, log text. Large figures (timer 32px, run figures) use the mono face at weight 500.

### Named Rules
**The Condensed Title Rule.** Every display line is Archivo 800 set with `font-stretch` between 70% and 80%: tighter for larger sizes (70% hero, 72% chapter and page heads, 75% product, section, score, wordmark; 78 to 80% for small titles). Never set Archivo at normal width, and never set body copy in Archivo.

**The Gold Word Rule.** A headline may turn one phrase gold with `<em>` (no italic). One phrase per headline, never the whole line.

**The No Kicker Rule.** No eyebrows, kickers, or small uppercase labels above headings. A section opens with its headline.

## Layout

A centred page of 1360px max with a fluid gutter (clamp 20 to 56px). Landing sections are separated by large vertical gaps (clamp 96 to 160px) and open with a chapter head: a 7/5 grid of headline and lead, aligned to the bottom, over a 1px hairline. Product rows alternate 5/7 and 7/5 (copy and live demo) with a rule between each. The hero is a 7/5 split filling the first viewport: copy and prompt bar left, three drifting 9:16 film rolls right.

App pages share a page head (title left, lead right, over a rule) and then their own grid. Studio is two columns (composer and settings, then a 300 to 380px sticky monitor) with the stage reel spanning the full width below. Library is an auto-fill grid of 9:16 posters (min 200px). Runs is a ruled table.

Breakpoints at 1180px (tighten columns, reel and strip to 4), 900px (single column, monitor drops below the composer), 720px (two-up grids, full-width prompt button, condensed header). Spacing is mostly 8, 12, 14, 18, 22, 28, 40px; internal control padding 7 to 16px.

**The Ruled Band Rule.** Sections and rows are divided by 1px hairlines, not by boxes. A card appears only when the content is a working object (runs card, review panel, monitor, frame stage).

## Elevation & Depth

Flat by default. Depth is tonal (ground, panel, raised, well, and the darker darkroom/screen wells) plus hairline borders. Shadows are used only to lift a physical object off the table: the paper script sheet and the video in the frame stage. The header and the Studio action bar go to 92 to 94 percent opaque ground with a light backdrop blur only once content scrolls under them; that is a legibility scrim, not a glass style.

### Shadow Vocabulary
- **Paper lift** (`box-shadow: 0 30px 60px -30px rgba(0, 0, 0, .7)`): the script sheet on the landing.
- **Film lift** (`box-shadow: 0 24px 50px -24px rgba(0, 0, 0, .8)`): the video inside the frame stage.
- **Selection inset** (`box-shadow: inset 0 0 0 1px #F2B42E`): selected segments; an edge, not a glow.

### Named Rules
**The No Glow Rule.** No coloured shadows, glows, neon bloom, glass panels, or gradient text. The only gradients are functional: the mask that fades the film rolls at top and bottom, the moving expose and develop sweeps, and the film-strip sprockets.

## Shapes

Gently rounded rectangles. Controls 10px (12px for large buttons), panels and screens 14px, the viewer dialog 16px, reel frames 7px, posters and roll videos 10px, tags 5 to 6px, ticks 2px. Pills (999px) are reserved for chips, the live tag, switch tracks, and voice play circles. The script sheet is nearly square-cornered (6px) because it is paper. Aspect-ratio glyphs are drawn as 1.6px outlined rectangles at 9:16, 16:9 and 1:1. The reel tray carries sprocket holes along top and bottom edges.

## Components

### Buttons
- **Shape:** gently rounded (10px; 12px at large size), min height 40px (50px large, 34px small).
- **Gold (primary):** solid gold with gold-ink text, 600 weight, 14.5px. Hover lightens to gold-hover and lifts 1px; active returns to 0. Disabled becomes charcoal well with muted ink.
- **Line (secondary):** transparent with a hairline-strong border and paper text; hover raises the fill to charcoal raised and the border to ink muted. Icon-only variant is 40px square.
- **Text:** no chrome, ink-secondary to paper on hover. **Link:** gold, 600, underline on hover.
- One gold button per view region; everything else is line or text.

### Chips
- **Style:** transparent pill with a hairline border, ink-secondary text 13.5px; hover brightens text and border. Used for prompt examples in a horizontally scrolling row that fades at the right edge.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** charcoal panel with a hairline border; the review panel uses a 1px gold border because it is waiting on the human.
- **Shadow Strategy:** none (see Elevation).
- **Internal Padding:** 28px by 30px (20 by 18 on mobile).

### Inputs / Fields
- **Prompt bar (landing):** panel fill, hairline-strong border, 14px radius, a 46px input with gold caret and a gold "Dựng phim" button inside the bar. Focus-within turns the border gold.
- **Prompt box (Studio):** same treatment as a textarea (17px text, 120px min) with a mono character counter that turns gold while under the 20-character minimum.
- **Search:** 42px, panel fill, hairline border, gold border on focus.
- **Focus:** global 2px gold outline, offset 3px.

### Selection Controls
- **Segmented (aspect, quality, duration):** equal cells divided by hairline-strong rules inside a 10px outline; selected cell is gold-soft fill with an inset 1px gold edge.
- **Voice pick:** bordered tile with name, tone, and a 32px round play button; selected tile is gold-soft with a gold border; the play button turns solid gold while previewing.
- **Style tiles:** 4:3 thumbnails of each template with the sample clip playing on hover; label below.
- **Switch:** 42 by 24 pill; on state is a gold track with a gold-ink knob.

### Navigation
- **Header:** 68px, three-column grid (wordmark, centred links, actions). Transparent over the landing hero, becomes a near-opaque charcoal scrim with a hairline once scrolled; always scrimmed on app pages. Links are 14.5px ink-secondary to paper; the current page gets a 2px gold underline sitting on the header rule. Landing shows section links and a gold "Mở Studio"; app pages show route links, a green/red service dot, and a line "Workflow" button. A breathing gold dot marks an active run.

### Contact-Sheet Rolls (signature)
Three columns of real 9:16 Kinora videos, each column a duplicated track translating upward on a 46 to 58 second linear loop at a different speed and direction, offset vertically, masked to fade at top and bottom, paused on hover. Hidden from assistive tech.

### Stage Reel (signature)
A darkroom tray with sprocket-hole edges holding eight numbered frames (mono 01 to 08, stage name, agent). Done frames step up to charcoal raised with a green check; the active frame gets a paper border and the moving expose sweep; the waiting (human review) frame is gold-soft with gold text and a slow pulse; failed is red-soft with a red edge.

### Monitor
A 14px screen-black frame that switches aspect (9:16, 16:9, 1:1) with the chosen setting. Idle shows a muted prompt; running shows a live tag, condensed stage title, mono timer, last log line and the gold develop sweep; failed shows the explanation and next step; done plays the MP4 with title, mono metadata and line actions.

### Script Sheet and Critic Margin
A paper-coloured sheet with dark ink, mono scene markers and ruled scene lines, lifted with the paper shadow; beside it a dark margin note shows the Critic Agent's score in large condensed gold numerals.

### Motion
One easing for everything: `cubic-bezier(.22, 1, .36, 1)`. State transitions 200ms; poster lift 350ms; reveal 900ms. Named loops: **roll** (film rolls drifting), **expose** (moving highlight across the active reel frame and skeletons), **develop** (gold-tinted band sweeping down the monitor while rendering), **breathe** (live dots), **eq** (voice preview bars), **wait** (review frame pulse). **Reveal** brings below-the-fold landing blocks in once (opacity plus 28px rise). All motion collapses under `prefers-reduced-motion`.

## Do's and Don'ts

### Do:
- **Do** keep gold as the only accent: solid gold with gold-ink text for the primary action, gold-soft plus a 1px gold edge (inset or border) for selection.
- **Do** set every display line in Archivo 800 with font-stretch 70 to 80 percent, and keep all reading text in Be Vietnam Pro.
- **Do** use JetBrains Mono with tabular numerals for timecodes, counters, stage numbers and logs.
- **Do** show real Kinora output (videos, scripts, voices, runs) as the imagery; never placeholder art.
- **Do** separate sections and rows with 1px hairlines and step depth through the charcoal tones.
- **Do** reserve red for failure and offline states, green for passed and ready.
- **Do** use the shared easing and the film-named motions (roll, expose, develop, reveal), and honour reduced motion.

### Don't:
- **Don't** add glow, neon bloom, coloured shadows, glass panels, or gradient text.
- **Don't** add kickers, eyebrows, or small uppercase labels above headings.
- **Don't** bring back the aurora violet/teal palette or any blue-black ground.
- **Don't** introduce a second accent hue, or use gold for decoration that is not action, selection, live state, or the one emphasised phrase.
- **Don't** set Archivo at normal width or use it for body text.
- **Don't** put white or paper text on gold; text on gold is gold-ink.
- **Don't** centre a hero over a row of equal feature cards.

## Addendum — Studio editor stage and native frames (2026-10-10)

- **Studio is an editor**: prompt bar across the top; inspector (340px, `--ground-2` panel) on the left; sticky **stage** in the centre; the stage reel below. The review state replaces the stage.
- **Stage**: a `#0B0A09` well holding the frame at its true aspect (`.stage-frame.a-9x16 | a-16x9 | a-1x1`). Tall and square frames get a **spec sheet** beside them (definition list, hairline separators, `--ink-3` labels, 15px/600 paper values); 16:9 puts the spec sheet in a row below.
- **Transport**: JetBrains Mono 12px `elapsed / total · W × H · aspect` with a 2px hairline whose fill is `--gold`, read live from the playing video.
- **Native frames (video output)**: 16:9 and 1:1 are composed by `src/spec-video/Frames.tsx`, never letterboxed or blur-padded. Wide: copy anchored to the lower third (hook headline 136u, body 112u), numeral or stat card as counterweight on the right. Square: stacked. Each frame uses the chosen template's palette with a dedicated `sub` ink for sublines (≥4.5:1) and a caption bar on `rgba(8,10,14,.78)`.
- **Library**: masonry columns (`columns: 5 210px`); every poster keeps its file's real aspect ratio.
- **Landing formats band**: "Một câu lệnh, ba định dạng" — the same story playing at 9:16, 16:9 and 1:1, sized by aspect, captions in condensed Archivo.
