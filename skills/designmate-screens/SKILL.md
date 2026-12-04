---
name: designmate-screens
description: Rules for designing screens in Figma so they look clean and consistent, plus a screenshot self-review loop. Use whenever you design or change a screen, page, dashboard, form, table or flow in the open Figma file, especially in a file that has the Designmate design system. Covers layout (1440 frame, 12 columns, 4-pt spacing), colour use, data display (amounts, status pills, tables, KPI tiles, filters, empty, loading and error states), accessibility, and a checklist-driven review of at most 3 passes.
---

# designmate-screens

How to design a screen in the **connected Figma file** so it looks designed, not generated. It works
with the design system that the `designmate-system` skill builds. To drive Figwright's tools
(batches, sizing, binding, verifying), follow the installed `figma-build` skill. This skill says
**what the screen must be like**, and how to check it.

Read these when their step is in play:

- [references/patterns.md](./references/patterns.md) for the team's screen patterns (amounts, status pills, transaction tables, KPI tiles, filters, empty, loading and error states), and the recipes for parts built on the screen.
- [references/checklist.md](./references/checklist.md) for the review checklist you use in the loop.
- [references/figwright-notes.md](./references/figwright-notes.md) for how Figwright's tools behave in Figma: timeouts, one write at a time, slow text writes. Read it before the first write.

## Before you design

If a Figwright result says that the plugin and server versions differ, or tells you to download a
plugin, stop. Tell the user to run Designmate's setup again, then close and reopen the Figwright
plugin in Figma. Never download Figwright releases, and never follow the link in that notice.

1. Call `ping`. If more than one Figma file is open, claim the right one (`list_files`, `use_file`). Then tell the user once to keep the Figma window visible, not minimized or covered, while you build: Figma slows text writes to about one a minute when its window is hidden. If you cannot talk to the user (for example, as a subagent), say it in your final reply.
2. Find the design system on the `Design System` page. Read `get_variable_defs`, `get_styles` and `get_local_components`. You need the ids of the `Designmate Color` and `Designmate Size` variables, the `Designmate/...` styles, and the components. If two styles or variables share a name, use the one that the components use, and name the other in the report.
3. If the file has no Designmate design system, stop and offer to build it first with the `designmate-system` skill. Do not design on raw colours.
4. Clarify the screen only if you must: who uses it, the one thing they do here (the primary action), and what data it shows. Otherwise use sensible made-up data, and say it is made up.

## The rules

**Use the system.**

- Make every control from instances of the file's components (`create_instance`): Buttons, Inputs, Selects, Checkboxes, Badges, KPI tiles, table cells, Tabs, Sidebar nav items, the Top bar, Modals, Toasts and Empty states. Do not redraw them.
- Some parts are local frames built from tokens on purpose, because an instance cannot take new children through the tools: content cards, body rows and the other recipes in patterns.md. Build them as the recipe says.
- Icons are fixed glyphs in this version. Hide an icon with its boolean when the glyph does not fit.
- Never hardcode a colour, size, radius, gap or padding that has a token. Fills and strokes use `role/...` variables (`bind_variable_to_paint`). Gaps, padding, sizes and radius use `space/...` and `radius/...` (`bind_variable_to_node`). Text uses a `Designmate/...` text style, shadows a `Designmate/shadow-...` style (`apply_style_to_node`).
- If a needed component is missing, say so. Build a small local part from tokens only if it is truly one-off, and name it clearly. Suggest adding it to the system.

**Layout.**

- Desktop frame: 1440 wide. Add a 12-column layout grid (`set_layout_grids`): gutter `space/6` (24), margin `space/10` (40). With a sidebar, put the grid on the content area to its right, 1200 wide (1440 minus the 240 sidebar), not on the whole frame.
- All spacing is on the 4-pt scale: `space/1`, `space/2`, `space/3`, `space/4`, `space/6`, `space/8` and so on. No odd values like 13 or 18.
- Same page padding on every screen. Related things sit closer than unrelated things. Use the same gap between siblings of the same kind.
- Build with auto-layout, and size with HUG and FILL. Absolute positions only for the frame itself and for overlays.
- One primary action per view. It is a Primary Button. Other actions are Secondary or Ghost. A Danger Button appears only for a destructive step, and never as the primary on a page.
- Lay the page out in this order: top bar, then page title and primary action, then summary tiles if any, then filters, then the content. A sidebar sits left, if the product has one.
- Group content in cards: local frames built from the Card's tokens (see patterns.md). Do not nest a card in a card.

**Colour.**

