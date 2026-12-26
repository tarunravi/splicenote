const $ = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)]
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const I = (n) => icons[n] || '',
  B = (a, t, i = '', c = 'icon', label = '') =>
    `<button data-action="${a}" class="${c}" aria-label="${esc(t)}" title="${esc(t)}">${I(i)}${label}</button>`
const gap = '<div class="grow"></div>',
  sep = '<div class="sep"></div>',
  pad = (n) => String(n).padStart(2, '0'),
  tc = (f) =>
    '00:' +
    pad(Math.floor(f / 1440)) +
    ':' +
    pad(Math.floor(f / 24) % 60) +
    ':' +
    pad(f % 24)
const titles = ['Film  /  The Last Lookout', 'Shorts  /  Still Waters']
const sources = [
  [
    'Blue hour',
    'Ridge line',
    'Fire lookout',
    'Lake crossing',
    'West forest',
    'Homeward',
  ],
  [
    'Morning light',
    'First breath',
    'Lotus study',
    'Still water',
    'Golden halo',
    'Night prayer',
  ],
]
const paints = {},
  img = (i, t = 0, part = 'full') =>
    (paints[[v, i, t, part]] ??= matte(v, i, t, part))
const at = (c, f) => c.a <= f && c.b > f
let v = 0,
  tab = 'Inspector',
  toolsOpen = false,
  bin = 'Media',
  zoom = 1,
  playing = false,
  before = false,
  toastId,
  drag,
  compare = false,
  query = '',
  folder = 'All assets'
function make(id, l, a, b, n, i = 0) {
  return {
    id,
    l,
    a: a * 24,
    b: b * 24,
    n,
    i,
    origin: a * 24,
    take: 0,
    Exposure: 0,
    Contrast: 106,
    Saturation: 114,
    Scale: 100,
    Opacity: 100,
    Gain: 0,
    notes: [],
    jobs: [],
  }
}
function project(k) {
  const names = sources[k],
    clips = names.map((n, i) =>
      make(i, 2, [0, 5, 10, 18, 23, 27][i], [5, 10, 18, 23, 27, 32][i], n, i),
    )
  const lanes = k
    ? [
        ['Breathe in', 1, 5],
        ['Be still', 6, 9],
        ['Let the water settle', 10, 17],
        ['Watch it clear', 19, 23],
        ['Begin again', 25, 31],
      ]
    : [
        ['The Last Lookout', 1, 5],
        ['North Cascades  •  1984', 19, 23],
        ['Field notes', 27, 31],
      ]
  lanes.forEach(([n, a, b]) => clips.push(make(clips.length, 0, a, b, n)))
  for (const [l, a, b, n, i] of [
    [1, 3, 7, k ? 'Ink wash' : 'Cloud render', 1],
    [1, 11, 16, k ? 'Halo • ink' : 'Mist pass', 2],
    [1, 22, 26, k ? 'Glints' : 'Distant light', 4],
    [3, 0, 9, 'VO • Opening'],
    [3, 10, 21, 'VO • Chapter 01'],
    [3, 22, 32, 'VO • Closing'],
    [4, 0, 17, k ? 'Temple air' : 'Lake wind'],
    [4, 17, 32, k ? 'Water' : 'Forest ambience'],
  ])
    clips.push(make(clips.length, l, a, b, n, i))
  clips[2].notes.push({
    a: 54,
    b: 102,
    text: k
      ? 'Keep the lotus outline. Let the sky cool.'
      : 'Try a cooler sky. Preserve the tower lights.',
    done: false,
  })
  return {
    clips,
    f: 12 * 24 + 8,
    id: 2,
    src: 2,
    mute: [],
    undo: [],
    redo: [],
    extra: [],
    gain: 0,
  }
}
let projects = [project(0), project(1)],
  p = projects[0]
const sel = () => p.clips.find((c) => c.id === p.id),
  end = () => Math.max(768, ...p.clips.map((c) => c.b)),
  pct = (f) => (100 * f) / end() + '%'
