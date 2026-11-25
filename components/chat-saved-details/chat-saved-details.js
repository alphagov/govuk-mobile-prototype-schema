// Proposed for GOV.UK Chat, and not in the component library: see
// chat-saved-details.json. Defined with the library's own foundation, as its
// components are. Copied from the library's Chat example
// (examples/chat/proposals/chat.js).
import { defineComponent, materialSymbols } from '../../node_modules/govuk-mobile-prototype-components/src/foundation/component.js'

/** What a screen reader says for a saved detail's two buttons. */
function prepareDetail(data) {
  return {
    ...data,
    aboutLabel: `Where the app got this: ${data.label}`,
    useLabel: `Use ${data.label}`,
  }
}

// A saved detail's info button shows where the app got it, and hides it
// again. It changes the drawn row, not the element's attributes, so the row
// isn't drawn again and the checkbox keeps its state.
document.addEventListener('click', event => {
  const about = event.target.closest?.('.govuk-app-chat-saved-detail__about')
  if (!about) return
  const open = about.getAttribute('aria-expanded') !== 'true'
  about.setAttribute('aria-expanded', String(open))
  about.closest('.govuk-app-chat-saved-detail').querySelector('.govuk-app-chat-saved-detail__source').hidden = !open
})

// Both elements share one stylesheet.
const styles = new URL('./chat-saved-details.css', import.meta.url)

await Promise.all([
  defineComponent({ name: 'chat-saved-details', template: new URL('./chat-saved-details.html', import.meta.url), styles, attributes: ['action', 'name', 'value', 'sent'] }),
  defineComponent({ name: 'chat-saved-detail', template: new URL('./chat-saved-detail.html', import.meta.url), styles, attributes: ['label', 'source', 'name', 'value', 'checked'], prepare: prepareDetail, fonts: [materialSymbols] }),
])
