# Changelog

One brief entry per commit, newest first.

## Fine-tune the Roughen amount

Roughen starts at 0.3% for slight hand-drawn irregularity. The slider and numeric field cover 0–3% in 0.1% steps.

## Wait for roughness previews in integration tests

The tests wait for the preview to appear in the artwork before checking or applying the edited paths.

## Standardize on JSDoc

Marked every TypeScript module with a JSDoc file overview and added standard tags to key API contracts. AGENTS.md now spells out the format for new and updated code.

## Document the source and test modules

Added module and API documentation blocks across the codebase. AGENTS.md now requires authors to add or update relevant blocks with code changes.

## Snap artboard drags into alignment

Dragged shapes and groups snap to nearby object edges and centers, with dashed guides showing each match. Hold Alt/Option to drag freely.

## Rotate the constant grid

Constant arrangement now has a Grid angle slider. It rotates the grid axes around the shape center while preserving even spacing and each repeat’s own rotation.

## Put the angle beside directional arrangements

Linear, Reflect, and Symmetric show the Distribution angle within Repeat arrangement. The shared angle stays available for directional Dispersion.

## Give repeat arrangement five direct modes

The Repeat arrangement menu offers Constant, Linear, Reflect, Symmetric, and Random. Each choice applies its placement scheme in one undoable edit, and saved layouts render as before until a new scheme is chosen.

## Make repeat alignment and density placement explicit

Grid aligns repeats in regular rows and columns, and Staggered keeps the existing offset rows. Density gradients can vary repeat spacing along an angle or retain the existing seeded scatter.

## Add hatch distribution variation

Density and dispersion support the same five modes as the other hatch parameters. A separate Distribution angle controls the direction of their gradients.

## Move Arrange and Combine into the Artboard toolbar

Selection-dependent stacking, alignment, distribution, and Pathfinder controls appear directly in the toolbar. Pathfinder operations use icons with tooltips.

## Add artboard background colors

The Artboard inspector has a background color picker with a white default. The color is shared by both artwork views and included in project files and SVG exports.

## Preview roughness in the artwork

Roughen shows its draft directly on the canvas, including the artwork preview when editing a motif. Apply commits the result as one edit, and closing the controls discards the draft.

## Warm up the inspector palette

Muted lilac-gray headers and accents complement the lavender workspace and cream card bodies.

## Add an artboard orientation selector

Landscape and Portrait swap a rectangular artboard’s dimensions while preserving its unit and artwork. Orientation changes are undoable.

## Restore segmented hatch tabs

Fill and Stroke return to the segmented control style while retaining keyboard navigation and the lavender inspector backdrop.

## Refine inspector tabs and headers

Fill and Stroke use folder-style tabs with keyboard navigation. Neutral headers and card spacing distinguish inspector sections against the lavender workspace background.

## Clarify the inspector hierarchy

Top-level inspector sections use cards with section icons and clearer disclosure controls. Inset hatch subsections and guide lines make nested controls and grouped layers easier to scan.

## Add artboard dimension units

Artboard settings accept pixels, inches, and millimeters. Switching units preserves the artboard geometry and project files and SVG exports retain the selected physical unit.

## Make wheels and saved swatches part of the color picker

Each picker shows its collapsible wheel and a shared row of saved swatches. Click a harmony swatch to apply and save it, save the whole palette in one step, or edit the saved row to remove or rename colors.

## Refine the workspace footer credit

The footer displays © 2026 Chris Ege beside GitHub’s filled mark. A divider separates the credit from the workspace controls.

## Add workspace credit and GitHub link

The lower-left workspace footer credits Chris Ege and links to the repository through a GitHub icon.

## Pick a bundled starter design on startup

When there is no project to restore, the editor randomly picks a bundled starter, starting with Violet Current. The starter includes the supplied artwork, independent fill and stroke hatches, and the Ring motif.

## Make inspector sections collapsible and contextual

Compact disclosure sections show appearance and hatch controls only where they apply, and Arrange appears for multi-selection. The motif inspector uses the same compact layout.

## Add stroke width and ends to the toolbar

