// Design lab only. One host API coordinates UI, local suggestions and opt-in adapters.
const sessions = [
  { history: [], draft: '', epoch: 0 },
  { history: [], draft: '', epoch: 0 },
]
let endpoint = '',
  proposalId = 0,
  paintedProject = -1
const session = () => sessions[v]
const clipRef = (c) =>
  [
    v,
    c.id,
    c.a,
    c.b,
    c.i,
    c.take,
    c.n,
    c.Scale,
    c.Opacity,
    c.Saturation,
    c.Exposure,
    c.Contrast,
  ].join('|')
// An echo of prior pixel values is insufficient to authorize late responses after undo.
const revision = (c) => session().epoch + '/' + clipRef(c)
function validJob(c, j) {
  return j.base === clipRef(c) && j.a === c.a && j.b === c.b
}
function readState() {
  const c = sel()
  return {
    version: 1,
    sequence: v,
    name: titles[v],
    fps: 24,
    frame: p.f,
    end: end(),
    selected: c.id,
    base: revision(c),
    sources: [...sources[v], ...p.extra],
    playing,
    tracks: ['T1', 'V2', 'V1', 'A1', 'A2'].map((id, i) => ({
      id,
      disabled: !!p.mute[i],
    })),
    clips: p.clips.map((x) => ({
      id: x.id,
      track: x.l,
      label: x.n,
      scale: x.Scale,
      opacity: x.Opacity,
      gain: x.Gain,
      in: x.a,
      out: x.b,
      take: x.take,
      grade: {
        Exposure: x.Exposure,
        Contrast: x.Contrast,
        Saturation: x.Saturation,
      },
      notes: x.notes.map((n) => ({
        ...(n.pin ? { pin: { ...n.pin } } : {}),
        in: n.a + x.origin,
        out: n.b + x.origin,
        done: n.done,
        text: n.text,
      })),
      proposals: x.jobs.map((j) => ({
        id: j.jobId,
        state: j.state,
        stale: !validJob(x, j),
      })),
    })),
  }
}
function gradeChange(input) {
  const limits = {
    Exposure: [-100, 100],
    Contrast: [30, 170],
    Saturation: [0, 180],
  }
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    !Object.keys(input).length
  )
    throw Error('Missing grade')
  const grade = {}
  for (const [key, num] of Object.entries(input)) {
    if (
      !Object.hasOwn(limits, key) ||
      !Number.isInteger(num) ||
      num < limits[key][0] ||
      num > limits[key][1]
    )
      throw Error('Invalid grade')
    grade[key] = num
  }
  return grade
}
function attach(c) {
  return { id: c.id, name: c.n, at: Math.max(c.a, Math.min(c.b - 1, p.f)) }
}
function createProposal(base, plan, prompt, note) {
  const c = sel()
  if (base !== revision(c) || c.l !== 2)
    throw Error('Select the original, unchanged V1 shot and try again.')
  if (!['alternate', 'grade'].includes(plan?.kind))
    throw Error('Unrecognized proposal')
  const grade = plan.kind === 'grade' ? gradeChange(plan.values) : {}
  const j = {
    jobId: ++proposalId,
    prompt,
    base,
    a: c.a,
    b: c.b,
    take: plan.kind === 'alternate' ? 1 - c.take : c.take,
    grade,
    state: 'Ready',
    note,
  }
  j.base = clipRef(c)
  c.jobs.push(j)
  compare = false
  return j
}
function localPlan(text, c) {
  const q = text.toLowerCase(),
    length = c.b - c.a
  if (
    /how long|duration|frame count|what.*(shot|clip|selected)|describe|timing/.test(
      q,
    )
  )
    return {
      reply:
        c.n +
        ' is ' +
        length +
        ' frames (' +
        (length / 24).toFixed(2) +
        ' s) from ' +
        tc(c.a) +
        ' to ' +
        tc(c.b) +
        '. The timeline is 24 fps.',
    }
  if (/notes?|feedback/.test(q))
    return {
      reply:
        c.notes
          .filter((n) => !n.done)
          .map((n) => tc(n.a + c.origin) + ' · ' + n.text)
          .join('\n') || 'No open notes on this clip.',
    }
  if (c.l !== 2)
    return {
      reply:
        'This is ' +
        c.n +
        '. Select a picture on V1 for a take or a grade. Use Adjust to change this layer.',
    }
  if (/contrast|saturat|vibran|bright|dark|exposure|lighter|dim/.test(q)) {
    let k = /contrast/.test(q)
      ? 'Contrast'
      : /saturat|vibran/.test(q)
        ? 'Saturation'
        : 'Exposure'
    const sign =
      /less|lower|dark|reduce|dim|decreas|desaturat|down|minus|[-−]\s*\d/.test(
        q,
      )
        ? -1
        : 1
    const amount = Number(q.match(/\d+/)?.[0] || 12)
    let val = Math.min(
      k === 'Exposure' ? 100 : k === 'Contrast' ? 170 : 180,
      Math.max(
        k === 'Exposure' ? -100 : k === 'Contrast' ? 30 : 0,
        c[k] + amount * sign,
      ),
    )
    if (val === c[k]) return { reply: 'That slider is already at its limit.' }
    return {
      reply:
        k +
        ' goes from ' +
        c[k] +
        ' to ' +
        val +
        '. Only this shot will change.',
      plan: { kind: 'grade', values: { [k]: val } },
    }
  }
  if (/sky|cool|warm|take|variant|alternate|blue hour|indigo|sunset/.test(q)) {
    return {
      reply:
        'Compare the other sample sky. ' +
        (v
          ? 'The ink and caption stay in place.'
          : 'The framing, timing and narration stay in place.'),
      plan: { kind: 'alternate' },
    }
  }
  return {
    reply:
      'In this offline demo I can check timing, list open notes, compare a sky or adjust a grade. Try “Lower saturation by 15”. For other questions, connect a local chat API.',
  }
}
function openChat() {
  document.body.classList.remove('quiet')
  chromeBar()
}
function showProposal(c, j) {
  const active = c.jobs.at(-1) === j,
    stale = !validJob(c, j)
  const label =
    j.state === 'Ready'
      ? stale
        ? 'Out of date'
        : !active
          ? 'Replaced'
          : 'Ready'
      : j.state
  const same = sel() === c
  const grade = Object.keys(j.grade).length > 0
  const thumbnail = (t, css = '') =>
    '<i style="background-image:url(' + img(c.i, t) + ');' + css + '"></i>'
  const filter = (g) =>
    'filter:brightness(' +
    2 ** (g.Exposure / 100) +
    ') contrast(' +
    g.Contrast +
    '%) saturate(' +
    g.Saturation +
    '%);'
  return (
    '<div class="proposal"><div class="row"><b>' +
    esc(c.n) +
    '</b>' +
    gap +
    '<small>' +
    label +
    '</small></div>' +
    (label === 'Ready'
      ? '<div class="duo">' +
        thumbnail(c.take, filter(c)) +
        thumbnail(j.take, filter({ ...c, ...j.grade })) +
        '</div>'
      : '') +
    '<div class="row"><small class="dim">' +
    (grade ? 'Grade' : 'Sky') +
    ' · ' +
    (j.b - j.a) +
    ' frames</small>' +
    gap +
    (label === 'Ready' && same
      ? B(
          'compare',
          'Compare',
          'git-compare',
          compare ? 'active' : 'soft',
          compare ? 'Single' : 'Compare',
        )
      : '') +
    '</div>' +
    (label === 'Ready'
      ? same
        ? '<div class="row">' +
          B('accept', 'Accept change', 'check', 'primary', 'Accept') +
          B('reject', 'Reject change', 'x', 'soft', 'Reject') +
          '</div>'
        : '<button data-chat="focus' + c.id + '">Review shot →</button>'
      : '') +
    '</div>'
  )
}
function syncChat() {
  const box = $('#thread'),
    s = session(),
    c = sel(),
    changing = paintedProject !== v
  const wantsEnd =
    changing ||
    s.toEnd ||
    box.scrollHeight - box.scrollTop <= box.clientHeight + 12
  const scroll = box.scrollTop
  const big = document.body.classList.contains('chatFocus')
  $('#chatbar').innerHTML =
    '<span class="sigil">' +
    I('sparkles') +
    '</span><b>Edit chat</b>' +
    gap +
    '<button data-chat="expand" title="' +
    (big ? 'Return to editor' : 'Expand chat') +
    '" aria-label="' +
    (big ? 'Return to editor' : 'Expand chat') +
    '">' +
    I(big ? 'panel-left' : 'expand') +
    '</button>' +
    '<button data-chat="close" aria-label="Hide chat" title="Hide chat">' +
    I('x') +
    '</button>'
  if (changing) $('#message').value = s[draftKey(s)] || ''
  paintedProject = v
  $('#attachment').innerHTML =
    '<button class="anchor" data-chat="focus' +
    c.id +
    '">' +
    I(c.l === 2 ? 'film' : 'layers') +
    '<span>' +
    esc(c.n) +
    '</span><span id="attachTime" class="mono">' +
    tc(p.f) +
    '</span></button>'
  $('#send').innerHTML = s.busy
    ? 'Stop'
    : '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor"><path d="M10 16V4m-6 6 6-6 6 6"/></svg>'
  $('#send').setAttribute(
    'aria-label',
    s.busy ? 'Stop request' : 'Send message',
  )
  $('#send').title = s.busy ? 'Stop request' : 'Send · Enter'
  renderComposer()
  const plate = c.l === 2
  let feed =
    '<div class="topic"><small>' +
    esc(titles[v].split('/')[1].trim()) +
    '</small></div>'
  if (!s.history.length) {
    feed +=
      '<div class="opening"><h3>What should change?</h3><p>Leave a timed comment or ask for an edit. You choose what to keep.</p></div>'
  }
  const markers = projectedMarkers()
  for (const m of s.history) {
    feed += markers(m.key)
    const clip = p.clips.find((x) => x.id === m.id)
    const j = clip?.jobs.find((x) => x.jobId === m.jobId)
    feed +=
      '<div class="chatItem"><button class="fromShot" data-chat="jump' +
      m.key +
      '">' +
      I('film') +
      esc(m.name) +
      ' · ' +
      tc(m.at) +
      '</button>' +
      (m.fromNote
        ? '<div class="fromNote">Asked from comment</div>'
        : '<div class="userLine">' + esc(m.text) + '</div>') +
      '<div class="agentName">' +
      esc(m.agent || 'API') +
      '</div><div class="reply">' +
      I('sparkles') +
      '<div>' +
      esc(m.reply) +
      '</div></div>' +
      (j ? showProposal(clip, j) : '') +
      '</div>'
  }
  feed += markers(s.history.length)
  if (!s.busy && (!s.history.length || s.history.at(-1).id !== c.id)) {
    feed +=
      '<div class="starters">' +
      (plate
        ? '<button data-chat="grade">' +
          I('palette') +
          'Lower saturation by 15</button>'
        : '') +
      '<button data-chat="length">' +
      I('clock-3') +
      'How long is this clip?</button></div>'
  }
  if (box.innerHTML !== feed) box.innerHTML = feed
  box.scrollTop = wantsEnd ? box.scrollHeight : scroll
  s.toEnd = false
}
async function ask(input, note) {
  const s = session(),
    c = sel(),
    text = input.trim()
  if (!text || s.busy || voiceSession) return
  if (note && (c.origin + note.a >= c.b || c.origin + note.b <= c.a))
    return toast('Comment is outside the cut')
  if (
    note &&
    (p.f < c.origin + note.a || p.f >= c.origin + note.b || !at(c, p.f))
  )
    p.f = Math.max(c.a, note.a + c.origin)
  const choice = catalog[s.choice || 0]
  const route = endpoint
    ? JSON.stringify([adapterGeneration, choice?.instanceId, choice?.model])
    : 'demo'
  stop()
  const base = revision(c),
    m = {
      ...attach(c),
      key: s.history.length,
      text,
      fromNote: !!note,
      route,
      agent: (choice?.label || 'API default') + (endpoint ? '' : ' · demo'),
      reply: 'Checking selection…',
    }
  const controller = new AbortController()
  s.history.push(m)
  s.toEnd = true
  if (!note && !s.commenting && $('#message').value.trim() === text) {
    s.draft = ''
    $('#message').value = ''
  }
  s.busy = controller
  syncChat()
  const timer = setTimeout(() => controller.abort(), 18000)
  try {
    let answer
    if (endpoint) {
      const req = readState()
      const body = {
        version: 1,
        sequence: req.name,
        base,
        frame: req.frame,
        fps: req.fps,
        ...(choice
          ? {
              modelSelection: {
                instanceId: choice.instanceId,
                model: choice.model,
              },
            }
          : {}),
        ...(note ? { range: selectedRange(c, note) } : {}),
        clip: {
          ...req.clips.find((x) => x.id === c.id),
          notes: note
            ? [
                req.clips.find((x) => x.id === c.id).notes[
                  c.notes.indexOf(note)
                ],
              ]
            : [],
        },
        messages: s.history
          .filter((x) => x.id === c.id && x.route === route)
          .slice(-8)
          .flatMap((x) => [
            { role: 'user', content: x.text },
            ...(x === m ? [] : [{ role: 'assistant', content: x.reply }]),
          ]),
      }
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      })
      if (!r.ok) throw Error('API returned ' + r.status)
      answer = await r.json()
      if (answer?.base !== base) throw Error('Wrong clip revision')
    } else answer = localPlan(text, c)
    if (controller.signal.aborted) throw Error('Stopped')
    if (s !== session() || c !== sel() || base !== revision(c))
      throw Error('The selected shot changed. Please try again.')
    if (
      !answer ||
      typeof answer.reply !== 'string' ||
      !answer.reply.trim() ||
      answer.reply.length > 5000
    )
      throw Error('Invalid reply')
    if (answer.plan) {
      const j = createProposal(base, answer.plan, text, note)
      m.jobId = j.jobId
      if (!at(c, p.f)) p.f = c.a
      before = false
      compare = !p.mute[2] && !current(1)?.insert
    }
    m.reply = answer.reply
  } catch (e) {
    m.reply = controller.signal.aborted
      ? 'The request stopped or timed out.'
      : e.message + '. No changes made.'
  } finally {
    clearTimeout(timer)
    s.busy = null
    s.toEnd = true
    if (s === session()) {
      render()
      $('#message').focus({ preventScroll: true })
    }
  }
  return { reply: m.reply, proposal: m.jobId ?? null }
}
let adapterGeneration = 0
function chatClick(a) {
  const s = session()
  if (a === 'handoff') return handoff()
  if (a === 'copyDraft') return copyDraft()
  if (a === 'models') return loadModels()
  if (a === 'pinMode') return toggleComment()
  if (a === 'sampleVoice') return showVoice()
  if (a === 'cancelVoice' || a === 'useVoice')
    return finishVoice(a === 'useVoice')
  if (a === 'send' && s.commenting && !s.busy) return postComment()
  if (a === 'note' || /^(locate|draftNote|askNote|resolve)\d+$/.test(a))
    return markerClick(a)
  if (a === 'send') return s.busy ? s.busy.abort() : ask($('#message').value)
  if (a === 'close') return act('toggleChat')
  if (a === 'expand') {
    document.body.classList.toggle('chatFocus')
    syncChat()
    $('#message').focus()
    return
  }
  if (a === 'grade') return ask('Lower saturation by 15')
  if (a === 'length') return ask('How long is this clip?')
  if (a === 'connect')
    return modal(
      'Chat connection',
      '<p>Offline demo uses fixed rules. A local API can answer or propose a grade or an alternate take. Only you can accept.</p><label for="apiUrl">Local adapter URL</label><input id="apiUrl" style="width:100%;margin:10px 0" type="text" value="' +
        esc(endpoint) +
        '" placeholder="http://127.0.0.1:8765/chat">' +
        '<p>Send clip details, the requested comment and up to eight turns to a trusted adapter on this computer. Choose Load models to request its list. No images, audio or keys. Uses the Splicenote v1 JSON contract.</p><p role="alert" id="apiError"></p><div class="row"><button class="soft" data-chat="offline">Use offline demo</button>' +
        gap +
        '<button class="primary" data-chat="link">Use API</button></div>',
    )
  if (a === 'offline' || a === 'link') {
    try {
      let url = ''
      if (a === 'link') {
        const u = new URL($('#apiUrl').value.trim())
        if (
          u.protocol !== 'http:' ||
          !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) ||
          !u.port ||
          u.username ||
          u.password ||
          u.search ||
          u.hash
        )
          throw Error()
        url = u.href
      }
      for (const state of sessions) state.busy?.abort()
      loadingModels?.abort()
      loadingModels = null
      endpoint = url
      adapterGeneration++
      dialog.close()
      chooseCatalog(url ? [] : demoCatalog)
    } catch {
      $('#apiError').textContent =
        'Use a loopback HTTP URL with a port and no credentials or query.'
    }
    return
  }
  const n = Number(a.match(/\d+$/)?.[0])
  const msg = a.startsWith('jump') ? s.history[n] : null
  const target = p.clips.find((x) => x.id === (msg ? msg.id : n))
  if (target) {
    stop()
    focusClip(target)
    p.f = msg ? Math.max(target.a, Math.min(msg.at, target.b - 1)) : target.a
    render()
  }
}
function command(cmd) {
  if (!cmd || typeof cmd.op !== 'string') throw Error('Missing operation')
  if (cmd.op === 'read') return readState()
  if (cmd.base !== revision(sel())) throw Error('Stale revision')
  stop()
  const c = sel()
  switch (cmd.op) {
    case 'sequence':
      if (cmd.index !== 0 && cmd.index !== 1) throw Error('Unknown sequence')
      act('project' + cmd.index)
      break
    case 'play':
      if (typeof cmd.enabled !== 'boolean') throw Error('Missing play state')
      if (cmd.enabled) play()
      return readState()
    case 'visibility':
      if (
        !Number.isInteger(cmd.track) ||
        cmd.track < 0 ||
        cmd.track >= 5 ||
        typeof cmd.enabled !== 'boolean'
      )
        throw Error('Unknown track')
      if (!!p.mute[cmd.track] === cmd.enabled) act('mute' + cmd.track)
      break
    case 'overlay':
      if (
        !Number.isInteger(cmd.source) ||
        cmd.source < 0 ||
        cmd.source >= sources[v].length + p.extra.length
      )
        throw Error('Unknown source')
      if (p.clips.some((x) => x.l === 1 && x.a < p.f + 72 && x.b > p.f))
        throw Error('No free space on V2')
      p.src = cmd.source
      act('insert')
      break
    case 'trim':
      if (
        !['start', 'end'].includes(cmd.edge) ||
        !at(c, p.f) ||
        (cmd.edge === 'end' && p.f <= c.a)
      )
        throw Error('Trim inside this clip')
      act(cmd.edge === 'start' ? 'left' : 'right')
      break
    case 'caption':
      if (
        c.l !== 0 ||
        typeof cmd.text !== 'string' ||
        !cmd.text.trim() ||
        cmd.text.length > 512
      )
        throw Error('Invalid caption')
      save()
      c.n = cmd.text.trim()
      break
    case 'property': {
      const ranges =
        c.l > 2
          ? { Gain: [-48, 12] }
          : c.l > 0
            ? { Opacity: [0, 100], Scale: [60, 145] }
            : {}
      if (
        !Object.hasOwn(ranges, cmd.key) ||
        !Number.isInteger(cmd.value) ||
        cmd.value < ranges[cmd.key][0] ||
        cmd.value > ranges[cmd.key][1]
      )
        throw Error('Invalid property')
      save()
      c[cmd.key] = cmd.value
      break
    }
    case 'undo':
    case 'redo':
      historyStep(cmd.op)
      break
    case 'seek':
      if (!Number.isInteger(cmd.frame) || cmd.frame < 0 || cmd.frame >= end())
        throw Error('Invalid frame')
      p.f = cmd.frame
      break
    case 'select': {
      const clip = p.clips.find((x) => x.id === cmd.id)
      if (!clip) throw Error('Unknown clip')
      focusClip(clip)
      break
    }
    case 'ask':
      if (
        typeof cmd.text !== 'string' ||
        !cmd.text.trim() ||
        cmd.text.length > 3000 ||
        session().busy
      )
        throw Error('Invalid or busy')
      openChat()
      return ask(cmd.text)
    case 'bloodshotPin':
      bloodshotPin(c, cmd)
      break
    case 'note':
      if (
        !at(c, p.f) ||
        typeof cmd.text !== 'string' ||
        !cmd.text.trim() ||
        cmd.text.length > 3000 ||
        !Number.isInteger(cmd.frames) ||
        cmd.frames < 1 ||
        cmd.frames > c.b - p.f
      )
        throw Error('Invalid note')
      addMarker(c, cmd.text, cmd.frames)
      break
    case 'propose': {
      const job = createProposal(cmd.base, cmd.plan, 'External edit proposal')
      const s = session()
      s.history.push({
        ...attach(c),
        key: s.history.length,
        text: 'API proposal',
        reply: 'Review this change before applying it.',
        jobId: job.jobId,
      })
      s.toEnd = true
      openChat()
      break
    }
    case 'compare':
      if (c.jobs.at(-1)?.state !== 'Ready' || cmd.id !== c.jobs.at(-1).jobId)
        throw Error('No matching proposal')
      act('compare')
      break
    case 'exportReview':
      act('export')
      break
    default:
      throw Error('Unsupported operation')
  }
  render()
  return readState()
}
window.SpliceNote = Object.freeze({
  version: 1,
  read: readState,
  dispatch: command,
})
document.addEventListener('DOMContentLoaded', () => {
  $('#message').oninput = (e) =>
    (session()[draftKey(session())] = e.target.value)
  $('#message').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      if (!session().busy) chatClick('send')
    }
  }
})
