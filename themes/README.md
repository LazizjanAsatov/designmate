# Themes

One theme file drives both Figma and code. Two themes come with Designmate:

- `neutral.tokens.json`: slate greys with an indigo primary.
- `violet.tokens.json`: a purple primary, with green, amber, red and indigo status colours.

Both are light only in v1. Both use the font Inter in Figma. The code font stack is
`Inter, "Segoe UI", system-ui, sans-serif`.

## File format

Theme files are W3C Design Tokens (DTCG) JSON. Each token has `$type` and `$value`.
A group can set `$type` once for everything inside it.

- Colours are hex strings: `#5b4193`. Shadow colours may add alpha: `#17151f1f`.
- Aliases point at another token: `{color.primary.600}`. An alias to a path that does not exist is an error.
- Every size is a string with a unit, always `px`: `"16px"`. This covers space, radius, font size,
  line height, letter spacing and shadow offsets. Font weight is a plain number.
- `type.*` tokens are `typography` composites: `fontFamily`, `fontSize`, `fontWeight`,
  `lineHeight`, `letterSpacing`. `type.number` and `type.kpi` also have
  `"$extensions": { "designmate": { "tabularNums": true } }`.
- `shadow.*` tokens are lists of layers: `color`, `offsetX`, `offsetY`, `blur`, `spread`.

## Make your own theme

1. Copy `neutral.tokens.json` to `mytheme.tokens.json`.
2. Change the two colour scales (`color.neutral`, `color.primary`). Keep every key.
3. Point the `role.*` tokens at the scales. Keep every role.
4. Check the contrast pairs below. Then run the build:

```
node scripts/build-theme.mjs themes/mytheme.tokens.json --out out/mytheme
```

Keep every token path. Skills and scripts rely on them. Required paths:

- `color.neutral.0`, `color.neutral.{50 to 950}`, `color.primary.{50 to 950}`
- `role.{bg, surface, surface-muted, border, border-strong, text, text-secondary, text-tertiary,
  primary, primary-hover, primary-soft, on-primary, success, success-soft, warning, warning-soft,
  danger, danger-soft, info, info-soft, idle, idle-soft}`
- `font.family.sans`
- `type.{display, h1, h2, h3, body, body-strong, small, caption, number, kpi}` (a theme made before
  `type.kpi` existed still works: KPI figures then use `h1`)
- `space.{0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16}` (4px steps: 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64)
- `radius.{sm, md, lg, xl, full}`, `shadow.{sm, md, lg}`

### Contrast the tests check

| Text | On | Minimum |
| --- | --- | --- |
| `text` | `bg` | 4.5 |
| `text`, `text-secondary` | `surface` | 4.5 |
| `text-tertiary` | `surface` | 3.0 |
| `on-primary` | `primary` | 4.5 |
| `primary` | `surface` | 4.5 |
| `border-strong` | `surface` | 3.0 |
| `success`, `warning`, `danger`, `info`, `idle` | its own `-soft` | 4.5 |

## What the build writes

`node scripts/build-theme.mjs <theme.tokens.json> --out <dir>` writes three files:

- `tokens.css`: CSS custom properties on `:root`.
- `tailwind-theme.css`: a Tailwind v4 `@theme` block that points at the CSS variables. Load `tokens.css` as well.
- `tokens.py`: Python constants, plus one flat `TOKENS` dict.

| Token | CSS | Python | Figma |
| --- | --- | --- | --- |
| `role.bg` | `--dm-bg` | `BG` | variable `role/bg` in `Designmate Color` |
| `color.neutral.500` | `--dm-color-neutral-500` | `COLOR_NEUTRAL_500` | `neutral/500` in `Designmate Color` |
| `space.4` | `--dm-space-4` | `SPACE_4` (16) | `space/4` in `Designmate Size` |
| `radius.md` | `--dm-radius-md` | `RADIUS_MD` (8) | `radius/md` in `Designmate Size` |
| `shadow.md` | `--dm-shadow-md` | `SHADOW_MD` (a CSS string) | effect style `Designmate/shadow-md` |
| `type.body` | `--dm-type-body-size`, `-line-height`, `-weight`, `-letter-spacing` | `TYPE_BODY_SIZE`, `TYPE_BODY_LINE_HEIGHT`, `TYPE_BODY_WEIGHT`, `TYPE_BODY_LETTER_SPACING` | text style `Designmate/body` |
| `font.family.sans` | `--dm-font-sans` | `FONT_SANS` (a CSS string), `FONT_SANS_FAMILIES` (a list) | font Inter |

Roles drop the `role.` prefix. Python sizes are numbers in px. For `type.number`, CSS also gets
`--dm-type-number-font-variant-numeric: tabular-nums` and Python gets `TYPE_NUMBER_TABULAR_NUMS = True`.
`type.kpi` gets the same: `--dm-type-kpi-font-variant-numeric` and `TYPE_KPI_TABULAR_NUMS`.
`FONT_SANS_FAMILIES` lists the same fonts without the names only CSS knows, such as `system-ui`:
`["Inter", "Segoe UI", "sans-serif"]`. matplotlib takes it as is: `plt.rcParams["font.family"] = FONT_SANS_FAMILIES`.

## Mapping to common naming styles

Use this table to move an existing app onto a theme.

**Python constants**

| Constant | Designmate role |
| --- | --- |
| `BG` | `bg` |
| `SURFACE` | `surface` |
| `OK` | `success` |
| `OK_SOFT` | `success-soft` |
| `BUSY` | `info` |
| `BUSY_SOFT` | `info-soft` |

**shadcn-style Tailwind tokens** (`tailwind-theme.css` already defines these names)

| Tailwind token | Designmate role |
| --- | --- |
| `--color-background` | `bg` |
| `--color-foreground` | `text` |
| `--color-card` | `surface` |
| `--color-primary` | `primary` |
| `--color-primary-foreground` | `on-primary` |
| `--color-muted` | `surface-muted` |
| `--color-muted-foreground` | `text-secondary` |
| `--color-destructive` | `danger` |
| `--color-border` | `border` |
| `--color-input` | `border-strong` |