Added a width slider and Round and Square ends to the stroke popout and kept the inspector in sync. Stroke ends are preserved in project files, the preview, and SVG export.

## Add toolbar fill and stroke swatches

Added quick Fill and Stroke color and mode controls to the left toolbar for shapes and motifs. The swap button exchanges both paints and their hatch settings in one undo step while keeping the stroke width.

## Give hatched strokes independent settings

Added separate Fill hatch and Stroke hatch settings, including independent motifs, ink, density, transforms, and variation. Existing projects keep their appearance, and both patterns are preserved in project files, clipboard data, and SVG export.

## Add independent fill and stroke paint

Added independent Solid, Transparent, and Hatch modes with stroke width controls for artboard shapes. Motifs support Solid and Transparent paint, and both the editor and SVG export preserve those choices without changing the appearance of existing projects.

## Roughen shape and motif paths

Added an inspector control that previews jagged or smooth path irregularities with adjustable amount, detail, and seed. Applying the preview makes an undoable geometry edit.

## Add and remove shape points

Added point insertion on straight and curved edges and point removal from artboard shapes and motifs. Each edit is undoable, and removal preserves the minimum number of points needed to keep an open or closed contour.

## Link to the published app

Added a prominent link to the live Hatch Studio app near the top of the README.

## Publish GitHub Pages on pushes to main

Made pushes to `main` trigger the Pages workflow, which publishes only after tests and the build pass. Kept the manual trigger.

## Prepare GitHub Pages publishing

Added a manual GitHub Actions workflow that runs the tests, builds for the Pages URL, and deploys the static site. Documented how to enable Pages and publish an update.

## Record changes by commit

Rewrote the changelog as short commit summaries and backfilled the history to the initial prototype. Added the format to the contribution guide.

## `a373177` Edit motifs beside a live artboard preview

Replaced the Motif tab with a split workspace that previews point edits and transforms on the artboard as you drag. Shared motif edits update every layer using the motif, and the inspector adds controls to duplicate or center it.

## `530e9de` Remove the Boundary workspace tab

Removed the separate boundary workspace so shape outlines are edited directly on the artboard.

## `a52f8e2` Add Ink and Fill color wheels with harmony palettes

Replaced the native color inputs with React Aria wheels, saturation and lightness controls, and clickable swatches for palettes such as complementary and triadic. Each drag commits as one undo step.

## `1c71e8e` Refactor the editor into feature modules

Moved editor logic out of App.tsx, put each app component in its own file, and colocated unit and integration tests in feature-level tests folders.

## `bb40104` Copy and paste artwork with keyboard shortcuts

Added standard copy and paste shortcuts for shapes and groups. Clipboard data carries layer geometry, hatch settings, and any custom motifs the selection uses.

## `ba95ab2` Add independent random seed sliders

Added a 0–255 seed for each random scale, rotation, and stroke variation so each pattern can be varied independently.

## `742485f` Share named custom motifs across project shapes

Made custom motifs nameable and selectable from every shape in a project. Existing project files recover their embedded custom motifs into the shared collection.

## `2f6b495` Vary stroke weight across hatch repeats

Added per-repeat stroke weight variation and applied it consistently in the preview and exported SVG.

## `7c0f0c9` Edit artboard shapes in place

Added double-click point editing with Bézier handles, plus resize and rotation handles for placed shapes. Geometry edits preserve each shape’s hatch settings.

## `540f0bd` Add shape and color libraries and refine controls

Added starter shapes, reusable saved shapes, and named color swatches. Added icon tooltips, direct number entry for hatch sliders, a 1000% base scale limit, and Shift-constrained drawing.

## `ba48ff6` Add a multi-shape artboard and arrangement tools

Added resizable artboards with multiple layers, independent hatch and color settings, and grouping and stacking controls. Added alignment, distribution, and path operations, and migrated older single-shape projects on open.

## `5cfc5e6` Document setup and development

Added a README with setup and editor instructions and an AGENTS.md guide for source layout and verification.

## `2fe9000` Build the Hatch Studio prototype

Built the SVG hatch editor with procedural repeats, custom motif and boundary drawing, undo and redo, editable project files, and SVG export. Added the initial unit and editor test suite.
