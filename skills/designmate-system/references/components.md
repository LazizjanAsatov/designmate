# Core components

Seventeen Figma components, with these exact names: Button, Input, Select, Checkbox, Badge, Card,
KPI tile, Table header cell, Table body cell, Table row, Tab item, Tabs, Sidebar nav item, Top bar,
Modal, Toast, Empty state. That is 15 variant sets plus 2 single components (Tabs, Top bar). The
data table is three of them (Table header cell, Table body cell, Table row), and the tabs are two
(Tab item, Tabs).

All are built inside the `Components` section of the `Design System` page. Every colour binds to a
`role/...` variable in `Designmate Color`. Every gap, padding, size and radius binds to a
`space/...` or `radius/...` variable in `Designmate Size`. Every text uses a `Designmate/<type>`
text style. Every shadow uses a `Designmate/shadow-<size>` effect style. Sizes below are px, with the
token in brackets.

## How to build any component

1. Make the main component with `create_component`, named as in the headings below. Inside a `batch`, create it empty, with a name and size, and build its parts into it: `fromNodeId` is refused in a batch (see [figwright-notes.md](./figwright-notes.md)).
2. Build its parts with auto-layout (`set_auto_layout`). Size with HUG and FILL (`set_layout_props`), not fixed numbers, except where a fixed height is given here.
3. Bind as you build: `bind_variable_to_paint` for fills and strokes, `bind_variable_to_node` for padding, gap, width, height and corner radius, `apply_style_to_node` for text and shadows.
4. For a component with variants, build one component per variant, name each member `Property=Value` (for example `Variant=Primary, Size=Md, State=Default`), then `combine_as_variants`, only when no set with that name exists yet. Read the set back to confirm the properties were derived. Then lay the set out as a grid, because combined members sit on top of each other: `set_auto_layout` with `layoutMode: "GRID"`, `gridColumnCount` set to the number of values of the first property, `gridAutoTracks: "ROWS"` and `gridItemsPositioning: "ROW_AUTO_FLOW"`. Bind the padding and both gaps (`gridRowGap`, `gridColumnGap`) to `space/4`, and size the set HUG. Never set `gridRowCount`: it fails. To add a variant to an existing set, see "Re-running" in SKILL.md. Never combine components that are already in a set.
5. Editable text and optional parts become component properties: `add_component_property`, then `bind_component_property`. A property that is declared but not bound does nothing. A text property's default is shared by every variant of the set. Choose default copy that fits all variants.
6. Icons are fixed glyphs in this version. Draw each with `create_vector`, and pass `strokes: []` or a stroke bound to a role: a new vector gets a 1 px black stroke. Hide an icon with its boolean when the glyph does not fit.
7. Add a one-line description with `set_component_documentation`.
8. Make the minimum hit area at least 32 high for dense desktop controls, as set below.

Colour pairs must keep text contrast of at least 4.5 to 1. Do not use `role/text-tertiary` for text
that carries meaning on its own. Disabled controls are exempt from the 4.5 to 1 rule, so the
contrast checks do not flag them.

## Button

- Anatomy: a horizontal frame, an optional leading icon slot, a label, an optional trailing icon slot.
- Variants: `Variant` = Primary, Secondary, Ghost, Danger. `Size` = Sm, Md. `State` = Default, Disabled. That is 16 members.
- Properties: label (text), show leading icon, show trailing icon (booleans).
- Size Md: height 40, horizontal padding `space/4`, gap `space/2`, text `Designmate/body-strong`.
- Size Sm: height 32, horizontal padding `space/3`, gap `space/1`, text `Designmate/small`.
- Radius: `radius/md`.
- Primary: fill `role/primary`, text `role/on-primary`. Hover colour is `role/primary-hover` (document it, do not add a Hover state).
- Secondary: fill `role/surface`, stroke `role/border-strong` 1, text `role/text`.
- Ghost: no fill, text `role/primary`.
- Danger: fill `role/danger`, text `role/on-primary`.
- `State=Disabled`, for every Variant and Size: fill `role/surface-muted` (Ghost: no fill), no stroke, text and icons `role/text-tertiary`.

## Input

