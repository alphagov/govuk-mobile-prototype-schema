// No link a prototype draws goes anywhere: src/adapters/dom.js gives the
// library an address that goes nowhere in place of the prototype's, and says
// where the link would have gone when it's pressed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createDisplay, isAddress } from '../src/adapters/dom.js'
import { libraryDefinitions } from '../tools/build.js'
import { CHROME, launch } from '../tools/chrome.js'
import { viewerServer } from '../tools/serve.js'

const LIBRARY = 'node_modules/govuk-mobile-prototype-components/src/components'
const PROPOSED = 'components'

// The adapter knows where a link goes by its attribute's name. This holds
// the library, and the components proposed for it, to those names, so moving
// the library's pin can't bring in a link the adapter doesn't know.
test('every link in a template of the library\'s goes where an attribute the adapter knows says', () => {
  const templates = [LIBRARY, PROPOSED].flatMap(directory => readdirSync(directory)
    .flatMap(folder => readdirSync(join(directory, folder)).filter(file => file.endsWith('.html')).map(file => join(directory, folder, file))))
  const kebab = property => property.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)
  const attributes = new Set(libraryDefinitions().concat(libraryDefinitions(PROPOSED))
    .flatMap(({ inputs }) => [inputs, ...Object.values(inputs.parts ?? {})].flatMap(part => Object.keys(part.attributes ?? {}))))
  let links = 0
  for (const template of templates) {
    const html = readFileSync(template, 'utf8').replace(/<!--[^]*?-->/g, '')
    // No template has a link of its own to anywhere…
    assert.doesNotMatch(html, /\shref\s*=/i, template)
    // …and each it's told to draw goes where an attribute says, by that name.
    for (const [, bindings] of html.matchAll(/data-attr="([^"]*)"/g)) {
      for (const [attribute, property] of bindings.split(',').map(pair => pair.split(':').map(part => part.trim()))) {
        if (attribute !== 'href') continue
        assert.ok(isAddress(kebab(property)), `${template} draws a link to its ${property}`)
        assert.ok(attributes.has(kebab(property)), `${template} draws a link to its ${property}, which is no attribute`)
        links++
      }
    }
  }
  assert.ok(links >= 10)
})

// The adapter itself, with just enough of a page for it to draw on.

/** An element, as much as the adapter uses of one. */
function fakeElement(localName) {
  const attributes = new Map()
  const element = {
    localName,
    children: [],
    parentElement: null,
    setAttribute: (name, value) => attributes.set(name, value),
    getAttribute: name => attributes.get(name) ?? null,
    removeAttribute: name => attributes.delete(name),
    hasAttribute: name => attributes.has(name),
    attributes,
    append(...nodes) {
      for (const node of nodes) {
        if (typeof node === 'object') node.parentElement = element
        element.children.push(node)
      }
    },
    replaceChildren(...nodes) {
      element.children = []
      element.append(...nodes)
    },
    contains: other => other === element || element.children.some(child => typeof child === 'object' && child.contains(other)),
    querySelectorAll: () => [],
  }
  return element
}

/** Every element under `element`, itself too. */
const all = element => [element, ...element.children.filter(child => typeof child === 'object').flatMap(all)]

/**
 * A display, on a page of fakes. `link(element)` is the link the library
 * would draw inside a component, with its address, and `press(link)` presses
 * it, returning whether the browser was stopped from following it.
 */
function display() {
  const listeners = {}
  const root = fakeElement('govuk-app')
  root.addEventListener = (type, listener) => { listeners[type] = listener }
  root.ownerDocument = { createElement: fakeElement, activeElement: null }
  const left = []
  const pressed = []
  const show = createDisplay(root, {
    journey: { press: action => pressed.push(action), back() {}, change() {}, choose() {} },
    leave: url => left.push(url),
  })
  return {
    root,
    left,
    pressed,
    show,
    link(component, attribute = 'href') {
      const link = fakeElement('a')
      link.setAttribute('href', component.getAttribute(attribute))
      link.closest = () => link
      link.matches = selector => selector === 'a[href]'
      component.append(link)
      return link
    },
    press(link) {
      let stopped = false
      listeners.click({ target: link, preventDefault: () => { stopped = true } })
      return stopped
    },
  }
}

const GOV = 'https://www.gov.uk/council-tax'
const ELSEWHERE = 'https://elsewhere.example/sign-in'

const screen = {
  screen: 'one',
  attributes: { background: 'grouped' },
  components: [
    { type: 'nav-bar', attributes: { title: 'Links', 'back-href': ELSEWHERE } },
    { type: 'text', text: ['Pay your ', { type: 'link', attributes: { href: GOV }, text: 'Council Tax' }] },
    { type: 'grouped-list', children: [
      { type: 'grouped-list-row', attributes: { type: 'link', href: ELSEWHERE }, text: 'Sign in' },
      { type: 'grouped-list-row', attributes: { type: 'link', href: ELSEWHERE }, text: 'Continue', action: { go: 'two' } },
    ] },
  ],
}