function snapshot() {
  let { undo, redo, ...s } = p
  return structuredClone(s)
}
function save() {
  session().epoch++
  p.undo.push(snapshot())
  p.redo = []
}
function historyStep(k) {
  if (!p[k].length) return
  p[k === 'undo' ? 'redo' : 'undo'].push(snapshot())
  session().epoch++
  Object.assign(p, p[k].pop())
  compare = false
  render()
  toast(k === 'undo' ? 'Undone' : 'Restored')
}
function toast(t) {
  clearTimeout(toastId)
  $('#toast').textContent = t
  toastId = setTimeout(() => ($('#toast').textContent = ''), 2400)
}
function chromeBar() {
  $('header').innerHTML =
    `<strong class="brand"><i></i>Splicenote</strong>${sep}${B('project', 'Switch sequence', '', '', '' + titles[v] + ' ' + I('chevron-down'))}<span class="badge">Prototype</span>${gap}${B('undo', 'Undo  ⌘Z', 'undo-2')}${B('redo', 'Redo', 'redo-2')}${sep}${B('toggleChat', 'Show or hide chat', 'message-square', document.body.classList.contains('quiet') ? 'soft' : 'active', 'Chat')}${B('help', 'Shortcuts', 'circle-help')}${B('export', 'Export review', 'upload', 'primary', 'Export')}`
  for (const k of ['undo', 'redo'])
    $('[data-action=' + k + ']').disabled = !p[k].length
  $('#vhead').innerHTML =
    `${I('clapperboard')} <b>Program</b>${gap}<small>${v ? '1080 × 1920' : '1920 × 1080'} &nbsp; · &nbsp; 24 fps</small>${sep}${B('adjust', 'Adjust clip', 'sliders-horizontal', toolsOpen ? 'active' : 'icon', 'Adjust')}${B('expand', 'Expand viewer', 'expand')}`
  $('#transport').innerHTML =
    `<time></time><div class="row">${B('prev', 'Previous edit', 'skip-back')}${B('back', 'Previous frame', 'chevrons-left')}${B('play', 'Play / pause  Space', playing ? 'pause' : 'play', 'soft')}${B('next', 'Next frame', 'chevrons-right')}${B('forward', 'Next edit', 'skip-forward')}</div><span class="mono dim">${tc(end())}</span>`
}
function library() {
  $('#media').innerHTML =
    `<div class="tabs">${['Media', 'Bins'].map((n) => B('bin' + n, n, '', bin === n ? 'chosen' : '', n)).join('')}${gap}${B('import', 'Import sample', 'plus')}</div><div class="library"><div class="pad"><div class="search">${I('search')}<input id="find" value="${esc(query)}" placeholder="Search media"></div><div class="row" style="margin:9px 0">${I('folder-open')}<b>${folder}</b>${gap}<small id="count"></small></div><div class="grid"></div></div></div><div class="row bottom"><small>${esc([...sources[v], ...p.extra][p.src])}</small>${gap}${B('insert', 'Insert on new overlay at playhead', 'arrow-down-to-line', 'soft', 'Insert')}</div>`
  $('#find').oninput = (e) => {
    query = e.target.value
    tiles()
  }
  tiles()
}
function tiles() {
  const a = [...sources[v], ...p.extra]
    .map((n, i) => ({ n, i }))
    .filter(
      ({ n, i }) =>
        n.toLowerCase().includes(query.toLowerCase()) &&
        (folder === 'All assets' || (folder === 'Renders' ? i % 2 : !(i % 2))),
    )
  $('#count').textContent = a.length + ' clips'
  $('.grid').innerHTML =
    bin === 'Bins'
      ? ['All assets', 'Originals', 'Renders']
          .map((n) => B('folder' + n, n, 'folder-open', 'soft', n))
          .join('')
      : a
          .map(
            ({ n, i }) =>
              `<button class="tile ${p.src === i ? 'current' : ''}" data-action="src${i}"><span class="thumb" style="background-image:url(${img(i)});background-size:${v ? 'contain' : 'cover'};background-repeat:no-repeat"><small>00:0${4 + (i % 5)}</small></span>${esc(n)}</button>`,
          )
          .join('') || '<small>No matches</small>'
}
function waveform(c) {
  let d = ''
  for (let i = 0; i < 240; i++) {
    const x = i + c.a / 9
    const syllable =
      (Math.sin(x * 0.043 + c.id) + Math.sin(x * 0.158) * 0.3 + 1.3) / 2.6
    const volume =
      c.l === 3
        ? 0.045 + Math.pow(syllable, 1.6) * 0.93
        : 0.18 + 0.16 * Math.sin(0.082 * x) ** 2
    const h = 1 + volume * (6 + 9 * Math.abs(Math.sin(x * 8.12)))
    d += 'M' + i + ' ' + (16 - h) + 'v' + 2 * h
  }
  return `<svg class="wave" viewBox="0 0 240 32" preserveAspectRatio="none"><path d="${d}" stroke="${c.l === 3 ? '#72dbb5' : '#6dceda'}" stroke-width=".82"/></svg>`
}
function timeline() {
  $('#tools').innerHTML =
    `${I('layers')}<b>${v ? 'Still Waters' : 'The Last Lookout'}</b><small> &nbsp; 01</small>${sep}${B('select', 'Select clip under playhead', 'mouse-pointer-2', 'active')}${B('left', 'Trim start to playhead  Q', 'panels-top-left')}${B('right', 'Trim end to playhead  W', 'crop')}${B('note', 'Add comment  M', 'message-square')}${gap}${B('ai', 'Shot request', 'sparkles', 'violet', 'Shot request')}${sep}${B('minus', 'Zoom out', 'zoom-out')}<small>${zoom}×</small>${B('plus', 'Zoom in', 'zoom-in')}`
  const lanes = [
      v ? 'Captions' : 'Titles',
      v ? 'Drawing' : 'Renders',
      'Picture',
      'Narration',
      'Ambience',
    ],
    ids = ['T1', 'V2', 'V1', 'A1', 'A2']
  const colors = [
    '#544071,#c3a3fa',
    '#413e79,#a5a1ff',
    '#2c517d,#8abaff',
    '#20483f,#5dd7aa',
    '#1c404b,#58b8c6',
  ]
  const heads = lanes
    .map(
      (n, l) =>
        `<div class="rail"><b>${ids[l]}</b>${n}${gap}${B('mute' + l, p.mute[l] ? 'Enable' : 'Disable', l > 2 ? (p.mute[l] ? 'volume-x' : 'volume-2') : p.mute[l] ? 'eye-off' : 'eye', p.mute[l] ? 'active' : 'icon')}</div>`,
    )
    .join('')
  let ticks = '',
    pins = ''
  for (let i = 0; i < end(); i += zoom === 1 ? 48 : 24)
    ticks += `<span class="${i % 96 ? 'minor' : 'major'}" style="left:${pct(i)}">${tc(i).slice(3, 8)}</span>`
  for (const c of p.clips)
    for (const n of c.notes)
      if (!n.done && n.b + c.origin > c.a && n.a + c.origin < c.b)
        pins += `<button class="pin" title="${esc(n.text)}" data-action="pin${c.id}" data-f="${Math.max(c.a, c.origin + n.a)}" style="left:${pct(Math.max(c.a, c.origin + n.a))};width:${pct(Math.min(c.b, c.origin + n.b) - Math.max(c.a, c.origin + n.a))}"></button>`
  const rows = lanes
    .map(
      (n, l) =>
        `<div class="lane" style="opacity:${p.mute[l] ? 0.34 : 1}">${p.clips
          .filter((c) => c.l === l)
          .map(
            (c) =>
              `<div class="clip lane-${l} ${p.id === c.id ? 'sel' : ''}" title="${esc(c.n)} · ${tc(c.a)} – ${tc(c.b)}" data-id="${c.id}" style="left:${pct(c.a)};width:${pct(c.b - c.a)};--fill:${colors[l].split(',')[0]};--edge:${colors[l].split(',')[1]}"><i class="handle"></i><b><span>${esc(c.n)}${c.take ? ' · B' : ''}</span>${l === 2 ? '<small>' + ((c.b - c.a) / 24).toFixed(1) + 's</small>' : ''}</b>${l === 2 ? `<div class="strip">${[0, 1, 2, 3, 4].map((step) => '<i style="background-image:url(' + img(c.i, c.take, v ? 'plate' : 'full') + ');background-position:' + (30 + step * 10) + '% center"></i>').join('')}</div>` : l > 2 ? waveform(c) : ''}<i class="handle right"></i></div>`,
          )
          .join('')}</div>`,
    )
    .join('')
  const scroll = $('#pan')?.scrollLeft || 0
  $('#tracks').innerHTML =
    `<div id="heads"><div class="rail"><time></time></div>${heads}</div><div id="pan"><div id="lanes" style="width:${zoom * 100}%;--tick:${pct(6)};--unit:${pct(48)}"><div class="lane ruler">${ticks}${pins}</div>${rows}<div id="needle"></div></div></div><div class="meter"><div class="scale">${['0', '-6', '-12', '-24', '-48', '∞'].map((t) => '<span>' + t + '</span>').join('')}</div><i></i><i></i></div>`
  $('#pan').scrollLeft = scroll
}

