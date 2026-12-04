# Screen patterns

The team's patterns. Use the components from the file's Design System page. Tokens are named
`role/...`, `space/...`, `radius/...` and `Designmate/...`.

## Amount columns

- Right-aligned, in a Table body cell with `Type` = Amount (text style `Designmate/number`).
- One currency per column. Put the currency code in the column header (`Amount (USD)`), or show the symbol on every value. Do both only if currencies are mixed.
- Same number of decimals in the whole column. Thousands separators. A minus sign for negatives, not brackets, unless the team asks.
- Negative amounts may use `role/danger`. Never rely on colour alone: the minus sign stays.
- Totals sit in a footer row with `Designmate/body-strong`, on `role/surface-muted`.
- The Table header cell above an amount column is right-aligned too (`Align` = Right).

## Status pills

- Always a Badge: text plus colour. Map meaning to the five statuses: success (done, paid, matched), warning (needs attention, pending review), danger (failed, rejected, overdue), info (in progress, busy), idle (inactive, draft, unknown).
- A pending item that waits on someone else is info. One that waits on the user's review is warning.
- One word or two. Same wording for the same state on every screen.
- Place the pill in its own column (see Recipes), left-aligned, or next to the item title in a detail view.

## Transaction tables

- Columns, left to right: date, reference or description, party, status, amount last. Identifier columns are text, amount is right-aligned.
- The table sits in a table card (see Recipes): a row of Table header cells first, then body rows of height 48.
- Row lines `role/border`. A hover row uses `role/surface-muted`. A selected row uses `role/primary-soft`.
- Show 8 to 12 rows of realistic data. Include one long description to prove it truncates with an ellipsis and does not push other columns.
- Below the table: a pagination line (see Recipes), with the range and total on the left and the page controls on the right.
- Row actions: one Ghost Button or an overflow menu at the end. Not one button per action on every row.

## KPI tiles

- A row of 3 or 4 KPI tiles at the top of a dashboard, each spanning equal columns (3 columns each of 12, or 4 each for three tiles).
- Each tile: a short label, one figure, one delta line. Do not add charts inside a tile in v1.
- The figure uses `Designmate/kpi`, for counts, rates and amounts alike. An amount of 100,000 or more is compacted to one decimal with K, M or B, currency code first: "USD 482.9K", "USD 12.5M". Smaller amounts show in full. Tables always show full amounts.
- Order by importance, left to right. The most important number is first.
- Do not colour the tile. Only the delta line carries a status colour.
- Choose `Trend` by the direction of the change and `Tone` by its meaning. Fewer unmatched items is good: `Trend=Down, Tone=Good`.

## Filters above tables

- A single row directly above the table: a search Input on the left, then Select filters, then a date range (see Recipes), then a Ghost Button "Clear filters" on the right.
- The search Input's placeholder is its value text, with the text fill overridden to `role/text-tertiary`: bound to the variable, never a hex.
- Gap between controls `space/3`. Heights equal (40). The row aligns to the same left edge as the table.
- Applied filters show as removable chips under the row only if there are more than 3.
- The primary action of the page is not in the filter row. It lives in the page header, on the right.

## Empty, loading and error states

Design each as its own frame next to the main screen. Name them `... / Empty`, `... / Loading`, `... / Error`.

A state's action is a Secondary Button when the page already shows a Primary. Use a Primary only when the state fills the whole page.

- **Empty**: the Empty state component, in the space where the content would be. A title that says what is missing, one sentence on what to do, and one action Button when the user can fix it. When a filter caused it, use the NoResults kind and a "Clear filters" action.
- **Loading**: keep the real layout. Show skeleton rows: rectangles in `role/surface-muted`, same heights as real rows, with `radius/sm`. KPI tiles show a skeleton bar where the figure goes (see Recipes). No spinners over whole pages. Keep headers and filters visible.
- **Error**: the Empty state component with `Kind` = Error. Say what happened in plain words, and give a "Try again" Button. A small inline error (a failed row, a failed save) uses a Toast with `Status` = Danger, not a full page.

## Modals and overlays

- Show a modal on a scrim: a rectangle in `role/text` with node opacity 0.4, at 0, 0, the size of the frame it covers. If that frame has auto-layout, see note 15 in [figwright-notes.md](./figwright-notes.md).

## Recipes

These parts are local auto-layout frames built from tokens, not instances, because an instance cannot take new children through the tools. Name each one clearly.

- **Content cards.** On a screen, a card that holds content is a local auto-layout frame built from the Card's tokens, named "<what> card": fill `role/surface`, stroke `role/border` 1, radius `radius/lg`, gap `space/4`. Its padding is `space/5`, or none for a table card. A table card clips its content, so its rows keep the rounded corners. The Card component shows the look.
- **Body rows.** A body row is an auto-layout frame of cell instances. The Table row component shows the row states.
- **Status column.** A local cell frame with the Table body cell's height, padding and bottom stroke tokens (48 high, horizontal padding `space/3`, bottom stroke `role/border` 1), holding a Badge instance.
- **Pagination.** A `Designmate/small` text such as "1–10 of 248", then Secondary Sm "Previous" and "Next" Buttons. Previous uses `State=Disabled` on the first page.
- **Date range.** A Select whose value reads the range, such as "24–30 Nov 2026".
- **Loading KPI tiles.** A skeleton bar in `role/surface-muted` where the figure goes: 32 high, the figure's line height, with `radius/sm`. An instance cannot take the bar, so a loading tile is a local frame with a content card's tokens and gap `space/2`, holding the label and the bar.

A Status cell type, a Pagination component, a Date range field and swappable icons are planned for a later version.

## Page skeletons

- **Dashboard**: top bar, page title and primary action, KPI tiles, filters, a table card.
- **List page**: top bar, title and primary action, filters, table card, pagination.
- **Detail page**: top bar, breadcrumb or back link, title with status Badge, Tabs, then two columns: main content (8 of 12) and a side card (4 of 12).
- **Form page**: title, one column of at most 560 wide, labelled Inputs, then actions at the bottom, Secondary on the left of the Primary. Group long forms in cards with an h3 heading.
- **Settings**: a settings menu, a list of Sidebar nav item instances, inside the content area. It takes 3 of the content area's 12 columns and sits to the right of the 240-wide app sidebar. The settings fill the other 9 columns.

## App shell

- A left sidebar of Sidebar nav items, 240 wide, with the active item in `role/primary-soft`.
- With a sidebar, the 12-column grid goes on the content area to its right, 1200 wide, not on the whole frame.
- The top bar's title is the product or section name (`Designmate/h2`), with global actions on the right. The page's `h1` sits in the page header, not in the top bar.
- The Top bar's `Show search` is off by default. Turn it on only for a global search, when the page has no search of its own.
- Do not put more than 7 items in a nav group.
