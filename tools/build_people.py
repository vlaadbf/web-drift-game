"""Trecătorii: 135 de oameni diferiți (trup, vârstă, haine, păr, ocupație), făcuți din datele MakeHuman (CC0) și fotografiați într-o singură imagine.

    python3 tools/build_people.py <makehuman/data> <folder de lucru> vara|iarna
    node tools/build_people.mjs <folder de lucru>      (cere Playwright; scrie oameni.png în folderul de lucru)
    python3 tools/build_people.py --webp <folder de lucru> assets/oameni/vara.webp

Primul pas scrie câte un om pe care îl știe citi src/human.js, plus texturile micșorate; al doilea îi îmbracă, îi așază în poze și îi desenează.
"""
import json, os, random, subprocess, sys
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

if sys.argv[1] == '--webp': Image.open(f'{sys.argv[2]}/oameni.png').save(sys.argv[3], quality=82, method=6, exact=True); sys.exit()
D, W, COLD = sys.argv[1], sys.argv[2], sys.argv[3] == 'iarna'; os.makedirs(f'{W}/tex', exist_ok=True)
N = 135
R = random.Random(97 if COLD else 41)
pick = R.choice
MEN = ['male_casualsuit01', 'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit04', 'male_casualsuit05', 'male_casualsuit06', 'male_elegantsuit01', 'male_worksuit01']
WARM = ['male_casualsuit01', 'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit05', 'male_casualsuit05', 'male_elegantsuit01']  # cu mâneci lungi
WOMEN = ['female_casualsuit01', 'female_casualsuit02', 'female_elegantsuit01', 'female_sportsuit01']
HAIR = {'male': ['short01', 'short02', 'short03', 'short04', 'short02', 'short04'], 'female': ['bob01', 'bob02', 'braid01', 'long01', 'ponytail01', 'long01', 'ponytail01', 'short03']}
SKIN = {('young', 'male'): ['young_lightskinned_male_diffuse', 'young_lightskinned_male_diffuse2', 'young_lightskinned_male_diffuse3'], ('young', 'female'): ['young_lightskinned_female_diffuse', 'young_lightskinned_female_diffuse2', 'young_lightskinned_female_diffuse3'],
        ('middle', 'male'): ['middleage_lightskinned_male_diffuse', 'middleage_lightskinned_male_diffuse2'], ('middle', 'female'): ['middleage_lightskinned_female_diffuse', 'middleage_lightskinned_female_diffuse2'],
        ('old', 'male'): ['old_lightskinned_male_diffuse', 'old_lightskinned_male_diffuse2'], ('old', 'female'): ['old_lightskinned_female_diffuse', 'old_lightskinned_female_diffuse2']}
ACTS = {'child': ['pockets', 'ball', 'wave', 'phone', 'hips'], 'young': ['pockets', 'film', 'phone', 'call', 'crossed', 'hips', 'smoke', 'coffee', 'bag', 'talk', 'wave', 'eat'], 'middle': ['pockets', 'phone', 'call', 'crossed', 'hips', 'smoke', 'coffee', 'bag', 'talk', 'film', 'broom', 'behind'], 'old': ['cane', 'behind', 'bag', 'talk', 'crossed', 'cane', 'broom', 'pockets']}


