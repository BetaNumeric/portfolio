/* Record pen centerlines, keeping long straight movements compact in memory. */
(function () {
  'use strict'

  var EPSILON = 1e-7

  function escapeXml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[character]
    })
  }

  function number(value) { return String(Number(value.toFixed(3))) }
  function same(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]) < EPSILON }
  function pointKey(point) { return point.map(number).join(',') }

  function transformed(matrix, x, y) {
    return [matrix.a * x + matrix.c * y + matrix.e, matrix.b * x + matrix.d * y + matrix.f]
  }

  function segmentDistanceSquared(point, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1]
    var length = dx * dx + dy * dy
    var t = length ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length)) : 0
    return Math.pow(point[0] - a[0] - t * dx, 2) + Math.pow(point[1] - a[1] - t * dy, 2)
  }

  // Drop only forward, collinear intermediate points. Reversals remain intact.
  function append(points, point) {
    if (points.length && same(points[points.length - 1], point)) return
    if (points.length > 1 && segmentDistanceSquared(points[points.length - 1], points[points.length - 2], point) < 1e-16) {
      points[points.length - 1] = point
    } else points.push(point)
  }

  // Iterative Ramer–Douglas–Peucker: no recursive call stack on long drawings.
  function simplify(points, tolerance) {
    if (!tolerance || points.length < 3) return points
    var keep = new Uint8Array(points.length)
    var stack = [[0, points.length - 1]]
    keep[0] = keep[points.length - 1] = 1
    while (stack.length) {
      var range = stack.pop(), first = range[0], last = range[1]
      var largest = tolerance * tolerance, index = -1
      for (var i = first + 1; i < last; i++) {
        var distance = segmentDistanceSquared(points[i], points[first], points[last])
        if (distance > largest) { largest = distance; index = i }
      }
      if (index !== -1) {
        keep[index] = 1
        stack.push([first, index], [index, last])
      }
    }
    var result = points.filter(function (_, i) { return keep[i] })
    // Do not collapse a closed pen loop into a line or point.
    return same(points[0], points[points.length - 1]) && result.length < 4 ? points : result
  }

  // Parameter interval of a segment inside an axis-aligned rectangle.
  function boxInterval(a, b, box) {
    var low = 0, high = 1
    for (var axis = 0; axis < 2; axis++) {
      var delta = b[axis] - a[axis]
      if (Math.abs(delta) < 1e-14) {
        if (a[axis] < box[axis] || a[axis] > box[axis + 2]) return null
      } else {
        var t1 = (box[axis] - a[axis]) / delta
        var t2 = (box[axis + 2] - a[axis]) / delta
        low = Math.max(low, Math.min(t1, t2))
        high = Math.min(high, Math.max(t1, t2))
        if (high <= low) return null
      }
    }
    return [low, high]
  }

  function subtract(intervals, cut) {
    if (!cut) return intervals
    var result = []
    intervals.forEach(function (interval) {
      if (cut[1] <= interval[0] || cut[0] >= interval[1]) result.push(interval)
      else {
        if (cut[0] > interval[0]) result.push([interval[0], cut[0]])
        if (cut[1] < interval[1]) result.push([cut[1], interval[1]])
      }
    })
    return result
  }

  function diskInterval(a, b, cx, cy, radius) {
    var dx = b[0] - a[0], dy = b[1] - a[1], x = a[0] - cx, y = a[1] - cy
    var aa = dx * dx + dy * dy, bb = 2 * (x * dx + y * dy)
    var discriminant = bb * bb - 4 * aa * (x * x + y * y - radius * radius)
    if (discriminant <= 0) return null
    var root = Math.sqrt(discriminant)
    var low = Math.max(0, (-bb - root) / (2 * aa))
    var high = Math.min(1, (-bb + root) / (2 * aa))
    return high > low ? [low, high] : null
  }

  function visibleSegments(a, b, width, height, obstacles) {
    var bounds = boxInterval(a, b, [0, 0, width, height])
    var intervals = bounds ? [bounds] : []
    obstacles.forEach(function (obstacle) {
      if (!intervals.length) return
      var outer, inner
      if (obstacle.kind === 'rect') {
        outer = boxInterval(a, b, obstacle.outer)
        inner = boxInterval(a, b, obstacle.inner)
      } else {
        outer = diskInterval(a, b, obstacle.x, obstacle.y, obstacle.radius + obstacle.half)
        inner = diskInterval(a, b, obstacle.x, obstacle.y, Math.max(0, obstacle.radius - obstacle.half))
      }
      if (outer) {
        var cuts = subtract([outer], inner)
        cuts.forEach(function (cut) { intervals = subtract(intervals, cut) })
      }
    })
    return intervals.map(function (interval) {
      return interval.map(function (t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] })
    })
  }

  function SvgRecorder(p) {
    var recorder = this, rectMode = p.CORNER, currentPen = new Map(), obstacleKeys = new Set()
    recorder.paths = []
    recorder.obstacles = []
    recorder.sourceSegments = 0
    recorder.background = '#ffffff'
    recorder.p = p

    function wrap(name, capture) {
      var original = p[name]
      p[name] = function () {
        var result = original.apply(p, arguments)
        capture.apply(null, arguments)
        return result
      }
    }

    function style() {
      var context = p.drawingContext
      var matrix = context.getTransform()
      return { stroke: context.strokeStyle, width: context.lineWidth * Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c)) }
    }

    function obstacle(value) {
      var key = JSON.stringify(value)
      if (!obstacleKeys.has(key)) { obstacleKeys.add(key); recorder.obstacles.push(value) }
    }

    wrap('rectMode', function (mode) { rectMode = mode })
    wrap('background', function () {
      var color = p.color.apply(p, arguments)
      recorder.background = '#' + color.levels.slice(0, 3).map(function (value) { return Math.round(value).toString(16).padStart(2, '0') }).join('')
      recorder.paths = []
      recorder.obstacles = []
      recorder.sourceSegments = 0
      currentPen.clear()
      obstacleKeys.clear()
    })
    wrap('line', function (x1, y1, x2, y2) {
      var matrix = p.drawingContext.getTransform()
      var a = transformed(matrix, x1, y1), b = transformed(matrix, x2, y2)
      if (same(a, b)) return
      recorder.sourceSegments++
      var paint = style(), key = p.svgPen || 'default', path = currentPen.get(key)
      if (!path || path.stroke !== paint.stroke || path.width !== paint.width || !same(path.points[path.points.length - 1], a)) {
        path = { points: [a], stroke: paint.stroke, width: paint.width, closed: false }
        recorder.paths.push(path)
        currentPen.set(key, path)
      }
      append(path.points, b)
    })
    wrap('rect', function (x, y, width, height) {
      if (rectMode === p.CENTER) { x -= width / 2; y -= height / 2 }
      if (p.svgObstacle) {
        var half = p.drawingContext.lineWidth / 2
        obstacle({ kind: 'rect', outer: [x - half, y - half, x + width + half, y + height + half], inner: [x + half, y + half, x + width - half, y + height - half] })
        return
      }
      var matrix = p.drawingContext.getTransform(), paint = style()
      var points = [[x, y], [x + width, y], [x + width, y + height], [x, y + height]].map(function (point) { return transformed(matrix, point[0], point[1]) })
      recorder.paths.push({ points: points, stroke: paint.stroke, width: paint.width, closed: true })
      recorder.sourceSegments += 4
    })
    wrap('ellipse', function (x, y, width, height) {
      // Only circular, untransformed collision barriers use ellipse in these sketches.
      if (p.svgObstacle && width === height) obstacle({ kind: 'circle', x: x, y: y, radius: width / 2, half: p.drawingContext.lineWidth / 2 })
    })
  }

  SvgRecorder.prototype.serialize = function (title, options) {
    options = options || {}
    var width = this.p.width, height = this.p.height
    var plotter = options.mode !== 'artwork'
    var tolerance = Number.isFinite(options.tolerance) ? Math.max(0, options.tolerance) : 0.1
    var widthMm = options.widthMm > 0 ? options.widthMm : 210
    var penWidth = (options.penWidthMm > 0 ? options.penWidthMm : 0.3) * width / widthMm
    var obstacles = this.obstacles, seen = new Set(), exported = [], pointCount = 0
    this.paths.forEach(function (source) {
      var points = source.closed ? source.points.concat([source.points[0]]) : simplify(source.points, tolerance)
      var run = [], stroke = plotter ? '#000000' : source.stroke
      var lineWidth = plotter ? penWidth : source.width
      function flush() {
        if (run.length > 1) {
          var closed = run.length > 3 && same(run[0], run[run.length - 1])
          var vertices = closed ? run.slice(0, -1) : run
          var data = vertices.map(function (point, i) { return (i ? 'L' : 'M') + point.map(number).join(' ') }).join('') + (closed ? 'Z' : '')
          exported.push('<path d="' + data + '" fill="none" stroke="' + escapeXml(stroke) + '" stroke-width="' + number(lineWidth) + '" stroke-linecap="round" stroke-linejoin="round"/>')
          pointCount += vertices.length
        }
        run = []
      }
      for (var i = 1; i < points.length; i++) {
        var segments = visibleSegments(points[i - 1], points[i], width, height, obstacles)
        if (!segments.length) flush()
        segments.forEach(function (segment) {
          var a = segment[0], b = segment[1], aKey = pointKey(a), bKey = pointKey(b)
          if (aKey === bKey) return
          var key = stroke + ':' + number(lineWidth) + ':' + (aKey < bKey ? aKey + ':' + bKey : bKey + ':' + aKey)
          if (seen.has(key)) { flush(); return }
          seen.add(key)
          if (run.length && !same(run[run.length - 1], a)) flush()
          if (!run.length) run.push(a)
          append(run, b)
        })
      }
      flush()
    })
    this.lastExport = { inputSegments: this.sourceSegments, paths: exported.length, points: pointCount }
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="' + number(widthMm) + 'mm" height="' + number(widthMm * height / width) + 'mm" viewBox="0 0 ' + width + ' ' + height + '">\n' +
      '<title>' + escapeXml(title) + '</title>\n' +
      '<desc>Optimized pen paths. Simplification tolerance: ' + number(tolerance) + ' canvas pixels.</desc>\n' +
      (!plotter && options.background !== false ? '<rect width="' + width + '" height="' + height + '" fill="' + escapeXml(this.background) + '"/>\n' : '') +
      '<g id="drawing">\n' + exported.join('\n') + '\n</g>\n</svg>\n'
  }

  window.AlgorithmicSvgRecorder = SvgRecorder
})()