- Anatomy: a vertical frame with a label, a field, and a helper line. The field is a horizontal frame with a leading slot, the value text, and a trailing slot.
- Variants: `State` = Default, Focus, Error, Disabled.
- Properties: label, value or placeholder, helper text (text); show label, show helper (booleans).
- Field: height 40, horizontal padding `space/3`, radius `radius/md`, fill `role/surface`, stroke `role/border-strong` 1. The gap between label, field and helper is `space/1`.
- Text: label `Designmate/small`, value `Designmate/body`, helper `Designmate/caption`.
- Value colour `role/text`. Placeholder colour `role/text-tertiary`. Helper colour `role/text-secondary`.
- A placeholder is set as the value text, with the text fill overridden to `role/text-tertiary`. Bind that fill to the variable, never a hex.
- Focus: stroke `role/primary` 2. Error: stroke `role/danger`, helper colour `role/danger`. Disabled: fill `role/surface-muted`, text `role/text-tertiary`.

## Select

- Anatomy: the same as Input, with a chevron icon in the trailing slot. A closed field only. The open menu is a separate part, shown as a second variant.
- Variants: `State` = Default, Focus, Error, Disabled, Open.
- Open shows a menu under the field: fill `role/surface`, stroke `role/border` 1, radius `radius/md`, shadow `Designmate/shadow-md`, option rows of height 36 with horizontal padding `space/3`, text `Designmate/body`. The selected row has fill `role/primary-soft`.

## Checkbox

- Anatomy: a horizontal frame with a 16 by 16 box and a label. Gap `space/2`.
- Variants: `Checked` = False, True, Mixed. `State` = Default, Disabled.
- Box: radius `radius/sm`, stroke `role/border-strong` 1, fill `role/surface`. Checked and Mixed: fill `role/primary`, stroke `role/primary`, mark `role/on-primary`.
- Label: `Designmate/body`, colour `role/text`. Disabled: colours `role/text-tertiary`.
- The row is at least 32 high, so the hit area is large enough.

## Badge

- Anatomy: a status pill. A horizontal frame with an optional 6 by 6 dot and a label.
- Variants: `Status` = Success, Warning, Danger, Info, Idle.
- Height 24, horizontal padding `space/2`, gap `space/1`, radius `radius/full`, text `Designmate/caption`.
- Fill is the `-soft` role, text and dot are the strong role: Success uses `role/success-soft` and `role/success`, and the same pattern for Warning, Danger, Info and Idle.
- Check contrast of each pair in the theme. If a pair is under 4.5 to 1, use `role/text` for the label and keep the dot strong.

## Card

- Anatomy: a vertical frame. Optional header (title and action slot), a body slot, an optional footer.
- Variants: `Elevation` = Flat, Raised.
- Fill `role/surface`, stroke `role/border` 1, radius `radius/lg`, padding `space/5`, gap `space/4`.
- Raised adds `Designmate/shadow-sm`. Flat has no shadow.
- Title `Designmate/h3`, colour `role/text`.

## KPI tile

- Anatomy: a Card-style frame with a label, a figure, and an optional delta line (an arrow, the delta text, and a note).
- Variants: `Trend` = Up, Down, Flat, None sets the arrow. None has no arrow. `Tone` = Good, Bad, Neutral sets the colour of the arrow and the delta text: Good is `role/success`, Bad is `role/danger`, Neutral is `role/text-secondary`.
- Six members: `Trend=Up, Tone=Good`, `Trend=Up, Tone=Bad`, `Trend=Down, Tone=Good`, `Trend=Down, Tone=Bad`, `Trend=Flat, Tone=Neutral`, `Trend=None, Tone=Neutral`. The set's description says which combinations exist.
- Frame: fill `role/surface`, stroke `role/border` 1, radius `radius/lg`, padding `space/5`, gap `space/2`.
- Label `Designmate/small`, colour `role/text-secondary`. Figure `Designmate/kpi`, colour `role/text`, for every KPI figure: counts, rates and amounts. If the theme has no `kpi`, the figure uses `Designmate/h1`. Delta line `Designmate/caption`. The note is `role/text-secondary` in every member.
- The figure is left aligned. Properties: label, value, delta text (text), show delta (boolean).

## Table header cell

- Height 40, horizontal padding `space/3`, fill `role/surface-muted`, bottom stroke `role/border` 1, text `Designmate/small` in `role/text-secondary`.
- Variants: `Align` = Left, Right (Right is for amount columns), `Sort` = None, Asc, Desc.

## Table body cell

- Height 48, horizontal padding `space/3`, bottom stroke `role/border` 1, text `Designmate/body` in `role/text`.
- Variants: `Type` = Text, Amount. Amount is right aligned and uses `Designmate/number`. A negative amount can use `role/danger`.

## Table row

