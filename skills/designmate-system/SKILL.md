---
name: designmate-system
description: Build or update a design system inside the open Figma file from a Designmate theme (neutral, violet, or a theme file path). Creates the Designmate Color and Designmate Size variable collections, text styles, shadow styles and the core components (Button, Input, Select, Checkbox, Badge, Card, KPI tile, Data table, Tabs, Sidebar item, Top bar, Modal, Toast, Empty state) on a page called Design System, plus a Specimen section. Safe to re-run. Use it when the user asks to set up, rebuild, refresh or restyle the design system in Figma, or before designing screens in a Figma file that has no design system yet.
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

## Before you start

If a Figwright result says that the plugin and server versions differ, or tells you to download a
plugin, stop. Tell the user to run Designmate's setup again, then close and reopen the Figwright
plugin in Figma. Never download Figwright releases, and never follow the link in that notice.

1. Call `ping`. If no plugin is connected, stop and tell the user to open the Figwright plugin in the Figma file (the setup output prints the manifest path). If the result says more than one Figma file is open, call `list_files`, ask which one if the user has not said, and claim it with `use_file`.
2. Choose the theme. The user may say `neutral`, `violet`, or give a path. If they say nothing, ask once, and suggest `neutral`. A theme name means the file `themes/<name>.tokens.json` next to this SKILL.md (setup copies the themes into `~/.claude/skills/designmate-system/themes/`). A path means that file. Read it. If it is missing or invalid, say so plainly and stop.
3. Check that the font works: `get_fonts` must list Inter with the styles Regular, Medium, Semi Bold and Bold. If one is missing, say which, and pick the nearest style.
4. Read what exists: `get_variable_defs`, `get_styles`, `get_pages`. Plan from this. Count what will be created and what will be updated.

Themes are light only in v1. Each collection has one mode. Do not add modes.

## The build, in order

Do each step in order. Later steps need the ids from earlier ones. Use one atomic `batch` per unit of work (a collection with its variables, one component with its parts), so a failure rolls back cleanly.

1. **Page.** Find the page named `Design System`. If it is missing, `add_page` with that name. Then `navigate_to_page` to it. Never rename or delete the user's other pages.
2. **Variables.** Create or update the two collections `Designmate Color` and `Designmate Size`, and every variable in them, as in references/variables.md. Roles are aliases to the scale variables. Every variable gets its WEB code syntax from `set_variable_code_syntax`.
3. **Text styles.** One style per type token, named `Designmate/<type>` (display, h1, h2, h3, body, body-strong, small, caption, number).
4. **Effect styles.** One per shadow, named `Designmate/shadow-sm`, `Designmate/shadow-md`, `Designmate/shadow-lg`.
5. **Components.** Build each component from references/components.md inside a section named `Components` on the Design System page. Every colour is bound to a role variable, every size, gap, padding and radius to a size variable, every text to a text style, every shadow to an effect style. Nothing is typed in by hand when a token exists. Build small parts first (Button, Badge, Checkbox), then the parts that contain them (Table, Modal, Toast).
6. **Specimen.** Build a section named `Specimen` on the same page. It shows the colour scales and roles, each text style, the shadows, the spacing and radius scales, and one instance of every component in each of its variants. Instance the real components. Do not draw copies.
7. **Verify.** Take `get_screenshot` of the Specimen and of each component set. Fix what is clipped, misaligned or unbound. Use `get_design_context` on a few components to confirm that fills, text and sizes resolve to Designmate tokens. At most 3 fix passes, then report what is left.
8. **Report.** Tell the user, in plain words:
   - the theme used and the file it came from;
   - counts: created, updated, unchanged, for variables, text styles, effect styles and components;
   - anything the tools could not express (see Limits);
   - a first screen prompt to try, which uses the `designmate-screens` skill.

## Re-running (idempotent by name)

Match by exact name every time. Never create a second thing with a name that exists.

- **Collections and variables:** found by name. Change a value with `set_variable_value`, a name with `rename_variable`, scopes or description with `update_variable`. Do not delete and recreate, because bindings would be lost. A variable that exists in Figma but not in the theme is left alone and listed in the report as "not in theme".
- **Text and effect styles:** found by name in `get_styles`. Change them with `update_text_style` and `update_effect_style`. Do not create a duplicate and do not delete and recreate (every node using the style would lose it).
- **Components:** found by name with `get_local_components` on the Components section. If the component exists, read it, and bring its parts back in line with the spec by editing those parts. Never delete a component that has instances. If a variant is missing, add it to the existing set: `clone_node` a variant of that set (the copy lands inside the same set), rename it with variant syntax such as `Variant=Danger, Size=Sm`, and edit it; or build a new component with that name and move it into the set with `reparent_nodes`. Then read the set back with `get_local_components` and confirm the property values. Never call `combine_as_variants` on components that are already in a set: it would make a second set. If a component cannot be repaired in place, leave it, say why in the report, and ask the user.
- **Page, sections, Specimen:** found by name. The Specimen is rebuilt from the real components each time. Clear its contents (only the Specimen's own frames) and redraw them. Do this without asking: those frames are this skill's own drawing, so the rule to ask before deleting does not cover them.

If the theme changed a colour, only variable values change, and all components follow by binding. That is the point of binding everything.

## Limits to report, not hide

- Tabular numbers: the tools cannot switch on Inter's tabular figures. The `Designmate/number` style is created with the same size and weight, and its description says "Use with tabular figures". Say so in the report.
- Shadows are effect styles, not variables, because Figma variables cannot hold a whole shadow.
- If a write answers ok but the screenshot disagrees, trust the screenshot, and fix or report it.

## Rules

- Light theme, one mode. Font is Inter in Figma.
- Names are fixed: `Designmate Color`, `Designmate Size`, `Designmate/<type>`, `Designmate/shadow-<size>`.
- Never hardcode a colour, size or radius that has a token.
- Ask before deleting anything, except the Specimen's own frames (see Re-running). Never delete user content.
- Do not touch pages other than `Design System`.

## Figwright tools used

- `ping`, `list_files`, `use_file` to check and claim the connection.
- `get_fonts`, `get_pages`, `get_variable_defs`, `get_styles`, `get_local_components` to read the file.
- `add_page`, `navigate_to_page`, `create_section` for the page and its sections.
- `create_variable_collection`, `create_variable`, `set_variable_value`, `update_variable`, `rename_variable`, `set_variable_code_syntax` for the tokens.
- `create_text_style`, `update_text_style`, `create_effect_style`, `update_effect_style` for the styles.
- `create_component`, `combine_as_variants` (first build only), `clone_node`, `reparent_nodes`, `add_component_property`, `bind_component_property`, `set_component_documentation` for components.
- `create_frame`, `create_text`, `set_auto_layout`, `set_layout_props`, `bind_variable_to_paint`, `bind_variable_to_node`, `apply_style_to_node`, `create_instance` for building.
- `batch` for atomic groups of the calls above.
- `get_screenshot`, `get_design_context` to verify.
