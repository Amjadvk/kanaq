---
name: KanaQ
description: The family kanakku book that writes itself, ruled ledger lines from bank SMS.
colors:
  page: "#f4f0e4"
  page-raised: "#f9f6ee"
  page-sunk: "#ebe5d4"
  ink: "#1c2240"
  ink-2: "#474c66"
  ink-3: "#62667c"
  rule-line: "rgb(52 96 160 / 0.16)"
  rule-strong: "rgb(28 34 64 / 0.22)"
  margin-rule: "#d9472b"
  vermilion: "#c8432a"
  vermilion-ink: "#a8361f"
  indigo-credit: "#3b4fae"
  focus: "#2f6fc4"
  danger: "#a3261c"
  ok: "#2f6b2a"
  madder-cloth: "#8e1f1e"
  madder-cloth-deep: "#6c1514"
  cloth-ink: "#f7ead6"
  thread: "#ecdcb6"
  ink-blue: "#2f6fc4"
  ink-orange: "#d2652d"
  ink-teal: "#14907a"
  ink-saffron: "#ad7c00"
  ink-rose: "#cc5c8e"
  ink-leaf: "#3f8a1e"
  ink-violet: "#5a48b0"
  ink-red: "#c23b3b"
  ink-slate: "#6a6f86"
  dark-page: "#1e1214"
  dark-page-raised: "#28181b"
  dark-page-sunk: "#160d0f"
  dark-ink: "#f1e8d8"
  dark-ink-2: "#d2c4b2"
  dark-ink-3: "#ab998b"
  dark-rule-line: "rgb(241 232 216 / 0.055)"
  dark-vermilion: "#e05a38"
  dark-vermilion-ink: "#f07a58"
  dark-indigo-credit: "#6f80d8"
  dark-focus: "#79a7ee"
  oxblood-cloth: "#3c0d10"
  oxblood-cloth-deep: "#26070a"
  dark-thread: "#c9a86a"
  dark-ink-blue: "#4f8bda"
  dark-ink-orange: "#db7440"
  dark-ink-teal: "#1f9c84"
  dark-ink-saffron: "#b08414"
  dark-ink-rose: "#d06c9a"
  dark-ink-leaf: "#5c9a2e"
  dark-ink-violet: "#8a78d6"
  dark-ink-red: "#d65454"
  dark-ink-slate: "#8c8a99"
typography:
  display:
    fontFamily: "Anek Latin Variable, Anek Latin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(3rem, 15vw, 4.25rem)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "lnum, pnum"
    fontVariation: "'wdth' 108"
  cover:
    fontFamily: "Tiro Devanagari Hindi, Iowan Old Style, Georgia, serif"
    fontSize: "clamp(3rem, 15vw, 4.25rem)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Tiro Devanagari Hindi, Iowan Old Style, Georgia, serif"
    fontSize: "1.85rem"
    fontWeight: 400
    lineHeight: 1.15
  title:
    fontFamily: "Tiro Devanagari Hindi, Iowan Old Style, Georgia, serif"
    fontSize: "1.35rem"
    fontWeight: 400
    lineHeight: "28px"
  sheet-title:
    fontFamily: "Tiro Devanagari Hindi, Iowan Old Style, Georgia, serif"
    fontSize: "1.45rem"
    fontWeight: 400
    lineHeight: 1.25
  margin-note:
    fontFamily: "Tiro Devanagari Hindi, Iowan Old Style, Georgia, serif"
    fontSize: "0.86rem"
    fontWeight: 400
    lineHeight: "28px"
  body:
    fontFamily: "Anek Latin Variable, Anek Latin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
    fontVariation: "'wdth' 96"
  figure:
    fontFamily: "Anek Latin Variable, Anek Latin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.02rem"
    fontWeight: 600
    lineHeight: "28px"
    fontFeature: "tnum, lnum"
  meta:
    fontFamily: "Anek Latin Variable, Anek Latin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 400
    lineHeight: "28px"
  label:
    fontFamily: "Anek Latin Variable, Anek Latin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 600
    letterSpacing: "0.06em"
    fontVariation: "'wdth' 88"
rounded:
  tab: "2px"
  slip: "4px"
  field: "10px"
  control: "12px"
  sheet: "18px"
  pill: "999px"
