// A narrow, fixture-only interoperability check for Bloodshot's viewer export.
// Caller binds the numbered review to an identity-mapped source shot at 24 fps.
// Do not read its PNG path, open a film, or interpret the other review fields.
function bloodshotPin(c, cmd) {
  const { review: r, clipId, pinId } = cmd
  if (
    c.l !== 2 ||
    c.id !== clipId ||
    r?.title !== c.n ||
    !Number.isSafeInteger(r.frame) ||
    r.frame < 0 ||
    !at(c, c.origin + r.frame) ||
    !Number.isSafeInteger(r.t_ns) ||
    Math.abs(r.t_ns - (r.frame * 1e9) / 24) > 1 ||
    !Number.isSafeInteger(pinId) ||
    !Array.isArray(r.annotations) ||
    r.annotations.length > 1000
  )
    throw Error('Review does not match this shot')
  const items = r.annotations.filter((x) => x?.kind === 'pin' && x.id === pinId)
  const pin = items[0]
  if (
    items.length !== 1 ||
    ![pin.u, pin.v].every((k) => Number.isFinite(k) && k >= 0 && k <= 1)
  )
    throw Error('Invalid review pin')
  const text = pin.label || r.note
  if (typeof text !== 'string' || !text.trim() || text.length > 3000)
    throw Error('Missing pin text')
  const previous = c.notes.find(
    (n) =>
      n.pin?.id === pinId &&
      n.a === r.frame &&
      n.take === c.take &&
      n.pin.u === pin.u &&
      n.pin.v === pin.v &&
      n.text === text.trim(),
  )
  if (previous) return markerClick('locate' + previous.uid)
  p.f = c.origin + r.frame
  addMarker(c, text, 1, { id: pinId, u: pin.u, v: pin.v })
}
function sampleReview() {
  const c = sel()
  if (c.l !== 2 || !at(c, p.f)) return toast('Choose a visible V1 shot')
  const frame = p.f - c.origin
  const review = {
    title: c.n,
    frame,
    t_ns: Math.floor((frame * 1e9) / 24),
    note: '',
    annotations: [
      {
        kind: 'pin',
        id: 1,
        u: 0.57,
        v: 0.29,
        label: v
          ? 'Cool this sky and preserve the drawing.'
          : 'Reduce saturation by 10. Keep the light on the ridge.',
      },
    ],
  }
  command({
    op: 'bloodshotPin',
    base: revision(c),
    clipId: c.id,
    pinId: 1,
    review,
  })
}
function displayReviewPins(c) {
  const frameEl = $('#stage .frame')
  if (!frameEl) return
  const active =
    c?.notes.filter(
      (n) => n.pin && !n.done && n.take === c.take && n.a === p.f - c.origin,
    ) || []
  const signature = active.map((n) => n.uid).join(',')
  if ((frameEl.dataset.pins || '') === signature) return
  frameEl.dataset.pins = signature
  frameEl.querySelectorAll('.reviewPin').forEach((el) => el.remove())
  const scale = c ? (c.Scale / 100) * (1.02 + 0.018 * Math.sin(p.f / 69)) : 1
  for (const n of active) {
    const pin = document.createElement('button')
    pin.className = 'reviewPin'
    pin.dataset.chat = 'locate' + n.uid
    pin.title = n.text
    pin.setAttribute('aria-label', n.text)
    pin.style.left = 50 + 100 * (n.pin.u - 0.5) * scale + '%'
    pin.style.top = 50 + 100 * (n.pin.v - 0.5) * scale + '%'
    pin.textContent = String(n.pin.id)
    frameEl.append(pin)
  }
}
