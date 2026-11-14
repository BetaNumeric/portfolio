const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const context = { window: {} }
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, 'svg-recorder.js'), 'utf8'), context)
const Recorder = context.window.AlgorithmicSvgRecorder

function fixture(width = 100, height = 100) {
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
  const p = {
    width, height, CORNER: 'corner', CENTER: 'center',
    drawingContext: { strokeStyle: '#777777', lineWidth: 1, getTransform: () => matrix },
    rectMode() {}, background() {}, line() {}, rect() {}, ellipse() {},
    color: value => ({ levels: [value, value, value, 255] })
  }
  return { p, matrix, recorder: new Recorder(p) }
}

function pathData(svg) { return [...svg.matchAll(/<path d="([^"]+)"/g)].map(match => match[1]) }
function exportPaths(recorder, options = {}) { return pathData(recorder.serialize('Test & <drawing>', { tolerance: 0, ...options })) }

test('100,000 collinear pen steps become one two-point path in memory and SVG', () => {
  const { p, recorder } = fixture(100001, 100)
  for (let x = 0; x < 100000; x++) p.line(x, 50, x + 1, 50)
  assert.equal(recorder.paths.length, 1)
  assert.equal(recorder.paths[0].points.length, 2)
  const svg = recorder.serialize('Long run')
  assert.equal(pathData(svg)[0], 'M0 50L100000 50')
  assert.equal(recorder.lastExport.inputSegments, 100000)
  assert.ok(svg.length < 1000)
})

test('corners remain and separate pens, gaps, and changed styles never join', () => {
  const { p, recorder } = fixture()
  p.svgPen = 'a'; p.line(1, 1, 10, 1)
  p.svgPen = 'b'; p.line(10, 1, 20, 1)
  p.svgPen = 'a'; p.line(10, 1, 10, 10)
  p.line(30, 30, 40, 30)
  p.drawingContext.strokeStyle = '#aaaaaa'; p.line(40, 30, 50, 30)
  assert.deepEqual(exportPaths(recorder), ['M1 1L10 1L10 10', 'M10 1L20 1', 'M30 30L40 30', 'M40 30L50 30'])
})

test('zero-length steps are dropped and reversed duplicate segments are not plotted twice', () => {
  const { p, recorder } = fixture()
  p.line(10, 10, 10, 10)
  p.line(10, 10, 20, 10)
  p.line(20, 10, 10, 10)
  assert.equal(recorder.paths[0].points.length, 3)
  assert.deepEqual(exportPaths(recorder), ['M10 10L20 10'])
})

test('rectangle coordinates include transforms, remain closed, and duplicate copies disappear', () => {
  const { p, matrix, recorder } = fixture()
  Object.assign(matrix, { a: 2, b: 0.5, c: 0.2, d: 1, e: 20, f: 20 })
  p.rectMode(p.CENTER)
  p.rect(0, 0, 10, 10); p.rect(0, 0, 10, 10)
  const paths = exportPaths(recorder)
  assert.equal(paths.length, 1)
  assert.equal(paths[0], 'M9 12.5L29 17.5L31 27.5L11 22.5Z')
})

test('physical size, pen width, XML escaping, and portable attributes are explicit', () => {
  const { p, recorder } = fixture(100, 50)
  p.line(1, 1, 10, 10)
  const svg = recorder.serialize('Test & <drawing>', { widthMm: 200, penWidthMm: 0.4 })
  assert.match(svg, /version="1.1" width="200mm" height="100mm"/)
  assert.match(svg, /stroke-width="0.2"/)
  assert.match(svg, /Test &amp; &lt;drawing&gt;/)
  assert.doesNotMatch(svg, /<rect|clipPath|transform=|<style|<image|rgba/)
  assert.match(svg, /fill="none" stroke="#000000"/)
})

test('artwork retains colors with optional background; plotter always omits it', () => {
  const { p, recorder } = fixture()
  p.background(255); p.line(1, 1, 10, 10)
  assert.match(recorder.serialize('Color', { mode: 'artwork' }), /fill="#ffffff"/)
  assert.match(recorder.serialize('Color', { mode: 'artwork' }), /stroke="#777777"/)
  assert.doesNotMatch(recorder.serialize('Color', { mode: 'artwork', background: false }), /<rect/)
  assert.doesNotMatch(recorder.serialize('Pen', { background: true }), /<rect/)
})

test('canvas clipping cuts paths at boundaries without connecting off-canvas excursions', () => {
  const { p, recorder } = fixture()
  p.line(10, 20, 110, 20)
  p.line(110, 20, 110, 80)
  p.line(110, 80, 10, 80)
  assert.deepEqual(exportPaths(recorder), ['M10 20L100 20', 'M100 80L10 80'])
})

test('rectangular obstacles remove only their stroke and never create connecting pen moves', () => {
  const { p, recorder } = fixture()
  p.svgObstacle = true; p.drawingContext.lineWidth = 4
  p.rect(40, 20, 20, 60); p.rect(40, 20, 20, 60)
  p.svgObstacle = false; p.drawingContext.lineWidth = 1
  p.line(0, 50, 100, 50)
  assert.equal(recorder.obstacles.length, 1)
  assert.deepEqual(exportPaths(recorder), ['M0 50L38 50', 'M42 50L58 50', 'M62 50L100 50'])
})

test('circular obstacles are trimmed as rings, preserving paths inside the circle', () => {
  const { p, recorder } = fixture()
  p.svgObstacle = true; p.drawingContext.lineWidth = 4; p.ellipse(50, 50, 40, 40)
  p.svgObstacle = false; p.drawingContext.lineWidth = 1; p.line(0, 50, 100, 50)
  assert.deepEqual(exportPaths(recorder), ['M0 50L28 50', 'M32 50L68 50', 'M72 50L100 50'])
})

test('a line tangent to the inner ring does not draw through its hidden stroke', () => {
  const { p, recorder } = fixture()
  p.svgObstacle = true; p.drawingContext.lineWidth = 4; p.ellipse(50, 50, 40, 40)
  p.svgObstacle = false; p.line(0, 68, 100, 68)
  assert.equal(exportPaths(recorder).length, 2)
})

test('simplification removes deviations within tolerance but keeps larger corners', () => {
  const { p, recorder } = fixture()
  p.line(10, 10, 20, 10.05); p.line(20, 10.05, 30, 10); p.line(30, 10, 30, 30)
  assert.equal(exportPaths(recorder)[0], 'M10 10L20 10.05L30 10L30 30')
  assert.equal(exportPaths(recorder, { tolerance: 0.1 })[0], 'M10 10L30 10L30 30')
})

test('closed loops survive even aggressive simplification', () => {
  const { p, recorder } = fixture()
  p.line(10, 10, 11, 10); p.line(11, 10, 11, 11); p.line(11, 11, 10, 11); p.line(10, 11, 10, 10)
  assert.equal(exportPaths(recorder, { tolerance: 10 })[0], 'M10 10L11 10L11 11L10 11Z')
})

test('restart clears pen continuity, masks, and segment counts', () => {
  const { p, recorder } = fixture()
  p.line(1, 1, 10, 1)
  p.svgObstacle = true; p.rect(30, 30, 30, 30); p.svgObstacle = false
  p.background(0)
  assert.equal(recorder.sourceSegments, 0)
  assert.equal(recorder.obstacles.length, 0)
  p.line(10, 1, 20, 1)
  assert.deepEqual(exportPaths(recorder), ['M10 1L20 1'])
})