spacing:
  rule: "28px"
  margin: "56px"
  gutter: "16px"
  measure: "640px"
  text-drop: "6px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-primary-on-cloth:
    backgroundColor: "{colors.cloth-ink}"
    textColor: "{colors.madder-cloth}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-small:
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "36px"
  chip:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  chip-on:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    rounded: "{rounded.pill}"
  input:
    backgroundColor: "{colors.page-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "0 12px"
    height: "46px"
  ledger-line:
    textColor: "{colors.ink}"
    typography: "{typography.figure}"
    height: "56px"
  account-line:
    textColor: "{colors.ink}"
    height: "28px"
  sheet:
    backgroundColor: "{colors.page-raised}"
    rounded: "{rounded.sheet}"
    padding: "18px 20px 24px"
  band:
    backgroundColor: "{colors.madder-cloth}"
    textColor: "{colors.cloth-ink}"
    padding: "8px 16px 14px"
  spine-add:
    backgroundColor: "{colors.vermilion}"
    textColor: "{colors.cloth-ink}"
    size: "58px"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
---

# Design System: KanaQ

## Overview

**Creative North Star: "The Kanakku Book"**

KanaQ is a red-cloth bahi-khata that writes itself. Every screen is a page of ledger stock bound in bookcloth: a madder band at the head carries the folio, a cloth spine at the foot carries the tabs, and between them the page is ruled every 28px with a vermilion double margin rule 56px in. Figures are entered on the rules, totals close on a double rule, and the margin holds the day number, the account's inked tab, or a pencilled italic word. Light theme is the open page (pale stock, faint blue rules, indigo-black ink); dark theme is the closed book (oxblood cloth deepening to near-black, vermilion rules lit, page-tone ink).

The book says what state an entry is in through ruling, not badges or pills. A dashed rule means unsure, a strike means transfer or left out, a double rule means total or carried forward, and Dr/Cr suffixes give direction. Colour is kept for two jobs. Vermilion and indigo split money out from money in, and each account has one fixed ink of its own. Density is a working ledger's: one line per fact, no cards, no icon bubbles, no balance-card or donut.

Motion is like ink and paper. New entries ink in from left to right, totals roll to their value, the double rule draws itself, a period change slides the page in from the side it was turned from, and sheets slide up over the book on a spring. Everything enters and nothing waits on an exit. Reduced motion is honoured everywhere.

**Key Characteristics:**
- A 28px ruling and a 56px margin column with a vermilion double margin rule; ledger content snaps to multiples of 28.
- State is shown by ruling (solid, dashed, struck, double) and not by badges.
- A two-voice type pairing: Tiro Devanagari Hindi for the book's handwriting voice, Anek Latin for figures and UI.
- Flat madder (light) or oxblood (dark) cloth binds the page at the head and foot.
- Each account has one fixed categorical ink everywhere it appears.

## Colors

The page is warm paper with indigo-black ink. Vermilion and indigo split money out from money in, a fixed set of eight account inks names the accounts, and madder or oxblood cloth binds the book.

### Primary
- **Bahi Vermilion** (`vermilion`, dark `dark-vermilion`): debits, totals, the double rules, the to-check dashes, the add button in the spine, the caret, and the open category bar. When vermilion is text it switches to **Vermilion Ink** (`vermilion-ink` / `dark-vermilion-ink`), which clears 4.5:1 on the page.
- **Margin Vermilion** (`margin-rule`, dark matches `dark-vermilion`): only the double margin rule.

### Secondary
- **Credit Indigo** (`indigo-credit` / `dark-indigo-credit`): credits. It colours credit figures in ledger lines, the upper side of the bahi chart, the "In" key, and budget meter fills under the limit.

### Tertiary: Account Inks
A categorical set validated for colour-vision deficiency and contrast in both themes. Inks are assigned in this fixed order: **Blue, Orange, Teal, Saffron, Rose, Leaf, Violet, Red** (`ink-blue` to `ink-red`, with `dark-` counterparts). An account's ink colours its index tab in the margin, its dot in ledger meta lines, and its swatch in the picker. **Slate** (`ink-slate` / `dark-ink-slate`) is the fallback.

