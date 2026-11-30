# Textcap (Local GPU Edition)

A private, offline-first multilingual subtitle, timeline, and caption-template editor. Video, audio, transcripts, project files, and exports stay 100% on your computer. The app binds strictly to `127.0.0.1` with zero runtime cloud API calls.

## Highlights

- **Flagship On-Device AI**: Defaults to **Whisper Large-v3-Turbo (Q5_0)** — ~8–10× faster than `large-v3` with near-`large-v3` accuracy across 99+ languages.
- **Three transcription speed profiles**: Fastest uses beam-1 decoding and skips DTW for quicker drafts; Balanced and Best accuracy restore tighter alignment and more careful decoding.
- **Hinglish means Hinglish**: Mixed Hindi/English speech is transcribed without English translation; Hindi/Urdu-script runs are romanized while spoken English stays English. Common English loanwords recognized in Devanagari are normalized to familiar English spellings.
- **NVIDIA CUDA + Flash Attention + Silero VAD v6**: Automatically accelerates transcription on NVIDIA GPUs (with automatic CPU fallback) and skips silence with Silero VAD to eliminate hallucinations and speed up long recordings.
- **Hardware-Accelerated MP4 Export**: Burns styled ASS/libass captions with **NVIDIA NVENC (`h264_nvenc`)** when available, falling back automatically to `libx264`.
- **14 distinct layout templates**: The gallery removes cards that only change font, color, or animation. The AI engine still offers 20 compositional recipes and filters each generated batch for unique geometry.
- **AI Layout Engine**: A fast, deterministic local API gives AI agents four structurally different, editable design directions from a tiny JSON brief. No model, API key, prompt loop, or cloud request is required. See [AI_LAYOUT_ENGINE.md](./AI_LAYOUT_ENGINE.md).
- **Template Studio**: Preview an AI-generated direction, fine-tune it with live controls, and save it as a reusable template.
- **Resolution-aware export**: Render captioned video at Original, HD 1080p, 2K 1440p, or 4K 2160p, with captions laid out at the output resolution.
- **Pro Timeline Editor**: Multi-row collision-free lanes, drag-to-move, edge trimming, word-aware split at playhead, 50-step undo/redo (`Ctrl+Z` / `Ctrl+Shift+Z`), zoom (1×–12×), and resizable height.

## Quick Start

```powershell
# 1. Install dependencies, CUDA/CPU whisper.cpp, Silero VAD v6, and Large-v3-Turbo Q5
./setup.ps1

# Optional: install an additional model (e.g., for speech-to-English translation)
./setup.ps1 -Model large-v3-q5_0

# 2. Start the local server
./start.bat
```

The launcher starts the local server and opens **http://127.0.0.1:4177** when ready. For development, `npm start` still works.

## Verification

```powershell
npm run check
npm test
```

## Notes

- **Translation to English**: OpenAI's `large-v3-turbo` is optimized for same-language transcription. For speech-to-English translation (`-tr`), install `medium-q5_0` or `large-v3-q5_0` with `./setup.ps1 -Model large-v3-q5_0`.
- **Hindi & Urdu Scripts**: Select Hindi (`hi`) or Urdu (`ur`) explicitly in the Auto Subtitles dialog to enforce Devanagari or Urdu script output.

## Text Behind Subject (optional)

Enable "Text behind subject" in the Export dialog to composite captions behind the main subject (person) in the video. Requires Python 3 + rembg:

```powershell
pip install rembg opencv-python numpy
```

If these are missing, the export falls back to standard burned-in captions.
