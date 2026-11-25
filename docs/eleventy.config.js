import { govukEleventyPlugin } from '@x-govuk/govuk-eleventy-plugin'

// Builds the documentation site from docs/, as the component library builds
// its own. The viewer has no build step: it's copied into the site as it is,
// with everything it loads, at the same paths as in the repository, so each
// prototype can be opened from its page.
export default async function (eleventyConfig) {
  await eleventyConfig.addPlugin(govukEleventyPlugin, {
    header: {
      productName: 'App prototype schema',
      phaseBanner: {
        tag: { text: 'Alpha' },
        text: 'This is a new tool for prototyping the GOV.UK app. Things will change as it grows.'
      }
    },
    serviceNavigation: {
      navigation: [
        { text: 'Get started', href: '/get-started/' },
        { text: 'Guide', href: '/guide/' },
        { text: 'Reference', href: '/reference/' },
        { text: 'Prototypes', href: '/prototypes/' }
      ]
    },
    markdown: {
      headingPermalinks: true
    },
    titleSuffix: 'GOV.UK app prototype schema',
    footer: {
      meta: {
        items: [
          { href: 'https://github.com/alphagov/govuk-mobile-prototype-schema', text: 'GitHub repository' },
          { href: 'https://alphagov.github.io/govuk-mobile-prototype-components/', text: 'Component library' }
        ]
      }
    }
  })

  // The viewer, and what it loads: the engine, the proposed components, the
  // prototypes, the data bank, the schema, and the library.
  for (const directory of ['viewer', 'src', 'components', 'prototypes', 'bank', 'schema/0']) {
    eleventyConfig.addPassthroughCopy({ [directory]: directory })
    eleventyConfig.addWatchTarget(`${directory}/`)
  }
  const library = 'node_modules/govuk-mobile-prototype-components/src'
  eleventyConfig.addPassthroughCopy({ [library]: library })

  return {
    dir: {
      input: 'docs',
      output: '_site',
      includes: '_includes',
      data: '_data'
    },
    // Not Nunjucks: the pages' examples write a value as {{ path }}, as a
    // prototype's text does, and Nunjucks would fill it in, with nothing.
    markdownTemplateEngine: false,
    htmlTemplateEngine: 'njk'
  }
}
