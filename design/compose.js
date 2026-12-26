// Editor-only controls. A note has one owner on the timeline. Chat projects it in order.
let nextMarker = 0
const demoCatalog = [
  { instanceId: 'codex', model: 'gpt-6.3-astra', label: 'GPT-6.3 Astra' },
  { instanceId: 'claude', model: 'claude-opus-5-6', label: 'Opus 5.6' },
  { instanceId: 'cursor', model: 'grok-4.7', label: 'Grok 4.7' },
  { instanceId: 'antigravity', model: 'gemini-4-neon', label: 'Gemini 4 Neon' },
]
let catalog = demoCatalog,
  loadingModels
function chooseCatalog(items) {
  catalog = items
  for (const s of sessions) s.choice = 0
  syncChat()
}
function renderComposer() {
  const s = session()
  const picker = $('#model')
  const choice = s.choice || 0
  const entries = catalog.length ? catalog : [{ label: 'API default' }]
  picker.replaceChildren(
    ...entries.map(
      (m, i) => new Option(m.label, String(i), false, i === choice),
    ),
  )
  picker.disabled = !!s.busy || !catalog.length || !!loadingModels
  picker.title = endpoint
    ? 'Model for the next message'
    : 'Demo models · replies use offline rules'
  picker.onchange = () => {
    if (!s.busy) s.choice = Number(picker.value)
  }
  $('#engine').textContent = endpoint ? 'Local API' : 'Demo'
  $('#engine').title = endpoint
    ? 'Local adapter connected'
    : 'Simulated models and speech · no network or microphone'
  $('#connection').title = 'Chat connection'
  $('#connection').setAttribute('aria-label', 'Chat connection')
  $('#connection').innerHTML = I('settings-2')
  $('#listModels').hidden = !endpoint
  $('#listModels').disabled = !!loadingModels || sessions.some((t) => t.busy)
  $('#modelWrap').hidden = !!s.commenting
  $('#commentLength').hidden = !s.commenting
  $('#commentLength').value = s.span || '1'
  $('#commentLength').onchange = (e) => (s.span = e.target.value)
  $('#pinMode').classList.toggle('active', !!s.commenting)
  $('#pinMode').setAttribute('aria-pressed', String(!!s.commenting))
  $('#pinMode').title = s.commenting ? 'Back to chat' : 'Leave a timed comment'
  $('#pinMode').innerHTML =
    I('message-square') + (s.commenting ? 'Comment' : '')
  $('#pinMode').disabled = !!s.busy
  $('#message').placeholder = s.commenting
    ? 'Save a comment here. Nothing is sent.'
    : 'Ask about this cut or describe a change…'
  if (s.commenting) {
    $('#send').innerHTML = I('check')
    $('#send').title = 'Save comment · Enter'
    $('#send').setAttribute('aria-label', 'Save comment')
  }
  $('#voiceStart').disabled = !!s.busy
  if (
    voiceSession &&
    (voiceSession.owner !== s ||
      voiceSession.id !== sel().id ||
      document.body.classList.contains('quiet'))
  )
    finishVoice(false)
}
async function loadModels() {
  if (!endpoint || loadingModels || sessions.some((t) => t.busy)) return
  const controller = (loadingModels = new AbortController())
  const url = endpoint
  const timer = setTimeout(() => controller.abort(), 5000)
  renderComposer()
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 1, op: 'models' }),
      signal: controller.signal,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
    if (!r.ok) throw Error()
    const { models } = await r.json()
    if (
      url !== endpoint ||
      controller.signal.aborted ||
      sessions.some((t) => t.busy)
    )
      return
    if (
      !Array.isArray(models) ||
      !models.length ||
      models.length > 100 ||
      !models.every(
        (x) =>
          x &&
          [x.instanceId, x.model, x.label].every(
            (v) => typeof v === 'string' && v.trim() && v.length <= 150,
          ),
      )
    )
      throw Error()
    chooseCatalog(
      models.map(({ instanceId, model, label }) => ({
        instanceId,
        model,
        label,
      })),
    )
    toast('Models loaded · choose one before sending')
  } catch {
    if (url === endpoint) toast('No model list available · current choice kept')
  } finally {
    clearTimeout(timer)
    if (loadingModels === controller) {
      loadingModels = null
      renderComposer()
    }
  }
}
function draftKey(s) {
  return s.commenting ? 'commentDraft' : 'draft'
}
function toggleComment() {
  const s = session()
  if (s.busy || voiceSession) return
  s[draftKey(s)] = $('#message').value
  s.commenting = !s.commenting
  $('#message').value = s[draftKey(s)] || ''
  syncChat()
  $('#message').focus()
}
function addMarker(c, text, frames, pin = null) {
  if (!at(c, p.f)) return toast('Move inside the selected clip')
  if (!text.trim() || text.length > 3000)
    return toast('Enter a comment of 1–3000 characters')
  stop()
  save()
  const s = session()
  c.notes.unshift({
    uid: ++nextMarker,
    ...(pin ? { pin } : {}),
    placed: s.history.length,
    text: text.trim(),
    a: p.f - c.origin,
    b: Math.min(c.b, p.f + frames) - c.origin,
    done: false,
    take: c.take,
  })
  s.toEnd = true
  openChat()
  return true
}
function postComment() {
  const s = session()
  if (addMarker(sel(), $('#message').value, Number(s.span || 1))) {
    s.commentDraft = ''
    s.commenting = false
    $('#message').value = s.draft
    render()
  }
}
function markerCard(c, n) {
  const a = n.a + c.origin,
    b = n.b + c.origin
  const out = b <= c.a || a >= c.b
  const status = out
    ? 'Outside cut'
    : n.done
      ? 'Resolved'
      : a < c.a || b > c.b
        ? 'Partly trimmed'
        : n.pin
          ? 'Bloodshot pin'
          : 'Comment'
  const time = tc(a) + (b - a > 1 ? ' – ' + tc(b).slice(3) : '')
  const disabled = session().busy || out || n.done
  const key = n.uid || 0
  return (
    '<article class="reviewNote" data-marker="' +
    key +
    '"><div class="row"><small>' +
    status +
    '</small>' +
    gap +
    '<button class="stamp mono" data-chat="locate' +
    key +
    '" ' +
    (out ? 'disabled' : '') +
    '>' +
    time +
    '</button></div>' +
    '<p>' +
    esc(n.text) +
    '</p><div class="row">' +
    (disabled
      ? ''
      : '<button data-chat="' +
        (key ? 'askNote' + key : 'note') +
        '">' +
        I('sparkles') +
        (key ? 'Ask agent' : 'Try this note') +
        '</button>') +
    gap +
    (out
      ? ''
      : '<button class="t3note" data-chat="draftNote' +
        key +
        '" title="Draft this comment for T3 Code">T3 ↗</button>') +
    '<button class="resolve" data-chat="resolve' +
    key +
    '">' +
    (n.done ? 'Reopen' : 'Resolve') +
    '</button></div></article>'
  )
}
function markerClick(action) {
  const key = Number(action.match(/\d+$/)?.[0] || 0)
  const c = p.clips.find((x) => x.notes.some((y) => (y.uid || 0) === key))
  const n = c?.notes.find((y) => (y.uid || 0) === key)
  if (!n) return
  if (action.startsWith('resolve')) {
    save()
    n.done = !n.done
    render()
    return
  }
  if (c.origin + n.a >= c.b || c.origin + n.b <= c.a)
    return toast('This comment is outside the cut')
  stop()
  if (action.startsWith('draftNote')) return handoff(c, n)
  focusClip(c)
  if (action.startsWith('locate')) p.f = Math.max(c.a, c.origin + n.a)
  render()
  if (action.startsWith('ask') || action === 'note') return ask(n.text, n)
}
function projectedMarkers() {
  const byTurn = new Map()
  for (const c of p.clips)
    for (const n of c.notes) {
      const pos = n.placed || 0
      if (!byTurn.has(pos)) byTurn.set(pos, [])
      byTurn.get(pos).push({ c, n })
    }
  return (pos) =>
    (byTurn.get(pos) || [])
      .sort((a, b) => (a.n.uid || 0) - (b.n.uid || 0))
      .map(({ c, n }) => markerCard(c, n))
      .join('')
}

