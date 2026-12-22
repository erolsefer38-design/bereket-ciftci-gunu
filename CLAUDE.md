# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

The workspace has one project, `gubre-sitesi/`. It is a single-page event registration site, "Bereket Çiftçi Günü", a free farmer event run by the fertilizer company "Bereket Gübre Tedarik". All site text is in Turkish (`lang="tr"`), so keep new user-facing copy in Turkish.

The site is `gubre-sitesi/index.html` (inline CSS, inline SVG and inline JS) plus one image, `gubre-sitesi/stand.jpg` (the "Çiftçilerimiz standımızı ziyaret ediyor" section, `#stand`). When republishing the artifact, send both files. There is no build step, linter or test suite. The workspace root is a git repository, pushed to the public GitHub repo `erolsefer38-design/bereket-ciftci-gunu` (branch `main`); `.env` is gitignored and must never be committed. Git and gh were installed via winget, so in an old shell call them as `C:\Program Files\Git\cmd\git.exe` and `C:\Program Files\GitHub CLI\gh.exe`. The only external dependency is Google Fonts (Barlow and Barlow Condensed).

It is hosted as a Claude artifact (slug `a969a4ed-f5cd-4614-844b-21a497e34a14`) that declares the `db` and `user` capabilities. Opened as a local file, the database is absent and the form falls back to copyable text.

## Backend (FAQ chatbot)

- `worker/index.js` is a Cloudflare Worker (config `wrangler.jsonc` at the root). It serves `gubre-sitesi/` as static assets and handles `POST /api/chat`, which calls the OpenAI Chat Completions API with `OPENAI_API_KEY` / `OPENAI_MODEL`. The key never reaches the browser.
- Local dev: `npx wrangler dev` reads the secrets from `.env` at the root (gitignored; `.env.example` is the template). Production: `npx wrangler secret put OPENAI_API_KEY`, then `npx wrangler deploy`.
- `gubre-sitesi/faq.json` is the single FAQ source: the Worker builds its system prompt from it, and the page uses it for the question chips and for keyword-matched fallback answers when `/api/chat` is unreachable (artifact, file://, no key).
- `gubre-sitesi/.assetsignore` keeps that folder's own `node_modules` and package files out of the deployed assets.
- The chat panel (`#chat`) opens only after the registration form is submitted. Only chat messages are sent to OpenAI, never the form data; the KVKK text says so (`KVKK_SURUM` v2).
- On Cloudflare the artifact `db` is absent, so registrations there fall back to copyable text. Storing them on Cloudflare would need e.g. D1.

## Architecture

- `HEDEF` (top of the main script) is the event start, which is also the registration deadline: `2026-12-27T15:00:00+03:00`. The countdown, the displayed dates and the form closing all come from it. The yellow strip's "27 Aralık" is hardcoded and must be changed with it.
- `PROG` (agenda), `CARDS` + `ICON` ("Neler var?"), `CROPS` (crop dropdown) are data arrays rendered with map().join('').
- Registration: each person writes one document, `kayitlar/<user.id()>`, with `set` (re-submitting updates it; `olusturma` keeps the first time). KVKK consent is stored as `kvkkOnay`, `kvkkMetinSurum` (`KVKK_SURUM`), `kvkkOnayZamani`; marketing consent as `ticariIletiOnay`. If the KVKK text changes, bump `KVKK_SURUM`.
- DB rules (set via declare_capabilities, not in the file): `kayitlar` read admin / write owner; `kayitlar/{self}` read view / write interact. So only Contributors and above can register, each sees only their own record, and the owner/editors see all.
- The "Gelen kayıtlar" table is hidden and only appears when `onSnapshot` on the whole collection succeeds (owner/editors). Values from the db are escaped with `esc()`.
- The deadline is enforced only client-side.

Theming uses CSS custom properties with `light-dark()`; `data-theme` on `<html>` can force light or dark. Colors should come from the `:root` variables.

Venue, phone, agenda, legal entity and the KVKK text are placeholders/templates and are labeled as examples ("örnektir").

## Do not edit

The last `<script type="module">` (minified, uses `self.claude?.hot`) is the Claude Artifacts runtime's form-state preservation snippet. Leave it as it is.