const current = (l) =>
  p.mute[l] ? null : p.clips.find((c) => c.l === l && at(c, p.f))
function frame() {
  all('time').forEach((x) => (x.textContent = tc(p.f)))
  $('#needle').style.left = pct(p.f)
  const c = current(2),
    o = current(1),
    title = current(0),
    s = sel(),
    j = s.jobs.at(-1)
  let level = [3, 4].reduce(
    (a, l) => a + (current(l) ? Math.max(0, 34 + current(l).Gain * 0.7) : 0),
    0,
  )
  all('.meter i').forEach((m, i) =>
    m.style.setProperty(
      '--level',
      Math.max(0, level * (0.91 + 0.08 * Math.sin(p.f + i))) + '%',
    ),
  )
  if ($('#attachTime')) $('#attachTime').textContent = tc(p.f)
  const stage = $('#stage'),
    pair = compare && s === c && j?.state === 'Ready' && validJob(c, j)
  stage.className = pair ? 'compare' : ''
  const key = [
    v,
    c?.id,
    c?.take,
    o?.id,
    title?.n,
    pair,
    pair && j.jobId,
    before,
    JSON.stringify([
      c?.Scale,
      c?.Exposure,
      c?.Contrast,
      c?.Saturation,
      c?.Opacity,
      o?.Opacity,
      o?.Scale,
      o?.take,
      o?.Exposure,
      o?.Contrast,
      o?.Saturation,
      o?.i,
      c?.i,
    ]),
  ].join('|')
  if (stage.dataset.key !== key) {
    stage.dataset.key = key
    const layer = (a, t, alpha) =>
      a
        ? `<img src="${img(a.i, t, v && a.l === 2 ? 'plate' : 'full')}" style="position:absolute;inset:0;opacity:${(alpha * a.Opacity) / 100};transform:scale(${a.Scale / 100});filter:${before ? 'none' : `brightness(${2 ** (a.Exposure / 100)}) contrast(${a.Contrast}%) saturate(${a.Saturation}%)`}">`
        : ''
    stage.innerHTML = (pair ? [c.take, j.take] : [c?.take])
      .map(
        (t, i) =>
          `<div class="frame ${v ? 'v' : ''}">${layer(pair && i ? { ...c, ...j.grade } : c, t, 1)}${o?.insert ? layer(o, o.take, 1) : o && v ? `<img class="ink" src="${img(2, 0, 'ink')}" style="position:absolute;inset:0;opacity:${o.Opacity / 100};transform:scale(${o.Scale / 100})">` : o ? `<div style="position:absolute;inset:0;transform:scale(${o.Scale / 100});background:linear-gradient(transparent 46%,#ffe1b333 60%,transparent 68%);opacity:${o.Opacity / 100}"></div>` : ''}${title ? `<div class="cap">${esc(title.n)}</div>` : ''}${pair || before ? `<div class="tag">${before ? 'Grade bypassed' : i ? 'Proposed' : 'Current'}</div>` : ''}</div>`,
      )
      .join('')
  }
  all('.frame img').forEach(
    (x) =>
      (x.style.scale = x.classList.contains('ink')
        ? 0.91 + 0.09 * Math.sin((Math.PI * (p.f - o.a)) / (o.b - o.a))
        : 1.02 + 0.018 * Math.sin(p.f / 69)),
  )
  displayReviewPins(c)
  if ($('#stamp')) $('#stamp').textContent = tc(p.f)
}
function slider(k, a, b) {
  return `<label><span>${k}</span><input type="range" aria-label="${k}" min="${a}" max="${b}" value="${sel()[k]}" data-prop="${k}"><output>${sel()[k]}${k === 'Gain' ? ' dB' : '%'}</output></label>`
}
function inspector() {
  document.body.classList.toggle('adjusting', toolsOpen)
  const c = sel(),
    audio = c.l > 2
  let body = `<div class="block"><div class="row">${I(audio ? 'audio-lines' : c.l ? 'film' : 'type')}<h3>${esc(c.n)}</h3>${gap}<span class="badge">${c.b - c.a} f</span></div><div class="row"><small class="mono">${tc(c.a)} &nbsp; → &nbsp; ${tc(c.b)}</small>${gap}${B('jump', 'Jump to shot', 'arrow-up-right')}</div></div>`
  if (tab === 'Inspector') {
    body += `<div class="block"><div class="row"><b>${audio ? 'Audio' : c.l === 0 ? 'Caption' : 'Transform'}</b>${gap}${B('reset', 'Reset properties', 'refresh-cw')}</div>${audio ? slider('Gain', -48, 12) : c.l === 0 ? `<textarea id="caption">${esc(c.n)}</textarea>${B('text', 'Apply text', '', 'soft', 'Apply text')}` : slider('Scale', 60, 145) + slider('Opacity', 0, 100)}</div>`
    if (c.l === 2 || c.insert)
      body += `<div class="block"><div class="row"><b>Color grade</b>${gap}${B('before', 'Toggle grade', 'split-square-horizontal', before ? 'active' : 'soft', before ? 'Show after' : 'Before')}</div>${slider('Exposure', -100, 100)}${slider('Contrast', 30, 170)}${slider('Saturation', 0, 180)}</div>`
    if (c.l === 2)
      body += `<div class="block"><div class="row">${I('sparkles')}<b>Take ${c.take ? 'B' : 'A'}</b>${gap}${B('ai', 'Direct this shot', 'chevron-right', 'violet', 'Direct shot')}</div></div>`
  } else if (tab === 'Notes') {
    body += `<div class="block"><div class="row"><time id="stamp">${tc(p.f)}</time>${gap}<select id="range"><option value="1">Frame</option><option value="24">1 second</option><option value="48">2 seconds</option><option value="96">4 seconds</option></select></div><textarea id="comment" maxlength="3000" rows="2" placeholder="Leave a note on this shot…"></textarea>${B('post', 'Add note', 'plus', 'primary', 'Add note')} ${c.l === 2 ? B('examplePin', 'Import a sample annotation from a Bloodshot review', '', 'soft', 'Try Bloodshot pin') : ''}</div>`
    body += c.notes
      .map((n, i) => {
        const a = c.origin + n.a,
          b = c.origin + n.b,
          out = b <= c.a || a >= c.b
        return `<div class="block"><div class="row">${B('seek' + i, 'Go to note', '', 'violet mono', tc(a) + (b - a > 1 ? ' – ' + tc(b).slice(6) : ''))}${gap}${B('done' + i, n.done ? 'Reopen' : 'Resolve', 'circle-check', n.done ? 'active' : 'icon')}</div><small>${out ? 'Outside cut' : a < c.a || b > c.b ? 'Partly trimmed' : n.done ? 'Resolved' : 'Open'} · Take ${n.take ? 'B' : 'A'}</small><p>${esc(n.text)}</p>${c.l === 2 ? B('use' + i, 'Use note', 'sparkles', 'soft', 'Request take') : ''}</div>`
      })
      .join('')
  }
  $('#side').innerHTML =
    '<div class="tabs">' +
    B(
      'tabInspector',
      'Inspector',
      'sliders-horizontal',
      tab === 'Inspector' ? 'chosen' : '',
      'Adjust',
    ) +
    B(
      'tabNotes',
      'Notes',
      'message-square',
      tab === 'Notes' ? 'chosen' : '',
      'Notes ' + c.notes.filter((n) => !n.done).length,
    ) +
    gap +
    B('library', 'Back to media', 'x') +
    '</div>' +
    body
  syncChat()
  all('[data-prop]').forEach((x) => {
    x.oninput = () => {
      if (!x.dataset.edit) {
        save()
        x.dataset.edit = 1
      }
      c[x.dataset.prop] = +x.value
      x.nextSibling.textContent = x.value + (audio ? ' dB' : '%')
      frame()
      chromeBar()
    }
    x.onchange = () => delete x.dataset.edit
  })
}
function render() {
  const y = $('.library')?.scrollTop || 0
  chromeBar()
  library()
  $('.library').scrollTop = y
  timeline()
  inspector()
  frame()
}
function focusClip(c) {
  p.id = c.id
  if (!at(c, p.f)) p.f = c.a
  compare = before = false
}
function trim(c, k, f) {
  const peers = p.clips.filter((x) => x.l === c.l && x !== c)
  if (k === 'a')
    c.a = Math.max(
      c.origin,
      ...peers.filter((x) => x.b <= c.a).map((x) => x.b),
      Math.min(f, c.b - 1),
    )
  else
    c.b = Math.min(
      (c.limit ??= c.b),
      ...peers.filter((x) => x.a >= c.b).map((x) => x.a),
      Math.max(f, c.a + 1),
    )
}
function pointer(e) {
  const r = $('#lanes').getBoundingClientRect()
  return Math.max(
    0,
    Math.min(end() - 1, Math.floor(((e.clientX - r.left) / r.width) * end())),
  )
}
document.onpointerdown = (e) => {
  if (!e.target.closest('#lanes') || e.target.closest('button')) return
  stop()
  const el = e.target.closest('.clip')
  if (el) {
    const c = p.clips.find((x) => x.id === +el.dataset.id)
    focusClip(c)
    if (e.target.matches('.handle')) {
      save()
      drag = e.target.matches('.right') ? 'b' : 'a'
    } else p.f = Math.min(c.b - 1, Math.max(c.a, pointer(e)))
    if (c.l !== 2) {
      tab = 'Inspector'
      toolsOpen = true
    }
    if (document.body.classList.contains('chatFocus') && toolsOpen)
      document.body.classList.remove('chatFocus')
  } else {
    drag = 'scrub'
    p.f = pointer(e)
  }
  timeline()
  inspector()
  frame()
}
document.onpointermove = (e) => {
  if (!drag) return
  let f = pointer(e)
  if (drag === 'scrub') p.f = f
  else {
    trim(sel(), drag, f)
    p.f = drag === 'a' ? sel().a : sel().b - 1
    timeline()
    inspector()
  }
  frame()
}
document.onpointerup = () => {
  if (drag) {
    drag = null
    chromeBar()
    frame()
    syncChat()
  }
}
let raf
function stop() {
  if (playing) {
    playing = false
    cancelAnimationFrame(raf)
    chromeBar()
    frame()
  }
}
function play() {
  if (playing) return stop()
  playing = true
  chromeBar()
  frame()
  let start = performance.now(),
    f = p.f
  function tick(t) {
    p.f = Math.max(f, f + Math.floor((t - start) * 0.024))
    if (zoom > 1) {
      const pan = $('#pan'),
        x = (pan.scrollWidth * p.f) / end()
      if (x < pan.scrollLeft || x > pan.scrollLeft + pan.clientWidth)
        pan.scrollLeft = x - 12
    }
    if (p.f >= end()) {
      p.f = 0
      return stop()
    }
    frame()
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
const dialog = $('dialog')
function modal(title, body) {
  dialog.innerHTML = `<div class="row"><h3>${title}</h3>${gap}${B('close', 'Close', 'x')}</div>${body}`
  if (!dialog.open) dialog.showModal()
}
function act(a, el) {
  const c = sel(),
    j = c.jobs.at(-1),
    idx = Number(a.match(/\d+$/)?.[0] || 0)
  if (a === 'play') return play()
  if (a === 'toggleChat') {
    if (voiceSession) finishVoice(false)
    document.body.classList.remove('chatFocus')
    document.body.classList.toggle('quiet')
    chromeBar()
    return
  }
  if (a === 'library') {
    toolsOpen = false
    tab = 'Inspector'
    render()
    return
  }
  if (a === 'adjust') {
    toolsOpen = !toolsOpen
    tab = 'Inspector'
    document.body.classList.remove('chatFocus')
    render()
    return
  }
  if (a.startsWith('tab') || a.startsWith('pin') || a === 'note') {
    toolsOpen = true
    document.body.classList.remove('chatFocus')
  }
  stop()
  if (a === 'close') return dialog.close()
  if (a === 'project')
    return modal(
      'Switch sequence',
      titles
        .map(
          (t, i) =>
            `<p>${B('project' + i, t, i === v ? 'check' : 'film', 'soft', t)} &nbsp; ${i ? '9:16' : '16:9'}</p>`,
        )
        .join(''),
    )
  if (a === 'help')
    return modal(
      'Design prototype',
      '<p>Space &nbsp; Play or pause<br>← → &nbsp; Step a frame<br>Q / W &nbsp; Trim head / tail to playhead<br>M &nbsp; Note on current picture<br>⌘ / Ctrl Z &nbsp; Undo · Shift to redo</p><p>Drag the ruler to scrub. Drag either clip edge to shorten it. Switch sequences in the title bar. Audio levels, takes and export are simulations. Reload resets both edits.</p>',
    )
  if (a === 'import')
    return modal(
      'Import a sample',
      '<p>Use an invented plate for this local session.</p>' +
        B('sample', 'Add plate', 'plus', 'primary', 'Add sample to media'),
    )
  if (a === 'export') {
    const notes = p.clips.flatMap((x) => x.notes).filter((n) => !n.done).length
    const jobs = p.clips.filter((x) =>
      ['Rendering', 'Ready'].includes(x.jobs.at(-1)?.state),
    ).length
    return modal(
      'Review export',
      `<p>${titles[v]}</p><div class="thumb" style="height:155px;background-image:url(${img(current(2)?.i ?? 2, current(2)?.take)});background-size:contain;background-repeat:no-repeat"></div><p>${v ? '1080 × 1920' : '1920 × 1080'} · 24 fps · ${tc(end())}<br>H.264 · Rec.709 · Stereo 48 kHz<br>${notes} open notes · ${jobs} pending takes excluded<br>${p.mute.filter(Boolean).length} disabled tracks</p><p>Local simulation. No file will be encoded.</p>${B('proof', 'Simulate export', 'upload', 'primary', 'Simulate export')}`,
    )
  }
  if (a === 'proof')
    return modal(
      'Export simulation complete',
      '<p>Review copy · ' +
        tc(end()) +
        ' · No media written.</p>' +
        B('close', 'Back', '', 'primary', 'Back to edit'),
    )
  if (a === 'expand') return document.body.classList.toggle('viewer')
  if (a === 'undo' || a === 'redo') return historyStep(a)
  if (a.startsWith('project')) {
    dialog.close()
    v = idx
    p = projects[v]
    toolsOpen = false
    zoom = 1
    folder = 'All assets'
    bin = 'Media'
    query = ''
    compare = before = false
    tab = 'Inspector'
  }
  if (a === 'sample') {
    toolsOpen = false
    dialog.close()
    save()
    p.src = 6 + p.extra.length
    p.extra.push('Plate ' + pad(p.extra.length + 1))
    folder = 'All assets'
    bin = 'Media'
    query = ''
  }
  if (a.startsWith('bin')) bin = a.slice(3)
  if (a.startsWith('folder')) {
    folder = a.slice(6)
    bin = 'Media'
    query = ''
  }
  if (a.startsWith('src')) p.src = idx
  let insertion = p.f
  if (a === 'gap') {
    dialog.close()
    const start = p.clips
      .filter((c) => c.l === 1)
      .map((c) => c.b)
      .sort((x, y) => x - y)
      .find(
        (f) =>
          f >= p.f &&
          f + 72 <= end() &&
          !p.clips.some((c) => c.l === 1 && c.a < f + 72 && c.b > f),
      )
    if (start === undefined)
      return toast('No later gap · choose an earlier time')
    insertion = start
    a = 'insert'
  }
  if (a === 'insert') {
    toolsOpen = false
    const start = insertion,
      stop = Math.min(start + 72, end())
    if (p.clips.some((x) => x.l === 1 && x.a < stop && x.b > start))
      return modal(
        'V2 is occupied',
        '<p>Keep the existing overlay and insert three seconds in the next available gap.</p>' +
          B(
            'gap',
            'Insert in next gap',
            'arrow-down-to-line',
            'primary',
            'Insert in next gap',
          ),
      )
    save()
    const x = make(
      p.clips.length,
      1,
      start / 24,
      stop / 24,
      [...sources[v], ...p.extra][p.src],
      p.src,
    )
    x.insert = true
    p.clips.push(x)
    focusClip(x)
    tab = 'Inspector'
    toast('Inserted on V2 · timing preserved')
  }
  if (a.startsWith('mute')) {
    save()
    p.mute[idx] = !p.mute[idx]
  }
  if (a === 'plus' || a === 'minus')
    zoom = Math.max(1, Math.min(4, zoom * (a === 'plus' ? 2 : 0.5)))
  if (a === 'back' || a === 'next')
    p.f = Math.max(0, Math.min(end() - 1, p.f + (a === 'back' ? -1 : 1)))
  if (a === 'prev' || a === 'forward') {
    const points = p.clips.filter((x) => x.l === 2).map((x) => x.a)
    p.f =
      a === 'prev'
        ? Math.max(0, ...points.filter((f) => f < p.f))
        : Math.min(end() - 1, ...points.filter((f) => f > p.f))
  }
  if (a === 'left' || a === 'right') {
    if (!at(c, p.f)) return toast('Place playhead inside the selection')
    save()
    trim(c, a === 'left' ? 'a' : 'b', p.f)
    if (a === 'right') p.f = c.b - 1
  }
  if (a === 'select' || a === 'ai' || a === 'note') {
    if (!current(2)) return toast('Choose a visible picture frame')
    focusClip(current(2))
    tab = a === 'note' ? 'Notes' : 'Inspector'
    if (a === 'ai') {
      toolsOpen = false
      openChat()
      render()
      $('#message').focus()
      return
    }
  }
  if (a.startsWith('tab')) {
    tab = a.slice(3)
    compare = before = false
  }
  if (a === 'jump') p.f = c.a
  if (a === 'reset') {
    save()
    Object.assign(c, {
      Scale: 100,
      Opacity: 100,
      Exposure: 0,
      Contrast: 100,
      Saturation: 100,
      Gain: 0,
    })
    before = false
  }
  if (a === 'text' && $('#caption').value.trim()) {
    save()
    c.n = $('#caption').value.trim()
  }
  if (a === 'before') {
    if (!at(c, p.f)) p.f = c.a
    before = !before
  }
  if (a.startsWith('pin')) {
    p.f = +el.dataset.f
    focusClip(p.clips.find((x) => x.id === idx))
    tab = 'Notes'
  }
  if (a === 'examplePin') return sampleReview()
  if (a === 'post') {
    if (!at(c, p.f)) return toast('Move inside the selected clip')
    const text = $('#comment').value.trim()
    if (!text) return toast('Write a note first')
    if (!addMarker(c, text, Number($('#range').value))) return
  }
  if (a.startsWith('done')) {
    save()
    c.notes[idx].done = !c.notes[idx].done
  }
  if (a.startsWith('seek')) {
    const n = c.notes[idx]
    if (c.origin + n.a >= c.b || c.origin + n.b <= c.a)
      return toast('Outside cut · extend this edge')
    p.f = Math.max(c.a, c.origin + n.a)
  }
  if (a.startsWith('use')) {
    openChat()
    return ask(c.notes[idx].text, c.notes[idx])
  }
  if (a === 'compare' || a === 'accept' || a === 'reject') {
    if (!j || j.state !== 'Ready') return
    if (a !== 'reject' && !validJob(c, j))
      return toast('Shot changed · request a new proposal')
    if (a === 'compare') {
      if (
        p.mute[2] ||
        (p.clips.some(
          (x) => x.l === 1 && x.insert && at(x, at(c, p.f) ? p.f : c.a),
        ) &&
          !p.mute[1])
      )
        return toast('Show V1 and hide the inserted overlay to compare')
      if (!at(c, p.f)) p.f = c.a
      compare = !compare
      before = false
    } else {
      save()
      compare = false
      j.state = a === 'accept' ? 'Accepted' : 'Rejected'
      if (a === 'accept') {
        c.take = j.take
        Object.assign(c, j.grade)
        if (j.note) j.note.done = true
      }
      toast(j.state + ' · Undo available')
    }
  }
  render()
  if (a === 'note') $('#comment').focus()
  if (
    a.startsWith('tab') ||
    a === 'ai' ||
    a.startsWith('use') ||
    a.startsWith('pin') ||
    a.startsWith('project')
  )
    $('#side').scrollTop = 0
  if (a === 'plus' || a === 'minus')
    $('#pan').scrollLeft = $('#pan').clientWidth * ((zoom * p.f) / end() - 0.5)
}
document.onclick = (e) => {
  const chatAction = e.target.closest('[data-chat]')
  if (chatAction) return chatClick(chatAction.dataset.chat)
  const el = e.target.closest('[data-action]')
  if (el) act(el.dataset.action, el)
}
document.onkeydown = (e) => {
  if (voiceSession && e.key === 'Escape') return finishVoice(false)
  if (!dialog.open && e.key === 'Escape' && session().commenting)
    return toggleComment()
  if (e.key === 'Escape') document.body.classList.remove('viewer')
  if (
    e.key === 'Escape' &&
    !dialog.open &&
    document.body.classList.contains('chatFocus')
  ) {
    document.body.classList.remove('chatFocus')
    syncChat()
    return
  }
  if (dialog.open || e.target.matches('input,textarea,select')) return
  const a =
    (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z'
      ? e.shiftKey
        ? 'redo'
        : 'undo'
      : {
          ' ': 'play',
          arrowleft: 'back',
          arrowright: 'next',
          m: 'note',
          q: 'left',
          w: 'right',
        }[e.key.toLowerCase()]
  if (a) {
    e.preventDefault()
    act(a)
  }
}
render()
