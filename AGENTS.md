# Working on Hatch Studio

Hatch Studio is a client-side React and TypeScript app built with Vite. Use Bun for dependency management and test commands, and update `bun.lock` when dependencies change.

## Source layout

- `src/hatch.ts` owns the project schema, motif presets, deterministic copy transforms, project validation, and SVG serialization. It can run independently of React and the DOM.
- `src/App.tsx` owns editor state, history, autosave, file actions, the SVG preview, and the inspector.
- `src/Drawing.tsx` converts pointer gestures into SVG paths for the motif or boundary.
- `src/components/ui/` contains the shadcn/ui primitives. App theme tokens and editor styles are in `src/styles.css`.
- `tests/hatch.test.ts`, `tests/Drawing.test.tsx`, and `tests/App.test.tsx` cover the engine, drawing gestures, and editor workflows.

## Behavior to preserve

- Generate transforms from the project settings and seed. Changing rotation alone should preserve copy positions and scale.
- Keep preview and SVG export aligned. Both share the same transforms, reuse the motif with SVG `use` elements, and clip repeats to the boundary with the even-odd rule so holes remain open.
- Keep editable project files separate from exported artwork. Continue reading existing version 1 files, including those without an optional name.
- Group each slider drag into one undo step. Keep the project usable when browser storage is unavailable.

## Verification

Run `bun run test:coverage` and `bun run build` for code changes. Add regression cases to the relevant suite when changing editor behavior, project files, or SVG generation. Component tests run in Happy DOM with React Testing Library. Check changes to SVG rendering, pointer behavior, or layout in a real browser when they depend on browser geometry.
