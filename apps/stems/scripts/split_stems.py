#!/usr/bin/env python3
"""
Cuts full-length stem WAVs (e.g. a whole album bounced as one long session) into
per-track compressed files for the stems app.

Input: a split config (see album-split.json):
  { "stems":  [{ "id": "bass", "source": "Bass Bus.wav" }, ...],
    "tracks": [{ "id": "jesus", "title": "Jesus", "start": "10:07.9", "end"?: "13:31" }, ...] }

A track runs from its start to the next track's start (or the end of the sources),
unless "end" is given. Trailing silence is trimmed.

Output, beside the app manifest (album.json):
  <track id>/<stem id>.m4a   one file per track per stem; stems that are silent for
                             the whole track are skipped; mono stems are written mono
and album.json's "tracks" list is rewritten with each track's id, title, duration,
stems and a content version (a hash of its files, used to bust browser caches). Other album.json fields (title, stem names and colors) are left alone.

Usage:
  python3 split_stems.py --config album-split.json --src DIR_WITH_WAVS \\
      --manifest ../src/assets/stems/album.json
Requires ffmpeg/ffprobe. Uses Apple's aac_at encoder when available.
"""

import argparse
import hashlib
import array
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

BUCKETS_PER_SECOND = 10
SILENT_PEAK = 33  # ~ -60 dBFS in 16-bit
MONO_SIDE_PEAK = 16  # ~ -66 dBFS: L and R effectively identical
TAIL_PADDING = 1.0  # seconds kept after the last sound in a track
STEREO_BITRATE = "112k"
MONO_BITRATE = "64k"


def parse_time(t):
    if isinstance(t, (int, float)):
        return float(t)
    total = 0.0
    for part in str(t).strip().split(":"):
        total = total * 60 + float(part)
    return total


def probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a:0",
         "-show_entries", "stream=sample_rate:format=duration", "-of", "json", path],
        check=True, capture_output=True, text=True,
    ).stdout
    d = json.loads(out)
    return int(d["streams"][0]["sample_rate"]), float(d["format"]["duration"])


def analyze(path, sample_rate):
    """One decode pass: per-bucket peak of the mid signal and of the side signal."""
    frames = sample_rate // BUCKETS_PER_SECOND
    chunk_bytes = frames * 2 * 2  # 2 channels of s16
    proc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path,
         "-filter_complex", "pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0-0.5*c1",
         "-f", "s16le", "-acodec", "pcm_s16le", "-"],
        stdout=subprocess.PIPE,
    )
    mids, sides = [], []
    while True:
        buf = proc.stdout.read(chunk_bytes)
        if not buf:
            break
        buf = buf[: len(buf) - len(buf) % 4]
        a = array.array("h", buf)
        if sys.byteorder == "big":
            a.byteswap()
        mid, side = a[0::2], a[1::2]
        mids.append(max(max(mid), -min(mid)))
        sides.append(max(max(side), -min(side)))
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed decoding {path}")
    return mids, sides


def encode(src, dst, start, duration, mono, encoder):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    cmd = ["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.6f}", "-t", f"{duration:.6f}",
           "-i", src]
    if mono:
        cmd += ["-ac", "1"]
    cmd += ["-c:a", encoder, "-b:a", MONO_BITRATE if mono else STEREO_BITRATE,
            "-movflags", "+faststart", dst]
    subprocess.run(cmd, check=True)


def track_version(out_dir, track):
    h = hashlib.sha1()
    for stem_id in track["stems"]:
        with open(os.path.join(out_dir, track["id"], f"{stem_id}.m4a"), "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
    return h.hexdigest()[:10]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", required=True, help="split config JSON (source WAVs + track starts)")
    ap.add_argument("--src", required=True, help="directory containing the source WAVs")
    ap.add_argument("--manifest", required=True, help="app album.json to update (output goes beside it)")
    ap.add_argument("--jobs", type=int, default=6)
    args = ap.parse_args()

    out_dir = os.path.dirname(os.path.abspath(args.manifest))
    with open(args.config) as f:
        config = json.load(f)
    with open(args.manifest) as f:
        manifest = json.load(f)

    stems = config["stems"]
    tracks = sorted(config["tracks"], key=lambda t: parse_time(t["start"]))
    encoders = subprocess.run(["ffmpeg", "-hide_banner", "-encoders"], capture_output=True, text=True).stdout
    encoder = "aac_at" if " aac_at " in encoders else "aac"

    sources = [os.path.join(args.src, s["source"]) for s in stems]
    sample_rate, total = probe(sources[0])
    for src in sources[1:]:
        sr, d = probe(src)
        if sr != sample_rate or abs(d - total) > 0.01:
            sys.exit(f"{src}: {sr} Hz / {d:.3f}s differs from {sample_rate} Hz / {total:.3f}s")

    print(f"Analyzing {len(stems)} stems ({total:.1f}s each)...", flush=True)
    with ThreadPoolExecutor(args.jobs) as pool:
        analyses = list(pool.map(lambda p: analyze(p, sample_rate), sources))

    starts = [parse_time(t["start"]) for t in tracks]
    jobs, out_tracks = [], []
    for i, track in enumerate(tracks):
        start = starts[i]
        end = parse_time(track["end"]) if "end" in track else (starts[i + 1] if i + 1 < len(tracks) else total)
        b0 = int(start * BUCKETS_PER_SECOND)
        b1 = max(b0 + 1, int(end * BUCKETS_PER_SECOND))

        # Trim trailing silence (across all stems).
        last = b0
        for mids, _ in analyses:
            for b in range(min(b1, len(mids)) - 1, b0 - 1, -1):
                if mids[b] >= SILENT_PEAK:
                    last = max(last, b)
                    break
        end = min(end, (last + 1) / BUCKETS_PER_SECOND + TAIL_PADDING)
        duration = end - start

        present = []
        for stem, src, (mids, sides) in zip(stems, sources, analyses):
            if max(mids[b0:b1], default=0) < SILENT_PEAK:
                continue
            mono = max(sides[b0:b1], default=0) < MONO_SIDE_PEAK
            present.append(stem["id"])
            jobs.append((src, os.path.join(out_dir, track["id"], f"{stem['id']}.m4a"), start, duration, mono))
        out_tracks.append({"id": track["id"], "title": track["title"],
                           "duration": round(duration, 3), "stems": present})
        print(f"  {track['id']}: {duration:.1f}s, {len(present)}/{len(stems)} stems", flush=True)

    for track in tracks:
        shutil.rmtree(os.path.join(out_dir, track["id"]), ignore_errors=True)
    print(f"Encoding {len(jobs)} files with {encoder}...", flush=True)
    with ThreadPoolExecutor(args.jobs) as pool:
        list(pool.map(lambda j: encode(*j, encoder), jobs))

    # Content version per track, used by the app to bust caches when audio changes.
    for t in out_tracks:
        t["version"] = track_version(out_dir, t)
    manifest["tracks"] = out_tracks
    with open(args.manifest, "w") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print("Done.")


if __name__ == "__main__":
    main()
