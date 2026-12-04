# Review checklist

Use this in each pass of the review loop (at most 3). Look at the screenshot first, then confirm
with `get_design_context`, one section at a time. Mark each line pass or fail. Fix every fail, then
screenshot again.

## 1. Alignment

- [ ] Left edges line up: titles, filters, table and cards share the same left edge.
- [ ] Items in a row share a baseline or a centre line. Buttons and inputs in a row have the same height.
- [ ] Content sits on the 12-column grid, which is on the content area when there is a sidebar. Tiles and cards span whole columns.
- [ ] Amount columns and their headers are right-aligned. Text columns are left-aligned.

## 2. Spacing rhythm

- [ ] Every gap and padding is a `space/...` token on the 4-pt scale. No 13, 18 or 22.
- [ ] The same kind of thing has the same gap everywhere (card to card, row to row).
- [ ] Related things are closer than unrelated things. Sections are separated by a bigger gap than items.
- [ ] Page padding matches the other screens. Nothing touches the frame edge.

## 3. Hierarchy

- [ ] There is one clear primary action, and it is a Primary Button. One Primary per view, states included: an Empty or Error state's action is a Secondary when the page shows a Primary.
- [ ] One `h1`, the page title. KPI figures use `Designmate/kpi`, not `h1` (or `h1` when the file has no `Designmate/kpi`; say so in the report). The first thing the eye lands on is the most important thing.
- [ ] Hierarchy comes from the type styles and from weight, not from many colours.
- [ ] Secondary text uses `role/text-secondary`. Nothing important uses `role/text-tertiary`.
- [ ] Primary colour appears only on the primary action, the active nav item, selection and links.

## 4. Contrast and access

- [ ] Text is at least 4.5 to 1 against its background (3 to 1 for large text and meaningful icons and borders). Disabled controls are exempt.
- [ ] No text under 12 px.
- [ ] Controls are at least 32 by 32 (44 by 44 for touch), and neighbours have a gap.
- [ ] Status is shown with text or an icon as well as colour.
- [ ] Semantic colours are used for status only.

## 5. Overflow and content

- [ ] Nothing is clipped, cut off, or overlapping. Long names and long numbers still fit or truncate with an ellipsis.
- [ ] Text does not wrap in a place where it breaks the layout (buttons, badges, table cells).
- [ ] The frame has no unexplained empty areas or stray layers off the frame.
- [ ] The data is realistic but made up: invented company and people names, and no real companies, banks, card networks or payment processors. No placeholder text. Dates and amounts are plausible.
- [ ] Empty, loading and error states exist for every table or list.

## 6. Token use

- [ ] Fills and strokes resolve to `role/...` variables. No raw hex on any node.
- [ ] Gaps, padding, sizes and radius resolve to `space/...` and `radius/...` variables where a token exists.
- [ ] Every text node has a `Designmate/...` text style. Shadows use `Designmate/shadow-...`.
- [ ] Every control is an instance of a component. There are no loose copies drawn by hand and no detached instances. The recipe frames from patterns.md are local on purpose: content cards, body rows, status cells and loading tiles.
- [ ] Layers have clear names. No `Frame 123` or `Rectangle 4`.

## Report after the loop

Say how many passes you made. For each checklist heading, say pass, fixed, or still open (with the
reason). Name what the tools could not express. Say that the data is made up.
