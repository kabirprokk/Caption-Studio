# Textcap (Local GPU Edition)

A private, offline-first multilingual subtitle, timeline, and caption-template editor. Video, audio, transcripts, project files, and exports stay 100% on your computer. The app binds strictly to `127.0.0.1` with zero runtime cloud API calls.

## Highlights

- **Flagship On-Device AI**: Defaults to **Whisper Large-v3-Turbo (Q5_0)** — ~8–10× faster than `large-v3` with near-`large-v3` accuracy across 99+ languages.
- **NVIDIA CUDA + Flash Attention + Silero VAD v6**: Automatically accelerates transcription on NVIDIA GPUs (with automatic CPU fallback) and skips silence with Silero VAD to eliminate hallucinations and speed up long recordings.
- **Hardware-Accelerated MP4 Export**: Burns styled ASS/libass captions with **NVIDIA NVENC (`h264_nvenc`)** when available, falling back automatically to `libx264`.
- **144+ Caption Presets & Template Studio**: 12 art directions × 12 treatments, dynamic OS font loading in browser preview, 10 ASS animations (including word-level karaoke), and a standalone Template Studio to save/manage custom looks.

- **HD Viral Style Library (60+ presets)**: Ported high-quality animated caption styles (gradients, outer strokes, glow, shake, zoom-in, word-by-word, glow-pulse) with multilingual + RTL support (Urdu, Arabic, Hindi).
- **Pro Timeline Editor**: Multi-row collision-free lanes, drag-to-move, edge trimming, word-aware split at playhead, 50-step undo/redo (`Ctrl+Z` / `Ctrl+Shift+Z`), zoom (1×–12×), and resizable height.

## Quick Start

```powershell
# 1. Install dependencies, CUDA/CPU whisper.cpp, Silero VAD v6, and Large-v3-Turbo Q5
./setup.ps1

# Optional: install an additional model (e.g., for speech-to-English translation)
./setup.ps1 -Model large-v3-q5_0

# 2. Start the local server
npm start
```

Then open **http://127.0.0.1:4177** in your browser.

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
