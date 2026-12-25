# -*- coding: utf-8 -*-
"""切分所有精灵表 -> 8方向 PNG + rotations_8dir.gif + metadata.json + 角色 zip 包"""
import os, glob, json, zipfile, shutil
from PIL import Image
from _slice_sheet import slice_sheet, DIRS

ROOT = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(ROOT, '_gen_raw')
OUT = os.path.join(ROOT, 'characters')
os.makedirs(OUT, exist_ok=True)

CHARS = ['archer', 'mage', 'elf', 'skeleton']
ACTIONS = ['Idle', 'attack', 'move']
# archer_Idle 用 _gen_test 里那张
TEST_SHEET = os.path.join(ROOT, '_gen_test', 'Pixel_art_8_direction_characte_2026-12-24T03-24-58.png')

PROMPTS = {
    'archer': 'an elf archer with neon-free green hooded cloak, leather armor, wooden bow and quiver',
    'mage': 'an elderly human archmage in purple robe with gold trim, pointed hat, glowing blue crystal staff',
    'elf': 'a graceful high elf with silver-white hair, pointed ears, teal-and-gold light armor, elven sword',
    'skeleton': 'an undead skeleton warrior with white bones, glowing green eye sockets, tattered cloak, curved sword',
}

def find_sheet(char, action):
    d = os.path.join(RAW, f'{char}_{action}')
    files = glob.glob(os.path.join(d, '*.png'))
    assert files, f'missing sheet: {d}'
    return files[0]

for ch in CHARS:
    chdir = os.path.join(OUT, ch)
    os.makedirs(chdir, exist_ok=True)
    meta_states = []
    for act in ACTIONS:
        sheet = find_sheet(ch, act)
        actdir = os.path.join(chdir, act)
        slice_sheet(sheet, actdir, f'{ch}_{act}', size=48)
        # 生成对应动作的 8dir gif（把通用名改成动作名）
        gif_src = os.path.join(actdir, 'Idle_rotations_8dir.gif')
        gif_dst = os.path.join(actdir, f'{act}_rotations_8dir.gif')
        os.replace(gif_src, gif_dst)
        meta_states.append({
            'folder': act,
            'character': {
                'name': act,
                'prompt': PROMPTS[ch],
                'size': {'width': 48, 'height': 48},
                'directions': 8,
                'view': 'low top-down'
            },
            'frames': {
                'rotations': {d: f'{act}/rotations/{d}.png' for d in DIRS}
            }
        })
    # 按原 zip 结构组织: <act>/rotations/<dir>.png
    for act in ACTIONS:
        actdir = os.path.join(chdir, act)
        rotdir = os.path.join(actdir, 'rotations')
        os.makedirs(rotdir, exist_ok=True)
        for d in DIRS:
            shutil.move(os.path.join(actdir, d + '.png'), os.path.join(rotdir, d + '.png'))
    # 合并 metadata.json
    meta = {
        'group_id': f'generated-{ch}',
        'states': meta_states,
        'export_version': '3.1',
        'export_date': '2026-12-24'
    }
    with open(os.path.join(chdir, 'metadata.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    # 打包 zip
    zpath = os.path.join(OUT, f'{ch}.zip')
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(chdir):
            for fn in files:
                p = os.path.join(root, fn)
                z.write(p, os.path.relpath(p, chdir))
    print('PACKED', ch, os.path.getsize(zpath), 'bytes')

# 生成大预览拼图：每角色一行，3 动作 × 8 方向
CH, AC = 48, 48
preview = Image.new('RGBA', (8*CH + 130, len(CHARS)*3*AC), (20, 27, 40, 255))
from PIL import ImageDraw
draw = ImageDraw.Draw(preview)
for r, ch in enumerate(CHARS):
    for a, act in enumerate(ACTIONS):
        rotdir = os.path.join(OUT, ch, act, 'rotations')
        y = (r*3 + a)*AC
        draw.text((6, y+18), ch[:4] + ' ' + act[:4], fill=(210, 225, 245, 255))
        for i, d in enumerate(DIRS):
            im = Image.open(os.path.join(rotdir, d + '.png'))
            preview.alpha_composite(im, (130 + i*CH, y))
preview.save(os.path.join(OUT, '_all_preview.png'))
print('ALL DONE ->', OUT)
