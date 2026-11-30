# Textcap AI Layout Engine

Textcap exposes a local, deterministic style-composition API for AI agents. The
agent only needs to choose a mood, aspect ratio, and optionally a short brief.
Textcap handles layout selection, contrast-safe palettes, valid style values,
available-font fallbacks, and subtitle-renderer compatibility. No API key,
network call, or model inference is used by the engine.

## Fast, token-light contract

Generate four distinct options:

```http
POST http://127.0.0.1:4177/api/ai/layouts
Content-Type: application/json
```

```json
{"m":"editorial","f":"portrait","n":4,"b":"premium skincare"}
```

Short keys: `m` mood, `f` format, `n` option count (1–6), `b` brief (240
characters max), `k` deterministic seed. Full field names also work.

Moods: `auto`, `clean`, `editorial`, `cinematic`, `energetic`, `neon`,
`playful`, `retro`, `educational`. Formats: `portrait`, `landscape`, `square`.

The first response is intentionally compact: IDs, names, short descriptions,
and layout-family IDs—no style payload. The agent can pick one ID, then request
the full style only for that choice:

```http
POST http://127.0.0.1:4177/api/ai/layouts/resolve
Content-Type: application/json
```

```json
{"id":"ai-editorial-ribbon-…","m":"editorial","f":"portrait","b":"premium skincare"}
```

The resolve response contains one validated `style` object that can be passed
to `/api/templates` to save it, or applied to a project style. For a UI client
that needs complete options immediately, generate with `"includeStyles":true`.

## What the engine composes

The engine composes from 20 design recipes: centered word emphasis, active-word
pill, left lower-third ribbon, top kicker, serif
title, double-outline impact stack, neon halo, paper card, typewriter card,
cinema banner, split accent, quiet minimal, vertical stack, broadcast strip,
asymmetric quote, script note, highlight slab, micro caption, side label, and
soft focus. Before returning options, it removes candidates that share the same
visible geometry (placement, alignment, background shape, and line width) even
when their font, color, or animation differs. Mood and aspect ratio affect the
palette and defaults; each result keeps an editable, renderer-safe style. Short
prompts can request a concrete composition (for example, “minimal near the
top”, “cinematic lower third ribbon”, “typewriter card”, or “vertical stack”).
These intent cues rank matching recipes before mood and seeded variation.
Selection is reproducible, and the generator has no external dependencies or
model inference.

## Design references

- [SkillCut](https://github.com/npdk1/SkillCut) (MIT) demonstrates concise,
  agent-readable editing recipes and industry-specific creative direction.
- [XCaptions](https://github.com/Hassan-LLC/xcaptions) (MIT) demonstrates
  browser-local animated subtitle styles and word-timing options.

Textcap uses these as design references; this engine is a new implementation
that composes Textcap's own normalized style model.
