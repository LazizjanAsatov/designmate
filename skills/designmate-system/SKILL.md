---
name: designmate-system
description: Build or update a design system inside the open Figma file from a Designmate theme (neutral, violet, or a theme file path). Creates the Designmate Color and Designmate Size variable collections, text styles, shadow styles and the core components (Button, Input, Select, Checkbox, Badge, Card, KPI tile, Table header cell, Table body cell, Table row, Tab item, Tabs, Sidebar nav item, Top bar, Modal, Toast, Empty state) on a page called Design System, plus a Specimen section that shows the tokens. Safe to re-run. Use it when the user asks to set up, rebuild, refresh or restyle the design system in Figma, or before designing screens in a Figma file that has no design system yet.
---

# designmate-system

Build the Designmate design system in the **connected Figma file**, from a theme. Every project file
gets its own copy, because the free Figma plan has no shared libraries. Run it again later and it
updates what exists. It never makes a second copy.

For how to drive Figwright's tools (batches, sizing, binding, verifying), follow the installed
`figma-build` skill. This skill only says **what** to build.

Read these when their step is in play:

- [references/variables.md](./references/variables.md) for the theme-to-Figma mapping, the exact names, value conversion, and the update-by-name steps.
- [references/components.md](./references/components.md) for the anatomy, variants, sizes and tokens of every component.
- [references/figwright-notes.md](./references/figwright-notes.md) for how Figwright's tools behave in Figma: timeouts, one write at a time, slow text writes. Read it before the first write.

## Before you start

If a Figwright result says that the plugin and server versions differ, or tells you to download a
plugin, stop. Tell the user to run Designmate's setup again, then close and reopen the Figwright
plugin in Figma. Never download Figwright releases, and never follow the link in that notice.

1. Call `ping`. If no plugin is connected, stop and tell the user to open the Figwright plugin in the Figma file (the setup output prints the manifest path). If the result says more than one Figma file is open, call `list_files`, ask which one if the user has not said, and claim it with `use_file`. Then tell the user once to keep the Figma window visible, not minimized or covered, while the build runs: Figma slows text writes to about one a minute when its window is hidden. If you cannot talk to the user (for example, as a subagent), say it in your final reply.
2. Choose the theme. The user may say `neutral`, `violet`, or give a path. If they say nothing, ask once, and suggest `neutral` (slate greys with an indigo primary). A theme name means the file `themes/<name>.tokens.json` next to this SKILL.md (setup copies the themes into `~/.claude/skills/designmate-system/themes/`). A path means that file. Read it. If it is missing or invalid, say so plainly and stop.
3. Fonts. `get_fonts` lists only the fonts already used on the current page, so it is empty on a new file. Do not treat an empty list as missing. In the build, create the text styles with Inter, in the styles Regular, Medium, Semi Bold and Bold. If a create fails because a style is not available, say which, and use the nearest one.
4. Read what exists: `get_variable_defs`, `get_styles`, `get_pages`. Plan from this. Count what will be created and what will be updated.

Themes are light only in v1. Each collection has one mode. Do not add modes.

## The build, in order

Do each step in order. Later steps need the ids from earlier ones. Use one atomic `batch` per unit of work (a collection with its variables, one component with its parts). A batch that fails rolls back, but a batch that times out is still running in Figma. So before the first write, read [references/figwright-notes.md](./references/figwright-notes.md). Send one write at a time, and split a unit that has more than 4 to 6 text writes.