### Neutral
- **Ledger Stock** (`page`), **Raised Leaf** (`page-raised`, used for sheets and fields), **Sunk Leaf** (`page-sunk`, used for pressed states, segmented tracks and SMS slips). In dark these are `dark-page`, `dark-page-raised` and `dark-page-sunk`.
- **Indigo-Black Ink** (`ink`), **Second Ink** (`ink-2`) and **Faint Ink** (`ink-3`), used for primary text, secondary text, and meta or labels.
- **Blue Ruling** (`rule-line`) is the 1px horizontal ledger rule. **Strong Rule** (`rule-strong`) is used for field borders, chips, the meter track and the sheet handle.
- **Madder Cloth** (`madder-cloth`, `madder-cloth-deep`) in light and **Oxblood Cloth** (`oxblood-cloth`, `oxblood-cloth-deep`) in dark, with **Cloth Ink** (`cloth-ink`) and **Thread** (`thread` / `dark-thread`) for the wordmark, the active-tab mark and the cover title.
- Status: `focus` (focus rings, focused borders), `danger` (destructive hold-to-strike), `ok` (live capture status).

### Named Rules
**The Two Sides Rule.** Vermilion means out and indigo means in. Every figure also carries a Dr or Cr suffix, so direction never depends on colour alone.

**The Fixed Ink Rule.** An account takes the next ink in the fixed order (blue, orange, teal, saffron, rose, leaf, violet, red) and keeps it on every screen. The ninth account onward falls back to slate. Never generate a new hue.

**The Validated Palette Rule.** Debit, credit and account-ink values were tuned together with a CVD/contrast validator in both themes. Change any of them only by re-validating the full set.

## Typography

**Display Font:** Anek Latin Variable, with the wdth axis (fallback ui-sans-serif, system-ui)
**Book Font:** Tiro Devanagari Hindi 400 and italic (fallback Iowan Old Style, Georgia)

**Character:** Tiro is the bookkeeper's hand. It sets the folio names, section heads, sheet titles, day numbers, and the italic margin words ("Spent", "Day", "In the bank"). Anek is the printed figure and the interface. Body text is slightly condensed (wdth 96) and hero figures are widened (wdth 108).

### Hierarchy
- **Display** (Anek 600, clamp(3rem, 15vw, 4.25rem), 1, -0.02em, wdth 108, lining proportional): the period total only. The rupee sign is set at 0.62em, weight 400, raised.
- **Cover** (Tiro 400, same clamp, 1): the KanaQ wordmark on the cover cloth, in thread colour.
- **Headline** (Tiro 400, 1.85rem, 1.15): folio and screen titles in the cloth band.
- **Title** (Tiro 400, 1.35rem, 28px line): section heads on the page. Sheet titles are 1.45rem.
- **Body** (Anek 400, 16px, 1.4, wdth 96): running text; entry names are 550.
- **Figure** (Anek 600, 1.02rem, tabular lining): ledger amounts. The Dr/Cr suffix is 0.74rem, 600, wdth 85, in faint ink. The sheet hero figure is 2.3rem at wdth 106.
- **Meta** (Anek 400, 0.8rem): the account, category and time line under each entry.
- **Margin note** (Tiro italic, 0.86 to 1.02rem): pencilled words in the margin and on total lines.
- **Label** (Anek 600, 0.78rem, 0.06em, uppercase, wdth 88): form field labels and data-field terms inside sheets only.

### Named Rules
**The Two Hands Rule.** Tiro writes words and Anek writes numbers. Amounts never use Tiro. The only Tiro numerals are day numbers, step counters and stepper values, where the figure acts as a label.

**The Tabular Column Rule.** Every amount that sits in a column uses tabular lining numerals with Indian grouping. Only the hero total is proportional.

## Layout

The page is a single column with a maximum measure of 640px, centred. Above 760px the column sits on the deep cloth as a bound page with a 1px edge and a long soft shadow. The page has a 16px gutter. The margin column is 56px wide, and content starts at 52px (margin minus gutter plus 12px) to the right of the double margin rule.

Every row on a ruled page is a multiple of the 28px rule. Account and subledger lines are 1 rule, ledger entries and categories are 2 rules (name over meta), card accounts are 3, the tally is 2, the total figure block is 3, and the bahi chart is 196px (7 rules). Text sits on its rule, not in the middle of the line, through a 6px downward offset. Day numbers stick in the margin while their entries scroll past.

Notes pages (settings, capture guide, paste, review) set the page plain, with the margin rule but no horizontal ruling. Forms, menus and step lists there use their own relaxed rhythm (14 to 18px gaps) and 1px rule-line dividers.