- A horizontal frame that holds cells, fill `role/surface`. Variants: `State` = Default, Hover, Selected. Hover fill `role/surface-muted`. Selected fill `role/primary-soft`.
- Cells fill the row's width equally (FILL). The table itself is made in screens from a header row and body rows. On a screen, a body row is an auto-layout frame of cell instances. The Table row component shows the row states.

## Tab item

- Variants: `State` = Default, Active, Disabled.
- Height 40, horizontal padding `space/4`, text `Designmate/body-strong`. Active has text `role/primary` and a 2 px bottom line `role/primary`. Default has text `role/text-secondary`. Disabled has text `role/text-tertiary`.

## Tabs

- A single component: a horizontal frame of Tab item instances over a 1 px line (`role/border`).

## Sidebar nav item

- Anatomy: a horizontal frame with a 20 by 20 icon slot and a label.
- Variants: `State` = Default, Hover, Active. Properties: label (text), show icon (boolean).
- Height 40, horizontal padding `space/3`, gap `space/3`, radius `radius/md`, text `Designmate/body-strong`.
- Default: text `role/text-secondary`. Hover: fill `role/surface-muted`. Active: fill `role/primary-soft`, text `role/primary`.

## Top bar

- Anatomy: a horizontal frame, full width. Left: the title. Middle: a flexible space. Right: an actions slot (a search field, buttons, a user chip).
- Properties: `Show search` (boolean), bound to the search field's visibility. Its default is false.
- Height 64, horizontal padding `space/6`, fill `role/surface`, bottom stroke `role/border` 1.
- Title `Designmate/h2`, colour `role/text`. The title is the product or section name. The page's `h1` sits in the page header, not in the top bar.

## Modal

- Anatomy: a vertical frame with a header (title and close button), a body slot, a footer (actions, right aligned).
- Variants: `Size` = Sm (400 wide), Md (560 wide).
- Fill `role/surface`, radius `radius/xl`, shadow `Designmate/shadow-lg`. Header and footer padding `space/6`, body padding `space/6`, gap `space/4`.
- Title `Designmate/h3`. The footer holds a Secondary and a Primary Button. Only one Primary.

## Toast

- Anatomy: a horizontal frame with a status icon slot, a title and message, and a close button.
- Variants: `Status` = Success, Warning, Danger, Info.
- Width 360, padding `space/4`, gap `space/3`, radius `radius/lg`, fill `role/surface`, stroke `role/border` 1, shadow `Designmate/shadow-md`. A 4 px left bar uses the strong status role.
- Title `Designmate/body-strong`, message `Designmate/small` in `role/text-secondary`.

## Empty state

- Anatomy: a centred vertical frame with an icon area (48 by 48), a title, a short message, and an optional action Button.
- Variants: `Kind` = Empty, Error, NoResults.
- Gap `space/3`, padding `space/10`. Title `Designmate/h3`, message `Designmate/body` in `role/text-secondary`. Error uses `role/danger` for the icon.
- Properties: title, message (text), show action (boolean).
- A state's action is a Secondary Button when the page already shows a Primary. Use a Primary only when the state fills the whole page. Build every kind with a Secondary, the usual case. The Error kind's action reads "Try again", and the NoResults kind's reads "Clear filters".

## Order of building

Badge, Button, Checkbox, Input, Select, Tab item, Tabs, Sidebar nav item, Card, KPI tile, Table
header cell, Table body cell, Table row, Top bar, Modal, Toast, Empty state. Parts first, then what
contains them. Use real instances of Button inside Modal and Empty state.

## Specimen

Section `Specimen`. It shows the tokens only: colour, type, shadows, spacing and radius. It does not
repeat the components. Every variant shows in its set in the `Components` section.

The bands sit in one vertical auto-layout frame named `Bands`, with `space/10` between bands. Each
band is its own frame, with a fixed name, so a re-run finds it, and it can be redrawn and checked
on its own:

1. `Band / Colour`: each scale as a row of swatches with its step number, then each role as a swatch with its name.
2. `Band / Type`: each style gets one sample line whose text is the style's name and size, for example "h2 · 20/28 Semi Bold".
3. `Band / Shadow, spacing and radius`: one band with three groups inside: one square per shadow, one bar per space token, one box per radius.

Create `Bands` and each band with `clipsContent: false`, so the shadows show in full. Then resize
the section to fit `Bands`.

Label text in the Specimen uses the same text styles and colours as everything else. Bind the
Specimen's gaps and padding to tokens. Swatch and bar sizes may be fixed numbers.
