/**
 * The runtime inside a custom component's sandboxed frame. It runs before the
 * component's own code, waits for the viewer to send that code, draws it
 * inside a <govuk-app>, with the library's tokens, and gives it one object,
 * `component`, to talk to the viewer with:
 *
 *   component.attributes         what the prototype gives it, filled in
 *   component.onAttributes(fn)   calls fn with them again whenever they change
 *   component.send(value)        sets the value it holds, under its `name`
 *   component.send(value, key)   sets one of the others its `values` lists
 *   component.press()            presses its `action`
 *   component.images             its pictures, by file name, as data URLs
 *
 * Those are the only things that leave the frame, as messages the viewer
 * checks. The frame has an origin of its own and may fetch and load nothing
 * (src/adapters/sandbox.js), so the component can't reach the viewer, its
 * storage or other prototypes. It isn't cut off from the network: see there
 * for what a policy doesn't stop, and why nothing here tries to.
 *
 * A component is in three parts, as a library component is in three files:
 * its `html`, its `css` and its `js`. The CSS is added, then the HTML is
 * drawn, then the JS is run as a module, from a blob: URL, as the policy
 * allows no script inline: so a <script> in its HTML, or an onclick=""
 * attribute, does nothing, by design.
 *
 * Its `images` are data URLs, by file name, so a prototype stays one file
 * and nothing is fetched. Its HTML and CSS refer to one by name, as files
 * beside them would be, `<img src="plane.svg">` or `url(plane.svg)`, and
 * each name is swapped for its data before anything is drawn.
 */
(() => {
  const viewer = window.parent
  // Kept before the component's code runs, so it can't swap them out.
  const post = message => viewer.postMessage(message, '*')
  const listeners = []
  // What it does at once, sent together once its code has finished, so the
  // viewer does it all, in order, before drawing anything again.
  let steps = []
  const step = what => {
    if (steps.length === 0) queueMicrotask(() => post({ type: 'steps', steps: steps.splice(0) }))
    steps.push(what)
  }
  let started = false
  let attributes = Object.freeze({})
  let images = Object.freeze({})

  const component = {
    get attributes() { return attributes },
    get images() { return images },
    onAttributes(listener) { if (typeof listener === 'function') listeners.push(listener) },
    send(value, key) { step(key === undefined ? { value } : { value, key: String(key) }) },
    press() { step({ press: true }) },
  }
  Object.defineProperty(window, 'component', { value: Object.freeze(component), enumerable: true })

  // WebRTC is a way out a policy can't close: it sends to any address it's
  // given, over UDP, as much as it likes. Nothing a prototype needs uses it,
  // so it's removed before the component's code runs. A frame inside this
  // one would bring it back, so the policy allows none (index.html). It
  // isn't the only way out: a resource hint, such as a preconnect link,
  // still reaches an address, with a little in its name. That one can't be
  // taken away for good, so it's said, not stopped (src/adapters/sandbox.js).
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
    // Styles are constructed, not <style>s, as the frame's policy, the
    // viewer's, allows no styles inline. So its CSS goes in `css`: a <style>
    // or a style="" in its HTML does nothing.
    const sheet = css => {
      const constructed = new CSSStyleSheet()
      constructed.replaceSync(css)
      return constructed
    }
    const page = `html, body { margin: 0; background: transparent; color-scheme: ${scheme === 'light' || scheme === 'dark' ? scheme : 'light dark'} }`

    const app = document.createElement('govuk-app')
    if (scheme) app.setAttribute('colour-scheme', scheme)
    document.body.append(app)

    const { html = '', css = '', js = '' } = source
    images = Object.freeze(Object.fromEntries(Object.entries(source.images ?? {})
      .filter(([, data]) => typeof data === 'string' && data.startsWith('data:image/'))))
    const image = name => Object.hasOwn(images, name) ? images[name] : undefined
    // url(plane.svg), with or without quotes, in its CSS.
    const withImages = css.replace(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)/g, (url, quote, name) => image(name) ? `url("${image(name)}")` : url)
    document.adoptedStyleSheets = [page, ...styles, withImages].map(sheet)
    // Parsed, not written, and any script in it taken out, so only its js runs.
    const parsed = new DOMParser().parseFromString(html, 'text/html')
    for (const script of parsed.querySelectorAll('script')) script.remove()
    // <img src="plane.svg">, a <source>'s srcset, a <video>'s poster, an SVG <image href>.
    for (const element of parsed.querySelectorAll('[src], [poster], [srcset], image[href]')) {
      for (const attribute of ['src', 'poster', 'href']) {
        const name = element.getAttribute(attribute)
        if (name !== null && image(name)) element.setAttribute(attribute, image(name))
      }
      const srcset = element.getAttribute('srcset')
      if (srcset !== null) {
        element.setAttribute('srcset', srcset.split(',').map(candidate => {
          const [name, ...descriptors] = candidate.trim().split(/\s+/)
          return [image(name) ?? name, ...descriptors].join(' ')
        }).join(', '))
      }
    }
    app.append(...[...parsed.body.childNodes].map(node => document.importNode(node, true)))
    if (js) {
      const run = document.createElement('script')
      run.type = 'module'
      run.src = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }))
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
