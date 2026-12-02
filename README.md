# Hatch Studio

Hatch Studio is a browser-based vector editor inspired by Illustrator's Hatch Effects filter. Draw vector shapes on an artboard, fill each with its own repeating motif, and vary the copies while you work. The editor uses React, TypeScript, native SVG, and shadcn/ui with Tailwind CSS. Projects and artwork are processed in the browser.

**[Open Hatch Studio](https://chrisege.github.io/hatch-studio/)**

## Run locally

Install [Bun](https://bun.sh/), then run these commands from the checkout.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

## Draw and arrange

Click the number beside any hatch slider to enter a value. When a control is set to **Random**, use its **random seed** from 0 to 255 to try another repeatable arrangement. In **Distribution**, choose a **Repeat arrangement**. **Constant** gives even rows and columns that rotate with **Grid angle**. **Linear**, **Reflect**, and **Symmetric** vary the spacing along **Distribution angle**, and **Random** uses seeded scatter. **Distribution angle** is also available when only Dispersion uses a directional mode. Set Dispersion to **Constant** at 0% for exact placement. In **Appearance**, use **Stroke variation** to vary the weight of individual repeats around the base stroke weight. Hover over or focus an icon button to see what it does.

1. Choose **New** for a blank artboard. In the **Artboard** inspector, enter dimensions in pixels, inches, or millimeters, or choose an aspect ratio. Switching units preserves the artboard size. Landscape and Portrait swap width and height. The Background picker changes the artboard color, which defaults to white and is included in the SVG export. SVG exports retain inch or millimeter sizing when selected, using 96 pixels per inch for conversion. Resizing changes the export viewport and keeps existing artwork at its current size and position.
2. On the artboard, draw a shape with the pen, rectangle, or ellipse. Each new shape gets its own editable hatch. Select a shape to change its motif, density, variation, ink, or fill. The color wheel opens with the picker. Click its heading to collapse it. Adjust hue, saturation, and lightness, enter a hex value, or choose a harmony such as **Complementary** or **Triadic**. **Show hatch** toggles the effect while keeping its settings.
3. Choose **Edit motif** to open the motif canvas beside a live, read-only artboard preview. Double-click the motif to edit points or use the Pointer tool to move, resize, or rotate it. Preset edits create a named copy. Edits to a shared custom motif affect every layer using it. Use **Duplicate motif** to vary it independently or **Draw motif** to start a new one. Choose **Back to artboard** to return to the layers and hatch controls. Double-click a shape on the artboard to edit its outline. Double-click an edge to add a point. Select an anchor and press Delete or Backspace to remove it. The same controls work on motifs. **Roughen path** previews changes directly on the artwork. Adjust amount, detail, and seed, then choose **Apply roughness** to commit the editable geometry, or **Cancel** to discard the preview. With the pen, click for corners and drag for Bézier handles. Enter finishes a path and automatically closes an artboard shape. Click the first anchor to close a motif, press Backspace to remove a draft anchor, or press Escape to cancel the draft.
4. Use the pointer to move shapes and groups. Nearby object edges and centers snap into alignment, with dashed guides showing each match. Hold Alt/Option while dragging to move freely. Shift-click to select multiple items on the same layer level. The **Layers** panel lists frontmost items first and can rename, duplicate, group, ungroup, hide, reorder, and delete items.
5. Select multiple layers to reveal the applicable stacking, alignment, distribution, and Pathfinder tools in the Artboard toolbar. Hover or focus a tool for its name. **Divide** splits two selected shapes. **Trim** removes areas covered by shapes in front, and **Crop** uses the frontmost shape as a mask.

Hold **Shift** while dragging with the rectangle or ellipse tool to draw a square or circle. Double-click an artboard shape or press **A** on a selected shape to edit points and Bézier handles. Press **Esc** to return to Pointer. With Pointer, drag a corner to resize or the round handle to rotate. Hold **Shift** to preserve proportions while resizing or snap rotation to 15° increments. Tool shortcuts are **V** for pointer, **P** for pen, **R** for rectangle, and **E** for ellipse. Use arrow keys to nudge a selection by one pixel, or hold Shift for ten pixels. **Cmd/Ctrl+C** copies selected layers and **Cmd/Ctrl+V** pastes them into the current project. **Cmd/Ctrl+Z** undoes and **Cmd/Ctrl+Shift+Z** redoes.

## Shape and motif appearance

The right inspector groups top-level controls into cards. Hatch subsections have lighter headers, and grouped layers are indented beneath their group. Click a heading to collapse or reopen its section. Hatch controls appear for channels set to Hatch.

Use the Fill and Stroke swatches in the left toolbar to pick paint quickly, or click **Swap fill and stroke** to exchange their modes, colors, and hatch settings. The Stroke popout has a width slider, numeric entry, and Round or Square ends. Width and ends stay with the outline when you swap paints.

Use **Shape appearance** to set Fill and Stroke independently to Solid, Transparent, or Hatch. Solid paint has its own color, and visible strokes have their own width. When a shape has a hatched stroke, use the **Fill hatch** and **Stroke hatch** tabs to edit independent motifs, colors, density, transforms, and variation. A newly hatched stroke starts with the fill’s current settings. The Hatch appearance section controls the repeating motif’s ink and optional fill background.

The motif editor offers the same paint and Roughen Path controls. Motif paint supports Solid and Transparent, so motifs can be used in repeats without nesting another hatch. Explicit motif paint is shared by layers using that motif; use **Duplicate motif** for an independent variation.

## Color Library

Saved swatches appear directly in each color picker and are shared across projects in the same browser. Click a harmony swatch to apply and save it, choose **Save palette** to keep the whole harmony, or use the plus button to save the current color. Click **Edit** to remove swatches or rename the selected saved color.

## Shape Library

Open **Library** above the artboard. Pick a starter or saved shape and choose **Place on artboard** to add it as a new layer. **Use as motif** applies the selected library shape to the current layer without changing that layer’s boundary or hatch settings.

Select an object in the editor to save its boundary or custom motif to **My shapes**. This collection is shared across projects in the current browser. The editable project file embeds the geometry of any library shapes used in that project.

## Save and export

**Save project** downloads an editable `.hatch.json` file with the artboard, layer order, groups, and hatch settings. **Open** accepts current projects and the original single-shape files. Browser autosave restores the last project on reload. With no project to restore, Hatch Studio randomly picks a bundled starter design. Violet Current is the first starter. **Export SVG** downloads the visible artwork at the artboard dimensions.

## Develop

| Command | Purpose |
| --- | --- |
| `bun test` | Run the hatch engine, drawing, and editor tests |
| `bun run test:coverage` | Enforce the Bun coverage thresholds and write `coverage/lcov.info` |
| `bun run build` | Type-check the app and tests, then build the static site into `dist/` |
| `bun run preview` | Serve the production build locally after building |

## Publish to GitHub Pages

1. In the GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`, or open **Actions → Publish to GitHub Pages**, select `main`, and click **Run workflow**.
3. Open the deployment URL shown in the completed run. For this repository, the default URL is [chrisege.github.io/hatch-studio](https://chrisege.github.io/hatch-studio/).

Every push to `main` starts the workflow. It runs the tests and builds for the Pages base path before deploying. You can also run it manually. A private repository needs an eligible GitHub plan, and the published site is public. See [GitHub’s Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
