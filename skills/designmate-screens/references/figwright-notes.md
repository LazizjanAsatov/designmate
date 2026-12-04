# Figwright notes

How Figwright's tools behaved in a real Figma file. These notes were observed with Figwright 0.8.1,
in December 2026. They are re-checked after each Figwright upgrade, as the Designmate repo's
`docs/MAINTAINING.md` says.

The installed `figma-build` skill says how to drive the tools. These notes add what it does not
say. Where the two differ, follow these notes. Notes 1 to 3 apply to every build. The others each
cover one tool or case.

## 1. A timeout is not a failure

- A `batch` that answers `sandbox tool timeout` is still running in Figma. Later it finishes, or it
  fails and rolls back by itself.
- Never send it again, and never repair what is half built. The late batch would then duplicate or
  delete the repair.
- Poll with a cheap read (note 8) on the parent the batch writes into. Wait until the last op's
  result shows, or until the first op's node is gone, which means the batch rolled back. Only then
  write to that area again.
- A style or variable batch has no parent node. Poll it with the matching read instead:
  `get_styles` for styles, `get_variable_defs` for variables. Wait in the same way, for the last
  op's style or variable to show, or for the first op's to be gone.
- If nothing changes after about 5 minutes of polling, stop and tell the user.

## 2. One write at a time

- Never send two write calls together, or one while another is still running. Wait for each answer,
  or for the poll in note 1, before the next write.
- Batches run at the same time in the plugin, and children added to the same parent interleave.
- `reorder_nodes` fixes an order afterwards (note 9).

## 3. Text writes are the slow path

- Each text write waits for a font load: `create_text`, `set_text`, `create_text_style`,
  `update_text_style`, `apply_style_to_node` on a text, and setting a TEXT component property.
- Figma slows them to about one a minute when its window is hidden or covered. Ask the user once to
  keep the Figma window visible during a build. If you cannot talk to the user (for example, as a
  subagent), say it in your final reply.
- Put at most 4 to 6 text writes in one batch. Batches without text can be large.
- To make many labels, clone a styled text with `clone_node` and `set_text` the copy: one slow op.
  This beats `create_text` plus `apply_style_to_node`, which is two. The copy lands at the end of
  the same parent, not next to the original as the tool's description says. Put it in place with
  `reorder_nodes` (note 9) or `reparent_nodes`.

## 4. `create_text` takes no name and no style

- A `name` passed to `create_text` is ignored, and the layer is named after its text. It takes no
  text style either.
- Add `rename_node` when the layer name matters, and `apply_style_to_node` for the style. Or clone a
  styled text, and `rename_node` the copy when its name matters.

## 5. `fromNodeId` is refused inside a batch

- `create_component` with `fromNodeId` works only as a call of its own, outside a batch.
- Inside a batch, create the component empty (`create_component` with a `name`, `width` and
  `height`) and build its parts into it.

## 6. A new vector has a 1 px black stroke

- `create_vector` gives a new vector a 1 px black stroke when the call passes no `strokes`.
- Pass `strokes: []` for a filled glyph. For a line glyph, pass the stroke you mean and bind it to a
  role with `bind_variable_to_paint` (`target: "strokes"`).

## 7. Variant sets are laid out as a grid

- After `combine_as_variants`, the members sit on top of each other. Lay the set out with
  `set_auto_layout`: `layoutMode: "GRID"`, `gridColumnCount` set to the number of values of the
  first property, `gridAutoTracks: "ROWS"` and `gridItemsPositioning: "ROW_AUTO_FLOW"`. Members fill
  the cells in layer order.
- `combine_as_variants` keeps the members' existing layer order, whatever order you pass the ids
  in. Fix it afterwards with `reorder_nodes` (note 9).
- Figma lists each property's values in the order the members were made, not in layer order. So
  make the members in the order their values should be listed.
- A new set clips its content (note 13).
- Bind the padding and both gaps (`gridRowGap`, `gridColumnGap`) to `space/4`, and size the set HUG.
- Never set `gridRowCount`. It fails with "Cannot delete occupied row/column", and with
  `gridAutoTracks: "ROWS"` Figma owns the row count.

## 8. Which reads to use

- To poll, or to check structure: `get_design_context` with `detail: "minimal"` and `depth: 1` on a
  frame, or `search_nodes`.
- `search_nodes` returns full data for each match. Search by type or by an exact name, under a
  small root.
- `get_nodes_info` returns whole subtrees, so use it only on small nodes.
- Neither `get_design_context` nor `get_nodes_info` takes a page id. To look across a page, use
  `search_nodes`: with no `root`, it searches the current page.
- To audit a full screen, read each section with `get_design_context` at depth 2. Or use
  `search_nodes` by type (FRAME, INSTANCE, RECTANGLE, VECTOR) under one section at a time, and
  check each node's `boundVariables`.
- Never run `scan_text_nodes` or a full-depth `get_design_context` on a whole screen. On a 1440
  frame, `get_design_context` answered with a section plan of 182,000 characters instead of the
  tree, and `scan_text_nodes` with 60,000 to 120,000 characters, over the reply limit.

## 9. The `reorder_nodes` index within one parent

- Within one parent, `index` counts positions before the node is taken out. So a move to a later
  place lands one place early.
- To sort children, move each one to its final index in order, from 0 upward. Each move is then
  towards the front, which is exact.

## 10. Never rely on the publishing default

- The description of `create_variable_collection` says a new collection starts hidden from
  publishing. But in the field test, a call without the flag answered
  `hiddenFromPublishing: false`.
- So pass `hiddenFromPublishing` on every call, and check the answer. If it shows a different value,
  set it with `update_variable_collection`.

## 11. A copy loses its component-property bindings

- A copy made with `clone_node` loses its component-property bindings. The call answers ok, and
  instances of the copy then ignore their text and show/hide settings.
- After cloning, bind each property again on the copy with `bind_component_property`: `characters`
  for text, `visible` for booleans.
- Then check one copy with `get_design_context`, at its default detail: each bound layer shows
  `componentPropertyReferences`.

## 12. Strokes take layout space

- New auto-layout frames came out with `strokesIncludedInLayout: true`, although the
  `set_auto_layout` description says Figma leaves strokes out. So a stroke moves the content: a
  2 px bottom line pushed a tab's label 1 px up.
- Pass `strokesIncludedInLayout: false` on every frame that has a stroke, in `set_auto_layout` or
  in the `autoLayout` of `create_frame`.

## 13. New frames and variant sets clip their content

- A new frame and a new variant set come out with `clipsContent: true`. That cuts off a shadow
  that reaches past the edge: a modal lost the bottom of its shadow inside a set with 16 px padding.
- Pass `clipsContent: false` to `create_frame` for a frame whose children have shadows. On a
  variant set, set it with `set_layout_props`.

## 14. A new section is dark grey

- `create_section` takes no fill, and a new section comes out with a dark grey fill (#444444).
- Bind that fill to a role with `bind_variable_to_paint`. Designmate uses `role/bg`.

## 15. An ABSOLUTE child of an auto-layout frame

- A child that is created, made ABSOLUTE (`layoutPositioning` in `set_layout_props`), placed and
  sized in one batch stays at the parent's padding corner, inset by the padding on every side.
- Set its position (`set_position`) and size (`resize_nodes`) in a second batch.