1. **Page.** Find the page named `Design System`. If it is missing, `add_page` with that name. Then `navigate_to_page` to it. Never rename or delete the user's other pages.
2. **Variables.** Create or update the two collections `Designmate Color` and `Designmate Size`, and every variable in them, as in references/variables.md. A role is an alias to a scale variable when the theme gives an alias, and holds the hex when the theme gives a hex. Every variable gets its WEB code syntax from `set_variable_code_syntax`.
3. **Text styles.** One style per type token, named `Designmate/<type>`: ten styles (display, h1, h2, h3, body, body-strong, small, caption, number, kpi). A theme made before `type.kpi` existed has no `kpi`: then make the other nine, and KPI figures use `Designmate/h1`. Say so in the report. Each style is a slow text write (note 3 in references/figwright-notes.md), so send them in batches of 4 to 6 styles, one batch at a time, not all ten at once.
4. **Effect styles.** One per shadow, named `Designmate/shadow-sm`, `Designmate/shadow-md`, `Designmate/shadow-lg`.
5. **Components.** Build each component from references/components.md inside a section named `Components` on the Design System page. Bind the section's fill to `role/bg`: a new section comes out dark grey (note 14 in references/figwright-notes.md). Every colour is bound to a role variable, every gap, padding and radius to a size variable, and every height or width that equals a space step too (references/components.md lists them). Every text uses a text style, every shadow an effect style. Nothing is typed in by hand when a token exists. Build small parts first (Button, Badge, Checkbox), then the parts that contain them (Table row, Modal, Toast). Stack them in the section as references/components.md says ("Order of building"), and resize the section to fit.
6. **Specimen.** Build a section named `Specimen` on the same page, and bind its fill to `role/bg` too. It shows the tokens only, in one vertical frame named `Bands` with three bands: `Band / Colour` (the colour scales and roles), `Band / Type` (each text style) and `Band / Shadow, spacing and radius` (the shadows, and the spacing and radius scales). The names are fixed, so a re-run finds the bands. The Specimen does not repeat the components: every variant shows in its set in the `Components` section.
7. **Verify.** Take one `get_screenshot` of each Specimen band, not of the whole Specimen, and one of each component set in the `Components` section, Tabs and Top bar included. Fix what is clipped, misaligned or unbound. Use `get_design_context` at its default detail (not `minimal`) on a few components to confirm that fills, text and sizes resolve to Designmate tokens, and that each layer driven by a property shows `componentPropertyReferences`. Check with `get_local_components` that the `Components` section holds the 17 components named in references/components.md. At most 3 fix passes, then report what is left.
8. **Report.** Tell the user, in plain words:
   - the theme used and the file it came from;
   - counts: created, updated, unchanged, for variables, text styles, effect styles and components;
   - extras and duplicates found by name (see Re-running), with the question whether to delete them;
   - each property renamed and each default changed, by component and property name: instances that still show a default now show the new one, on the user's screens too;
   - frames in the Specimen other than `Bands`, its three bands and their contents, such as component bands from an earlier version, with the question whether to delete them;
   - anything the tools could not express (see Limits);
   - a first screen prompt to try, which uses the `designmate-screens` skill.

## Re-running (idempotent by name)

Match by exact name every time. Never create a second thing with a name that exists. If two items already share a name, use the one that nodes use. List the other as a duplicate in the report, and ask before deleting it.

- **Collections and variables:** found by name. Change a value with `set_variable_value`, a name with `rename_variable`, scopes or description with `update_variable`. Do not delete and recreate, because bindings would be lost. A variable that exists in Figma but not in the theme is left alone and listed in the report as "not in theme".
- **Text and effect styles:** found by name in `get_styles`. Change them with `update_text_style` and `update_effect_style`. Do not create a duplicate and do not delete and recreate (every node using the style would lose it).
- **Components:** found by name with `get_local_components` on the Components section. If the component exists, read it (`get_component_api` gives its properties and their defaults), and bring it up to its definition in references/components.md by editing its parts. Delete nothing:
  - To add a missing variant property, rename each existing member to include the property's first listed value, for example `State=Default`. Then add the missing members.
  - To add a missing member, `clone_node` a member of that set. The copy lands at the end of the set, and it loses its component-property bindings. Rename it with variant syntax such as `Variant=Danger, Size=Sm, State=Default`, and edit it. Then bind each property again on the copy with `bind_component_property` (`characters` for text, `visible` for booleans), and check the copy with `get_design_context` at its default detail: each bound layer shows `componentPropertyReferences`. Or build a new component whose name already uses that variant syntax, move it into the set with `reparent_nodes`, and bind its properties. Then read the set back with `get_local_components` and confirm the property values. Move the new member to its place in the grid with `reorder_nodes`.
  - Add missing component properties and bind them. Where a property's name or default differs from the table in references/components.md, change it with `edit_component_property`.
  - Never delete a variant, property, style or variable that exists. List extras and duplicates in the report, and ask before deleting.
  - Never call `combine_as_variants` on components that are already in a set: it would make a second set. If a component cannot be repaired in place, leave it, say why in the report, and ask the user.
