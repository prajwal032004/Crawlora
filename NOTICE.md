# Third-party notices

SiteLens source code is MIT licensed (see `LICENSE`). The following assets are **not** covered by the MIT licence:

## MyCustomFont (`apps/web/public/fonts/MyCustomFont.woff`, `MyCustomFont.ttf`)

Created with FontMaker (https://www.fontmaker.co). The licence string embedded in the font files reads:

> "Free version for personal use only. Commercial use requires FontMaker Pro: https://www.fontmaker.co/pro"

If you deploy SiteLens commercially, either obtain a FontMaker Pro licence for this font or remove the two font
files. Removing them is safe: the CSS falls back to Chewy and then the UI font automatically (see `--font-brand`
in `apps/web/src/app/globals.css`).

## Google Fonts — Chewy, Rubik Doodle Shadow

Loaded from fonts.googleapis.com. Both are licensed under the SIL Open Font License 1.1.

## Geist Sans / Geist Mono

Bundled via the `geist` npm package, SIL Open Font License 1.1.

## Runtime dependencies

axe-core (MPL-2.0, loaded unmodified from `public/axe.min.js`), Lighthouse (Apache-2.0), Playwright (Apache-2.0),
WebLLM (Apache-2.0), Transformers.js (Apache-2.0). Downloaded AI model weights (Qwen, Llama, Gemma, Phi, SmolLM)
carry their own licences, which you accept when choosing a model.
