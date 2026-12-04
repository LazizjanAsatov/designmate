# Core components

Seventeen Figma components, with these exact names: Button, Input, Select, Checkbox, Badge, Card,
KPI tile, Table header cell, Table body cell, Table row, Tab item, Tabs, Sidebar nav item, Top bar,
Modal, Toast, Empty state. That is 15 variant sets plus 2 single components (Tabs, Top bar). The
data table is three of them (Table header cell, Table body cell, Table row), and the tabs are two
(Tab item, Tabs).

All are built inside the `Components` section of the `Design System` page. Every colour binds to a
`role/...` variable in `Designmate Color`. Every gap, padding and radius binds to a `space/...` or
`radius/...` variable in `Designmate Size`. Every text uses a `Designmate/<type>` text style. Every
shadow uses a `Designmate/shadow-<size>` effect style.

Sizes below are px. Bind a height or width to the space step with the same value: 4 `space/1`,
16 `space/4`, 20 `space/5`, 24 `space/6`, 32 `space/8`, 40 `space/10`, 48 `space/12` and
64 `space/16`. These have no token and stay fixed numbers: 36, 160, 360, 400, 560, 6 and 2. So do
the 1 px strokes.

Each component lists its properties in a table: name, type and default. Table row and Tabs have
none. Use exactly these names, because designmate-screens sets properties by name.

## How to build any component

1. Make the main component with `create_component`, named as in the headings below. Inside a `batch`, create it empty, with a name and size, and build its parts into it: `fromNodeId` is refused in a batch (see [figwright-notes.md](./figwright-notes.md)).
2. Build its parts with auto-layout (`set_auto_layout`). Size with HUG and FILL (`set_layout_props`), not fixed numbers, except where a fixed height or width is given here. Pass `strokesIncludedInLayout: false` on every auto-layout frame that has a stroke: new frames count the stroke in the layout, so it would move the content (note 12 in figwright-notes.md).
3. Bind as you build: `bind_variable_to_paint` for fills and strokes, `bind_variable_to_node` for padding, gap, width, height and corner radius, `apply_style_to_node` for text and shadows.
4. For a component with variants, do these in order:
   1. **Make the members.** Build one component per variant, and name each member `Property=Value` (for example `Variant=Primary, Size=Md, State=Default`). Make them in the order their values are listed below, with the first property changing fastest: for Button, the four Variants at `Size=Sm, State=Default`, then the four at `Size=Md, State=Default`, and so on. A component that lists its members' order (KPI tile) uses that order instead. Figma lists each property's values in the order the members were made. A member may be made by copying a finished one with `clone_node` and changing the copy: the copy lands at the end of its parent, and it loses its property bindings (step 5).
   2. **Combine** them with `combine_as_variants`, only when no set with that name exists yet. The set keeps the members' layer order. Never combine components that are already in a set. To add a variant to an existing set, see "Re-running" in SKILL.md.
   3. **Read the set back** with `get_component_api` to confirm the properties and the order of their values. If the layer order is off, fix it with `reorder_nodes` (note 9 in figwright-notes.md). Reordering layers does not change a value list. If a list is out of order, say so in the report.
   4. **Lay the set out as a grid**, because combined members sit on top of each other: `set_auto_layout` with `layoutMode: "GRID"`, `gridColumnCount` set to the number of values of the first property, `gridAutoTracks: "ROWS"` and `gridItemsPositioning: "ROW_AUTO_FLOW"`. Members fill the cells in layer order, so in a set that has every combination, each row holds one member per value of the first property. Bind the padding and both gaps (`gridRowGap`, `gridColumnGap`) to `space/4`, and size the set HUG. Never set `gridRowCount`: it fails.
   5. **Stop the clipping:** set `clipsContent: false` on the set with `set_layout_props`, so the members' shadows show in full.
5. Editable text and optional parts become component properties: `add_component_property` on the set (or on a single component), then `bind_component_property` on the layer in every member: `characters` for a text, `visible` for a boolean. A property that is declared but not bound does nothing. A text property's default is shared by every variant of the set, so each default below is neutral copy that fits every variant. A member made with `clone_node` loses its bindings: bind each property again on the copy. Then check one copy with `get_design_context`, at its default detail: each bound layer shows `componentPropertyReferences`.
6. Icons are fixed glyphs in this version. Draw each with `create_vector`, and pass `strokes: []` or a stroke bound to a role: a new vector gets a 1 px black stroke. Hide an icon with its boolean when the glyph does not fit.
7. Add a one-line description with `set_component_documentation`.
8. Make the minimum hit area at least 32 high for dense desktop controls, as set below. A close button (Toast, Modal) is a 32 by 32 frame (`space/8`) with radius `radius/md`, and the X centred in `role/text-secondary`.

