# Textcap AI Style Engine

Textcap ships **no bundled caption looks or preset recipes**. The gallery is
populated only by styles the user saves or imports. Textcap supplies the
renderer, a detailed style contract, a validator, and a live preview; the
external AI supplies the creative design.

This does not require another AI to write code. Ask it for one JSON object, paste
it into **Template Studio → AI Style Workbench**, then validate, preview, edit,
and save it.

## Copy-ready AI workflow

1. Open Template Studio and write a short creative brief with video subject,
   platform, audience, tone, and any face-safe/brand constraints.
2. Click **Copy AI style prompt + renderer contract** and paste that prompt into
   your chosen AI.
3. Ask the AI to return the requested JSON only.
4. Paste its answer into the JSON box and choose **Validate & preview style**.
5. Fine-tune in Customize and save it as one of your own reusable styles.

The prompt contains the live contract, animation names, supported composition
families, defaults, and installed fonts. It asks the AI to design layout,
typography, color, word emphasis, and motion together—not just return a color
palette.

## Local API

Fetch the contract:

```http
GET http://127.0.0.1:4177/api/ai/style-contract
```

Validate an AI result before saving:

```http
POST http://127.0.0.1:4177/api/ai/style/validate
Content-Type: application/json

{
  "name": "Editorial Motion",
  "description": "Warm editorial lower third with restrained word emphasis.",
  "style": {
    "composition": "lower-third",
    "font": "Georgia",
    "fontSize": 54,
    "bold": false,
    "italic": true,
    "color": "#FFF7E8",
    "accent": "#F0B75E",
    "outlineColor": "#17131B",
    "outlineWidth": 2,
    "boxColor": "#17131B",
    "boxOpacity": 78,
    "boxPadding": 18,
    "position": 84,
    "horizontalPosition": 8,
    "align": "left",
    "maxChars": 34,
    "wordMode": "color",
    "animation": "slide-left",
    "animationDuration": 320
  }
}
```

The response contains a normalized `style` safe for Textcap's ASS renderer and
browser preview, plus `warnings` for unknown fields or adjusted values. Save it
through the existing API:

```http
POST http://127.0.0.1:4177/api/templates
Content-Type: application/json

{"name":"Editorial Motion","description":"Warm editorial lower third.","style":{...validated style...}}
```

## Advanced renderer controls

The current contract includes:

- **Composition**: `custom`, `centered`, `lower-third`, `top-title`, `side-label`,
  `full-width`, `stacked`.
- **Typography**: installed font name, size, bold/italic, tracking, uppercase /
  lowercase, right-to-left direction, and target line width.
- **Placement**: horizontal and vertical percentage anchors plus left/center/
  right alignment.
- **Color and depth**: primary/accent colors, 2–5-stop text gradients, inner and
  outer outlines, shadow, glow, box color/opacity/padding/radius.
- **Word treatment**: none, active-word color, pill, or dimmed-karaoke emphasis.
- **Motion**: 20 renderer-supported entrance treatments and an adjustable
  animation duration.

Ranges and enums are returned by the contract endpoint and embedded into the
copy prompt. Unknown fields are dropped instead of being treated as executable
code; numeric values are clamped; unavailable fonts fall back safely. AI output
is a creative starting point, so always preview it over several frames and
backgrounds before exporting.

## Important limits

The style engine is a renderer and validator, **not an embedded image/video AI**.
It does not fine-tune or train the external model. The external AI invents
style values; Textcap checks that they are supported and renders them.