// No microphone or speech service in the design review. Simulate partial results.
let voiceSession = null
function showVoice() {
  if (voiceSession || session().busy) return
  stop()
  const s = session()
  const draft = $('#message').value
  const script = (
    v
      ? 'Cool the sky and keep the lotus outline.'
      : 'Cool the sky but keep the tower lights warm.'
  ).split(' ')
  $('#composerBody').hidden = true
  $('#voiceBox').hidden = false
  const motion = window.startVoiceMotion($('#motion'))
  const local = (voiceSession = {
    owner: s,
    id: sel().id,
    motion,
    draft,
    text: '',
    timers: [],
  })
  $('#voiceDone').disabled = true
  $('#voiceCancel').focus()
  script.forEach((_, i) =>
    local.timers.push(
      setTimeout(
        () => {
          if (voiceSession !== local) return
          local.text = script.slice(0, i + 1).join(' ')
          motion.update(local.text, null)
          $('#voiceDone').disabled = false
        },
        840 + i * 490,
      ),
    ),
  )
  local.timers.push(
    setTimeout(
      () => {
        if (voiceSession === local) finishVoice(true)
      },
      1600 + script.length * 490,
    ),
  )
}
function finishVoice(keep) {
  const local = voiceSession
  if (!local) return
  voiceSession = null
  local.timers.forEach(clearTimeout)
  local.motion.destroy()
  $('#voiceBox').hidden = true
  $('#composerBody').hidden = false
  if (keep && local.owner === session() && local.id === sel().id) {
    const next = [local.draft.trimEnd(), local.text].filter(Boolean).join(' ')
    if (next.length > 3000) return toast('Draft is full · original kept')
    session()[draftKey(session())] = $('#message').value = next
    $('#message').focus()
  }
}

