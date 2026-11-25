import { readdirSync, readFileSync } from 'node:fs'

// Every prototype in prototypes/, with its screens, each of which the viewer
// can open on with ?screen=.
export default function () {
  return readdirSync('prototypes')
    .filter(file => file.endsWith('.json'))
    .sort()
    .map(file => {
      const json = JSON.parse(readFileSync(`prototypes/${file}`, 'utf8'))
      return { id: json.id, title: json.title, start: json.start, uses: Object.keys(json.uses ?? {}), screens: Object.keys(json.screens), json }
    })
}
