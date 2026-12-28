# Notices

## Fonts (bundled, SIL Open Font License 1.1)
- EB Garamond (Georg Duffner, Octavio Pardo): `assets/fonts/EBGaramond.ttf`, `EBGaramond-Italic.ttf`; licence `assets/fonts/OFL-EBGaramond.txt`.
- Geist Mono (Vercel): `assets/fonts/GeistMono.ttf`; licence `assets/fonts/OFL-GeistMono.txt`.

## Code
- `scripts/chrome.mjs`, `scripts/brand.mjs` and `scripts/sketo-lint/*`: Sketo's shared modules (`chrome`, `brand`, `color`, `lint`, `lint-media` from `skills/_shared`), copied byte for byte by the repo's sync script.
- `scripts/secrets.mjs`: copied from Sketo's repo-launch-kit. Its rule ideas follow gitleaks' default config (MIT, github.com/gitleaks/gitleaks); the expressions are Sketo's own.
- Everything else is written for this skill.

## Studied, not copied
- GitHub's contribution calendar and star-history.com: the chart formats only. No GitHub logo, Octocat, UI, fonts or colours are used.
- Gource (GPL-3.0) and code_swarm (GPL): concept only (a repository's tree growing over time). No code, assets or look reused.
- Git of Theseus (Apache-2.0): the cohort-as-sediment idea; no code used.
- GitHub Unwrapped (Remotion, custom licence) and git-story (MIT): studied only.

## Board and example data
The design board shows real, public history from expressjs/express (MIT), jqlang/jq (MIT) and sharkdp/hyperfine (MIT / Apache-2.0), read on 2026-12-13. Contributor names are as recorded in those repositories' public git history. Star counts come from GitHub's REST API (star-history endpoint, API version 2026-03-10), read through the builder's own `gh`. Tile 09 of the board uses typed numbers for a fictional project and says so.

The examples read the public git history of jqlang/jq (MIT), sharkdp/fd (MIT / Apache-2.0),
sharkdp/hyperfine (MIT / Apache-2.0), BurntSushi/ripgrep (MIT / Unlicense) and expressjs/express (MIT),
on 13-14 December 2026. Only commit dates, author names as recorded in git, tag names and
dates, star counts (GitHub's weekly star history, read through the builder's own `gh`) and the agents' own
words appear; no source code. An author name that is an email address is shown by its local part. None of these projects is affiliated with Sketo or endorses it,
and no project logo is used.
