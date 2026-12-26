// Invented matte paintings. Seeded contours keep the drawing identical between takes.
function matte(vertical, shot, take, part = 'full') {
  const c = document.createElement('canvas'),
    w = (c.width = vertical ? 630 : 1280),
    h = (c.height = vertical ? 1120 : 720)
  const g = c.getContext('2d'),
    pi = Math.PI,
    sin = Math.sin,
    cos = Math.cos
  let seed = 400 + shot * 261
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function path(col, pts, stroke = 0) {
    g.beginPath()
    for (const p of pts) g.lineTo(...p)
    if (stroke) {
      g.strokeStyle = col
      g.lineWidth = stroke
      g.stroke()
    } else {
      g.fillStyle = col
      g.fill()
    }
  }
  function disk(x, y, r, col, stroke = 0) {
    g.beginPath()
    g.arc(x, y, r, 0, 2 * pi)
    if (stroke) {
      g.strokeStyle = col
      g.lineWidth = stroke
      g.stroke()
    } else {
      g.fillStyle = col
      g.fill()
    }
  }
  function gradient(y, end, ...colors) {
    let b = g.createLinearGradient(0, y, 0, end)
    colors.forEach((v, i) => b.addColorStop(i / (colors.length - 1), v))
    return b
  }
  function rect(x, y, W, H, col) {
    g.fillStyle = col
    g.fillRect(x, y, W, H)
  }
  const night = (shot % 3 === 0) !== !!take,
    gold = '#ffd88b'
  const sky = night
    ? ['#132441', '#746684', '#ffb279']
    : ['#376080', '#f28e67', '#ffcf86']
  rect(0, 0, w, h, gradient(0, h * 0.59, ...sky))
  const sx = vertical ? 315 : 870 - shot * 113,
    sy = vertical ? 410 : 220 + shot * 16
  let glow = g.createRadialGradient(sx, sy, 30, sx, sy, 420)
  glow.addColorStop(0, '#ffe7829c')
  glow.addColorStop(1, '#ffca8800')
  rect(0, 0, w, h, glow)
  disk(sx, sy, vertical ? 165 : 80, '#ffefba')
  for (let j = 0; j < 55; j++) {
    const x = rand() * w,
      y = rand() * h * 0.42,
      l = rand() * 300
    path('#ffdeb428', [
      [x - l, y],
      [x, y - rand() * 11],
      [x + l * 0.7, y + 3],
      [x + 25, y + 3],
    ])
  }
  const water = vertical ? 740 : 490
  for (let i = 0; i < 5; i++) {
    const base = water - 190 + i * 43
    let noise = 0,
      pts = []
    for (let x = 0; x <= w; x++) {
      noise = noise * 0.975 + rand() * 6 - 3
      let y =
        base +
        noise * 0.55 +
        sin(x / 62 + i + shot) * 15 +
        sin(x / 173 + i * 4 + shot) * 35 +
        sin(x / 17) * 4
      y -= Math.pow(Math.abs(x / w - 0.5) * 2, 2) * (i * 32 + 35)
      if (i === 1) y -= 108 * Math.max(0, 1 - Math.abs(x - w * 0.23) / 158)
      pts.push([x, Math.min(water, y)])
    }
    path(['#cf7d6e', '#97596a', '#714f60', '#37475b', '#173644'][i], [
      [0, water],
      ...pts,
      [w, water],
    ])
    for (let x = 0; x < w - 10; x += 3) {
      const y = pts[x][1],
        d = rand() * 50
      if (i < 3 && pts[x + 9][1] > y)
        path('#ffca8c44', [
          [x, y],
          [x + 9, pts[x + 9][1]],
          [x + d, y + d * 0.85],
        ])
      if (i > 2) {
        const t = rand() * i * 3
        path(i === 3 ? '#37475b' : '#173644', [
          [x - 2, y + 4],
          [x, y - t],
          [x + 3, y + 4],
        ])
      }
    }
  }
  g.save()
  g.translate(0, water * 2)
  g.scale(1, -1)
  g.drawImage(c, 0, 0, w, water, 0, 0, w, water)
  g.restore()
  rect(0, water, w, h - water, gradient(water, h, '#ffa881a1', '#153348cd'))
  for (let j = 0; j < 1700; j++) {
    const x = rand() * w,
      y = water + rand() * (h - water)
    rect(
      x,
      y,
      rand() * 43,
      rand() * 2,
      Math.abs(x - sx) < rand() * 145 ? '#ffe28e99' : '#fad6b326',
    )
  }
  function pine(x, y, H, col) {
    rect(x - H * 0.013, y - H, H * 0.024, H, col)
    for (let i = 0; i < 43; i++) {
      let f = i / 51,
        l = H * (0.02 + f * 0.18) * (0.56 + rand() * 0.65),
        b = y - H + H * f
      for (let s of [-1, 1])
        path(col, [
          [x, b - H * 0.08],
          [x + s * l, b + H * 0.08],
          [x + s * l * 0.4, b + H * 0.055],
          [x + s * l * 0.72, b + H * 0.09],
          [x, b + H * 0.06],
        ])
    }
  }
  if (!vertical) {
    for (let s of [-1, 1])
      for (let i = 0; i < 190; i++) {
        let a = rand(),
          x = (s === 1 ? w : 0) - s * a * (s === 1 ? 295 : 610),
          y = h - 145 + 100 * a + 23 * sin(a * 9)
        path('#0c2330', [
          [x, y],
          [x + 25, y + 6],
          [x + 55, h],
          [x - 10, h],
        ])
        pine(x, y + 14, rand() * 230 * (1 - a) + 12, '#0c2330')
      }
    // A little fire tower above the lake
    g.save()
    if (shot !== 2 && shot !== 5) g.translate(-900, 0)
    g.translate(343 + shot * 11, 590)
    const ink = '#102531'
    for (let s of [-1, 1]) {
      path(
        ink,
        [
          [s * 21, -133],
          [s * 36, 37],
        ],
        6,
      )
      path(
        ink,
        [
          [s * 23, -122],
          [-s * 29, -51],
          [s * 34, 13],
        ],
        3,
      )
    }
    rect(-48, -141, 96, 8, ink)
    rect(-32, -179, 64, 40, ink)
    for (let j = 0; j < 5; j++)
      rect(-28 + j * 12, -171, 9, 19, j < 2 ? '#d67d48' : '#ffdc79')
    path(ink, [
      [-43, -178],
      [0, -196],
      [41, -178],
    ])
    rect(-14, -229, 2, 50, ink)
    rect(-48, -157, 96, 2, ink)
    for (let i = -48; i <= 48; i += 8) rect(i, -157, 2, 17, ink)
    g.restore()
    for (let i = 0; i < 25; i++)
      pine(rand() * 520, 750, rand() * 128 + 44, '#091a25')
    pine(72, 721, 437, '#091a25')
    pine(1199, 740, 332, '#091a25')
    for (let j = 0; j < 7; j++) {
      let x = sx + 112 + rand() * 125,
        y = sy - 70 + rand() * 90
      path(
        '#352838',
        [
          [x - 10, y - 5],
          [x - 4, y - 4],
          [x, y],
          [x + 5, y - 6],
          [x + 11, y - 7],
        ],
        2,
      )
    }
  } else if (part !== 'plate') {
    if (part === 'ink') g.clearRect(0, 0, w, h)
    g.save()
    g.translate(315, 419)
    for (let radius of [174, 180, 213, 218, 255]) disk(0, 0, radius, gold, 1.4)
    for (let i = 0; i < 72; i++) {
      g.rotate(pi / 36)
      path(
        gold,
        [
          [0, 180],
          [6, 195],
          [0, 211],
          [-6, 195],
          [0, 180],
        ],
        1.5,
      )
      disk(0, 230, 3, gold)
      path(
        gold,
        [
          [0, 239],
          [0, i % 3 ? 254 : 292],
        ],
        1,
      )
    }
    g.restore()
    for (let i = 0; i < 6; i++) disk(315, 766, 42 + i * 15, '#ffde9988', 2)
    g.save()
    g.translate(315, 751)
    for (let i of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) {
      g.save()
      g.rotate(i * 0.327)
      g.beginPath()
      g.moveTo(0, 0)
      g.bezierCurveTo(-98, -68, -57, -159, 0, -241)
      g.bezierCurveTo(57, -159, 98, -68, 0, 0)
      g.fillStyle = gradient(-230, 0, '#ffe2ab', '#df5954', '#681c45')
      g.fill()
      g.strokeStyle = '#5e2340'
      g.lineWidth = 4
      g.stroke()
      for (let j = -3; j <= 3; j++) {
        g.beginPath()
        g.moveTo(0, -2)
        g.quadraticCurveTo(33 * j, -115, 0, -231)
        g.strokeStyle = '#ffdbaa99'
        g.lineWidth = 1.3
        g.stroke()
      }
      g.restore()
    }
    g.restore()
    if (part === 'ink') return c.toDataURL()
    rect(0, 790, w, 330, gradient(790, h, '#15173500', '#0b1127'))
  }
  if (part === 'plate')
    rect(0, 790, w, 330, gradient(790, h, '#15173500', '#0b1127'))
  if (!vertical && shot !== 2) {
    const [x, y, z] = [
      [0, 155, 0.64],
      [250, 40, 0.67],
      [0, 0, 1],
      [280, 340, 0.5],
      [0, 330, 0.5],
      [155, 299, 0.48],
    ][shot % 6]
    g.drawImage(c, x, y, w * z, h * z, 0, 0, w, h)
  }
  const data = g.getImageData(0, 0, w, h)
  for (let i = 0; i < data.data.length; i += 4) {
    let v = (rand() - 0.5) * 20
    for (let j = 0; j < 3; j++) data.data[i + j] += v
  }
  g.putImageData(data, 0, 0)
  return c.toDataURL('image/jpeg', 0.93)
}
