import { readdirSync, readFileSync } from 'node:fs'

// Every prototype in prototypes/, with its screens, each of which the viewer
// can open on with ?screen=. Each example's page shows its JSON in parts: what
// it says about the whole prototype, then each screen's, as written, then
// each of its custom components, in its parts: HTML, CSS and JavaScript.
/** How big a picture is, from the length of its base64. */
const size = characters => {
  const bytes = Math.floor(characters * 3 / 4)
  return bytes < 1024 ? `${bytes} bytes` : `${Math.round(bytes / 1024)}KB`
}

export default function () {
  const json = value => JSON.stringify(value, null, 2)
  return readdirSync('prototypes')
    .filter(file => file.endsWith('.json'))
    .sort()
    .map(file => {
      const prototype = JSON.parse(readFileSync(`prototypes/${file}`, 'utf8'))
      const { screens, 'custom-components': custom = {}, ...settings } = prototype
      return {
        id: prototype.id,
        title: prototype.title,
        start: prototype.start,
        uses: Object.keys(prototype.uses ?? {}),
        screens: Object.keys(screens),
        settings: json(settings),
        screenJson: Object.entries(screens).map(([name, screen]) => ({ name, json: json(screen) })),
        custom: Object.entries(custom).map(([name, { html, css, js, images = {} }]) => ({
          name,
          parts: [['HTML', 'html', html], ['CSS', 'css', css], ['JavaScript', 'js', js]].filter(([, , text]) => text).map(([label, language, text]) => ({ label, language, text })),
          images: Object.entries(images).map(([file, data]) => ({ file, data, size: size(data.length - data.indexOf(',') - 1) })),
        })),
        json: prototype,
      }
    })
}
