// Proposed for GOV.UK Chat, and not in the component library: see
// chat-remembered.json. Defined with the library's own foundation, as its
// components are.
import { defineComponent } from '../../node_modules/govuk-mobile-prototype-components/src/foundation/component.js'

await defineComponent({
  name: 'chat-remembered',
  template: new URL('./chat-remembered.html', import.meta.url),
  styles: new URL('./chat-remembered.css', import.meta.url),
  attributes: ['href'],
})