The cloth band is sticky at the top and holds the wordmark or back link, the folio title, and page-turn arrows. The cloth spine is fixed at the bottom and holds four tabs plus the raised add button in the centre. Both respect the safe-area insets.

### Named Rules
**The Twenty-Eight Rule.** On a ruled page, any height, margin or row you add is a multiple of 28px, and its text sits on the rule (6px drop). If a row would straddle a rule, redesign the row.

**The Margin Rule.** The 56px margin column holds only margin matter: the day number, an account's index tab, a pencilled italic word, a step numeral. Body content never crosses the double rule.

## Elevation & Depth

The page is flat. Depth means something lying on top of the book. Sheets slide over the page with an upward shadow, toasts and the chart tooltip float as dark ink slips, and the add button stands out of the spine. On desktop the whole book lies on the cloth. Cloth is flat colour with no weave, stitching or texture. The cover wordmark is blind-stamped with a 1px light and dark edge.

### Shadow Vocabulary
- **Sheet** (`0 -12px 40px -12px rgb(40 20 10 / 0.28)`; dark `0 -16px 48px -12px rgb(0 0 0 / 0.6)`): bottom sheets.
- **Lift** (`0 10px 24px -14px rgb(40 20 10 / 0.35)`; dark `0 12px 28px -14px rgb(0 0 0 / 0.7)`): the chart tooltip.
- **Toast** (`0 12px 28px -12px rgb(0 0 0 / 0.5)`): undo and confirmation toasts.
- **Spine add** (`0 0 0 4px` cloth ring plus `0 8px 18px -6px rgb(0 0 0 / 0.55)`): the add button set into the spine.
- **Bound page** (`0 0 0 1px rgb(0 0 0 / 0.2), 0 30px 80px -30px rgb(0 0 0 / 0.6)`): the page column at 760px and wider.

### Named Rules
**The Flat Page Rule.** Nothing on the page casts a shadow. Only things that lie over the book (sheet, toast, tooltip, the add button) are lifted, and their shadows are soft and directional, never hard offsets.

**The Plain Cloth Rule.** Cloth is flat madder or oxblood. Never fake weave, grain, stitching or embossed borders on the band, spine or cover.

## Shapes

Shapes are drawn with rules rather than containers. Ledger content has no boxes: rows are bounded by the ruling, totals by double rules, and categories by a 3px bar on the rule. Corners are small and functional. Fields and search are 10px. Buttons, segmented controls, toasts and the stepper are 12px. Sheets are 18px at the top only. Chips and the band flag are pills. Account index tabs have one larger corner (2px 6px 2px 2px), like a tab cut from card. SMS and status slips use an asymmetric 4px 14px 14px 14px corner, like a torn slip. Chart columns are square at the date spine and rounded at the data end.

Icons are one authored set on a 24-unit grid with 1.6 stroke and round caps and joins, drawn inline as SVG.

## Components

### Ledger Line (signature)
A two-rule entry. The first rule holds the payee (550 weight, ellipsised) and the figure with its Dr/Cr suffix. The second rule holds meta: the account ink dot, category, account and time, plus the running balance on the right when known. Credit figures are indigo ink. States, all shown as ruling:
- **Unsure:** a dashed vermilion rule under the line (8px period, 1.5px) and a "Check this" flag in vermilion ink.
- **Transfer or left out:** the figure is struck in second ink at weight 500. For left-out entries the payee is also struck.
- **New:** the payee and figure ink in left to right (a clip-path reveal, 0.9s, eased).
- **Dimmed:** 0.3 opacity when another category is lifted.

### Totals and Carried Forward (signature)
The period total is a 3-rule block with the hero figure over a 6px vermilion double rule (2px over 2px) that draws in from the right. "Spent" is pencilled in italic in the margin, level with the rule. The value rolls to its new amount (0.9s). Carried-forward lines and blank-folio heads use a 5px double vermilion top rule. Account group totals use a 1px faint-ink rule above an italic label.

### Bahi Chart (signature)
Two-sided day columns on a date spine. Credits rise above (54px) and debits fall below (104px), on one shared scale. The spine is solid for days lived and faint for days ahead. An overflowing credit column is cut with a double break and labelled. Only the peak debit is labelled. Tapping a day dims the other days to 0.32 and shows an ink slip tooltip with the day in Tiro. Columns grow from the spine with a 12ms stagger. An equivalent screen-reader table always ships with the chart.

