"""Cut a take into a website loop from chosen stretches, kept at their own speed (the Mark mistakes film).

    python3 scripts/site-clips/segments.py <in.mp4> <out dir> <name> --seg A-B [--seg A-B ...] [--fade 0.5]
                                           [--poster T] [--hold-end S] [--crf 27] [--vp9-crf 38]

cut.py shortens every still stretch, which suits a loop of taps; a take ticks its timer every second, so nothing in it
looks still, and its holds (a card being read) must stay as long as chosen. Here each --seg is a stretch of the input
(seconds), joined in order, the end cross-faded into the first frame. Writes <name>.mp4 (H.264), <name>.webm (VP9) and
<name>.jpg (the poster at --poster seconds of the cut film), 600 px wide, 30 fps, as cut.py's.
"""
import argparse
import json
import os
import subprocess

FPS = 30
H264 = ['-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation',
        '-profile:v', 'high', '-g', '60', '-movflags', '+faststart', '-pix_fmt', 'yuv420p']
VP9 = ['-c:v', 'libvpx-vp9', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pix_fmt', 'yuv420p']


def run(*a):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out'); ap.add_argument('name')
    ap.add_argument('--seg', action='append', required=True)
    ap.add_argument('--fade', type=float, default=0.5)
    ap.add_argument('--hold-end', type=float, default=0,
                    help='hold the last frame this long: simctl writes no frame while the screen stands still, so a recording '
                         'that stops on a card ends on it')
    ap.add_argument('--poster', type=float)
    ap.add_argument('--crf', type=int, default=27, help='H.264; higher is smaller')
    ap.add_argument('--vp9-crf', type=int, default=38)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    segs = [tuple(float(x) for x in s.split('-')) for s in a.seg]
    parts, starts, at = [], [], 0.0
    for i, (s, e) in enumerate(segs):
        parts.append(f'[c]trim={s}:{e},setpts=PTS-STARTPTS[s{i}]' if i == 0 else f'[c{i}]trim={s}:{e},setpts=PTS-STARTPTS[s{i}]')
        starts.append(round(at, 2))
        at += e - s
    split = f'[0:v]fps={FPS},setsar=1,split={len(segs)}' + ''.join(['[c]' if i == 0 else f'[c{i}]' for i in range(len(segs))])
    joined = ''.join(f'[s{i}]' for i in range(len(segs))) + f'concat=n={len(segs)}:v=1:a=0'
    joined += f',tpad=stop_mode=clone:stop_duration={a.hold_end}[j]' if a.hold_end else '[j]'
    total = at + a.hold_end
    f = a.fade
    # The end fades into the first frame: the loop has no seam.
    loop = (f'[j]split[j1][j2];[j2]trim=0:{1 / FPS},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration={f}[first];'
            f'[j1][first]xfade=transition=fade:duration={f}:offset={total - f}[v]')
    graph = ';'.join([split] + parts + [joined, loop])
    tmp = os.path.join(a.out, f'{a.name}.full.mp4')
    run('-i', a.src, '-filter_complex', graph, '-map', '[v]', '-an', '-c:v', 'libx264', '-crf', '10', '-pix_fmt', 'yuv420p', tmp)
    run('-i', tmp, *H264, '-crf', str(a.crf), os.path.join(a.out, f'{a.name}.mp4'))
    run('-i', tmp, *VP9, '-crf', str(a.vp9_crf), os.path.join(a.out, f'{a.name}.webm'))
    run('-ss', str(a.poster if a.poster is not None else 0), '-i', tmp, '-frames:v', '1', '-q:v', '3', os.path.join(a.out, f'{a.name}.jpg'))
    os.remove(tmp)
    kb = {k: round(os.path.getsize(os.path.join(a.out, f'{a.name}.{k}')) / 1024) for k in ('mp4', 'webm', 'jpg')}
    print(json.dumps({'name': a.name, 'seconds': round(total, 2), 'segmentStarts': starts, 'kb': kb}))


if __name__ == '__main__':
    main()