test('nothing it draws has a prototype\'s address on it', () => {
  const { root, show } = display()
  show(screen)
  const drawn = all(root).flatMap(element => [...element.attributes].map(([name, value]) => ({ element: element.localName, name, value })))
  assert.ok(drawn.length > 8)
  for (const { element, name, value } of drawn) assert.doesNotMatch(value, /:|\/\/|elsewhere|gov\.uk/, `${element}'s ${name}`)
  const addresses = drawn.filter(({ name }) => isAddress(name)).map(({ value }) => value)
  assert.deepEqual(addresses, ['#link-1', '#link-2', '#link-3'])
})

test('nor has the screen behind a sheet', () => {
  const { root, show } = display()
  show({ ...screen, screen: 'sheet', sheet: { behind: screen } })
  const addresses = all(root).flatMap(element => [...element.attributes]).filter(([name]) => isAddress(name)).map(([, value]) => value)
  assert.equal(addresses.length, 6)
  assert.equal(new Set(addresses).size, 6)
  assert.ok(addresses.every(address => /^#link-\d+$/.test(address)))
})

test('pressing a link goes nowhere, and says where it would have gone', () => {
  const { root, show, link, press, left } = display()
  show(screen)
  const [bar, , inline, , row] = all(root).filter(element => element.localName.startsWith('govuk-app-') && element.localName !== 'govuk-app-screen')
  assert.equal(inline.localName, 'govuk-app-link')
  assert.equal(press(link(inline)), true)
  assert.equal(press(link(row)), true)
  assert.equal(press(link(bar, 'back-href')), true)
  assert.deepEqual(left, [GOV, ELSEWHERE, ELSEWHERE])
})

test('a link with an action is a button, which does its action', () => {
  const { root, show, pressed } = display()
  show(screen)
  const row = all(root).filter(element => element.localName === 'govuk-app-grouped-list-row')[1]
  assert.equal(row.hasAttribute('href'), false)
  assert.equal(row.getAttribute('works'), '')
  assert.deepEqual(pressed, [])
})

// In the Chrome already installed, with the library drawing the links.
// Skipped where there's none, as where pull requests are tested.

const app = JSON.parse(readFileSync('prototypes/app.json', 'utf8'))
/** The screens that say where anything goes. */
const withLinks = Object.keys(app.screens).filter(name => JSON.stringify(app.screens[name]).includes('href'))

test('in a browser, no link on any screen of the app prototype goes anywhere, and each says where it would', { skip: !existsSync(CHROME) && 'Chrome isn\'t installed' }, async () => {
  const server = viewerServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const viewer = `http://127.0.0.1:${server.address().port}/viewer/`
  const { page, close } = await launch()
  try {
    let links = 0
    for (const name of withLinks) {
      await page.open(`${viewer}?prototype=app&screen=${name}`)
      const found = await page.evaluate(`(() => {
        const phone = document.querySelector('govuk-app')
        return {
          links: [...phone.querySelectorAll('a[href]')].map(link => link.getAttribute('href')),
          addresses: [...phone.querySelectorAll('*')].flatMap(element => [...element.attributes]
            .filter(attribute => attribute.value.includes('//') && !attribute.value.startsWith(location.origin))
            .map(attribute => element.localName + ' ' + attribute.name + '=' + attribute.value)),
        }
      })()`)
      assert.deepEqual(found.addresses, [], name)
      // So opening one in a new tab, or copying it, gives only the viewer.
      for (const link of found.links) assert.match(link, /^#link-\d+$/, name)
      links += found.links.length
    }
    assert.ok(links >= 20, `only ${links} links were drawn`)

    // Pressed, and with the keyboard, a link says where it would go.
    const written = withLinks[0]
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await page.open(`${viewer}?prototype=app&screen=${written}`)
    const says = () => page.evaluate(`document.getElementById('notice').hidden ? '' : document.getElementById('notice').textContent`)
    const first = await page.evaluate(`(() => {
      const link = [...document.querySelectorAll('govuk-app a[href]')].find(link => !link.closest('[inert]'))
      link.focus()
      // A link still, which the Tab key reaches.
      return { link: link.matches(':any-link'), reached: link.tabIndex === 0, focused: document.activeElement === link }
    })()`)
    assert.deepEqual(first, { link: true, reached: true, focused: true })
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\\r' })
    await page.settle()
    assert.match(await says(), /^This would open https:\/\/[a-z.]*gov\.uk/)
    assert.equal(await page.evaluate('location.href'), `${viewer}?prototype=app&screen=${written}`)
  } finally {
    await close()
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
})