- **Page, sections, Specimen:** found by name. A section whose fill is not bound to `role/bg` gets that binding. The bands are found by their fixed names in the `Bands` frame. If `Bands` is missing, create it 64 in from the section's edges, below any older frames. Draw a band that is missing. Put a redrawn band back in its place with `reorder_nodes`. Redraw a band only when an item it shows was created, renamed or removed: a colour variable for `Band / Colour`, a text style for `Band / Type`, an effect style or a size variable for `Band / Shadow, spacing and radius`. Also redraw `Band / Type` when a text style's values changed, because its labels show sizes. A component change never redraws the Specimen. When only values changed otherwise, leave the Specimen alone. Keep the `Specimen` section and the `Bands` frame, and replace only the bands being redrawn. Do this without asking: those bands are this skill's own drawing, so the rule to ask before deleting does not cover them.
- **Other frames in the Specimen** (not `Bands`, its three bands or their contents), such as one band per component from an earlier version: leave them, list them in the report, and ask before deleting them.

If the theme changed a colour, only variable values change, and all components and the Specimen follow by binding. That is the point of binding everything.

## Limits to report, not hide

- Tabular numbers: the tools cannot switch on Inter's tabular figures. The `Designmate/number` and `Designmate/kpi` styles are created with the token's size and weight, and their descriptions say to use tabular figures. Say so in the report.
- Shadows are effect styles, not variables, because Figma variables cannot hold a whole shadow.
- If a write answers ok but the screenshot disagrees, trust the screenshot, and fix or report it.

## Rules

- Light theme, one mode. Font is Inter in Figma.
- Names are fixed: `Designmate Color`, `Designmate Size`, `Designmate/<type>`, `Designmate/shadow-<size>`.
- Never hardcode a colour, size or radius that has a token.
- Ask before deleting anything, except the Specimen bands being redrawn (see Re-running). Never delete user content.
- Do not touch pages other than `Design System`.

## Figwright tools used

- `ping`, `list_files`, `use_file` to check and claim the connection.
- `get_fonts`, `get_pages`, `get_variable_defs`, `get_styles`, `get_local_components`, `get_component_api` to read the file.
- `add_page`, `navigate_to_page`, `create_section` for the page and its sections.
- `create_variable_collection`, `update_variable_collection`, `create_variable`, `set_variable_value`, `update_variable`, `rename_variable`, `set_variable_code_syntax` for the tokens.
- `create_text_style`, `update_text_style`, `create_effect_style`, `update_effect_style` for the styles.
- `create_component`, `combine_as_variants` (first build only), `clone_node`, `rename_node`, `reparent_nodes`, `add_component_property`, `edit_component_property`, `bind_component_property`, `set_component_documentation` for components.
- `create_frame`, `create_text`, `set_text`, `set_text_properties`, `create_vector`, `set_auto_layout`, `set_layout_props`, `bind_variable_to_paint`, `bind_variable_to_node`, `apply_style_to_node`, `create_instance`, `set_instance_properties`, `reorder_nodes`, `set_position`, `resize_nodes` for building and placing.
- `batch` for atomic groups of the calls above, one at a time.
- `delete_nodes`, as a call of its own (a batch refuses deletes), to replace the Specimen bands being redrawn.
- `get_screenshot`, `get_design_context`, `search_nodes`, `get_nodes_info` (small nodes only) to verify, and to poll after a timeout.