### Account Lines and Index Tabs
One rule per account, with the inked index tab (22 by 14px) standing in the margin. On the accounts screen, rows are 2 rules (3 for cards, which add a thin limit meter) with a 22px tab.

### Categories
Two-rule rows with name, count and amount, and a 3px bar on the lower rule in second ink. The open category's bar turns vermilion, its lines expand under a vermilion left rule, and the other categories dim to 0.35. A budget appears as a 2px vermilion tick on the bar.

### Buttons
- **Shape:** gently rounded (12px), 48px tall, 600 weight. Pressing scales to 0.98.
- **Primary:** ink on page (inverted). On cloth it becomes cloth ink with madder text.
- **Ghost:** a 1px strong-rule border with ink text.
- **Small:** 36px tall, 0.86rem.
- **Hold-to-strike:** the destructive action. It is outlined in danger colour, and holding it draws a 2px danger strike across the label (1.1s linear). Letting go retracts the strike.
- **Icon button:** a 40px circle (34px small) with a sunk-leaf press.

### Chips
Pill-shaped, 36px, with a strong-rule border on the page in second ink. When selected, the chip inverts to ink with page-colour text. Colour transitions over 0.2s.

### Inputs / Fields
- **Style:** raised leaf, 1px strong-rule border, 10px radius, 46px tall. Labels use the uppercase label style above the field.
- **Focus:** the border shifts to the focus blue. The global focus ring is a 2px focus-blue outline offset by 2px.
- **Hero amount:** an underline-only field with a 2px vermilion base, a 2.6rem figure at wdth 108, and the rupee sign at 1.8rem.
- **Segmented:** a sunk track. The active segment is raised leaf with a small soft shadow.

### Navigation
- **Band:** sticky madder cloth. It holds the Tiro wordmark in thread, a back link, and a dashed-pill "N to check" flag (dashed because it is an unsure state). Under these sits the folio title in Tiro 1.85rem between 44px page-turn arrows. The title slides 24px toward the turned side on change.
- **Spine:** fixed cloth tab bar, 1fr 1fr 72px 1fr 1fr. Tabs are 0.72rem in faded cloth ink, and the active tab is full cloth ink under a 3px thread mark that springs between tabs. The 58px vermilion add button sits raised in the centre.

### Bottom Sheet
A page slipped over the book. It uses raised leaf with an 18px top radius, a 40 by 4px handle, and a Tiro title. It springs up (damping 34, stiffness 340), drags down to dismiss, and closes on Escape. Under reduced motion it fades instead.

### Motion
Motion uses one ease, cubic-bezier(0.16, 1, 0.3, 1). Entries ink in, totals roll, the double rule draws, and bars and meters fill from zero. A period change slides the page in 48px from the turned side with a 5-degree turn (0.34s), as an entrance only. Sheets and toasts spring. Reduced motion is honoured through the motion library's user setting and a CSS block that collapses durations.

## Do's and Don'ts

### Do:
- **Do** snap every ruled-page row, gap and block to multiples of 28px, and drop text 6px so it sits on its rule.
- **Do** show entry state with ruling: solid for settled, dashed vermilion for unsure, a strike for transfers and left-out entries, and a 5px double vermilion rule for totals and carried forward.
- **Do** suffix every ledger figure Dr or Cr, and set credit figures in indigo ink.
- **Do** give each account the next ink in the fixed order (blue, orange, teal, saffron, rose, leaf, violet, red), and give any account after the eighth slate.
- **Do** set titles, folio names, day numbers and margin words in Tiro, and all amounts in Anek with tabular lining numerals.
- **Do** use cubic-bezier(0.16, 1, 0.3, 1) for transitions, and make page changes entrance-only.
- **Do** use the plain (margin-rule-only) page for notes pages such as settings, capture, paste and review.

### Don't:
- **Don't** use dashed lines for anything except unsure or needs-check states.
- **Don't** add status badges, coloured pills or icon bubbles to entries. The ruling carries the state.
- **Don't** put a shadow on anything that lies on the page. Lift only sheets, toasts, the tooltip and the spine add button.
- **Don't** fake weave, stitching, grain or leather on the cloth. It is flat madder or oxblood.
- **Don't** generate a new hue for an account, or use colour alone to show debit versus credit.
- **Don't** put body content inside the 56px margin column.
- **Don't** change a debit, credit or account-ink value without re-validating the whole set in both themes.