Colour pairs must keep text contrast of at least 4.5 to 1. Do not use `role/text-tertiary` for text
that carries meaning on its own. Disabled controls are exempt from the 4.5 to 1 rule, so the
contrast checks do not flag them.

## Button

- Anatomy: a horizontal frame, an optional leading icon slot, a label, an optional trailing icon slot.
- Variants: `Variant` = Primary, Secondary, Ghost, Danger. `Size` = Sm, Md. `State` = Default, Disabled. That is 16 members.
- Size Md: height 40, horizontal padding `space/4`, gap `space/2`, text `Designmate/body-strong`.
- Size Sm: height 32, horizontal padding `space/3`, gap `space/1`, text `Designmate/small`.
- Radius: `radius/md`.
- Primary: fill `role/primary`, text `role/on-primary`. Hover colour is `role/primary-hover` (document it, do not add a Hover state).
- Secondary: fill `role/surface`, stroke `role/border-strong` 1, text `role/text`.
- Ghost: no fill, text `role/primary`.
- Danger: fill `role/danger`, text `role/on-primary`.
- `State=Disabled`, for every Variant and Size: fill `role/surface-muted` (Ghost: no fill), no stroke, text and icons `role/text-tertiary`.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Button" |
| `Show leading icon` | boolean | false |
| `Show trailing icon` | boolean | false |

## Input

- Anatomy: a vertical frame with a label, a field, and a helper line. The field is a horizontal frame with a leading slot, the value text, and a trailing slot.
- Variants: `State` = Default, Focus, Error, Disabled.
- Field: height 40, horizontal padding `space/3`, radius `radius/md`, fill `role/surface`, stroke `role/border-strong` 1. The gap between label, field and helper is `space/1`.
- Text: label `Designmate/small`, value `Designmate/body`, helper `Designmate/caption`.
- Value colour `role/text`. Placeholder colour `role/text-tertiary`. Helper colour `role/text-secondary`.
- A placeholder is set as the `Value` text, with the text fill overridden to `role/text-tertiary`. Bind that fill to the variable, never a hex.
- Focus: stroke `role/primary` 2. Error: stroke `role/danger`, helper colour `role/danger`. Disabled: fill `role/surface-muted`, text `role/text-tertiary`.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Label" |
| `Value` | text | "Value" |
| `Helper text` | text | "Helper text" |
| `Show label` | boolean | true |
| `Show helper` | boolean | true |

## Select

- Anatomy: the same as Input, with a chevron icon in the trailing slot. The menu shows only in the `State=Open` member, under the field.
- Variants: `State` = Default, Focus, Error, Disabled, Open.
- The menu: fill `role/surface`, stroke `role/border` 1, radius `radius/md`, shadow `Designmate/shadow-md`, option rows of height 36 with horizontal padding `space/3`, text `Designmate/body`. The selected row has fill `role/primary-soft`.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Label" |
| `Value` | text | "Value" |
| `Helper text` | text | "Helper text" |
| `Show label` | boolean | true |
| `Show helper` | boolean | true |

## Checkbox

- Anatomy: a horizontal frame with a 16 by 16 box and a label. Gap `space/2`.
- Variants: `Checked` = False, True, Mixed. `State` = Default, Disabled.
- Box: radius `radius/sm`, stroke `role/border-strong` 1, fill `role/surface`. Checked and Mixed: fill `role/primary`, stroke `role/primary`, mark `role/on-primary`.
- Label: `Designmate/body`, colour `role/text`. Disabled: colours `role/text-tertiary`.
- The row is at least 32 high, so the hit area is large enough.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Label" |

## Badge

- Anatomy: a status pill. A horizontal frame with an optional 6 by 6 dot and a label.
- Variants: `Status` = Success, Warning, Danger, Info, Idle.
- Height 24, horizontal padding `space/2`, gap `space/1`, radius `radius/full`, text `Designmate/caption`.
- Fill is the `-soft` role, text and dot are the strong role: Success uses `role/success-soft` and `role/success`, and the same pattern for Warning, Danger, Info and Idle.
- Check contrast of each pair in the theme. If a pair is under 4.5 to 1, use `role/text` for the label and keep the dot strong.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Status" |
| `Show dot` | boolean | true |

## Card

- Anatomy: a vertical frame. Optional header (title and action slot), a body slot, an optional footer.
- Variants: `Elevation` = Flat, Raised.
- Fill `role/surface`, stroke `role/border` 1, radius `radius/lg`, padding `space/5`, gap `space/4`.
- Raised adds `Designmate/shadow-sm`. Flat has no shadow.
- Title `Designmate/h3`, colour `role/text`.

