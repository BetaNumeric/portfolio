Algorithmic Drawing — standalone SVG studio
=========================================

Open index.html in a browser. No build, installation, server, or internet connection
is required. The local p5.js library is loaded from ../../public/vendor/p5/p5.js,
so keep this directory in the repository when using it.

Choose Collision drawing, Animated squares, or Plotter drawing. Set the canvas
dimensions, then use Restart / apply. Pause / Resume lets you pick an exact moment.
Export SVG downloads the current drawing as editable SVG 1.1 paths. Export settings
do not restart the drawing.

Plotter (default): black, unfilled centerlines; no background, hidden obstacle
borders, clipping masks, or transforms. Set drawing width in millimeters and your
pen width. Height follows the canvas aspect ratio. Strokes stay as centerlines,
so the plotter draws each path rather than both edges of an outlined stroke.

Illustrator: the same optimized paths in the original colors, with an optional
background. Open the SVG in Illustrator with File > Open. Millimeter dimensions
are included in the SVG. No Illustrator-specific extensions or fonts are needed.

Both formats join consecutive movements of each pen, remove zero-length segments,
collapse collinear points, remove exact duplicate segments, and bake coordinates
into the paths. Paths are trimmed geometrically to the canvas and hidden obstacle
borders, so a plotter does not need to interpret a clipping mask.

Simplification can keep every corner (only redundant points are removed), or use
0.1, 0.25, or 0.5 canvas pixels of tolerance. Light (0.1 px) is the default. Larger
values remove more points and may change small details. Output coordinates have
three decimal places. The export status reports path count, point count, and size.

Joining segments changes overlapping stroke caps and antialiasing; the optimized
export preserves the pen geometry rather than every raster pixel. Original-color
exports use one stroke width per path; the canvas's slight shear-dependent stroke
thickness variation is approximated. Grouping movements by pen can also change
which color appears on top at crossings. Different pen paths can still cross, and
partially overlapping segments are not removed unless their endpoints match.

Collision drawing retains all six starting patterns; click the canvas to cycle
through them. Plotter drawing supports sequential or simultaneous pens.
Animated squares responds to the pointer, just like the original sketch.

The collision sketch still draws to a canvas so its pixel-based obstacle detection
works as before. svg-recorder.js records continuous paths for each pen and removes
redundant straight-line points during drawing, keeping the recording compact.
The animated squares export only the current frame; the two accumulating sketches
export the complete drawing since the last restart. Very long sessions with many
turns can still produce large SVGs. Export and restart for a fresh drawing.

algorithmic_drawing.js is an independent copy of
public/vendor/sketches/algorithmic_drawing.js, adapted to a single fixed-size canvas
and connected to the recorder. Edit that copy to experiment without affecting the
portfolio. The original website sketch is unchanged.

This directory is outside public and contains no Markdown pages, so VitePress
does not publish it as part of the website.

Run geometry regression checks: node tools/algorithmic-drawing-svg/svg-recorder.test.cjs

Format references:
https://www.w3.org/TR/SVG11/paths.html
https://helpx.adobe.com/illustrator/using/saving-artwork.html
