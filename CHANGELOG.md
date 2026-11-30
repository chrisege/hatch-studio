# Changelog

## Unreleased

- Replaced the Motif tab with a split workspace for editing motif geometry alongside a live artboard preview.
- Added motif duplication and centering, and made shared motif edits update every layer that uses the motif.
- Removed the Boundary tab. Edit shape outlines directly on the artboard.
- Added an Ink and Fill color wheel with saturation, lightness, and selectable color harmony palettes.
- Split the editor into feature modules with one app component per file and tests beside the code they cover.
- Added standard copy and paste shortcuts for shapes and groups, including their hatch settings and custom motifs.
- Added independent 0–255 seeds for random scale, rotation, and stroke variation.
- Added named custom motifs shared by every shape in a project, with migration of existing custom motifs.
- Added independent stroke weight variation for each hatch repeat.
- Added double-click point editing, Bézier handles, and resize and rotation handles for placed shapes.
- Added hover and keyboard-focus tooltips for editor icons.
- Raised base scale to 1000% and added direct numeric entry to every hatch slider.
- Hold Shift while drawing with the rectangle or ellipse tool to constrain it to a square or circle.
- Added My Colors, a shared library for named Ink and Fill swatches across projects in the same browser.
- Added a Shape Library with built-in silhouettes and reusable shapes saved in the current browser. Place a library shape on the artboard or apply it as a motif.
- Added multi-shape artboards with custom dimensions and aspect ratios, independent hatch effects, groups, and layer ordering.
- Added alignment, distribution, and path operations including Unite, Intersect, Divide, Trim, and Crop.
- Added per-shape ink and fill pickers, hex values, and swatches.

## Initial prototype

- Added a browser-based SVG editor with editable hatch settings, custom motifs and boundaries, undo and redo, project files, and SVG export.
