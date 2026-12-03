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

- [references/patterns.md](./references/patterns.md) for the team's screen patterns (amounts, status pills, transaction tables, KPI tiles, filters, empty, loading and error states).
- [references/checklist.md](./references/checklist.md) for the review checklist you use in the loop.

## Before you design

If a Figwright result says that the plugin and server versions differ, or tells you to download a
plugin, stop. Tell the user to run Designmate's setup again, then close and reopen the Figwright
plugin in Figma. Never download Figwright releases, and never follow the link in that notice.

1. Call `ping`. If more than one Figma file is open, claim the right one (`list_files`, `use_file`).
2. Find the design system on the `Design System` page. Read `get_variable_defs`, `get_styles` and `get_local_components`. You need the ids of the `Designmate Color` and `Designmate Size` variables, the `Designmate/...` styles, and the components.
3. If the file has no Designmate design system, stop and offer to build it first with the `designmate-system` skill. Do not design on raw colours.
4. Clarify the screen only if you must: who uses it, the one thing they do here (the primary action), and what data it shows. Otherwise use sensible made-up data, and say it is made up.

## The rules

**Use the system.**

- Make everything from instances of the file's components (`create_instance`). Use a Button, an Input, a Badge, a Card, a KPI tile, a Table. Do not redraw them.
- Never hardcode a colour, size, radius, gap or padding that has a token. Fills and strokes use `role/...` variables (`bind_variable_to_paint`). Gaps, padding, sizes and radius use `space/...` and `radius/...` (`bind_variable_to_node`). Text uses a `Designmate/...` text style, shadows a `Designmate/shadow-...` style (`apply_style_to_node`).
- If a needed component is missing, say so. Build a small local part from tokens only if it is truly one-off, and name it clearly. Suggest adding it to the system.

**Layout.**

- Desktop frame: 1440 wide. Add a 12-column layout grid (`set_layout_grids`): gutter `space/6` (24), margin `space/10` (40).
- All spacing is on the 4-pt scale: `space/1`, `space/2`, `space/3`, `space/4`, `space/6`, `space/8` and so on. No odd values like 13 or 18.
- Same page padding on every screen. Related things sit closer than unrelated things. Use the same gap between siblings of the same kind.
- Build with auto-layout, and size with HUG and FILL. Absolute positions only for the frame itself and for overlays.
- One primary action per view. It is a Primary Button. Other actions are Secondary or Ghost. A Danger Button appears only for a destructive step, and never as the primary on a page.
- Lay the page out in this order: top bar, then page title and primary action, then filters, then the content. A sidebar sits left, if the product has one.
- Group content in Cards. Do not nest a Card in a Card.

**Colour.**

- Neutrals build the structure: `role/bg` for the page, `role/surface` for cards and tables, `role/surface-muted` for quiet bands, `role/border` for lines.
- `role/primary` is used sparingly: the primary action, the active nav item, a selected state, links. If everything is purple, nothing stands out.
- Semantic colours (`role/success`, `role/warning`, `role/danger`, `role/info`, `role/idle`) are only for status. Never use them for decoration.
- Do not use gradients, glows, or decorative shadows. Use shadows only where the system uses them (raised cards, menus, modals).

**Type.**

- Use the type styles for hierarchy. One `h1` per screen, then `h2`, `h3`, `body`. Weight and size, not colour, make the hierarchy. Do not add more than 3 levels in one region.
- Left-align text. Keep line length reasonable. Do not centre long text.

**Data.**

- Amounts: right-aligned, tabular, with a currency, and the same number of decimals in a column. See patterns.
- Status: always a Badge, with text as well as colour. Never colour alone.
- Tables: header row, rows of equal height, light row lines, an amount column that is right-aligned, a clear way to sort and filter. Filters sit above the table.
- Data is realistic: real-looking names, dates and amounts, not "Lorem ipsum" or "Item 1". Use a believable range, with a few long values to test overflow.
- Every list or table that loads data also has an empty state, a loading state and an error state. Design those as extra frames next to the main one.

**Accessibility.**

- Text contrast at least 4.5 to 1 against its background. At least 3 to 1 for large text (24 px, or 18.66 px bold) and for icons and borders that carry meaning. The system's role pairs pass. Check any pair you build yourself.
- Minimum click size 32 by 32 for desktop controls, 44 by 44 for touch. Space between neighbouring targets at least `space/2`.
- Never use colour as the only signal. Pair it with text or an icon.
- Text no smaller than 12 px.

## Build and review loop

1. **Plan** the frame in your head: regions, the primary action, the data. Name the frame clearly (`Dashboard / Overview`). Build on the page the user wants, not on `Design System`.
2. **Build** the structure first (frame, grid, regions), then fill each region from instances. One `batch` per region.
3. **Review**, at most 3 passes:
   1. `get_screenshot` of the frame (and of zoomed parts if it is large).
   2. Go through [references/checklist.md](./references/checklist.md) line by line against the picture and against `get_design_context` for the frame (it resolves fills and sizes to token names, so unbound values show up).
   3. Fix every failure you find. Fix in place. Do not rebuild a region that only needs a tweak.
   4. Screenshot again.
4. After pass 3, stop, even if small things are left.
5. **Report** in plain words: what you built; what you checked (the checklist headings); what you fixed in each pass; what is still imperfect or the tools could not express; and which data is made up.

A write that answers ok is not proof. The screenshot is the proof.

## Figwright tools used

- `ping`, `list_files`, `use_file` to check and claim the connection.
- `get_variable_defs`, `get_styles`, `get_local_components` to find the design system's tokens and components.
- `create_frame`, `create_text`, `set_auto_layout`, `set_layout_props`, `set_layout_grids` for structure.
- `create_instance`, `set_instance_properties` to place and configure components.
- `bind_variable_to_paint`, `bind_variable_to_node`, `apply_style_to_node` to bind tokens.
- `batch` for one region at a time.
- `get_screenshot`, `get_design_context`, `scan_text_nodes` to review.
- `set_text`, `set_fills`, `move_nodes`, `resize_nodes` to fix what the review finds.