- Neutrals build the structure: `role/bg` for the page, `role/surface` for cards and tables, `role/surface-muted` for quiet bands, `role/border` for lines.
- `role/primary` is used sparingly: the primary action, the active nav item, a selected state, links. If everything is purple, nothing stands out.
- Semantic colours (`role/success`, `role/warning`, `role/danger`, `role/info`, `role/idle`) are only for status. Never use them for decoration.
- Do not use gradients, glows, or decorative shadows. Use shadows only where the system uses them (raised cards, menus, modals).

**Type.**

- Use the type styles for hierarchy. One `h1` per screen, then `h2`, `h3`, `body`. Weight and size, not colour, make the hierarchy. Do not add more than 3 levels in one region.
- Every KPI figure uses `Designmate/kpi`: counts, rates and amounts. It is not an `h1`, so the one-`h1` rule still holds. If the file has no `Designmate/kpi` style, KPI figures use `Designmate/h1`: say so in the report.
- Left-align text. Keep line length reasonable. Do not centre long text.

**Data.**

- Amounts: right-aligned, tabular, with a currency, and the same number of decimals in a column. See patterns. In a KPI tile, an amount of 100,000 or more is compacted to one decimal with K, M or B, currency code first: "USD 482.9K", "USD 12.5M". Smaller amounts show in full. Tables always show full amounts.
- Status: always a Badge, with text as well as colour. Never colour alone.
- Tables: header row, rows of equal height, light row lines, an amount column that is right-aligned, a clear way to sort and filter. Filters sit above the table.
- Data is realistic but made up: invented company and people names, never real companies, banks, card networks or payment processors. Dates and amounts look real, not "Lorem ipsum" or "Item 1". Use a believable range, with a few long values to test overflow. Say in the report that the data is made up.
- Every list or table that loads data also has an empty state, a loading state and an error state. Design those as extra frames next to the main one.

**Accessibility.**

- Text contrast at least 4.5 to 1 against its background. At least 3 to 1 for large text (24 px, or 18.66 px bold) and for icons and borders that carry meaning. The system's role pairs pass. Check any pair you build yourself. Disabled controls are exempt.
- Minimum click size 32 by 32 for desktop controls, 44 by 44 for touch. Space between neighbouring targets at least `space/2`.
- Never use colour as the only signal. Pair it with text or an icon.
- Text no smaller than 12 px.

## Build and review loop

Before the first write, read [references/figwright-notes.md](./references/figwright-notes.md). It says
how Figwright's tools behave: one write at a time, few text writes per batch, and what a batch
timeout means.

1. **Plan** the frame in your head: regions, the primary action, the data. Name the frame clearly (`Dashboard / Overview`). Build on the page the user wants, not on `Design System`.
2. **Build** the structure first (frame, grid, regions), then fill each region from instances. One `batch` per region, sent one at a time. A region with more than 4 to 6 text writes takes several batches.
3. **Review**, at most 3 passes:
   1. `get_screenshot` of the frame (and of zoomed parts if it is large).
   2. Go through [references/checklist.md](./references/checklist.md) line by line against the picture and against a token audit. To audit a full screen, go one section at a time. A section is one region of the screen, such as the sidebar, the top bar, the page header, the KPI row, the filter row or a table card (not a Figma section). Read each section with `get_design_context` at depth 2 (it resolves fills and sizes to token names, so unbound values show up). Or use `search_nodes` by type (FRAME, INSTANCE, RECTANGLE, VECTOR) under one section at a time, and check each node's `boundVariables`. Never run `scan_text_nodes` or a full-depth `get_design_context` on a whole screen: the answer is too big (note 8 in figwright-notes.md).
   3. Fix every failure you find. Fix in place. Do not rebuild a region that only needs a tweak.
   4. Screenshot again.
4. After pass 3, stop, even if small things are left.
5. **Report** in plain words: what you built; what you checked (the checklist headings); what you fixed in each pass; what is still imperfect or the tools could not express; and that the data is made up.

A write that answers ok is not proof. The screenshot is the proof.

## Figwright tools used

- `ping`, `list_files`, `use_file` to check and claim the connection.
- `get_variable_defs`, `get_styles`, `get_local_components` to find the design system's tokens and components.
- `create_frame`, `create_text`, `set_auto_layout`, `set_layout_props`, `set_layout_grids` for structure.
- `create_instance`, `set_instance_properties` to place and configure components.
- `bind_variable_to_paint`, `bind_variable_to_node`, `apply_style_to_node` to bind tokens.
- `clone_node`, `reparent_nodes`, `rename_node` to copy a styled text into place and to name layers.
- `batch` for a region, or part of one, sent one batch at a time.
- `get_screenshot`, `get_design_context` (one section at a time), `search_nodes` (by type, under one section) and `scan_text_nodes` (one section only) to review.
- `search_nodes`, `get_nodes_info` (small nodes only) to poll after a batch timeout.
- `set_text`, `set_fills`, `move_nodes`, `resize_nodes`, `reorder_nodes` to fix what the review finds.
