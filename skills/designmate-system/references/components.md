# Core components

Fourteen components. All are built inside the `Components` section of the `Design System` page. Every
colour binds to a `role/...` variable in `Designmate Color`. Every gap, padding, size and radius binds
to a `space/...` or `radius/...` variable in `Designmate Size`. Every text uses a `Designmate/<type>`
text style. Every shadow uses a `Designmate/shadow-<size>` effect style. Sizes below are px, with the
token in brackets.

## How to build any component

1. Make the main component with `create_component`, named as in the headings below.
2. Build its parts with auto-layout (`set_auto_layout`). Size with HUG and FILL (`set_layout_props`), not fixed numbers, except where a fixed height is given here.
3. Bind as you build: `bind_variable_to_paint` for fills and strokes, `bind_variable_to_node` for padding, gap, width, height and corner radius, `apply_style_to_node` for text and shadows.
4. For a component with variants, build one component per variant, name each member `Property=Value` (for example `Variant=Primary, Size=Md`), then `combine_as_variants`, only when no set with that name exists yet. Read the set back to confirm the properties were derived. To add a variant to an existing set, see "Re-running" in SKILL.md. Never combine components that are already in a set.
5. Editable text and optional parts become component properties: `add_component_property`, then `bind_component_property`. A property that is declared but not bound does nothing.
6. Add a one-line description with `set_component_documentation`.
7. Make the minimum hit area at least 32 high for dense desktop controls, as set below.

Colour pairs must keep text contrast of at least 4.5 to 1. Do not use `role/text-tertiary` for text
that carries meaning on its own.

## Button

- Anatomy: a horizontal frame, an optional leading icon slot, a label, an optional trailing icon slot.
- Variants: `Variant` = Primary, Secondary, Ghost, Danger. `Size` = Sm, Md. That is 8 members.
- Properties: label (text), show leading icon, show trailing icon (booleans).
- Size Md: height 40, horizontal padding `space/4`, gap `space/2`, text `Designmate/body-strong`.
- Size Sm: height 32, horizontal padding `space/3`, gap `space/1`, text `Designmate/small`.
- Radius: `radius/md`.
- Primary: fill `role/primary`, text `role/on-primary`. Hover colour is `role/primary-hover` (document it, do not add a state).
- Secondary: fill `role/surface`, stroke `role/border-strong` 1, text `role/text`.
- Ghost: no fill, text `role/primary`.
- Danger: fill `role/danger`, text `role/on-primary`.

## Input

- Anatomy: a vertical frame with a label, a field, and a helper line. The field is a horizontal frame with a leading slot, the value text, and a trailing slot.
- Variants: `State` = Default, Focus, Error, Disabled.
- Properties: label, value or placeholder, helper text (text); show label, show helper (booleans).
- Field: height 40, horizontal padding `space/3`, radius `radius/md`, fill `role/surface`, stroke `role/border-strong` 1. The gap between label, field and helper is `space/1`.
- Text: label `Designmate/small`, value `Designmate/body`, helper `Designmate/caption`.
- Value colour `role/text`. Placeholder colour `role/text-tertiary`. Helper colour `role/text-secondary`.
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

## Badge (status pill)

- Anatomy: a horizontal frame with an optional 6 by 6 dot and a label.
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

- Anatomy: a Card-style frame with a label, a big number, and an optional delta line (an arrow, a percent, and a note).
- Variants: `Trend` = None, Up, Down, Flat. Up is `role/success`, Down is `role/danger`, Flat is `role/text-secondary`. (Down is not always bad. Tell the user to override the colour when it is not.)
- Frame: fill `role/surface`, stroke `role/border` 1, radius `radius/lg`, padding `space/5`, gap `space/2`.
- Label `Designmate/small`, colour `role/text-secondary`. Number `Designmate/number` (or `Designmate/h1` for a count that is not an amount), colour `role/text`. Delta `Designmate/caption`.
- The number is left aligned. Properties: label, value, delta text (text), show delta (boolean).

## Data table

Three parts. Build them as separate components, then assemble the table in screens.

- **Header cell**: height 40, horizontal padding `space/3`, fill `role/surface-muted`, bottom stroke `role/border` 1, text `Designmate/small` in `role/text-secondary`. Variants: `Align` = Left, Right (Right is for amount columns), `Sort` = None, Asc, Desc.
- **Body cell**: height 48, horizontal padding `space/3`, bottom stroke `role/border` 1, text `Designmate/body` in `role/text`. Variants: `Type` = Text, Amount. Amount is right aligned and uses `Designmate/number`. A negative amount can use `role/danger`.
- **Row**: a horizontal frame that holds cells, fill `role/surface`. Variants: `State` = Default, Hover, Selected. Hover fill `role/surface-muted`. Selected fill `role/primary-soft`.
- Cells fill the row's width equally (FILL). The table itself is made in screens from a header row and body rows.

## Tabs

- Anatomy: a horizontal frame of tab items over a 1 px line (`role/border`).
- Tab item variants: `State` = Default, Active, Disabled.
- Item: height 40, horizontal padding `space/4`, text `Designmate/body-strong`. Active has text `role/primary` and a 2 px bottom line `role/primary`. Default has text `role/text-secondary`. Disabled has text `role/text-tertiary`.

## Sidebar nav item

- Anatomy: a horizontal frame with a 20 by 20 icon slot and a label.
- Variants: `State` = Default, Hover, Active. Properties: label (text), show icon (boolean).
- Height 40, horizontal padding `space/3`, gap `space/3`, radius `radius/md`, text `Designmate/body-strong`.
- Default: text `role/text-secondary`. Hover: fill `role/surface-muted`. Active: fill `role/primary-soft`, text `role/primary`.

## Top bar

- Anatomy: a horizontal frame, full width. Left: page title. Middle: a flexible space. Right: an actions slot (search, buttons, a user chip).
- Height 64, horizontal padding `space/6`, fill `role/surface`, bottom stroke `role/border` 1.
- Title `Designmate/h2`, colour `role/text`.

## Modal

- Anatomy: a vertical frame with a header (title and close button), a body slot, a footer (actions, right aligned).
- Variants: `Size` = Sm (400 wide), Md (560 wide).
- Fill `role/surface`, radius `radius/xl`, shadow `Designmate/shadow-lg`. Header and footer padding `space/6`, body padding `space/6`, gap `space/4`.
- Title `Designmate/h3`. The footer holds a Secondary and a Primary Button. Only one Primary.
- Specimen shows the modal on a scrim: a rectangle in `role/text` at 40 percent opacity. Fix the opacity on the node, not in a colour.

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

## Order of building

Badge, Button, Checkbox, Input, Select, Tabs, Sidebar nav item, Card, KPI tile, Data table parts,
Top bar, Modal, Toast, Empty state. Parts first, then what contains them. Use real instances of
Button inside Modal and Empty state.

## Specimen

Section `Specimen`, laid out as vertical bands with `space/10` between bands:

1. Colour: each scale as a row of swatches with its step number, then each role as a swatch with its name.
2. Type: each `Designmate/<type>` style, set in a sample line with its name and size.
3. Shadow, spacing and radius: one square per shadow, one bar per space token, one box per radius.
4. Components: one band per component, showing each variant.

Label text in the Specimen uses the same text styles and colours as everything else.