| Property | Type | Default |
| --- | --- | --- |
| `Title` | text | "Title" |
| `Show header` | boolean | true |
| `Show footer` | boolean | false |

## KPI tile

- Anatomy: a Card-style frame with a label, a figure, and an optional delta line (an arrow, the delta text, and a note).
- Variants: `Trend` = Up, Down, Flat, None sets the arrow. None has no arrow. `Tone` = Good, Bad, Neutral sets the colour of the arrow and the delta text: Good is `role/success`, Bad is `role/danger`, Neutral is `role/text-secondary`.
- Eight members, made in this order: `Trend=Up, Tone=Good`, `Trend=Up, Tone=Bad`, `Trend=Up, Tone=Neutral`, `Trend=Down, Tone=Good`, `Trend=Down, Tone=Bad`, `Trend=Down, Tone=Neutral`, `Trend=Flat, Tone=Neutral`, `Trend=None, Tone=Neutral`. Up or Down with Neutral is a real change that is neither good nor bad. Flat is no change.
- The set's description says which combinations exist: "Trend sets the arrow, Tone its colour. Up and Down come with Good, Bad or Neutral. Flat and None are Neutral only."
- Lay the set out with 3 columns, so the rows are Up (Good, Bad, Neutral), Down (Good, Bad, Neutral), then Flat and None. For this set, that replaces the first-property rule of step 4.
- Frame: fill `role/surface`, stroke `role/border` 1, radius `radius/lg`, padding `space/5`, gap `space/2`.
- Label `Designmate/small`, colour `role/text-secondary`. Figure `Designmate/kpi`, colour `role/text`, for every KPI figure: counts, rates and amounts. If the theme has no `kpi`, the figure uses `Designmate/h1`. Delta line `Designmate/caption`. The note is `role/text-secondary` in every member.
- The figure is left aligned. `Show delta` shows or hides the whole delta line.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Label" |
| `Value` | text | "Value" |
| `Delta text` | text | "Change" |
| `Note` | text | "vs last period" |
| `Show delta` | boolean | true |

## Table header cell

- Height 40, horizontal padding `space/3`, fill `role/surface-muted`, bottom stroke `role/border` 1, text `Designmate/small` in `role/text-secondary`.
- Variants: `Align` = Left, Right (Right is for amount columns), `Sort` = None, Asc, Desc.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Column" |

## Table body cell

- Height 48, width 160, horizontal padding `space/3`, bottom stroke `role/border` 1, text `Designmate/body` in `role/text`. On a screen, the cell is FILL in its row, so the row sets its width.
- The value text fills the cell and truncates, in every member: `set_layout_props` with `layoutSizingHorizontal: "FILL"` on the text, then `set_text_properties` with `textTruncation: "ENDING"` and `maxLines: 1`.
- Variants: `Type` = Text, Amount. Amount is right aligned (`textAlignHorizontal: "RIGHT"` on the text) and uses `Designmate/number`. A negative amount can use `role/danger`.

| Property | Type | Default |
| --- | --- | --- |
| `Value` | text | "Value" |

## Table row

- A horizontal frame that holds cells, fill `role/surface`. Variants: `State` = Default, Hover, Selected. Hover fill `role/surface-muted`. Selected fill `role/primary-soft`.
- Cells fill the row's width equally (FILL). The table itself is made in screens from a header row and body rows. On a screen, a body row is an auto-layout frame of cell instances. The Table row component shows the row states.
- Properties: none. Each cell is a Table body cell instance, with its own `Value`.

## Tab item

- Variants: `State` = Default, Active, Disabled.
- Height 40, horizontal padding `space/4`, text `Designmate/body-strong`. Active has text `role/primary` and a 2 px bottom line `role/primary`. Default has text `role/text-secondary`. Disabled has text `role/text-tertiary`.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Tab" |

## Tabs

- A single component: a horizontal frame of Tab item instances over a 1 px line (`role/border`).
- Properties: none. Each tab is a Tab item instance, with its own `Label`.

## Sidebar nav item

- Anatomy: a horizontal frame with a 20 by 20 icon slot and a label.
- Variants: `State` = Default, Hover, Active.
- Height 40, horizontal padding `space/3`, gap `space/3`, radius `radius/md`, text `Designmate/body-strong`.
- Default: text `role/text-secondary`. Hover: fill `role/surface-muted`. Active: fill `role/primary-soft`, text `role/primary`.

| Property | Type | Default |
| --- | --- | --- |
| `Label` | text | "Nav item" |
| `Show icon` | boolean | true |

## Top bar

