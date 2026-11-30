# Hatch Studio

Hatch Studio is a browser-based vector editor inspired by Illustrator's Hatch Effects filter. Draw a motif, repeat it inside a boundary, and vary the copies while you work. The editor uses React, TypeScript, native SVG, and shadcn/ui with Tailwind CSS. Projects and artwork are processed in the browser.

## Run locally

Install [Bun](https://bun.sh/), then run these commands from the checkout.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

## Draw and export

1. In **Motif**, choose the pen, rectangle, or ellipse to draw a custom source. The inspector also has Ripple, Dash, Cross, and Dot presets.
2. In **Boundary**, draw the shape that clips the repeats. Each drawing replaces the current motif or boundary.
3. In **Preview**, adjust density, dispersion, scale, rotation, stroke weight, and colors. Scale and rotation each have their own variation mode. **Shuffle seed** changes the seeded variation.
4. Use **Save project** to download an editable `.hatch.json` file and **Open** to reopen it. Browser autosave also restores the last project on reload. **Export SVG** downloads standalone vector artwork.

With the pen, click for corners and drag to add Bézier handles. Press Enter to finish or click the first anchor to close the path. The boundary requires a closed path and closes automatically on Enter. Press Backspace to remove the last draft anchor or Escape to cancel the draft.

Tool shortcuts are **V** for pointer, **P** for pen, **R** for rectangle, and **E** for ellipse. Use **Cmd/Ctrl+Z** to undo and **Cmd/Ctrl+Shift+Z** to redo.

## Develop

| Command | Purpose |
| --- | --- |
| `bun test` | Run the hatch engine, drawing, and editor tests |
| `bun run test:coverage` | Enforce the Bun coverage thresholds and write `coverage/lcov.info` |
| `bun run build` | Type-check the app and tests, then build the static site into `dist/` |
| `bun run preview` | Serve the production build locally after building |

This prototype supports a single motif and boundary per project. To change either shape, draw a replacement.
