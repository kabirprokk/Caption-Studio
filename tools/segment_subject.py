#!/usr/bin/env python3
"""Generate a subject (person) cutout video with alpha channel using rembg.

Usage:
  python segment_subject.py <input_video> <output_webm> [--model u2net]

Requires: python 3.9+, pip install rembg opencv-python numpy
The output is a VP9 (webm) video with alpha, suitable for ffmpeg overlay.
"""
import argparse
import os
import sys
import tempfile
import shutil
import subprocess


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('input')
    ap.add_argument('output')
    ap.add_argument('--model', default='u2net')
    args = ap.parse_args()

    try:
        import cv2
        import numpy as np
        from rembg import remove, new_session
    except Exception as e:
        print(f'MISSING_DEP: {e}', file=sys.stderr)
        sys.exit(2)

    session = new_session(args.model)
    cap = cv2.VideoCapture(args.input)
    if not cap.isOpened():
        print('CANNOT_OPEN_INPUT', file=sys.stderr)
        sys.exit(3)

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0

    tmp = tempfile.mkdtemp(prefix='textcap-seg-')
    try:
        idx = 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            out = remove(rgb, session=session)
            bgra = cv2.cvtColor(out, cv2.COLOR_RGBA2BGRA)
            cv2.imwrite(os.path.join(tmp, f'frame_{idx:06d}.png'), bgra)
            idx += 1
        cap.release()
        if idx == 0:
            print('NO_FRAMES', file=sys.stderr)
            sys.exit(4)

        ffmpeg = os.environ.get('FFMPEG_BIN', 'ffmpeg')
        cmd = [
            ffmpeg, '-y', '-framerate', str(fps),
            '-i', os.path.join(tmp, 'frame_%06d.png'),
            '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p',
            '-b:v', '2M', '-auto-alt-ref', '0',
            args.output,
        ]
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode != 0:
            print('FFMPEG_FAILED:\n' + r.stderr[-2000:], file=sys.stderr)
            sys.exit(5)
        print(f'OK frames={idx} fps={fps}')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
