"""Extract animation frames from the credited, unchanged source sheets."""
from pathlib import Path
import json
from PIL import Image, ImageDraw

ROOT = Path(__file__).parent
# Rectangles exclude sheet labels. Within each band, empty columns separate frames.
BANDS = {
    'naruto': {
        'idle': (5, 606, 214, 652), 'run': (267, 606, 522, 652),
        'jump': (5, 676, 187, 722), 'hurt': (5, 746, 77, 787),
        'down': (137, 746, 309, 787), 'light': (5, 809, 177, 851),
        'heavy': (195, 808, 365, 852), 'guard': (5, 606, 36, 652),
        'special': (5, 1111, 394, 1153), 'win': (5, 1020, 267, 1078),
    },
    'sasuke': {
        'idle': (5, 493, 195, 542), 'run': (233, 493, 493, 542),
        'jump': (5, 565, 182, 611), 'hurt': (5, 636, 78, 674),
        'down': (137, 636, 363, 675), 'light': (5, 702, 150, 746),
        'heavy': (175, 701, 393, 746), 'guard': (5, 493, 35, 542),
        'special': (5, 992, 133, 1037), 'win': (5, 911, 374, 959),
    },
    'sakura': {
        'idle': (0,0,166,41), 'run': (0,44,218,85), 'jump': (0,88,132,136),
        'hurt': (0,325,61,367), 'down': (63,325,205,367),
        'light': (0,138,163,186), 'heavy': (165,138,298,186), 'guard': (0,0,28,41),
        'special': (0,533,161,585), 'win': (0,0,166,41),
    },
    'kakashi': {
        'idle': (350,279,605,329), 'run': (337,541,635,588), 'jump': (350,366,555,427),
        'hurt': (345,633,430,674), 'down': (433,633,633,674),
        'light': (347,1068,512,1114), 'heavy': (519,1068,652,1114), 'guard': (355,279,396,329),
        'special': (380,882,500,925), 'win': (350,279,605,329),
    },
    'lee': {
        'idle': (0,0,171,45), 'run': (0,47,210,86), 'jump': (0,90,155,137),
        'hurt': (161,276,233,314), 'down': (235,276,388,318),
        'light': (0,151,156,195), 'heavy': (154,151,314,195), 'guard': (0,0,30,45),
        'special': (0,502,148,548), 'win': (0,0,171,45),
    },
    'itachi': {
        'idle': (5,4205,111,4254), 'run': (190,4205,446,4254), 'jump': (5,4276,185,4326),
        'hurt': (5,4345,73,4392), 'down': (157,4345,339,4392),
        'light': (5,4414,137,4464), 'heavy': (157,4414,341,4464), 'guard': (5,4205,29,4254),
        'special': (5,4653,163,4703), 'win': (5,4205,111,4254),
    },
}

manifest = {}
for name, bands in BANDS.items():
    source = Image.open(ROOT / 'assets' / f'{name}-source.png').convert('RGBA')
    key = source.getpixel((0, 0))[:3]
    source.putdata([(0, 0, 0, 0) if p[:3] == key else p for p in source.get_flattened_data()])
    portraits = {'naruto': (7,60,112,172), 'sasuke': (6,62,106,172), 'sakura': (558,0,672,192), 'kakashi': (12,50,135,156), 'lee': (0,320,253,490), 'itachi': (7,4082,121,4183)}
    source.crop(portraits[name]).save(ROOT / 'assets' / f'{name}-portrait.png')
    atlas = Image.new('RGBA', (1152, len(bands) * 96))
    preview = Image.new('RGB', (1152, len(bands) * 110), '#263345')
    pen = ImageDraw.Draw(preview)
    animations = {}
    for row, (state, bounds) in enumerate(bands.items()):
        band = source.crop(bounds)
        occupied = [band.crop((x, 0, x+1, band.height)).getbbox() is not None for x in range(band.width)]
        runs = []
        start = None
        for x, yes in enumerate(occupied + [False]):
            if yes and start is None:
                start = x
            elif not yes and start is not None:
                # Bridge tiny gaps within a sprite (a detached hand or weapon).
                if any(occupied[x+1:x+3]):
                    continue
                runs.append((start, x))
                start = None
        frames = []
        for a, b in runs:
            frame = band.crop((a, 0, b, band.height))
            box = frame.getbbox()
            if box and box[2] - box[0] > 10 and box[3] - box[1] > (7 if state == 'down' else 15):
                frame = frame.crop(box)
                if name == 'kakashi':
                    frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                frames.append(frame)
        assert frames, (name, state)
        assert len(frames) <= 12, (name, state, len(frames))
        animations[state] = {'row': row, 'count': len(frames)}
        pen.text((2, row * 110 + 2), f'{name} / {state} ({len(frames)})', fill='white')
        for i, frame in enumerate(frames):
            assert frame.width < 96 and frame.height < 86, (name, state, frame.size)
            # Shared foot anchor and cell size prevent vertical jitter.
            atlas.alpha_composite(frame, (i * 96 + (96 - frame.width)//2, row * 96 + 88 - frame.height))
            preview.paste(frame, (i * 96 + (96-frame.width)//2, row * 110 + 104-frame.height), frame)
    atlas.save(ROOT / 'assets' / f'{name}.png')
    preview.save(ROOT / 'assets' / f'{name}-frames.png')
    manifest[name] = animations
    print(name, {k: v['count'] for k, v in animations.items()})
(ROOT / 'sprites.js').write_text('const SPRITE_FRAMES = ' + json.dumps(manifest, indent=2) + ';\n', encoding='utf-8')
