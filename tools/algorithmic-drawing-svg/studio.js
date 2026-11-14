(function () {
  'use strict'

  var settings = document.getElementById('settings')
  var sketch = document.getElementById('sketch')
  var state = document.getElementById('state')
  var pause = document.getElementById('pause')
  var status = document.getElementById('status')
  var exportSettings = document.getElementById('export-settings')
  var exportMode = document.getElementById('export-mode')
  var current
  var paused = false
  var activeSketch

  function updateSettings() {
    document.getElementById('state-setting').hidden = sketch.value !== 'collision'
    document.getElementById('pen-setting').hidden = sketch.value !== 'plotter'
    document.getElementById('hint').textContent = sketch.value === 'collision'
      ? 'Click the collision drawing to cycle through its six starting patterns.'
      : sketch.value === 'squares'
        ? 'Move your pointer over the drawing to change the density of the squares.'
        : 'Watch the pens draw. Export at any point, or enable all squares at once and restart.'
  }

  function setPaused(value) {
    paused = value
    if (paused) current.p.noLoop()
    else current.p.loop()
    pause.textContent = paused ? 'Resume' : 'Pause'
    pause.setAttribute('aria-pressed', String(paused))
    status.textContent = paused ? 'Paused' : 'Drawing…'
  }

  function updateExportSettings() {
    var plotter = exportMode.value === 'plotter'
    document.getElementById('background-setting').hidden = plotter
    document.getElementById('pen-width-setting').hidden = !plotter
    document.getElementById('pen-width').disabled = !plotter
  }

  function start() {
    if (!settings.reportValidity()) return
    if (current) current.p.remove()
    activeSketch = sketch.value
    current = window.AlgorithmicDrawing.create({
      sketch: activeSketch,
      width: Number(document.getElementById('width').value),
      height: Number(document.getElementById('height').value),
      state: Number(state.value),
      singlePen: !document.getElementById('parallel').checked,
      onStateChange: function (value) { state.value = String(value) }
    })
    setPaused(false)
    updateSettings()
  }

  settings.addEventListener('submit', function (event) {
    event.preventDefault()
    start()
  })
  sketch.addEventListener('change', start)
  pause.addEventListener('click', function () { setPaused(!paused) })
  exportMode.addEventListener('change', updateExportSettings)
  exportSettings.addEventListener('submit', function (event) {
    event.preventDefault()
    if (!exportSettings.reportValidity()) return
    // Serialization is synchronous, so no extra animation frame changes this snapshot.
    var title = 'Algorithmic Drawing — ' + activeSketch
    var svg = current.recorder.serialize(title, {
      mode: exportMode.value,
      tolerance: Number(document.getElementById('simplification').value),
      widthMm: Number(document.getElementById('export-width').value),
      penWidthMm: Number(document.getElementById('pen-width').value),
      background: document.getElementById('export-background').checked
    })
    var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    var url = URL.createObjectURL(blob)
    var anchor = document.createElement('a')
    var timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    anchor.href = url
    anchor.download = 'algorithmic-drawing-' + activeSketch + '-' + exportMode.value + '-' + timestamp + '.svg'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(function () { URL.revokeObjectURL(url) }, 1000)
    var stats = current.recorder.lastExport
    status.textContent = 'SVG exported: ' + stats.paths.toLocaleString() + ' paths, ' + stats.points.toLocaleString() + ' points (' + Math.max(1, Math.round(blob.size / 1024)) + ' KB)'
  })

  if (typeof window.p5 !== 'function') {
    status.textContent = 'Could not load p5.js. Keep this folder inside the portfolio repository.'
    settings.querySelector('button').disabled = true
    pause.disabled = true
    document.getElementById('export').disabled = true
    return
  }
  updateExportSettings()
  start()
})()