- Anatomy: a horizontal frame, full width. Left: the title. Middle: a flexible space. Right: an optional search field, an optional actions group and a user chip.
- `Show search` is bound to the search field's visibility, and `Show actions` to the actions group's.
- The actions group holds Secondary Buttons only, never a Primary: build it with one Secondary Md Button that reads "Help" (set the nested Button's `Label` with `set_instance_properties`). Page actions, including the page's one Primary, live in the page header.
- Height 64, horizontal padding `space/10`, the page margin, so the bar's title lines up with the page title. Fill `role/surface`, bottom stroke `role/border` 1.
- Title `Designmate/h2`, colour `role/text`. The title is the product or section name. The page's `h1` sits in the page header, not in the top bar.

| Property | Type | Default |
| --- | --- | --- |
| `Title` | text | "Product" |
| `Show search` | boolean | false |
| `Show actions` | boolean | false |

## Modal

- Anatomy: a vertical frame with a header (title and close button), a body, a footer (actions, right aligned).
- Variants: `Size` = Sm (400 wide), Md (560 wide).
- Fill `role/surface`, radius `radius/xl`, shadow `Designmate/shadow-lg`.
- Modal frame: no padding, gap `space/4` between header, body and footer. Header: padding `space/6` top, left and right. Body: padding `space/6` left and right. Footer: padding `space/6` left, right and bottom, gap `space/3` between the buttons.
- Title `Designmate/h3`, colour `role/text`. Body `Designmate/body`, colour `role/text-secondary`. The close button is the one in step 8.
- The footer holds a Secondary and a Primary Button. Only one Primary.

| Property | Type | Default |
| --- | --- | --- |
| `Title` | text | "Title" |
| `Body` | text | "Body text" |

## Toast

- Anatomy: a horizontal frame with a status icon slot, a title and message, and a close button (step 8).
- Variants: `Status` = Success, Warning, Danger, Info.
- Width 360, padding `space/4`, gap `space/3`, radius `radius/lg`, fill `role/surface`, stroke `role/border` 1, shadow `Designmate/shadow-md`. A 4 px left bar uses the strong status role.
- Title `Designmate/body-strong`, message `Designmate/small` in `role/text-secondary`.

| Property | Type | Default |
| --- | --- | --- |
| `Title` | text | "Title" |
| `Message` | text | "One short line about what happened." |

## Empty state

- Anatomy: a centred vertical frame with an icon area (48 by 48), a title, a short message, and an optional action Button.
- No fill: it sits on the page or in a Card. Width 400, fixed.
- Variants: `Kind` = Empty, Error, NoResults.
- Gap `space/3`, padding `space/10`. Title `Designmate/h3`, message `Designmate/body` in `role/text-secondary`. Error uses `role/danger` for the icon.
- All three kinds share the title and message defaults, so the defaults are neutral copy.
- A state's action is a Secondary Button when the page already shows a Primary. Use a Primary only when the state fills the whole page. Build every kind with a Secondary, the usual case. The Error kind's action reads "Try again", and the NoResults kind's reads "Clear filters".

| Property | Type | Default |
| --- | --- | --- |
| `Title` | text | "Title" |
| `Message` | text | "One short line that says what happened and what to do next." |
| `Show action` | boolean | true |

The action's label is the nested Button's `Label`: set it with `set_instance_properties` on the
nested Button instance.

## Order of building

Badge, Button, Checkbox, Input, Select, Tab item, Tabs, Sidebar nav item, Card, KPI tile, Table
header cell, Table body cell, Table row, Top bar, Modal, Toast, Empty state. Parts first, then what
contains them. Use real instances of Button inside Top bar, Modal and Empty state.

In the `Components` section, stack the components in this order: left aligned, 64 apart
(`space/16`), and 64 in from the section's edges. Place them with `set_position`. Then resize the
section to fit, with `resize_nodes`.

## Specimen

Section `Specimen`. It shows the tokens only: colour, type, shadows, spacing and radius. It does not
repeat the components. Every variant shows in its set in the `Components` section.

The bands sit in one vertical auto-layout frame named `Bands`, 64 in from the section's edges, with
`space/10` between bands. Each band is its own frame, with a fixed name, so a re-run finds it, and
it can be redrawn and checked on its own:

1. `Band / Colour`: each scale as a row of swatches with its step number, then each role as a swatch with its name.
2. `Band / Type`: each style gets one sample line whose text is the style's name and size, for example "h2 · 20/28 Semi Bold".
3. `Band / Shadow, spacing and radius`: one band with three groups inside: one square per shadow, one bar per space token, one box per radius.

Create every frame in the Specimen with `clipsContent: false`, so the shadows show in full. Then
resize the section to fit `Bands`.

Label text in the Specimen uses the same text styles and colours as everything else. Bind the
Specimen's gaps and padding to tokens. Swatch and bar sizes may be fixed numbers.
