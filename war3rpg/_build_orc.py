# -*- coding: utf-8 -*-
"""切分兽族战士 Idle/attack/move 精灵表 -> 8方向 PNG + 8dir GIF + metadata + zip"""
import os, glob, json, zipfile, shutil
from PIL import Image, ImageDraw
from _slice_sheet import slice_sheet, DIRS

ROOT = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(ROOT, '_gen_raw')
OUT = os.path.join(ROOT, 'characters')
CH = 'orc'
ACTIONS = ['Idle', 'attack', 'move']
PROMPT = 'a hulking orc warrior with muscular green skin, tusks, spiked shoulder armor, leather loincloth, wielding a huge two-handed battle axe'

chdir = os.path.join(OUT, CH)
os.makedirs(chdir, exist_ok=True)
meta_states = []
for act in ACTIONS:
    files = glob.glob(os.path.join(RAW, f'{CH}_{act}', '*.png'))
    assert files, f'missing {CH}_{act}'
    actdir = os.path.join(chdir, act)
    slice_sheet(files[0], actdir, f'{CH}_{act}', size=48)
    gif_src = os.path.join(actdir, 'Idle_rotations_8dir.gif')
    gif_dst = os.path.join(actdir, f'{act}_rotations_8dir.gif')
    os.replace(gif_src, gif_dst)
    rotdir = os.path.join(actdir, 'rotations')
    os.makedirs(rotdir, exist_ok=True)
    for d in DIRS:
        src = os.path.join(actdir, d + '.png')
        if os.path.exists(src):
            shutil.move(src, os.path.join(rotdir, d + '.png'))
        else:
            shutil.copy(os.path.join(actdir, '_preview.png'), os.path.join(rotdir, d + '.png'))
    meta_states.append({
        'folder': act,
        'character': {
            'name': act, 'prompt': PROMPT,
            'size': {'width': 48, 'height': 48}, 'directions': 8, 'view': 'low top-down'
        },
        'frames': {'rotations': {d: f'{act}/rotations/{d}.png' for d in DIRS}}
    })

meta = {'group_id': f'generated-{CH}', 'states': meta_states,
        'export_version': '3.1', 'export_date': '2026-12-24'}
with open(os.path.join(chdir, 'metadata.json'), 'w', encoding='utf-8') as f:
    json.dump(meta, f, ensure_ascii=False, indent=2)

# 清理旧预览再打包
for p in glob.glob(os.path.join(chdir, '*.png')) + glob.glob(os.path.join(chdir, '*', '*.png')):
    if os.path.basename(p) == '_preview.png':
        os.remove(p)

zpath = os.path.join(OUT, f'{CH}.zip')
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for root, _, files in os.walk(chdir):
        for fn in files:
            p = os.path.join(root, fn)
            z.write(p, os.path.relpath(p, chdir))

# 预览：3 动作 × 8 方向
CH_SZ = 48
preview = Image.new('RGBA', (8*CH_SZ + 130, len(ACTIONS)*CH_SZ), (20, 27, 40, 255))
draw = ImageDraw.Draw(preview)
for a, act in enumerate(ACTIONS):
    rotdir = os.path.join(chdir, act, 'rotations')
    y = a*CH_SZ
    draw.text((6, y+18), 'orc ' + act, fill=(210, 225, 245, 255))
    for i, d in enumerate(DIRS):
        im = Image.open(os.path.join(rotdir, d + '.png'))
        preview.alpha_composite(im, (130 + i*CH_SZ, y))
preview.save(os.path.join(chdir, '_preview.png'))
print('PACKED', CH, os.path.getsize(zpath), 'bytes')
