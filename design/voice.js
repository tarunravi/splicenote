// A visualization of interim text and normalized levels supplied by the host.
// It owns no microphone, transcription service, or recording.
window.startVoiceMotion = function startVoiceMotion(container) {
  const root = document.createElement('div')
  root.className = 'voice-motion'
  root.innerHTML = [
    '<canvas aria-hidden="true"></canvas>',
    '<div class="voice-words" role="status" aria-atomic="true" dir="auto"></div>',
    '<span class="voice-clock" role="timer"></span>',
  ].join('')
  container.append(root)
  const canvas = root.querySelector('canvas')
  const words = root.querySelector('.voice-words')
  const clock = root.querySelector('.voice-clock')
  const ctx = canvas.getContext('2d')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const start = performance.now()
  let previous = '',
    level = null,
    amplitude = 0.5
  let width, height, ridgeX, ridgeY
  let frame,
    lastPaint = 0,
    destroyed = false
  const flights = []

  // A single soft sprite keeps the matrix crisp without a shadow pass per dot.
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 40
  const g = sprite.getContext('2d')
  const halo = g.createRadialGradient(20, 20, 0, 20, 20, 20)
  halo.addColorStop(0, '#ffffff')
  halo.addColorStop(0.22, '#f4edff')
  halo.addColorStop(0.3, '#d5bdffbb')
  halo.addColorStop(0.44, '#b495ff50')
  halo.addColorStop(1, '#9868fa00')
  g.fillStyle = halo
  g.fillRect(0, 0, 40, 40)
  function dot(x, y, size, alpha) {
    ctx.globalAlpha = Math.min(1, alpha)
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size)
  }

  function paint(now) {
    const dt = Math.max(0, now - lastPaint)
    lastPaint = now
    if (!width) return
    const t = reduced.matches ? 0 : (now - start) / 1000
    const { sin, cos, exp } = Math
    // The offline demo supplies no metering. An explicit zero always means quiet.
    const target =
      level ??
      0.55 + 0.21 * sin(t * 6) + 0.16 * sin(t * 13) + 0.08 * cos(t * 19)
    amplitude = reduced.matches
      ? target
      : amplitude +
        (target - amplitude) * (1 - exp(-dt / (target > amplitude ? 55 : 135)))
    ctx.clearRect(0, 0, width, height)
    const spread = Math.min(410, width * 0.96)
    const center =
      width / 2 + spread * (0.085 * sin(t * 2.6) + 0.045 * sin(t * 4.7))
    const floor = height - 8
    ridgeX = center
    ridgeY = floor
    for (let x = 5; x < width - 3; x += 4.4) {
      const offset = (x - center) / spread
      const edge = Math.min(1, x / 35, (width - x) / 35)
      const swell = exp(-offset * offset * 24)
      const peak =
        swell * (0.8 + 0.2 * cos(offset * 29 - t * 5)) +
        0.25 *
          exp(-offset * offset * 10) *
          (0.5 + 0.5 * cos(offset * 41 + t * 8))
      const h = edge * (1.6 + 49 * amplitude * peak)
      if (floor - h < ridgeY) {
        ridgeY = floor - h
        ridgeX = x
      }
      for (let y = 0; y < h + 3.5; y += 4.4) {
        const grain =
          0.5 + 0.5 * sin(x * 3.8 + 1.2 * cos(y * 8 + t * 5) + y * 1.9 + 4 * t)
        const bright = (0.25 + 0.75 * grain) * Math.min(1, (h + 3.5 - y) / 5)
        dot(
          x,
          floor - y,
          5 + 4.5 * bright,
          edge * bright * (0.33 + 0.95 * amplitude + 0.26 * swell),
        )
      }
    }

    // Each partial launches a short, tapering spray towards its rendered text.
    while (flights.length && now - flights[0].at > 440) flights.shift()
    for (const f of flights) {
      for (let i = 0; i < 28; i++) {
        const p = (now - f.at - i * 4.3) / 315
        if (p < 0 || p >= 1) continue
        const arc = 4 * p * (1 - p)
        const x = f.x + (f.toX - f.x) * p + sin(i * 3.4) * (6 + 7 * arc)
        const y = f.y + (f.toY - f.y) * p - arc * (15 + 7 * sin(i * 5))
        dot(x, y, 5 + 2 * sin(i * 11), 0.94 * sin(p * Math.PI))
      }
    }
    ctx.globalAlpha = 1
  }

  function resize() {
    width = root.clientWidth
    height = root.clientHeight
    const scale = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    flights.length = 0
    words.scrollTop = words.scrollHeight
    paint(performance.now())
  }

  function update(text, nextLevel = null) {
    if (destroyed) return
    level = Number.isFinite(nextLevel)
      ? Math.min(1, Math.max(0, nextLevel))
      : null
    if (reduced.matches) paint(performance.now())
    if (text === previous) return
    previous = text
    // Replace, rather than append, so a recognizer can revise earlier words.
    const tail = text.match(/\S+\s*$/u)?.[0]
    if (!tail || reduced.matches) words.textContent = text
    else {
      const arrival = document.createElement('span')
      arrival.className = 'voice-arrival'
      arrival.textContent = tail
      words.replaceChildren(text.slice(0, -tail.length), arrival)
    }
    words.scrollTop = words.scrollHeight
    if (words.lastElementChild && width) {
      const box = root.getBoundingClientRect()
      const end = Array.from(words.lastElementChild.getClientRects()).at(-1)
      if (!end || !box.width || !box.height) return
      flights.push({
        at: performance.now(),
        x: ridgeX,
        y: ridgeY,
        toX:
          ((end.right - box.left - Math.min(7, end.width / 2)) * width) /
          box.width,
        toY: (((end.top + end.bottom) / 2 - box.top) * height) / box.height,
      })
      if (flights.length > 3) flights.shift()
    }
  }

  function tick(now) {
    if (now - lastPaint >= 15) paint(now)
    frame = requestAnimationFrame(tick)
  }
  function resetMotion() {
    cancelAnimationFrame(frame)
    resize()
    if (!reduced.matches) frame = requestAnimationFrame(tick)
  }
  function showTime() {
    const seconds = Math.floor((performance.now() - start) / 1000)
    clock.textContent =
      Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  }
  showTime()
  const timer = setInterval(showTime, 1000)
  // ResizeObserver fires once on attachment even after the synchronous layout.
  // Preserve an in-flight first word when that callback reports the same size.
  const observer = new ResizeObserver(() => {
    if (root.clientWidth !== width || root.clientHeight !== height) resize()
  })
  observer.observe(root)
  reduced.addEventListener('change', resetMotion)
  resetMotion()
  return {
    update,
    destroy() {
      destroyed = true
      cancelAnimationFrame(frame)
      clearInterval(timer)
      observer.disconnect()
      reduced.removeEventListener('change', resetMotion)
      root.remove()
    },
  }
}
