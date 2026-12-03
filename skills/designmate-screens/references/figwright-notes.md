# Figwright notes

How Figwright's tools behaved in a real Figma file. These notes were observed with Figwright 0.8.1,
in December 2026. They are re-checked after each Figwright upgrade, as the Designmate repo's
`docs/MAINTAINING.md` says.

The installed `figma-build` skill says how to drive the tools. These notes add what it does not
say. Where the two differ, follow these notes. The most important come first.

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
  keep the Figma window visible during a build.
- Put at most 4 to 6 text writes in one batch. Batches without text can be large.
- To make many labels, clone a styled text with `clone_node` and `set_text` the copy: one slow op.
  This beats `create_text` plus `apply_style_to_node`, which is two. The copy lands right after the
  original, in the same parent. `reparent_nodes` moves it.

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
- Bind the padding and both gaps (`gridRowGap`, `gridColumnGap`) to `space/4`, and size the set HUG.
- Never set `gridRowCount`. It fails with "Cannot delete occupied row/column", and with
  `gridAutoTracks: "ROWS"` Figma owns the row count.

## 8. Which reads to use

- To poll, or to check structure: `get_design_context` with `detail: "minimal"` and `depth: 1` on a
  frame, or `search_nodes`.
- `get_nodes_info` returns whole subtrees, so use it only on small nodes.
- Neither `get_design_context` nor `get_nodes_info` takes a page id. To look across a page, use
  `search_nodes`: with no `root`, it searches the current page.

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
