# Design tokens

Source: Figma screen 27 "Shared Design System" (`design/figma-svgs/27_Shared_Design_System.svg`) plus the other 30 screens.
Tokens live in `src/styles/tokens.css` as RGB channels and are exposed to Tailwind in `tailwind.config.ts`
(`bg-card`, `text-text-muted`, `bg-primary-tint`, …). No colour, radius or type size is used outside this list.

## Colour

| Token             | Light               | Dark (derived) | Use                            |
| ----------------- | ------------------- | -------------- | ------------------------------ |
| `surface`         | #F7F6F2             | #0F1523        | Page background                |
| `card`            | #FFFFFF             | #172033        | Cards, header, dialogs         |
| `border`          | #E4E1DA             | #2A3550        | Hairlines, inputs              |
| `text`            | #172033             | #E6E9EF        | Body text                      |
| `text-muted`      | #657080             | #9AA3B2        | Secondary text                 |
| `primary`         | #B95408             | #F08A3C        | Primary actions, links         |
| `primary-fg`      | #FFFFFF _(derived)_ | #0F1523        | Text on primary buttons        |
| `primary-tint`    | #FCEFE5             | #3A2414        | Active nav, chips              |
| `primary-on-tint` | #A84C07 _(derived)_ | #F08A3C        | Primary text on `primary-tint` |
| `success`         | #168F82             | #2FC4B2        | Verified accents               |
| `success-fg`      | #0F7469 _(derived)_ | #2FC4B2        | Small "Verified" text          |
| `success-tint`    | #DDF5E9             | #123A36        | Verified badge background      |
| `warning-fg`      | #A84C07 _(derived)_ | #F4A860        | Pending text                   |
| `warning-tint`    | #FFF2D9             | #3A2E14        | Pending badge background       |
| `danger`          | #B42318             | #F27A6E        | Errors, destructive actions    |
| `danger-tint`     | #FCE7E7             | #3D1A1A        | Error backgrounds              |
| `fill-subtle`     | #EEF1F4             | #1F2A40        | Table headers, quiet fills     |
| `fill-warm`       | #F0EEE8             | #1C2433        | Warm section bands             |

### Contrast log (WCAG 2.1 AA, enforced by `tests/unit/contrast.test.ts`)

Three kit pairs failed AA for small text, so a darker derived token replaces them for text only (backgrounds are unchanged):

| Pair in the kit                        | Ratio  | Replacement               | Ratio  |
| -------------------------------------- | ------ | ------------------------- | ------ |
| #168F82 on #DDF5E9 (verified badge)    | 3.46:1 | `success-fg` #0F7469      | 4.92:1 |
| #B95408 on #FFF2D9 (pending badge)     | 4.37:1 | `warning-fg` #A84C07      | 5.12:1 |
| #B95408 on #FCEFE5 (active nav, chips) | 4.30:1 | `primary-on-tint` #A84C07 | 5.03:1 |

The dark theme is not in the kit. Every dark value is derived from #172033 and checked by the same test (Section 17: confirm with design).

## Typography

Noto Sans Bengali → Noto Sans → Arial. Bengali-first sizes from the screens, line height ≈ 1.5 so conjuncts never clip.

| Token       | Size / line height | Use                         |
| ----------- | ------------------ | --------------------------- |
| `text-2xs`  | 9 / 1.5            | Micro labels                |
| `text-xs`   | 11 / 1.5           | Badges, captions            |
| `text-sm`   | 12 / 1.5           | Secondary text, table cells |
| `text-base` | 13 / 1.55          | Body                        |
| `text-md`   | 15 / 1.5           | Card titles                 |
| `text-lg`   | 18 / 1.45          | Section titles              |
| `text-logo` | 21 / 1.3           | Wordmark                    |
| `text-xl`   | 26 / 1.4           | Page titles                 |
| `text-2xl`  | 30 / 1.35          | Hero headline               |

## Shape and size

| Token            | Value                                                 |
| ---------------- | ----------------------------------------------------- |
| `rounded-card`   | 12 px                                                 |
| `rounded-ctl`    | 7 px (buttons, inputs)                                |
| `rounded-pill`   | 999 px (chips)                                        |
| `h-header`       | 76 px                                                 |
| `h-ctl`          | 42 px (touch target ≥ 40 px)                          |
| `h-badge`        | 26 px                                                 |
| `shadow-overlay` | 0 12 32 -8 rgb(23 32 51 / 0.22)                       |
| `duration-calm`  | 200 ms (all motion respects `prefers-reduced-motion`) |
