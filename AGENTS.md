# Working on Hatch Studio

Hatch Studio is a client-side React and TypeScript app built with Vite. Use Bun for dependency management and test commands, and update `bun.lock` when dependencies change.

## Source layout

- `src/hatch.ts` owns per-shape hatch settings, the original project format, motif presets, deterministic copy transforms, and SVG hatch markup.
- `src/document.ts` owns the artboard and layer tree, version 2 project validation and migration, and document SVG export.
- `src/arrange.ts` owns alignment, distribution, and path operations using Skia PathKit. The browser loads its WebAssembly through `src/pathkit-browser.ts` when needed.
- `src/App.tsx` owns editor state, history, autosave, file actions, and the inspector. `src/Artwork.tsx` renders the live SVG and handles selection and dragging.
- `src/shape-library.ts` owns the starter shapes, library storage format, and shape fitting. `src/ShapeLibrary.tsx` owns the library dialog. Library shapes used in artwork are embedded in the project.
- `src/Drawing.tsx` converts pointer gestures into SVG paths for the motif or boundary.
- `src/components/ui/` contains the shadcn/ui primitives. App theme tokens and editor styles are in `src/styles.css`.
- `tests/` covers hatch generation, document migration, vector geometry, drawing gestures, and editor workflows.

## Behavior to preserve

- Generate transforms from the project settings and seed. Changing rotation alone should preserve copy positions and scale.
- Keep preview and SVG export aligned. Both share the same transforms, reuse the motif with SVG `use` elements, and clip repeats to the boundary with the even-odd rule so holes remain open.
- Keep editable project files separate from exported artwork. Continue migrating version 1 single-shape files, including files without a name, into version 2 documents.
- Keep geometry in shape-local coordinates and apply layer translation to the entire hatch. Preview and export must agree on clipping, layer order, visibility, and artboard size.
- Group each slider drag into one undo step. Keep the project usable when browser storage is unavailable.

## Verification

Run `bun run test:coverage` and `bun run build` for code changes. Add regression cases to the relevant suite when changing editor behavior, project files, or SVG generation. Component tests run in Happy DOM with React Testing Library. Check changes to SVG rendering, pointer behavior, or layout in a real browser when they depend on browser geometry.
