# -*- coding: utf-8 -*-
"""把 4x2 网格的 8 方向精灵表切分成 8 张 48x48 透明 PNG，并合成 8dir GIF。"""
import sys, os
import numpy as np
from PIL import Image

DIRS = ['south', 'south-west', 'west', 'north-west', 'north', 'north-east', 'east', 'south-east']
GRID_COLS, GRID_ROWS = 4, 2

def black_to_alpha(arr, bg, thr=26, soft=70):
    dist = np.linalg.norm(arr.astype(np.float32) - bg, axis=2)
    alpha = np.clip((dist - thr) * 255.0 / (soft - thr), 0, 255).astype(np.uint8)
    return np.dstack([arr, alpha])

def slice_sheet(src, outdir, prefix, size=48, keep_scale=0.90):
    im = Image.open(src).convert('RGB')
    W, H = im.size
    full = np.array(im)
    # 自动采样四角背景色（取中位数）
    corners = np.concatenate([full[:16,:16].reshape(-1,3), full[:16,-16:].reshape(-1,3),
                              full[-16:,:16].reshape(-1,3), full[-16:,-16:].reshape(-1,3)])
    bg = np.median(corners, axis=0)
    # 先清整图右下角平台水印区（角色脚底不会到这么低），填背景色而非纯黑
    full[int(H*0.905):, int(W*0.83):] = bg
    im = Image.fromarray(full)
    cw, ch = W // GRID_COLS, H // GRID_ROWS
    cells = []
    for r in range(GRID_ROWS):
        for c in range(GRID_COLS):
            cell = im.crop((c*cw, r*ch, (c+1)*cw, (r+1)*ch))
            cells.append(black_to_alpha(np.array(cell), bg=bg))

    # 逐格测量角色 bbox
    boxes = []
    for rgba in cells:
        m = rgba[:, :, 3] > 40
        yy, xx = np.where(m)
        if len(xx):
            boxes.append((xx.min(), yy.min(), xx.max(), yy.max()))
        else:
            boxes.append(None)
    valid = [b for b in boxes if b]
    if not valid:
        raise RuntimeError('no foreground found')
    max_h = max(b[3]-b[1]+1 for b in valid)
    max_w = max(b[2]-b[0]+1 for b in valid)
    target_h = size * keep_scale
    scale = min(target_h / max_h, (size*0.96) / max_w)
    foot_y = size * 0.95
    cx, cy = size / 2.0, size / 2.0

    frames = []
    for rgba, b in zip(cells, boxes):
        cim = Image.fromarray(rgba, 'RGBA')
        if b:
            x0, y0, x1, y1 = b
            # 按角色 bbox 裁剪再缩放，避免整格缩放带来的定位误差
            crop = cim.crop((x0, y0, x1+1, y1+1))
            nw, nh = max(1, int(round((x1-x0+1)*scale))), max(1, int(round((y1-y0+1)*scale)))
            resized = crop.resize((nw, nh), Image.LANCZOS)
            canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
            ox = int(round(cx - nw/2.0))
            oy = int(round(foot_y - nh))
            canvas.alpha_composite(resized, (ox, oy))
        else:
            canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        frames.append(canvas)

    os.makedirs(outdir, exist_ok=True)
    for d, f in zip(DIRS, frames):
        f.save(os.path.join(outdir, d + '.png'))
    dur = 260
    frames[0].save(os.path.join(outdir, 'Idle_rotations_8dir.gif'),
                   save_all=True, append_images=frames[1:], duration=dur, loop=0,
                   disposal=2, transparency=0)
    sheet = Image.new('RGBA', (size*8, size), (26, 34, 48, 255))
    for i, f in enumerate(frames):
        sheet.alpha_composite(f, (i*size, 0))
    sheet.save(os.path.join(outdir, '_preview.png'))
    print('OK', prefix, 'scale=%.3f' % scale, 'max_h=%d max_w=%d' % (max_h, max_w))
    return frames

if __name__ == '__main__':
    slice_sheet(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'sheet')