def person(i):
    age = 'child' if i % 13 == 6 else 'old' if i % 13 in (3, 10) else 'middle' if i % 13 in (1, 5, 8, 12) else 'young'
    sex = 'female' if i % 2 else 'male'; fat = R.random(); m = {}
    # vârsta: MakeHuman are copil, tânăr și bătrân; restul e între ele
    ages = {'child': {'child': R.uniform(.45, .8)}, 'young': {'young': 1}, 'middle': {'young': R.uniform(.35, .6)}, 'old': {'old': R.uniform(.7, 1)}}[age]
    k = next(iter(ages.values())); ages = ages | ({'young': 1 - k} if age in ('child', 'old') else {'old': 1 - k} if age == 'middle' else {})
    heavy = {'child': .15, 'young': .3, 'middle': .75, 'old': .7}[age] * fat; thin = max(0, .4 - fat) if age != 'middle' else 0; strong = R.uniform(0, .5) if sex == 'male' and age in ('young', 'middle') else 0
    for a, q in ages.items():
        m[f'macrodetails/caucasian-{sex}-{a}'] = q
        for mus, x in (('averagemuscle', 1 - strong), ('maxmuscle', strong)):
            for wt, y in (('maxweight', heavy), ('minweight', thin), ('averageweight', 1 - heavy - thin)):
                if x * y > .01: m[f'macrodetails/universal-{sex}-{a}-{mus}-{wt}'] = q * x * y
    kid = age == 'child'; tall = {'male': 1.77, 'female': 1.65}[sex] + R.gauss(0, .06) - (.05 if age == 'old' else 0); tall = R.uniform(1.18, 1.5) if kid else tall
    suit = pick(WARM[:5] if COLD and (kid or sex == 'female') else WARM) if COLD else pick([s for s in (MEN[:6] if kid or (sex == 'female' and R.random() < .35) else MEN if sex == 'male' else WOMEN) if not (age in ('old', 'middle') and s in ('female_sportsuit01', 'female_casualsuit02'))]); hair = pick(HAIR[sex]); hat = suit != 'male_worksuit01' and age in ('old', 'middle') and sex == 'male' and R.random() < .3
    gray = {'old': R.uniform(.65, 1), 'middle': R.uniform(0, .55)}.get(age, 0); act = ACTS[age][(i * 5 + i // 13) % len(ACTS[age])]
    return dict(morphs=m, height=1.79, wear={'jacket': f'clothes/{suit}/{suit}', 'shoes': (lambda s: f'clothes/{s}/{s}')(pick(['shoes01', 'shoes02', 'shoes03', 'shoes06'])), 'hair': f'hair/{hair}/{hair}'} | ({'hat': 'clothes/fedora01/fedora'} if hat else {}),
                look=dict(tall=round(tall, 3), sex=sex, age=age, suit=suit, hair=hair, act=act, skin=pick(SKIN['young' if kid else age, sex]), tan=round(R.uniform(.78, 1.06), 2), gray=round(gray, 2), dye=pick([[1, 1, 1], [.35, .3, .28], [.6, .45, .35], [1.35, 1.1, .75], [1.5, .7, .4], [.5, .42, .4]]),
                          top=[round(R.random(), 3), round(R.uniform(.15, .8) * R.uniform(.5, 1), 2), round(R.uniform(.45, 1.5), 2)], legs=[pick([.61, .62, .6, .1, .09, 0]), round(R.uniform(.05, .32), 2), round(R.uniform(.45, 1.3), 2)], keep=R.random() < .25, cap=COLD and not hat and R.random() < .6, scarf=COLD and R.random() < .5, wool=[round(R.random(), 3), round(R.uniform(0, .8), 2), round(R.uniform(.3, 1.3), 2)], yaw=round(R.uniform(-.95, .95), 2), seed=round(R.random() * 9, 2)))


people = [person(i) for i in range(N)]


def build(i):
    os.makedirs(f'{W}/{i}', exist_ok=True); json.dump(people[i], open(f'{W}/{i}/om.json', 'w')); q = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_human.py'), D, f'{W}/{i}', f'{W}/{i}/om.json'], capture_output=True, text=True)
    if q.returncode: print(i, people[i]['look'], q.stderr[-400:])


with ThreadPoolExecutor(os.cpu_count()) as ex: list(ex.map(build, range(N)))
json.dump([p['look'] | {'shoes': p['wear']['shoes'].split('/')[-1], 'hat': 'hat' in p['wear']} for p in people], open(f'{W}/people.json', 'w'))


def tex(src, name, size, ao=None):
    im = Image.open(f'{D}/{src}'); im = im.convert('RGBA' if im.mode in ('RGBA', 'P', 'LA') else 'RGB').resize((size, size), Image.LANCZOS)
    if ao and os.path.exists(f'{D}/{ao}'): a = np.asarray(Image.open(f'{D}/{ao}').convert('L').resize((size, size)), float)[..., None] / 255; im = Image.fromarray((np.asarray(im.convert('RGB')) * (.3 + .7 * a)).astype('u1'))
    im.save(f'{W}/tex/{name}.png')


for s in MEN + WOMEN: tex(f'clothes/{s}/{s}_diffuse.png', s, 1024, f'clothes/{s}/{s}_ao.png')
for s in ('shoes01', 'shoes02', 'shoes03', 'shoes06'): tex(f'clothes/{s}/{s}_diffuse.png', s, 512)
for s in set(sum(HAIR.values(), [])): tex(f'hair/{s}/{s}_diffuse.png', s, 512)
for s in sum(SKIN.values(), []): tex(f'skins/textures/{s}.png', s, 1024)
for s, n in (('eyes/materials/brown_eye.png', 'eyes'), ('clothes/fedora01/materials/fedora_texture_grey.png', 'hat'), ('eyebrows/eyebrow001/eyebrow001.png', 'brows'), ('eyelashes/eyelashes01/eyelashes01.png', 'lashes')): tex(s, n, 256)
