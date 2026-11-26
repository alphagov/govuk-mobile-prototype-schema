/**
 * The runtime inside a custom component's sandboxed frame. It runs before the
 * component's own code, waits for the viewer to send that code, draws it
 * inside a <govuk-app>, with the library's tokens, and gives it one object,
 * `component`, to talk to the viewer with:
 *
 *   component.attributes         what the prototype gives it, filled in
 *   component.onAttributes(fn)   calls fn with them again whenever they change
 *   component.send(value)        sets the value it holds, under its `name`
 *   component.press()            presses its `action`
 *
 * Those are the only things that leave the frame, as messages the viewer
 * checks. The frame has an origin of its own and may connect nowhere
 * (index.html), so the component can't reach the viewer, its storage, other
 * prototypes or the network.
 *
 * A component is one HTML file: its markup, its <style>s and its <script>s,
 * classic or modules. Scripts are run from blob: URLs, as the policy allows
 * nothing inline: so an onclick="" attribute does nothing, by design.
 */
(() => {
  const viewer = window.parent
  // Kept before the component's code runs, so it can't swap them out.
  const post = message => viewer.postMessage(message, '*')
  const listeners = []
  let started = false
  let attributes = Object.freeze({})

  const component = {
    get attributes() { return attributes },
    onAttributes(listener) { if (typeof listener === 'function') listeners.push(listener) },
    send(value) { post({ type: 'value', value }) },
    press() { post({ type: 'press' }) },
  }
  Object.defineProperty(window, 'component', { value: Object.freeze(component), enumerable: true })

  // WebRTC is the one way out a policy can't close: it sends to any address
  // it's given, over UDP. Nothing a prototype needs uses it, so it's removed
  // before the component's code runs. A frame inside this one would bring it
  // back, so the policy allows none (index.html).
  for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'RTCRtpSender', 'RTCRtpReceiver', 'RTCIceCandidate', 'RTCSessionDescription']) {
    delete window[name]
  }

  window.addEventListener('message', event => {
    if (event.source !== viewer) return
    const message = event.data
    if (message?.type === 'start' && !started) {
      started = true
      start(message)
    } else if (message?.type === 'attributes' && started) {
      setAttributes(message.attributes)
      for (const listener of listeners) listener(component.attributes)
    }
  })

  function setAttributes(given) {
    attributes = Object.freeze({ ...given })
  }

  function start({ source, styles, attributes: given, scheme }) {
    setAttributes(given)
    // The frame's own page has no background or margin, and the same colour
    // scheme as the app, so the browser doesn't paint it white behind.
    const page = document.createElement('style')
    page.textContent = `html, body { margin: 0; background: transparent; color-scheme: ${scheme === 'light' || scheme === 'dark' ? scheme : 'light dark'} }`
    document.head.append(page)
    for (const css of styles) {
      const style = document.createElement('style')
      style.textContent = css
      document.head.append(style)
    }

    const app = document.createElement('govuk-app')
    if (scheme) app.setAttribute('colour-scheme', scheme)
    document.body.append(app)

    // Parsed, not written, so nothing in it runs until it's added below.
    const parsed = new DOMParser().parseFromString(source, 'text/html')
    for (const style of parsed.querySelectorAll('style')) {
      const copy = document.createElement('style')
      copy.textContent = style.textContent
      document.head.append(copy)
      style.remove()
    }
    const scripts = [...parsed.querySelectorAll('script')]
    for (const script of scripts) script.remove()
    app.append(...[...parsed.body.childNodes].map(node => document.importNode(node, true)))
    for (const script of scripts) {
      const run = document.createElement('script')
      if (script.type === 'module') run.type = 'module'
      run.src = URL.createObjectURL(new Blob([script.textContent], { type: 'text/javascript' }))
      document.body.append(run)
    }

    // Its height, whenever it changes, for the viewer to size the frame to.
    let height = 0
    new ResizeObserver(() => {
      const now = Math.ceil(app.getBoundingClientRect().height)
      if (now !== height) post({ type: 'size', height: height = now })
    }).observe(app)
  }

  post({ type: 'ready' })
})()
