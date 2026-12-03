# Variables, text styles and effect styles

How a Designmate theme (W3C design-token JSON) becomes variables and styles in Figma. The names
below are fixed. The code names must match what `scripts/build-theme.mjs` writes, so a Figma file
and the generated CSS agree.

## Reading the theme

- Each token has `$value`. `$type` is usually set once on the group and inherited by the tokens
  below it. Only `font.family.sans` carries its own `$type` (fontFamily). Groups nest, so
  `color.neutral.500` is the token at `color` then `neutral` then `500`.
- A value like `{color.neutral.50}` is an alias. Follow it to the token it names. Roles are aliases
  into the scales: `role.bg` is `{color.neutral.50}`, `role.primary` is `{color.primary.600}`.
- Colours are hex strings, for example `#5b4193`. Shadow colours are 8-digit hex with alpha, for
  example `#17151f0f` (the last two digits are the alpha). Convert to red, green, blue as 0 to 1,
  plus alpha, and always send `space: "SRGB"` with the colour.
- Dimensions are strings with px: `space.4` is `16px`, `radius.md` is `8px`, `radius.full` is
  `9999px`. The Figma FLOAT variable gets the number without `px`.
- A type token is a composite: `type.body` is `fontFamily` (an alias to `{font.family.sans}`),
  `fontSize` `14px`, `fontWeight` 400, `lineHeight` `20px`, `letterSpacing` `0px`. If a line height
  is a plain multiplier, multiply by the size and round. Letter spacing in em is a percent in
  Figma (multiply by 100).
- A shadow token is an array of layers. Each layer has `color`, `offsetX`, `offsetY`, `blur` and
  `spread`, as px strings. `shadow.md` has 2 layers. Use every layer.
- The token `font.family.sans` is a list. Figma uses the first entry, which is Inter.
- The type token `number` carries an extension flag for tabular numbers. Figma cannot set that
  (see the limits in SKILL.md).
- If a token that this skill needs is missing from the theme, stop and name it. Do not invent a value.

## Collection 1: Designmate Color

One mode. Variable type COLOR. Group with slashes.

| Group | Variables | Value | Scopes |
| --- | --- | --- | --- |
| Scale | `neutral/0`, `neutral/50`, `neutral/100`, `neutral/200` to `neutral/900`, `neutral/950` (12) | the hex | none (an empty list keeps them out of the pickers) |
| Scale | `primary/50`, `primary/100` to `primary/900`, `primary/950` (11) | the hex | none |
| Role | `role/bg`, `role/surface`, `role/surface-muted` | alias of a scale variable (never a copied hex) | frame fill, shape fill |
| Role | `role/text`, `role/text-secondary`, `role/text-tertiary`, `role/on-primary` | alias of a scale variable | text fill, shape fill |
| Role | `role/border`, `role/border-strong` | alias of a scale variable | stroke colour |
| Role | `role/primary`, `role/primary-hover`, `role/primary-soft` | alias of a scale variable | frame fill, shape fill, text fill, stroke colour |
| Role | `role/success`, `role/success-soft`, `role/warning`, `role/warning-soft`, `role/danger`, `role/danger-soft`, `role/info`, `role/info-soft`, `role/idle`, `role/idle-soft` | alias of a scale variable | frame fill, shape fill, text fill, stroke colour |

Create the scales first, then the roles, so each role can alias a scale variable by id. When the
theme gives a role as an alias, the Figma value is a variable alias to the scale variable with that
path. Do not copy the hex into the role.

Set the collection to be published with the library only if the user asks: pass
`hiddenFromPublishing: false` when creating it for a file the user means to publish.

## Collection 2: Designmate Size

One mode. Variable type FLOAT.

| Variables | Value in px | Scopes |
| --- | --- | --- |
| `space/0`, `space/1`, `space/2`, `space/3`, `space/4`, `space/5`, `space/6`, `space/8`, `space/10`, `space/12`, `space/16` | 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 | gap, width and height |
| `radius/sm`, `radius/md`, `radius/lg`, `radius/xl`, `radius/full` | the theme's px value (`full` is a large number such as 9999) | corner radius |

## Code syntax (WEB)

Every variable gets its WEB code syntax with `set_variable_code_syntax`. The value is a CSS
variable reference.

| Figma variable | WEB code syntax |
| --- | --- |
| `neutral/500` | `var(--dm-color-neutral-500)` |
| `primary/600` | `var(--dm-color-primary-600)` |
| `role/bg` | `var(--dm-bg)` (roles drop the `role/` prefix) |
| `role/surface-muted` | `var(--dm-surface-muted)` |
| `role/on-primary` | `var(--dm-on-primary)` |
| `space/4` | `var(--dm-space-4)` |
| `radius/md` | `var(--dm-radius-md)` |

The rule: scales are `--dm-color-<scale>-<step>`, roles are `--dm-<role>`, sizes are
`--dm-<group>-<name>`. Slashes become hyphens.

## Text styles

Name: `Designmate/<type>` for `display`, `h1`, `h2`, `h3`, `body`, `body-strong`, `small`,
`caption`, `number`. Create each with `create_text_style`.

- Font: family Inter. Weight to Figma style name: 400 Regular, 500 Medium, 600 Semi Bold, 700 Bold.
  Confirm the names against `get_fonts`.
- Size from the token. Line height in pixels (unit PIXELS). Letter spacing in percent or pixels.
- `number`: same as the token, and set the description to "Use with tabular figures".
- On a re-run, find the style by name and use `update_text_style`. Only send fields that changed.

## Effect styles

Name: `Designmate/shadow-sm`, `Designmate/shadow-md`, `Designmate/shadow-lg`. Each is a list of
drop shadows. Per layer: colour (with alpha), offset x and y, radius, spread.

Figma's radius is not a CSS blur. A CSS box-shadow blur divided by 0.85 gives the Figma radius. Use that
conversion and check it by screenshot.

On a re-run use `update_effect_style`. It replaces the whole list, so send every layer.

## Updating by name

1. Read once with `get_variable_defs` and `get_styles`. Build a map from name to id.
2. For each item in the theme: if the name is in the map, update it (value, scopes, code syntax,
   description). If not, create it.
3. After writing, read back with `get_variable_defs` and compare counts. The collection sizes are:
   Designmate Color has 12 + 11 + 22 = 45 variables, Designmate Size has 11 + 5 = 16.
4. Keep a tally of created, updated and unchanged items for the report. An item whose value and
   code syntax already match is "unchanged". Do not write it.
