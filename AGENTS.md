# Working on Hatch Studio

Hatch Studio is a client-side React and TypeScript app built with Vite. Use Bun for dependency management and test commands, and update `bun.lock` when dependencies change.

## Source layout

- `src/App.tsx` mounts the editor and its shared providers. `src/editor/` composes the workspace, inspector, and project controls, with hooks for document history, arrangement, shortcuts, and file actions.
- `src/canvas/` renders the live SVG and handles drawing, selection, and shape editing.
- `src/hatch/` owns hatch settings, presets, deterministic repeat transforms, SVG hatch markup, and the hatch inspector.
- `src/document/` owns the artboard and layer tree, project validation and migration, clipboard data, and SVG export.
- `src/geometry/` owns alignment, distribution, and path operations. The browser loads PathKit WebAssembly on demand.
- `src/library/` owns the shape and color libraries and their controls. Shapes used in artwork are embedded in the project.
- `src/components/ui/` contains the generated shadcn/ui primitives. App theme tokens and editor styles are in `src/styles.css`.

Put each app component in its own file. Place unit and integration suites in a `tests/` folder beside the code they cover, such as `src/canvas/tests/`. Shared test setup lives in `src/tests/`.

## Documentation blocks

- Every new source module, including test modules and shared fixtures, requires a documentation block. Use a leading `/** @file … */` JSDoc block in TypeScript and native comment syntax in other authored files.
- Write TypeScript API documentation as JSDoc blocks immediately above declarations. Use standard tags such as `@param`, `@returns`, `@throws`, and `@yields` where they clarify the contract. Use the TypeScript signature for types.
- Add or update the relevant blocks whenever you change code. Document exported behavior and any tricky internal logic where a reader needs to understand inputs, units, side effects, compatibility, or invariants.
- Keep comments next to the code they describe. Explain the contract or reason for a decision. Skip boilerplate that repeats types or narrates individual statements. Descriptive test names can carry the intent of individual cases.
- During review, verify the blocks against the implementation. Leave generated artifacts and data formats that cannot carry comments alone.

## Behavior to preserve

- Generate transforms from the project settings and seed. Changing rotation alone should preserve copy positions and scale.
- Keep preview and SVG export aligned. Both share the same transforms, reuse the motif with SVG `use` elements, and clip repeats to the boundary with the even-odd rule so holes remain open.
- Keep editable project files separate from exported artwork. Continue migrating version 1 single-shape files, including files without a name, into version 2 documents.
- Keep geometry in shape-local coordinates and apply layer translation to the entire hatch. Preview and export must agree on clipping, layer order, visibility, and artboard size.
- Group each slider drag into one undo step. Keep the project usable when browser storage is unavailable.

## Verification

Run `bun run test:coverage` and `bun run build` for code changes. Add regression cases to the relevant suite when changing editor behavior, project files, or SVG generation. Component tests run in Happy DOM with React Testing Library. Check changes to SVG rendering, pointer behavior, or layout in a real browser when they depend on browser geometry.

## Changelog

Prepend one entry to `CHANGELOG.md` in each commit. Describe what the commit does in one or two sentences, as you would in a brief pull request description. Include documentation and refactor commits.
