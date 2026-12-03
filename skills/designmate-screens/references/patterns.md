# Screen patterns

The team's patterns. Use the components from the file's Design System page. Tokens are named
`role/...`, `space/...`, `radius/...` and `Designmate/...`.

## Amount columns

- Right-aligned, in a Body cell with `Type` = Amount (text style `Designmate/number`).
- One currency per column. Put the currency code in the column header (`Amount (USD)`), or show the symbol on every value. Do both only if currencies are mixed.
- Same number of decimals in the whole column. Thousands separators. A minus sign for negatives, not brackets, unless the team asks.
- Negative amounts may use `role/danger`. Never rely on colour alone: the minus sign stays.
- Totals sit in a footer row with `Designmate/body-strong`, on `role/surface-muted`.
- The header cell above an amount column is right-aligned too (`Align` = Right).

## Status pills

- Always a Badge: text plus colour. Map meaning to the five statuses: success (done, paid, matched), warning (needs attention, pending review), danger (failed, rejected, overdue), info (in progress, busy), idle (inactive, draft, unknown).
- One word or two. Same wording for the same state on every screen.
- Place the pill in its own column, left-aligned, or next to the item title in a detail view.

## Transaction tables

- Columns, left to right: date, reference or description, party, status, amount last. Identifier columns are text, amount is right-aligned.
- Table sits in a Card with no inner padding, header cell row first, then rows of height 48.
- Row lines `role/border`. A hover row uses `role/surface-muted`. A selected row uses `role/primary-soft`.
- Show 8 to 12 rows of realistic data. Include one long description to prove it truncates with an ellipsis and does not push other columns.
- Below the table: a pagination line with the range and total (`1 to 25 of 1,284`) on the left, page controls on the right.
- Row actions: one Ghost Button or an overflow menu at the end. Not one button per action on every row.

## KPI tiles

- A row of 3 or 4 KPI tiles at the top of a dashboard, each spanning equal columns (3 columns each of 12, or 4 each for three tiles).
- Each tile: a short label, one number, one delta line. Do not add charts inside a tile in v1.
- Order by importance, left to right. The most important number is first.
- Do not colour the tile. Only the delta line carries a status colour.

## Filters above tables

- A single row directly above the table: a search Input on the left, then Select filters, then a date range, then a Ghost Button "Clear filters" on the right.
- Gap between controls `space/3`. Heights equal (40). The row aligns to the same left edge as the table.
- Applied filters show as removable chips under the row only if there are more than 3.
- The primary action of the page is not in the filter row. It lives in the page header, on the right.

## Empty, loading and error states

Design each as its own frame next to the main screen. Name them `... / Empty`, `... / Loading`, `... / Error`.

- **Empty**: the Empty state component, in the space where the content would be. A title that says what is missing, one sentence on what to do, and one Primary Button when the user can fix it. When a filter caused it, use the NoResults kind and a "Clear filters" action.
- **Loading**: keep the real layout. Show skeleton rows: rectangles in `role/surface-muted`, same heights as real rows, with `radius/sm`. No spinners over whole pages. Keep headers and filters visible.
- **Error**: the Empty state component with `Kind` = Error. Say what happened in plain words and give a Retry Button. A small inline error (a failed row, a failed save) uses a Toast with `Status` = Danger, not a full page.

## Page skeletons

- **Dashboard**: top bar, page title and primary action, KPI tiles, filters, a table card.
- **List page**: top bar, title and primary action, filters, table card, pagination.
- **Detail page**: top bar, breadcrumb or back link, title with status Badge, Tabs, then two columns: main content (8 of 12) and a side card (4 of 12).
- **Form page**: title, one column of at most 560 wide, labelled Inputs, then actions at the bottom, Secondary on the left of the Primary. Group long forms in Cards with an h3 heading.
- **Settings**: Sidebar nav item list on the left (3 of 12), content on the right.

## Navigation

- A left sidebar of Sidebar nav items, 240 wide, with the active item in `role/primary-soft`.
- The top bar holds the page title on the left and global actions on the right.
- Do not put more than 7 items in a nav group.