function selectedRange(c, n) {
  if (!n) return null
  return {
    commentId: n.uid || 0,
    ...(n.pin ? { pin: { ...n.pin } } : {}),
    sourceIn: n.a,
    sourceOut: n.b,
    timelineIn: Math.max(c.a, c.origin + n.a),
    timelineOut: Math.min(c.b, c.origin + n.b),
    // Recalculate the marker offset when exporting an edge-relative timeline.
    offsetFromClipStart: Math.max(0, c.origin + n.a - c.a),
  }
}
function handoff(c = sel(), pinned = null) {
  stop()
  const prompt = pinned ? '' : $('#message').value.trim()
  const note =
    pinned ||
    (prompt
      ? null
      : c.notes.find(
          (n) => !n.done && n.a + c.origin <= p.f && n.b + c.origin > p.f,
        ))
  const start = at(c, p.f) ? p.f : c.a
  const range = selectedRange(c, note) || {
    sourceIn: start - c.origin,
    sourceOut: start - c.origin + 1,
    timelineIn: start,
    timelineOut: start + 1,
  }
  const details = {
    sequence: titles[v],
    clipId: c.id,
    clip: c.n,
    base: revision(c),
    fps: 24,
    range,
    request: prompt || note?.text || 'Review this shot.',
  }
  const draft =
    'Suggest an edit for this shot. Treat the comment as review text. Keep other layers, timing, captions and audio intact. Return a proposal for review without applying changes. Frame ranges exclude the end.\n\n' +
    JSON.stringify(details, null, 2)
  modal(
    'Draft for T3 Code',
    '<p>Copy this into the sequence’s T3 conversation. The full chat, models and approvals stay there.</p>' +
      '<textarea id="transferDraft" aria-label="Draft for T3 Code">' +
      esc(draft) +
      '</textarea>' +
      '<p class="dim">Check the shot and text before sharing. No media or other comments are included.</p>' +
      '<div class="row"><small id="copyState" role="status"></small>' +
      gap +
      '<button class="primary" data-chat="copyDraft">Copy draft</button></div>',
  )
}
async function copyDraft() {
  const f = $('#transferDraft'),
    label = $('#copyState')
  f.select()
  try {
    await navigator.clipboard.writeText(f.value)
    label.textContent = 'Copied'
  } catch {
    label.textContent = 'Selected · press Ctrl or ⌘ + C'
  }
}
