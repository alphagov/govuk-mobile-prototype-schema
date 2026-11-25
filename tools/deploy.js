// Publishes the docs site, with the viewer in it, to GitHub Pages: builds it
// here, where the component library can be installed, and commits what's
// built to the gh-pages branch, which Pages serves as it is.
//
// Built here, not by GitHub Actions, as the library's repository is private:
// installing it needs your own GitHub access. Run from a clean checkout of
// what should be live:
//
//   npm run deploy
//
// Pages serves it at https://alphagov.github.io/govuk-mobile-prototype-schema/,
// so it's built with that path as its prefix.

import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const BRANCH = 'gh-pages'
const PREFIX = '/govuk-mobile-prototype-schema/'

const git = (args, options = {}) => (execFileSync('git', args, { encoding: 'utf8', ...options }) ?? '').trim()

// What's live is always a commit, so it can be found again.
if (git(['status', '--porcelain', '--', '.']) !== '') {
  console.error('There are uncommitted changes here. Commit them, or stash them, before deploying.')
  process.exit(1)
}
const commit = git(['rev-parse', '--short', 'HEAD'])

// A clean build, so nothing left over from an earlier one is published.
rmSync('_site', { recursive: true, force: true })
execFileSync('npx', ['eleventy', '--config=docs/eleventy.config.js', `--pathprefix=${PREFIX}`], { stdio: 'inherit' })
const site = resolve('_site')

// The branch, checked out apart from this one: as it was, or new.
const worktree = mkdtempSync(join(tmpdir(), 'deploy-'))
rmSync(worktree, { recursive: true })
const exists = git(['ls-remote', '--heads', 'origin', BRANCH]) !== ''
if (exists) git(['fetch', '--quiet', 'origin', BRANCH])
git(exists
  ? ['worktree', 'add', '-B', BRANCH, worktree, `origin/${BRANCH}`]
  : ['worktree', 'add', '--orphan', '-b', BRANCH, worktree])

try {
  // Exactly what was built: what's no longer built is removed.
  for (const entry of readdirSync(worktree)) if (entry !== '.git') rmSync(join(worktree, entry), { recursive: true, force: true })
  cpSync(site, worktree, { recursive: true })
  // Served as it is, not through Jekyll, which would leave out node_modules.
  writeFileSync(join(worktree, '.nojekyll'), '')

  git(['add', '--all'], { cwd: worktree })
  if (git(['status', '--porcelain'], { cwd: worktree }) === '') {
    console.log(`Nothing has changed since the last deploy.`)
  } else {
    git(['commit', '--quiet', '-m', `Deploy ${commit}`], { cwd: worktree })
    git(['push', '--quiet', 'origin', BRANCH], { cwd: worktree, stdio: 'inherit' })
    console.log(`Deployed ${commit}.`)
  }
} finally {
  git(['worktree', 'remove', '--force', worktree])
}
