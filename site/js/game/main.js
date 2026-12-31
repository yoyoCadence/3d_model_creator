// 餘燼遺跡 Ember Ruins — third-person game prototype on the comparison page's characters and the
// blender/build_level.py level. Rendering, sky, input and the frame loop live here.
import * as THREE from 'three';
import { Outline } from '../outline.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LIMITS, RANGED, NO_OUTLINE } from '../viewer.js';
import { Level } from './level.js';
import { Actor, loadModel, keepModel } from './actor.js';
import { Player, BURST, HEAVY } from './player.js';
import { SKILLS } from './skills.js';
import { MONSTERS } from './monsters.js';
import './elites.js';   // (gives each of them its chief)
import { perform } from './lordkit.js';
import { LORDS, LordBrain } from './lords.js';
import { Brain, BossBrain, WitchBrain, MonsterBrain } from './ai.js';
import { FollowCam } from './camera.js';
import { Fx, shockR } from './fx.js';
import { Trail } from './trail.js';
import { Props, DROPS, loadKit } from './props.js';
import { Braziers } from './braziers.js';
import { PILLAR, Pillars } from './pillars.js';
import { CLAM, GEYSER, Traps } from './traps.js';
import { Director } from './director.js';
import { BELL, Bells } from './bell.js';
import { THIN, ThinIce } from './thinice.js';
import { Boons } from './boons.js';
import { Training } from './training.js';
import { Flames } from './flames.js';
import { Ice } from './ice.js';
import { Grass } from './grass.js';
import { Nav } from './nav.js';
import { SeaLife, seaProp } from './sea.js';
import { Tide, TIDE } from './tide.js';
import { noiseTexture } from './lava.js';
import { Vents } from './clouds.js';
import { Pad } from './gamepad.js';
import { sweep, rush, star, hunt, popHunters } from './boss.js';

export const ROSTER = [
  { id: 'anvil', name: '鐵砧・布蘭', role: '重裝先鋒', group: '奇幻', url: 'assets/game/blender/anvil.glb', lod: 'assets/game/blender/anvil_lod1.glb', shading: 'pbr', stands: 1.86 },
  { id: 'verdant', name: '翠羽・萊拉', role: '秘法遊俠', group: '奇幻', url: 'assets/game/blender/verdant.glb', lod: 'assets/game/blender/verdant_lod1.glb', shading: 'pbr', stands: 1.76 },
  { id: 'sora', name: '蒼嵐・ソラ', role: '風之弓手', group: '動漫', url: 'assets/game/anime-blender/sora.glb', lod: 'assets/game/anime-blender/sora_lod1.glb', shading: 'toon' },
  { id: 'kai', name: '緋槍・カイ', role: '炎之槍士', group: '動漫', url: 'assets/game/anime-blender/kai.glb', lod: 'assets/game/anime-blender/kai_lod1.glb', shading: 'toon', stands: 1.84 },
  { id: 'pudding', name: '布丁', role: '甜點魔法少女', group: 'Q版', url: 'assets/game/chibi/pudding.glb', lod: 'assets/game/chibi/pudding_lod1.glb', shading: 'pbr' },
  { id: 'cocoa', name: '可可', role: '巧克力小騎士', group: 'Q版', url: 'assets/game/chibi/cocoa.glb', lod: 'assets/game/chibi/cocoa_lod1.glb', shading: 'pbr' },
  { id: 'ironhawk', name: '鐵鷹 MK-II', role: '重裝機甲', group: '機甲', url: 'assets/game/mecha/ironhawk.glb', lod: 'assets/game/mecha/ironhawk_lod1.glb', shading: 'pbr' },
  { id: 'nightowl', name: '夜梟 RX-9', role: '隱形狙擊機', group: '機甲', url: 'assets/game/mecha/nightowl.glb', lod: 'assets/game/mecha/nightowl_lod1.glb', shading: 'pbr' },
  { id: 'cuberanger', name: '方塊遊俠', role: '探險家', group: '體素', url: 'assets/game/voxel/cuberanger.glb', lod: 'assets/game/voxel/cuberanger_lod1.glb', shading: 'pbr', stands: 1.6 },
  { id: 'witch', name: '方塊魔女', role: '藥水魔女', group: '體素', url: 'assets/game/voxel/witch.glb', lod: 'assets/game/voxel/witch_lod1.glb', shading: 'pbr', stands: 1.76 },
  { id: 'mobai', name: '墨白', role: '水墨劍客', group: '水墨', url: 'assets/game/ink/mobai.glb', lod: 'assets/game/ink/mobai_lod1.glb', shading: 'ink' },
  { id: 'qinglian', name: '青蓮', role: '撐傘俠女', group: '水墨', url: 'assets/game/ink/qinglian.glb', lod: 'assets/game/ink/qinglian_lod1.glb', shading: 'ink', stands: 1.7 },
  // the Muse 時崎狂三 likeness study (a fan model, not licensed: kept to this private prototype): the alternative
  // line's model (art/muse/alt/kurumi-a79/) with this game's clips, put in by blender/muse_alt.py; modelled 1 m tall
  { id: 'kurumi', name: '時崎狂三', role: '時之精靈', group: 'Muse', url: 'assets/game/muse/kurumi-game.glb', lod: 'assets/game/muse/kurumi-game_lod1.glb', shading: 'pbr', scale: 1.58,
    note: '非官方粉絲作品', noteLong: '《約會大作戰》時崎狂三的非官方粉絲創作（Muse A81），僅供非營利的個人學習與技術研究；角色權利歸原權利人所有' },
  { id: 'rinne', name: '霜月璃音', role: '霜月法師', group: '原創', url: 'assets/game/rinne/rinne.glb', lod: 'assets/game/rinne/rinne_lod1.glb', shading: 'pbr', scale: 1.66,
    outline: { thickness: 0.0024, color: [0.10, 0.12, 0.22] } },
];

// three waves and a boss; opponents use the LOD1 models (same rig and clips, a third of the download). Of the n places
// `mob` go to the scene's own monsters (monsters.js; the slag imps come one and a half to a place), the rest to rivals
export const WAVES = [
  { n: 2, mob: 2, hp: 80, speed: 0.7 },
  { n: 3, mob: 2, hp: 100, speed: 0.76, elites: 1 },
  { n: 4, mob: 2, hp: 120, speed: 0.82, elites: 1, chief: true },  // the monsters' chief leads them (elites.js): the elite of this wave
  { n: 1, hp: 560, speed: 0.8, boss: true, scale: 1.75 },  // + two of the scene's monsters at half health
];

// endless mode: wave k (from 0) gains an opponent every third wave (up to 6), more health, speed and shooters;
// once those top out (wave 13 or so) their hits grow 8% a wave. Every fifth wave is a boss, the two mechas
// taking turns, 30% more health each time round. Half of each wave are monsters; from the sixth on, now and then
// another scene's. Every other wave from the third on their chief leads them (it takes one of the elites' places)
export function endlessWave(k) {
  if ((k + 1) % 5 === 0) {
    const m = (k + 1) / 5 - 1;
    return { n: 1, hp: Math.round(560 * (1 + 0.3 * m)), speed: 0.8, boss: true, scale: 1.75, alt: m % 2 === 1 };
  }
  const n = Math.min(6, 2 + Math.floor(k / 3));
  return { n, mob: Math.ceil(n / 2), stray: k >= 5 && Math.random() < 0.4, hp: Math.min(200, 80 + 10 * k), speed: Math.min(0.95, 0.7 + 0.02 * k),
    ranged: Math.min(3, 1 + Math.floor(k / 5)), dmg: Math.round(DAMAGE.foe * (1 + 0.08 * Math.max(0, k - 11))),
    elites: k < 1 ? 0 : Math.min(3, 1 + Math.floor((k - 1) / 5)), chief: k > 1 && k % 2 === 0 };
}

// expedition: through the five scenes one after the other, and nothing in them but bosses - the two mechas, the witch queen and each
// scene's own lord. A little lighter than at the end of a story, for there are eight in a row; more health is given back in between
export const VOYAGE = [['ember', 'mecha'], ['ember', 'lord'], ['frost', 'witch'], ['frost', 'lord'], ['magma', 'mecha'], ['magma', 'lord'], ['sky', 'lord'], ['deep', 'lord']]
  .map(([level, who], k) => ({ n: 1, hp: 360 + 25 * k, speed: 0.8, boss: true, scale: 1.75, level, who, alt: k > 3 }));
const VOYAGE_HEAL = 1.5, FADE = 0.65;   // (seconds for the page to go dark before the scene is changed)

// elites (from the second wave): bigger, sturdier, a purple ring and a labelled bar; each casts its own
// character's E skill (skills.js; its blows at skillDmg x, a red glow while it winds up) and has one trait:
// shield (a bubble to break first), frenzy (quicker, attacks more often), guard (only heavy blows stagger
// it). Felled: an orb drops and the burst meter gains `meter`. A monster's elite is its chief: a body and moves of its
// own (elites.js), no random trait
const ELITE = { hp: 1.8, scale: 1.15, skillDmg: 0.3, shield: 60, meter: 18 };
export const ELITE_TRAITS = { shield: '護盾', frenzy: '狂暴', guard: '堅甲' };
const DAMAGE = { hero: 34, foe: 10 };
// difficulty, fixed when a run starts: opponents' health (boss and minions too), damage taken by the player,
// wind-up (lead) and rest between attacks (rest), the heal between waves, extra opponents per regular wave
export const DIFFS = {
  easy: { name: '簡單', hp: 0.75, dmg: 0.7, lead: 1.2, rest: 1.3, heal: 50, extra: 0, elite: -1 },
  normal: { name: '普通', hp: 1, dmg: 1, lead: 1, rest: 1, heal: 35, extra: 0, elite: 0 },
  hard: { name: '困難', hp: 1.25, dmg: 1.25, lead: 0.9, rest: 0.8, heal: 25, extra: 1, elite: 1 },  // extra from wave 2 on
};
// burst meter: filled by blows landed (finishers more), knock-outs and damage taken; the landing shockwave
// hits every opponent within R
const ULT = { R: 4.5, dmg: 70, hit: 8, big: 12, kill: 6, hurt: 0.6, ringT: 0.45 };
// boss: beam 16, slam landing on top 26, shockwave ring 18 (7 m out in 0.7 s; jump or dodge it);
// barrage: shells marked on the ground around the player, 14 each (leave the circle or dodge);
// enraged below half health: faster, slams twice in a row, a bigger barrage
const BOSS = { beam: 16, crush: 26, ring: 18, R: 7, ringT: 0.7, minions: 2, minionHp: 60,
  shell: 14, shellR: 1.5, shells: 5, rageShells: 8, shellT: 1.25, shellGap: 0.17, fallT: 0.45 };
// the second boss, the witch queen (a giant 方塊魔女; ai.js WitchBrain): keeps her distance and blinks away
// from anyone at her skirts; a ring of slow orbs at knee height (slip through a gap, jump it or dodge), poison
// pools marked round the hero, bolts. Enraged below half health: a second ring right behind the first,
// spells come quicker, two minions leap in
export const WITCH = { name: '巫后', title: '巫后・方塊魔女', hpMul: 0.82, scale: 1.6, bolt: 12, orb: 12, orbs: 14,
  rageOrbs: 18, orbSpeed: 5.5, orbY: 0.75, ringT: 0.8, pool: 5, pools: 3, poolR: 1.8, poolT: 3.5, poolWarn: 0.9, blinkT: 0.35 };
const UP = new THREE.Vector3(0, 1, 0);
const WIDE = new Set(['Twirl', 'Dance']);  // spinning moves hit all the way round
// the hero's heavy attacks (player.js HEAVY): damage x, extra melee reach; the plunge strikes round where it lands
const HEAVY_HIT = { charged: { mult: 2.2, reach: 1.0 }, dash: { mult: 1.5, reach: 0.4 }, plunge: { mult: 1.6, R: 2.4 } };

// signature move per character, how it reaches, and the names of the chain's second and third strikes (shown on the select cards)
const MOVES = {
  anvil: ['戰錘重擊', 'melee', '盾後橫掃', '躍身落錘'], verdant: ['自然法球', 'ranged', '流星弧光', '萬葉綻放'], sora: ['風之箭', 'ranged', '低身速射', '躍空穿雲'], kai: ['烈焰突刺', 'melee', '焰輪橫掃', '飛龍俯刺'],
  pudding: ['甜點迴旋', 'spin', '糖果旋舞', '草莓重敲'], cocoa: ['巧克力斬', 'melee', '反手斬', '跳躍劈砍'], ironhawk: ['光束步槍', 'ranged', '側身點射', '推進掃射'], nightowl: ['狙擊', 'ranged', '腰際速射', '展翼狙擊'],
  cuberanger: ['方塊揮砍', 'melee', '反手橫揮', '開山重鎬'], witch: ['藥水投擲', 'ranged', '掃帚橫掃', '掃帚重拍'], mobai: ['墨劍', 'melee', '踏雪上挑', '驚鴻一劍'], qinglian: ['傘舞', 'spin', '蓮開', '飛花旋傘'],
  kurumi: ['古式短槍', 'ranged', '交臂回射', '圓舞・終曲'], rinne: ['冰月術', 'ranged', '弦月橫斬', '墜月'],
};
for (const c of ROSTER) [c.move, c.reach, ...c.chain] = MOVES[c.id];
for (const c of ROSTER) c.skill = SKILLS[c.id]?.name;  // E skill (skills.js), shown on the select card

// late-afternoon haze over the ruins: the fog takes the horizon colour so the far rim melts into the sky
const SKY = { zenith: '#3f5f9e', horizon: '#eab88c', ground: '#8a6a52', sun: '#ffe2b0', clouds: 0.85, cloud: '#ffd9b4' };
const SUN_DIR = new THREE.Vector3(-0.5, 0.55, 0.48).normalize();  // low sun from the south-west: lights the player's front on the opening view north
// (a level's theme may move it: the sky's sun disc and the shadows follow)

// the scenes (blender/build_level.py; the frost one is built with --theme frost and carries its own look;
// 熔淵祭壇 and 雲海神苑 are maps of their own, blender/build_magma.py and build_sky.py). warn: added to the first wave's banner
export const LEVELS = {
  ember: { name: '餘燼遺跡', file: 'assets/game/level/level', tip: '火盆可以打翻，火堆會燒傷對手；有裂痕的石柱打兩下（重擊一下）就會倒，壓傷底下的對手', calm: '遺跡重歸平靜', warn: '裂開的石柱打得倒' },
  frost: { name: '霜月古城', file: 'assets/game/level/frost', tip: '結冰的水窪會打滑，重擊兩下就會破：掉進去的對手會凍住，再補一記重擊更痛。有裂痕的石柱打兩下就會倒', calm: '古城重歸寧靜', warn: '重擊冰面，讓對手掉進冰水裡' },
  magma: { name: '熔淵祭壇', file: 'assets/game/level/magma', tip: '掉進熔岩會燒傷彈起；把對手打下去，燒得更重。透出火光的石碑打兩下就會倒；熔岩泉打一下就會噴發，把旁邊的對手轟上天', calm: '熔淵重歸沉寂', warn: '別掉進熔岩，紅圈出現就離開熔岩泉' },
  sky: { name: '雲海神苑', file: 'assets/game/level/sky', tip: '踩上風眼會被氣流托上高空，正好往下重擊；敲響兩側的梵鐘，附近的對手會被震住。掉進雲海會受傷再被風送回來', calm: '雲海重歸澄明', warn: '踩風眼可以騰空，梵鐘敲得響' },
  deep: { name: '沉珠海宮', file: 'assets/game/level/deep', tip: '地上符文發亮，就是暗流要來了：退到水道外，或躲到分水石後面。大硨磲的珍珠能回復生命，但踩進去會被夾住，對手也一樣', calm: '海宮重歸寂靜', warn: '符文發亮時，離開水道' },
};
const trapsOf = (id) => ({ frost: ThinIce, sky: Bells })[id] || Traps;   // what lies in wait there
// the default look (a late afternoon); a level.json "theme" overrides any part of it
const LOOK = {
  sky: SKY, sunDir: [-0.55, 0.50, 0.50], sun: { color: '#ffcb92', intensity: 4.0 },
  hemi: { sky: '#a9c0ff', ground: '#7a5236', intensity: 0.70 }, ambient: { color: '#ffe2c4', intensity: 0.28 },
  fog: { color: '#d9ab8c', near: 24, far: 150 }, env: 0.32, exposure: 1.0, snow: false,
};
// lava: what a dip costs the hero (before the difficulty's scale), an opponent, a boss
const LAVA = { hero: 14, foe: 45, boss: 30, bolt: '#ffb060', dust: '#5a4a48', wave: '#ff8a3a' };
// a fall into the sea of cloud (theme.lava.kind 'cloud'), and how hard a vent blows (m/s: some 4 m up)
const CLOUD = { hero: 10, foe: 45, boss: 30, bolt: '#dff1ff', dust: '#ffffff', wave: '#eaf6ff' };
const GUST = 13.4;

function skyDome() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      zenith: { value: new THREE.Color(SKY.zenith) }, horizon: { value: new THREE.Color(SKY.horizon) },
      ground: { value: new THREE.Color(SKY.ground) }, sun: { value: new THREE.Color(SKY.sun) }, sunDir: { value: SUN_DIR },
      sea: { value: 0 }, map: { value: noiseTexture() }, ash: { value: 0 }, clouds: { value: 0 }, stars: { value: 0 }, cloud: { value: new THREE.Color('#ffffff') }, glow: { value: new THREE.Color('#000000') }, time: { value: 0 },  // ash clouds lit from below (theme.sky.ash)
    },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 zenith, horizon, ground, sun, sunDir, glow, cloud; uniform float ash, clouds, stars, sea, time; uniform sampler2D map; varying vec3 vDir;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { return 0.5 * vn(p) + 0.25 * vn(p * 2.1 + 3.0) + 0.125 * vn(p * 4.3 + 7.0) + 0.0625 * vn(p * 8.7 + 1.0); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, zenith, pow(h, 0.55)) : mix(horizon, ground, pow(min(1.0, -h * 3.0), 0.7));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        if (sea > 0.0) {  // from below: the surface far up, a web of light on it, brightest under the sun
          c = h > 0.0 ? mix(horizon, zenith, pow(h, 1.25)) : mix(horizon, ground, min(1.0, -h * 2.5));
          vec2 q = d.xz / max(h, 0.10) * 0.55; q += 0.10 * (texture2D(map, q * 0.21 + time * 0.004).rr - 0.5);
          float web = pow(1.0 - min(texture2D(map, q * 0.33 + time * vec2(0.006, 0.004)).g, texture2D(map, q.yx * 0.47 - time * vec2(0.005, 0.007)).g), 6.0);
          float up = smoothstep(0.22, 0.85, h);
          c += sun * (web * up * (0.10 + 0.60 * pow(s, 5.0)) + pow(s, 7.0) * 0.42 * smoothstep(0.0, 0.5, h));
          s = 0.0;
        }
        if (ash > 0.0) {  // a cloud deck overhead; its underside glows toward the volcano (north, -z)
          vec2 q = d.xz / (max(h, 0.0) + 0.16);
          float n = fbm(q * 1.1 + time * 0.012), m = fbm(q * 2.9 - time * 0.02);
          float cl = smoothstep(0.36, 0.62, n + 0.25 * m) * smoothstep(0.015, 0.16, h) * ash;
          float near = pow(max(dot(normalize(d.xz + 1e-4), vec2(0.08, -0.997)), 0.0), 2.0) * (1.0 - 0.8 * max(h, 0.0));
          vec3 under = mix(zenith * 1.25, glow, 0.05 + 0.42 * near * (0.35 + 1.1 * m));
          c = mix(c, under * (0.55 + 0.75 * m), cl);
          s *= 1.0 - 0.6 * cl;
        }
        if (stars > 0.0 && h > 0.0) {  // a clear night: stars, and a curtain of northern light
          vec2 q = d.xz / (h + 0.55) * 46.0, i = floor(q), o = fract(q) - 0.5;
          float r = h2(i), k = smoothstep(0.985, 1.0, r) * smoothstep(0.16, 0.0, length(o - (vec2(h2(i + 3.0), h2(i + 9.0)) - 0.5) * 0.6));
          c += vec3(0.85, 0.92, 1.0) * k * stars * (0.65 + 0.35 * sin(time * 1.7 + r * 900.0)) * smoothstep(0.02, 0.25, h) * 1.6;
          float a = atan(d.x, -d.z), w = 0.30 + 0.07 * sin(a * 2.1 + time * 0.05) + 0.05 * sin(a * 5.3 - time * 0.09);
          float fold = 0.5 + 0.5 * vn(vec2(a * 9.0 + time * 0.10, time * 0.05)), up = (h - w) / (0.34 * (0.6 + fold));
          float band = smoothstep(0.0, 0.14, up) * exp(-3.4 * max(up, 0.0)) * smoothstep(1.7, 0.5, abs(a)) * (0.45 + 0.55 * vn(vec2(a * 34.0 - time * 0.2, 0.0)));
          c += mix(vec3(0.10, 0.75, 0.55), vec3(0.35, 0.30, 0.95), clamp(up * 1.4, 0.0, 1.0)) * band * fold * stars * 0.42;
        }
        if (clouds > 0.0 && h > 0.0) {  // drifting cloud, lit from the sun's side, thinning out overhead
          vec2 q = d.xz / (h + 0.20) * vec2(0.9, 1.25) + time * vec2(0.006, 0.003);
          vec2 to = normalize(sunDir.xz) * 0.16;
          float n = fbm(q * 1.7 + 0.5 * vn(q * 0.8)), lit = clamp((n - fbm((q + to) * 1.7 + 0.5 * vn((q + to) * 0.8))) * 5.0 + 0.55, 0.0, 1.0);
          float cl = smoothstep(0.44, 0.74, n) * smoothstep(0.02, 0.20, h) * smoothstep(1.0, 0.35, h) * clouds;
          vec3 body = mix(mix(horizon, zenith, 0.55), cloud, lit) + sun * pow(s, 6.0) * 0.35;
          c = mix(c, body, cl);
          s *= 1.0 - 0.55 * cl;
        }
        c += sun * (smoothstep(0.99925, 0.99965, s) * 2.6 + pow(s, 260.0) * 0.55 + pow(s, 12.0) * 0.35) * (1.0 - 0.75 * min(1.0, ash));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  mat.userData.outlineParameters = NO_OUTLINE;
  const m = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

// lock-on: how far away one can be chosen / before it lets go, metres; pixels of mouse to change target; seconds between changes,
// and before moving on from a fallen one (to somebody within `near`); pixels a finger may miss by
const LOCK = { range: 26, lose: 34, near: 18, flick: 170, pause: 0.35, next: 0.45, finger: 26 };

// ------------------------------------------------------------------------------------------------
// input: keyboard + mouse (pointer lock where allowed, drag otherwise); edges are consumed per frame.
// Layout as in most PC action games: WASD move, mouse look, left click attack, right click / Shift dodge
// (Shift held: sprint), Space jump, Q burst, F / middle click lock-on; J / K / L (attack / jump / dodge) for keyboard-only play;
// a game controller through gamepad.js
// ------------------------------------------------------------------------------------------------
class Input {
  constructor(canvas, cam) {
    this.keys = new Set();
    this.edge = new Set();
    this.on = false;          // only while the game runs: on the cards Space and the arrow keys belong to the buttons and sliders
    this.walkToggle = false;
    this.sprintOn = false;    // the touch 衝刺 button: stays on until pressed again
    this.cam = cam;
    this.canvas = canvas;
    this.pad = new Pad();
    this.device = 'keys';     // what the player used last ('keys' = keyboard, mouse or touch; 'pad'): the page names its buttons
    this.padRun = false;      // left stick clicked in: runs flat out until the stick is let go
    this.onpause = null;      // the pad's start button (game.html)
    this.onback = null;       // ...and the one opposite
    for (const ev of ['keydown', 'pointerdown', 'mousemove']) addEventListener(ev, (e) => { if (ev !== 'mousemove' || Math.hypot(e.movementX, e.movementY) > 3) this.device = 'keys'; });
    const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'shift', ShiftRight: 'shift', Space: 'jump', KeyJ: 'attack',
      KeyK: 'jump', KeyL: 'dodge', KeyQ: 'ult', KeyE: 'skill', KeyF: 'lock', KeyG: 'wave', KeyC: 'walk' };
    addEventListener('keydown', (e) => {
      const k = KEYMAP[e.code];
      if (!this.on || !k || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      if (k === 'shift') {  // a tap dodges at once; held on, it runs flat out (like a dash into a sprint)
        if (!e.repeat) this.edge.add('dodge');
        this.keys.add('sprint');
        return;
      }
      if (!e.repeat) {
        this.edge.add(k);
        if (k === 'walk') this.walkToggle = !this.walkToggle;
      }
      this.keys.add(k);
    });
    addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) this.keys.delete(k === 'shift' ? 'sprint' : k); });
    addEventListener('blur', () => this.keys.clear());
    // mouse: locked -> move = look, click = attack; unlocked -> drag = look, a click without drag = attack
    this.locked = false;
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    // touch: a floating stick on the left 45% of the screen; look-drag elsewhere (two fingers pinch-zoom);
    // HUD buttons call press() / hold()
    this.stick = null;
    this.stickEl = document.getElementById('stick');
    const looks = new Map();
    const gap = () => { const [a, b] = [...looks.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener('pointerdown', (e) => {
      if (this.locked) {
        if (e.button === 0) { this.edge.add('attack'); this.keys.add('attack'); }  // held: the charged attack's button
        else if (e.button === 2) this.edge.add('dodge');
        else if (e.button === 1) this.edge.add('lock');
        return;
      }
      if (e.button === 1) { this.edge.add('lock'); return; }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && !this.stick) {
        this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
        this._drawStick();
        return;
      }
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), far: false });
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.locked) return this.cam.rotate(e.movementX, e.movementY);
      if (this.stick?.id === e.pointerId) {
        const R = 56, dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy, l = Math.hypot(dx, dy);
        const k = l > R ? R / l : 1;
        this.stick.x = (dx * k) / R;
        this.stick.y = (-dy * k) / R;
        return this._drawStick();
      }
      const L = looks.get(e.pointerId);
      if (!L) return;
      if (looks.size >= 2) {
        const d0 = gap();
        L.x = e.clientX;
        L.y = e.clientY;
        const d1 = gap();
        if (d0 > 1 && d1 > 1) this.cam.zoom(d0 / d1);
        L.far = true;
        return;
      }
      this.cam.rotate(e.clientX - L.x, e.clientY - L.y);
      L.x = e.clientX;
      L.y = e.clientY;
      if (Math.hypot(e.clientX - L.sx, e.clientY - L.sy) > 8) L.far = true;
    });
    const up = (e) => {
      if (e.button === 0) this.keys.delete('attack');
      if (this.stick?.id === e.pointerId) {
        this.stick = null;
        return this._drawStick();
      }
      const L = looks.get(e.pointerId);
      if (!L) return;
      if (!L.far && performance.now() - L.t < 350) {
        if (e.pointerType !== 'mouse') this.tapped = { x: e.clientX, y: e.clientY };  // a finger's tap on an opponent locks on to it
        else if (e.button === 0) this.edge.add('attack');
        else if (e.button === 2) this.edge.add('dodge');
      }
      looks.delete(e.pointerId);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', (e) => {
      if (this.stick?.id === e.pointerId) { this.stick = null; this._drawStick(); }
      looks.delete(e.pointerId);
    });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.cam.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });  // (no autoscroll cursor)
  }

  _drawStick() {
    const el = this.stickEl, S = this.stick;
    if (!el) return;
    el.hidden = !S;
    if (!S) return;
    el.style.transform = `translate(${S.ox}px, ${S.oy}px)`;
    el.firstElementChild.style.transform = `translate(${S.x * 56}px, ${-S.y * 56}px)`;
  }

  // HUD buttons (touch): one-shot actions, or held ones (sprint) while the finger stays down
  press(name) { if (this.on) this.edge.add(name); }

  // the game starts or stops: nothing pressed before it counts after it
  turn(on) {
    this.on = on;
    this.keys.clear();
    this.edge.clear();
    this.stick = this.tapped = null;
    this.padRun = false;
    this._drawStick();
  }
  hold(name, on) { if (on) this.keys.add(name); else this.keys.delete(name); }

  lock() {
    if (matchMedia('(pointer: fine)').matches && this.canvas.requestPointerLock) {
      try {
        const p = this.canvas.requestPointerLock();
        p?.catch?.(() => {});
      } catch { /* not allowed in this frame: drag to look instead */ }
    }
  }

  // the pad's share of this frame: buttons as presses, the right stick turns the camera (locked on: a flick changes the target)
  _readPad(s, dt) {
    const P = this.pad;
    if (!P.poll()) return;
    if (P.used) this.device = 'pad';
    const D = P.down, H = P.hits, m = Math.hypot(P.move.x, P.move.y);
    if (m > 0) { s.x = P.move.x; s.y = P.move.y; }
    if (H.has('run')) this.padRun = !this.padRun;
    if (m < 0.2) this.padRun = false;
    s.sprint ||= D.has('sprint') || this.padRun;
    s.hold ||= D.has('attack') || D.has('hit2');
    for (const [k, ...on] of [['jump', 'jump'], ['attack', 'attack', 'hit2'], ['dodge', 'dodge'], ['ult', 'ult'], ['skill', 'skill'], ['wave', 'down'], ['lock', 'lock', 'lock2']])
      if (on.some((b) => H.has(b))) s[k] = true;
    if (H.has('left')) s.flick = -1;
    if (H.has('right')) s.flick = 1;
    const l = P.look, fast = (v) => v * (0.35 + 0.65 * Math.abs(v));  // fine near the middle
    if (this.cam.focus) {
      if (Math.abs(l.x) < 0.3) this.flicked = false;
      else if (Math.abs(l.x) > 0.7 && !this.flicked) { this.flicked = true; s.flick = Math.sign(l.x); }
    }
    if (l.x || l.y) this.cam.rotate(this.cam.focus ? 0 : fast(l.x) * 760 * dt, fast(l.y) * 520 * dt);
    if (H.has('start')) this.onpause?.();
    if (H.has('back')) this.onback?.();
  }

  // one frame of intent; scripted tests can pass their own
  read(dt = 1 / 60) {
    const k = this.keys, e = this.edge;
    let x = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), y = (k.has('up') ? 1 : 0) - (k.has('down') ? 1 : 0);
    if (this.stick) {  // analog: a small push walks, a full push runs
      x = this.stick.x;
      y = this.stick.y;
    }
    const s = {
      x, y,
      sprint: k.has('sprint') || this.sprintOn, walk: this.walkToggle,
      jump: e.has('jump'), attack: e.has('attack'), wave: e.has('wave'), dodge: e.has('dodge'), ult: e.has('ult'), skill: e.has('skill'),
      lock: e.has('lock'), tap: this.tapped, flick: 0,
      hold: k.has('attack'),  // attack button still down (J, the left button, the touch 招式 button)
    };
    e.clear();
    this.tapped = null;
    this._readPad(s, dt);
    return s;
  }
}

// how much is drawn (game.html's 畫質): pixels per point on a desktop screen / in the hand, texels of the sun's shadow
const QUALITY = {
  auto: { res: 2, hand: 1.5, shadow: 2048, grass: 2400 },
  high: { res: 2, hand: 2, shadow: 2048, grass: 4200 },
  low: { res: 1, hand: 1, shadow: 1024, grass: 700 },
};
const SEEN = new THREE.Vector3();
const least = (f) => (f.deathless ? 1 : 0);   // (the training ground: nobody goes down)

// ------------------------------------------------------------------------------------------------
export class Game {
  constructor(canvas, hud) {
    this.canvas = canvas;
    this.hud = hud;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }));
    this.quality = 'auto';
    this.res = { max: 1, min: 0.75, sum: 0, n: 0, slow: 0 };   // (setQuality below)
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = (this.scene = new THREE.Scene());
    scene.fog = new THREE.Fog(SKY.horizon, 26, 95);
    scene.add((this.sky = skyDome()));
    const pmrem = new THREE.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.35;
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);

    const sun = (this.sun = new THREE.DirectionalLight('#ffd9a8', 3.0));
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 90 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    scene.add((this.hemi = new THREE.HemisphereLight('#bcd0ff', '#6a4a32', 0.75)));
    // soft fill: toon / ink characters get no environment light, so in a wall's shadow dark outfits went black
    scene.add((this.ambient = new THREE.AmbientLight('#ffe2c4', 0.45)));
    // the four arena braziers (blender/build_arena.py: radius 6.2 at 45 deg + k * 90 deg)
    this.flicker = [];
    for (let k = 0; k < 4; k++) {
      const a = (Math.PI / 2) * k + Math.PI / 4;
      const L = new THREE.PointLight('#ff8a3d', 6, 9, 1.6);
      L.position.set(6.2 * Math.cos(a), 1.55, -6.2 * Math.sin(a));
      scene.add(L);
      this.flicker.push({ L, base: 6, seed: k * 3.1 });
    }
    this.fx = new Fx(scene);
    this.flames = new Flames(scene);
    this.ice = new Ice(scene);
    // one outline pass for everyone: toon / ink materials carry their own thickness and colour
    this.outline = new Outline(r);
    this.enemies = [];
    this.shocks = [];      // boss shockwave rings in flight
    this.shells = [];      // boss barrage shells on their way down
    this.hunters = [];     // the witch queen's homing orbs in flight (boss.js)
    this.timers = [];      // skills' delayed effects: { t, fn, run }
    this.zones = [];       // skills' lingering effects: { update(dt) -> keep?, dispose() }
    this.summoning = 0;    // minion downloads under way (the wave is not over until they land)
    this.combo = { n: 0, t: 0 };  // hero hits in a row
    this.boons = new Boons(this);
    this.director = new Director(this);   // the camera's own ideas: arrivals, last blows (director.js)
    this.diff = 'normal';          // chosen on the select card; copied to this.RD when a run starts
    this.runMode = 'story';        // 'story' (three waves + boss), 'endless' or 'voyage'; copied to this.endless / this.voyage likewise
    this.endless = this.voyage = false;
    this.train = null;             // the training ground while that is on (runMode 'train', training.js)
    this.lessons = true;           // ...with its lessons first (the page: not for somebody who has been through them)
    this.travelling = null;        // expedition: the scene it is on its way to
    this.RD = DIFFS.normal;
    this.events = [];  // drained by the page each frame (HUD, banners, results)
    this.stats = { kills: 0, taken: 0, time: 0, evades: 0, wave: 0, maxCombo: 0 };
    this.mode = 'idle';
    this.time = 0;
    this.clock = new THREE.Clock();
    this.setQuality('auto');
    addEventListener('resize', () => { this.resize(); if (this.player && !this.running) this.render(); });
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // portrait phones: widen the horizontal view a little
    this.camera.fov = w < h ? 68 : 55;
    this.camera.updateProjectionMatrix();
  }

  async init(progress, levelId = 'ember') {
    await this._loadLevel(levelId, progress);
    this.cam = new FollowCam(this.camera, this.level);
    this.input = new Input(this.canvas, this.cam);
  }

  // switch scenes (from the select card): the old level, its urns, crates and braziers go, the new one's come
  async setLevel(id, progress) {
    if (!(id in LEVELS) || id === this.levelId) return;
    await this._loadLevel(id, progress);
    if (this.player) this.reset();  // back to the spawn on the new ground
  }

  // still(): asked once it has come down - is it wanted yet?
  async _loadLevel(id, progress, still = null) {
    const L = LEVELS[id] || LEVELS.ember;
    const [level, , trap] = await Promise.all([Level.load(L.file, (n) => progress?.('level', n)), loadKit(), trapsOf(id).load(id)]);
    if (still && !still()) return false;
    if (this.level) {
      this.props.dispose();
      this.braziers.dispose();
      this.pillars.dispose();
      this.traps.dispose();
      this.scene.remove(this.level.scene);
      this.level.glow?.dispose();
      this.wind?.dispose();
      this.life?.dispose();
      this.tide?.dispose();
      this.level.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) o.material[k]?.dispose();
        o.material.dispose();
      });
    }
    this.level = level;
    this.levelId = id in LEVELS ? id : 'ember';
    this.fx.ground = (x, z) => level.terrain(x, z);
    this.traps = new (trapsOf(this.levelId))(this.scene, level, this.fx, this.levelId, trap);   // (before the ways are worked out: they lead round them)
    this.nav = level.lavaY === null && !level.sea ? null : new Nav(level);   // (much stands about down there)
    this.scene.add(level.scene);
    this.wind = level.vents.length ? new Vents(this.scene, level.vents) : null;
    this.life = level.sea ? new SeaLife(this.scene, level) : null;
    this.tide = level.theme?.tide ? new Tide(this.scene, level, this.fx) : null;
    this.props = new Props(this.scene, level, this.fx);
    this.props.reset();
    this.braziers = new Braziers(this.scene, level, this.fx, this.flicker, this.flames);
    this.flames.setLevel(level);
    this.pillars = new Pillars(this.scene, level, this.fx, this.levelId, this.flames);
    this.props.also = (x, y, z, r) => this._rattle(x, y, z, r, null, r > 1);   // (what an opponent smashes pots with shakes a cracked column too)
    if (level.sea) for (const k of [this.props, this.braziers]) for (const it of k.items) (it.outer || it.obj || it.mesh)?.traverse((o) => seaProp(o.material));
    this._plant();
    if (this.cam) this.cam.level = level;
    if (this.player) this.player.level = level;
    this._look(level.theme || {});
    return true;
  }

  // the level's grass, as thick as the picture quality allows
  _plant() {
    this.grass?.dispose();
    this.grass = null;
    if (!this.level?.grass) return;
    this.grass = new Grass(this.level, QUALITY[this.quality].grass * (globalThis.matchMedia?.('(pointer: coarse)').matches ? 0.5 : 1));
    this.scene.add(this.grass.mesh);
  }

  // sky, sun (or moon), fill lights, fog and exposure for the level; snow where the theme asks for it
  _look(theme) {
    const L = { ...LOOK, ...theme }, u = this.sky.material.uniforms;
    for (const k of ['zenith', 'horizon', 'ground', 'sun']) u[k].value.set(L.sky[k]);
    u.sea.value = L.sea ? 1 : 0;
    u.ash.value = L.sky.ash || 0;
    u.clouds.value = L.sky.clouds || 0;
    u.stars.value = L.sky.stars || 0;
    u.cloud.value.set(L.sky.cloud || '#ffffff');
    u.glow.value.set(L.sky.glow || '#000000');
    SUN_DIR.set(...L.sunDir).normalize();
    this.sun.color.set(L.sun.color);
    this.sun.intensity = L.sun.intensity;
    this.hemi.color.set(L.hemi.sky);
    this.hemi.groundColor.set(L.hemi.ground);
    this.hemi.intensity = L.hemi.intensity;
    this.ambient.color.set(L.ambient.color);
    this.ambient.intensity = L.ambient.intensity;
    Object.assign(this.scene.fog, { near: L.fog.near, far: L.fog.far });
    this.scene.fog.color.set(L.fog.color);
    this.scene.environmentIntensity = L.env;
    this.renderer.toneMappingExposure = L.exposure;
    this._airOn(L.air || (L.snow ? 'snow' : null));
  }

  // what drifts in the air: falling snow, or embers rising off lava - a box of soft points kept round the
  // camera (one draw call)
  _airOn(kind) {
    if (this.air?.kind === kind) return;
    if (this.air) {
      this.scene.remove(this.air.obj);
      this.air.obj.geometry.dispose();
      this.air.obj.material.map.dispose();
      this.air.obj.material.dispose();
      this.air = null;
    }
    const A = { snow: { n: 900, fall: [0.6, 0.8], sway: 0.25, color: '#f4f8ff', size: 0.09, opacity: 0.9 },
      embers: { n: 420, fall: [-0.5, -0.9], sway: 0.6, color: '#ff8a3a', size: 0.07, opacity: 0.95, glow: true },
      motes: { n: 520, fall: [-0.05, -0.22], sway: 0.28, color: '#c4efe6', size: 0.045, opacity: 0.55 },
      petals: { n: 300, fall: [0.45, 0.55], sway: 0.9, wind: [0.75, -0.25], color: '#ffd9e4', size: 0.105, opacity: 0.95, petal: true } }[kind];
    if (!A) return;
    const n = A.n, pos = new Float32Array(n * 3), sp = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 34, Math.random() * 14, (Math.random() - 0.5) * 34], i * 3);
      sp[i] = A.fall[0] + Math.random() * A.fall[1];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // a soft round flake (points are square without a sprite, which shows on the ones right by the camera)
    const cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    const cx = cv.getContext('2d'), gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = gr;
    if (A.petal) {  // one petal, notched at its tip
      cx.fillStyle = '#fff';
      cx.beginPath();
      cx.moveTo(16, 31); cx.bezierCurveTo(2, 22, 4, 4, 12, 1.5); cx.lineTo(16, 7); cx.lineTo(20, 1.5); cx.bezierCurveTo(28, 4, 30, 22, 16, 31);
      cx.fill();
    } else cx.fillRect(0, 0, 32, 32);
    const mat = new THREE.PointsMaterial({ color: A.color, size: A.size, map: new THREE.CanvasTexture(cv), transparent: true, opacity: A.opacity, depthWrite: false,
      blending: A.glow ? THREE.AdditiveBlending : THREE.NormalBlending });
    mat.userData.outlineParameters = NO_OUTLINE;
    const spin = { value: 0 };
    if (A.petal) {  // each turns over and over as it falls (its size by the points' order: near enough to chance)
      geo.setAttribute('aTurn', new THREE.BufferAttribute(sp.map((_, i) => (i * 2.39996) % 6.28318), 1));
      mat.onBeforeCompile = (s) => {
        s.uniforms.spin = spin;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTurn; uniform float spin; varying vec2 vTurn; varying float vFlip;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat w = aTurn * 7.0 + spin * (0.7 + 0.13 * mod(aTurn * 31.0, 5.0)); vTurn = vec2(cos(w), sin(w)); vFlip = 0.35 + 0.65 * abs(sin(w * 0.8 + aTurn));');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTurn; varying float vFlip;')
          .replace('#include <map_particle_fragment>', `vec2 c = gl_PointCoord - 0.5; c = vec2(c.x * vTurn.x - c.y * vTurn.y, c.x * vTurn.y + c.y * vTurn.x); c.x /= vFlip;
            if (abs(c.x) > 0.5 || abs(c.y) > 0.5) discard;
            vec4 t = texture2D(map, c + 0.5); if (t.a < 0.4) discard;
            diffuseColor.rgb *= 0.72 + 0.28 * vFlip;`);
      };
    }
    const obj = new THREE.Points(geo, mat);
    obj.frustumCulled = false;
    this.scene.add(obj);
    this.air = { kind, obj, sp, sway: A.sway, wind: A.wind || [0, 0], spin };
  }

  // the vents: whoever steps on one is thrown up into the air (the hero can dive from there), again and again until
  // they steer off it; and the puff of cloud where somebody drops through its surface or is blown back out
  _wind(dt) {
    const L = this.level;
    this.wind?.update(dt, this.time);
    for (const f of [this.player, ...this.enemies]) {
      if (L.hazard === 'cloud') {
        const under = f.pos.y < L.theme.lava.sea;
        if (under !== !!f.fallen && !f.gone) {
          f.fallen = under;
          const at = f.pos.clone().setY(L.theme.lava.sea + 0.25);
          this.fx.sparks(at, '#ffffff', 26, 1.1, { dust: true });
          this.fx.shockwave(at, 1.5, 0.6, '#ffffff');
        }
      }
      if (!this.wind || !f.grounded || !f.alive || f.armor || !['move', 'dodge', 'land', 'emote'].includes(f.state)) continue;
      const v = this.wind.under(f.pos.x, f.pos.y, f.pos.z);
      if (!v) continue;
      if (f !== this.player) {   // an opponent is carried towards the hero - if there is ground to come down on, and not all the time
        if (this.time < (f.gustAt || 0)) continue;
        f.gustAt = this.time + 7 + Math.random() * 5;
        const T = (2 * GUST) / 22, dx = this.player.pos.x - f.pos.x, dz = this.player.pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1, far = Math.min(d - 0.6, 6.5);
        const x = f.pos.x + (dx / d) * far, z = f.pos.z + (dz / d) * far;
        if (far < v.r + 0.5 || !L.isDry(x, z, 0.6)) continue;
        f.vel.set((dx / d) * far / T, 0, (dz / d) * far / T);
      }
      v.puff = 0;
      f.launch(GUST, f !== this.player);
      const at = new THREE.Vector3(v.x, v.y + 0.1, v.z);
      this.fx.shockwave(at, 1.7, 0.4, '#d8f4ff');
      this.fx.sparks(at, '#ffffff', 18, 1.2, { dust: true });
      this.events.push({ type: 'gust', team: f.team, at });
    }
  }

  // the currents of 沉珠海宮 (tide.js): the first touch of one costs a little and staggers, then it carries off whoever stays in it
  _tide(dt) {
    this.life?.update(dt, this.time, this.inked);
    if (!this.tide) return;
    const p = this.player, calm = this.mode !== 'play' || !p.alive || this.pending || this.travelling || !!this.train;
    const said = this.tide.update(dt, { calm, hero: p, fighters: [p, ...this.enemies], strike: (f, dir) => this._swept(f, dir) });
    if (!said) return;
    const [dx, dz] = this.tide.way, at = new THREE.Vector3(dx * 9, 1, dz * 9);
    this.events.push({ type: 'tide', phase: said, at });
    if (said === 'run') this.cam.shake = Math.max(this.cam.shake, 0.16);
  }

  _swept(f, dir) {
    this.fx.sparks(f.a.bonePos('chest', 0.6), '#eafffb', 26, 1.3, { dust: true });
    if (this._nature(f, dir, TIDE, { hero: 4.5, foe: 6 }) && f !== this.player) this.stats.swept = (this.stats.swept || 0) + 1;
  }

  // the place itself hurts somebody (K: what it costs the hero, an opponent, a boss) and knocks them along dir. Returns whether it got them
  _nature(f, dir, K, push, say = 'scald') {
    const hero = f === this.player, at = f.a.bonePos('chest', 0.6);
    if (hero && (f.state === 'dodge' || f.invuln > 0 || this.show)) return false;
    const dmg = hero ? Math.max(1, Math.round(K.hero * this.RD.dmg * this.boons.sheltered)) : Math.round((f.boss ? K.boss : K.foe) * this.boons.nature);
    if (this.mode === 'play') f.hp = Math.max(least(f), f.hp - dmg);
    f.a.flash.value = 0.4;
    this.events.push({ type: say, team: f.team, dmg, at });
    if (hero) {
      this.cam.shake = 0.26;
      this.combo.n = 0;
      if (this.mode === 'play') this.stats.taken += dmg;
      this.boons.saved();
      if (f.hp <= 0) f.die(dir, 6);
      else f.hurt(dir, push.hero);
      return true;
    }
    if (f.mark) { f.mark.life = 0; f.mark = null; }
    this._phase(f, at);
    if (f.hp <= 0) this._kill(f, dir, at);
    else f.hurt(dir, push.foe);
    return true;
  }

  // the clams of 沉珠海宮 and the geysers of 熔淵祭壇 (traps.js), the ponds of 霜月古城 (thinice.js), the bells of 雲海神苑 (bell.js)
  _traps(dt) {
    const p = this.player, T = this.traps, calm = this.mode !== 'play' || !p.alive || this.pending || this.travelling || !!this.train;
    for (const e of T.update(dt, { calm, bodies: [p, ...this.enemies] })) {
      const it = e.it;
      if (e.type === 'burnt') {
        const f = e.f, dx = f.pos.x - it.x, dz = f.pos.z - it.z, d = Math.hypot(dx, dz) || 1, dir = new THREE.Vector3(dx / d, 0, dz / d), mine = e.by?.team === 'hero';
        if (f === p && mine) continue;
        if (f.state === 'dodge') { this._evade(f); continue; }
        if (f === p && p.wardT > 0) { this.events.push({ type: 'block', at: p.a.bonePos('chest', 0.6) }); continue; }
        this.fx.sparks(f.a.bonePos('chest', 0.6), '#ff8a3d', 30, 1.3);
        if (mine) this.skillHit(p, f, dir, (f.boss ? GEYSER.boss : GEYSER.foe) * this.boons.nature, { stun: 0.5 });
        else if (!this._nature(f, dir, GEYSER, { hero: 3, foe: 4 })) continue;
        if (f !== p) this.stats.spouted = (this.stats.spouted || 0) + 1;
        if (!f.alive || f.boss || f.armor || (f !== p && f.a.spec.mob && f.a.height > 2.2)) continue;
        const L = this.level, safe = (a, r) => L.isDry(f.pos.x + Math.sin(a) * r, f.pos.z + Math.cos(a) * r, 0.4), yaw = Math.atan2(dir.x, dir.z);
        // (an opponent may well come down in the lava; the hero is thrown to where there is ground)
        const to = f === p ? [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8].map((a) => yaw + a).find((a) => safe(a, 1.4) && safe(a, 2.6)) : yaw, k = to === undefined ? 0 : 3.2;
        f.vel.set(Math.sin(to || 0) * k, 0, Math.cos(to || 0) * k);
        f.launch(f === p ? GEYSER.up * 0.8 : GEYSER.up, true);
      } else if (e.type === 'snap') {
        const got = [];
        for (const f of e.caught) {
          const back = new THREE.Vector3(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));   // (they keep facing the way they were)
          if (f === p) {
            if (p.wardT > 0 || !this._nature(p, back, CLAM, { hero: 0 }, 'hurt') || !p.alive) continue;
            p.clamT = CLAM.hold;
          } else {
            this.skillHit(p, f, back, (f.boss ? CLAM.boss : CLAM.foe) * this.boons.nature, { stun: CLAM.stun });
            if (!f.boss) { f.clamT = CLAM.stun; this.stats.clammed = (this.stats.clammed || 0) + 1; }
          }
          got.push(f.team);
        }
        if (got.length) this.shake(e.at, 0.2);
        this.events.push({ type: 'snap', at: e.at, got });
      } else if (e.type === 'plunged') this._plunged(e);
      else if (e.type === 'tolled') {
        const f = e.f, dir = new THREE.Vector3(f.pos.x - it.x, 0, f.pos.z - it.z).normalize();
        this.skillHit(p, f, dir, (f.boss ? BELL.boss : BELL.foe) * this.boons.nature, { stun: BELL.stun * (it.big ? 1.3 : 1), stunColor: '#ffe2a0' });
        this.stats.tolled = (this.stats.tolled || 0) + 1;
      } else if (e.type === 'pearl') {
        p.hp = Math.min(p.maxHp, p.hp + CLAM.heal);
        this.fx.sparks(e.at, '#fff2e2', 30, 0.8);
        this.events.push({ type: 'heal', n: CLAM.heal, at: e.at });
      } else {
        if (e.type === 'spout' || e.type === 'icebreak') this.shake(e.at, e.type === 'spout' ? 0.34 : 0.2);
        this.events.push({ type: e.type, at: e.at, big: e.big });
      }
    }
  }

  // somebody is in the water of a broken pond: an opponent freezes stiff, whoever broke it; the hero only pays if it was broken under them
  _plunged({ it, f, by, first }) {
    const p = this.player, y = it.y + 0.05, at = new THREE.Vector3(f.pos.x, y, f.pos.z), dir = new THREE.Vector3(f.pos.x - it.x, 0, f.pos.z - it.z).normalize();
    this.fx.sparks(at, '#d5f0ff', 26, 1.2, { dust: true });
    this.fx.shockwave(at, 0.9, 0.4, '#cfeeff');
    if (f === p) {
      if (first && by?.team !== 'hero' && !(p.wardT > 0)) this._nature(p, dir, THIN, { hero: 0.6 }, 'hurt');
      this.events.push({ type: 'splash', at, team: 'hero' });
      return;
    }
    this.skillHit(p, f, dir, (f.boss ? THIN.boss : THIN.foe) * this.boons.nature, { stun: THIN.freeze, stunColor: '#9fe3ff', slow: THIN.freeze + THIN.slow });
    this.stats.frozen = (this.stats.frozen || 0) + 1;
    if (!f.alive || f.boss) { this.events.push({ type: 'splash', at, team: 'foe' }); return; }
    if (f.state === 'skill') { f.skillVel = null; f._set('move'); }   // (whatever they were about, they are no longer)
    f.vel.set(0, 0, 0);
    f.frozenT = THIN.freeze;
    const n = 9, r = f.a.radius;
    f.crust = Array.from({ length: n }, (_, k) => {           // a crust of ice stands up round them
      const a = (k / n) * 6.283 + Math.random() * 0.5, q = r * (0.95 + 0.35 * Math.random()), x = f.pos.x + Math.sin(a) * q, z = f.pos.z + Math.cos(a) * q;
      return this.ice.thrust(new THREE.Vector3(x, y - 0.1, z), { h: f.a.height * (0.38 + 0.42 * Math.random()), r: r * (0.24 + 0.14 * Math.random()), lean: [-Math.sin(a) * 0.16, -Math.cos(a) * 0.16], T: THIN.freeze, delay: 0.02 * k * Math.random() });
    }).filter(Boolean);
    this.events.push({ type: 'frozen', at: f.a.bonePos('head', 1.0) });
  }

  // a shooter's heavy blow comes down where its target stands
  _onIce(att, t) { if (att.team === 'hero' && this.traps.kind === 'ice') this.traps.blast(t.pos.x, t.pos.y, t.pos.z, 0.3, att, true); }

  // out of the ice: of its own accord, or shattered by a heavy blow
  _thaw(f, broken = false) {
    f.frozenT = 0;
    f.a.tint.value.w = 0;
    for (const c of f.crust || []) c.T = Math.min(c.T, Math.max(0.12, c.t));
    f.crust = null;
    this.fx.sparks(f.a.bonePos('chest', 0.6), '#d9f4ff', broken ? 60 : 24, broken ? 1.9 : 0.9);
    if (!broken) return;
    f.stunT = Math.min(f.stunT, 0.5);
    this.events.push({ type: 'icehit', at: f.a.bonePos('chest', 0.7) });
  }

  // whoever stands in lava is burnt and leaps back to where they last stood dry; a body in it sinks fast
  _lava(dt) {
    const L = this.level;
    if (L.lavaY === null) return;
    for (const f of [this.player, ...this.enemies]) {
      f.scaldT = (f.scaldT ?? 9) + dt;
      if (!f.grounded || f.gone) continue;
      if (!L.isLava(f.pos.x, f.pos.z, f.pos.y)) {
        // remembered only with room all round, so the leap never ends on a brink
        if (f.alive && L.isDry(f.pos.x, f.pos.z, 0.45) && !this.wind?.under(f.pos.x, f.pos.y, f.pos.z)) (f.dryAt ??= new THREE.Vector3()).copy(f.pos);
        continue;
      }
      if (!f.alive) { if (!f.molten && f.stateT < 1.5) { f.molten = true; f.stateT = Math.min(f.stateT, 0.3); } continue; }
      this._scald(f);
    }
    if (L.hazard !== 'lava') return;
    // sparks off the feet of the falls, and bubbles bursting near the hero
    const falls = L.theme.lava.falls || [], P = this.player.pos;
    if ((this.fallT = (this.fallT || 0) + dt) > 0.16 && falls.length) {
      this.fallT = 0;
      const [x, z] = falls[Math.floor(Math.random() * falls.length)];
      this.fx.sparks(new THREE.Vector3(x + (Math.random() - 0.5) * 3, L.lavaY + 0.2, z + (Math.random() - 0.5)), '#ff9a4a', 6, 1.5);
    }
    if ((this.bubbleT = (this.bubbleT || 0) - dt) < 0) {
      this.bubbleT = 0.25 + Math.random() * 0.5;
      for (let k = 0; k < 8; k++) {
        const [x, z] = this.nav.lava[Math.floor(Math.random() * this.nav.lava.length)];
        if (Math.hypot(x - P.x, z - P.z) > 14) continue;
        const at = new THREE.Vector3(x, L.lavaY + 0.03, z);
        this.fx.sparks(at, '#ffb060', 7, 0.7);
        this.fx.shockwave(at, 0.55, 0.45, '#ff8a3a');
        break;
      }
    }
  }

  _scald(f) {
    // straight back in again (something stood in the way of the leap)? then to the nearest dry ground, and the
    // time after that right through whatever is in the way: nobody may be stuck here
    const again = (f.scaldN = f.scaldT < 2 ? (f.scaldN || 0) + 1 : 0);
    const cloud = this.level.hazard === 'cloud', H = cloud ? CLOUD : LAVA, hero = f === this.player, at = f.pos.clone(), [x, z] = f.dryAt && !again ? [f.dryAt.x, f.dryAt.z] : this.level.drySpot(at.x, at.z);
    const dmg = hero && (this.travelling || this.show) ? 0 : hero ? Math.max(1, Math.round(H.hero * this.RD.dmg * this.boons.sheltered)) : Math.round((f.boss ? H.boss : H.foe) * this.boons.nature);
    const away = new THREE.Vector3(x - at.x, 0, z - at.z).normalize();
    const top = cloud ? this.level.theme.lava.sea : at.y;   // (seen where the cloud closes over them)
    this.fx.sparks(at.clone().setY(top + 0.2), H.bolt, cloud ? 12 : 34, 1.5);
    this.fx.sparks(at.clone().setY(top + 0.3), H.dust, cloud ? 30 : 14, 0.9, { dust: true });
    this.fx.shockwave(at.clone().setY(top + 0.05), 1.3, 0.35, H.wave);
    this.fx.pop(at.clone().setY(top + 0.6), H.wave);
    if (f.fireproof && !cloud) {  // it was born in there: up and out it comes, none the worse
      f.scaldT = 0;
      const up = this.level.groundAt(x, z, 50, 0, 0) - at.y;
      this.events.push({ type: 'scald', team: f.team, dmg: 0, at: f.a.bonePos('chest', 0.6) });
      return f.hopOut(x, z, up, again > 1, 7.5);
    }
    // (not while simply watching: the select screen's hero cannot die)
    if (this.mode === 'play') f.hp = Math.max(least(f), f.hp - dmg);
    f.a.flash.value = 0.5;
    f.scaldT = 0;
    this.events.push({ type: 'scald', team: f.team, dmg, at: f.a.bonePos('chest', 0.6) });
    if (hero) {
      this.cam.shake = 0.28;
      f.invuln = Math.max(f.invuln, 0.9);
      this.combo.n = 0;
      if (this.mode === 'play') this.stats.taken += dmg;
      this.boons.saved();
      if (f.hp <= 0) { f.molten = true; return f.die(away, 0); }
    } else {
      this.stats.scalded = (this.stats.scalded || 0) + 1;
      if (f.mark) { f.mark.life = 0; f.mark = null; }
      this._phase(f, at);
      if (f.hp <= 0) { f.molten = true; this._kill(f, away, at); f.vel.set(0, 0, 0); return; }
    }
    const rise = this.level.groundAt(x, z, 50, 0, 0) - at.y;
    f.hopOut(x, z, rise, again > 1, cloud ? Math.sqrt(44 * (Math.max(0, rise) + 1.3)) : 7.5);   // (well clear of the brink and its rails)
  }

  // ice spray behind anyone sliding fast on a frozen puddle
  _skid(c, dt) {
    if (!c.onIce || !c.alive || c.vel.x ** 2 + c.vel.z ** 2 < 6) { c.skidT = 0; return; }
    if ((c.skidT = (c.skidT || 0) + dt) < 0.09) return;
    c.skidT = 0;
    this.fx.sparks(c.pos.clone().setY(c.pos.y + 0.08), '#eef7ff', 4, 0.35, { dust: true });
  }

  _airStep(dt) {
    if (!this.air) return;
    // flakes live in world space (running through them streams them past); any that leave the 34 x 14 x 34 m
    // box round the camera wrap to its far side
    const { obj, sp, sway, wind, spin } = this.air, P = obj.geometry.attributes.position, c = this.cam.target, t = this.time;
    spin.value = t;
    const wrap = (v, c0) => c0 + ((((v - c0 + 17) % 34) + 34) % 34) - 17, y0 = c.y - 4;
    for (let i = 0; i < sp.length; i++) {
      let y = P.getY(i) - sp[i] * dt;
      if (y < y0) y += 14;
      else if (y > y0 + 14) y -= 14;
      P.setXYZ(i, wrap(P.getX(i) + (wind[0] + Math.sin(t * 0.7 + i) * sway) * dt, c.x), y, wrap(P.getZ(i) + (wind[1] + Math.cos(t * 0.5 + i * 1.7) * sway) * dt, c.z));
    }
    P.needsUpdate = true;
  }

  async setCharacter(id, progress, keep = null) {
    const spec = ROSTER.find((c) => c.id === id) || ROSTER[0];
    const light = this.quality === 'low' && spec.lod;
    const actor = await Actor.load(spec, (n) => progress('char', n), light || undefined);
    if (!light) keepModel(spec.url);
    const prev = this.player, was = prev && { alive: prev.alive, cd: prev.skillDef ? prev.skillCd / prev.skillDef.cd : 0 };
    if (prev) prev.a.dispose();
    this.spec = spec;
    this.scene.add(actor.root);
    // (the fighter stays the same one: opponents, pools, shells and timers under way go on about it)
    const p = (this.player = prev || new Player(actor, this.level));
    if (prev) p.wear(actor);
    p.onHit = (f, clip) => this._onHit(f, clip);
    p.aim = (inp) => this._aim(inp);
    p.onLand = (f, leap, plunge) => { if (plunge) this._plungeHit(f); else if (leap && f.bursting) this._burst(f); };
    p.ranged = !!RANGED[actor.move?.name];
    p.onAction = (f, kind) => this.events.push({ type: 'heavy', kind, at: f.a.bonePos('chest', 0.7) });
    p.skillDef = SKILLS[spec.id] || null;
    p.onSkill = (f, def) => this._skill(f, def);
    const midRun = prev && this.mode === 'play';
    if (prev) p.skillCd = midRun ? was.cd * (p.skillDef?.cd ?? 0) : 0;
    const at = keep || (was?.alive && p.pos) || new THREE.Vector3(...this.level.spawns.player);
    p.spawn(at.x, at.y, at.z, keep?.yaw ?? (prev ? p.yaw : Math.PI));
    if (midRun && !was.alive) p.die(new THREE.Vector3(0, 0, 1), 0);
    this.cam.frame(actor.height);
    if (!prev && !keep) this.cam.snap(p);
    return spec;
  }

  // ------------------------------------------------------------------------------------------------
  // combat
  // ------------------------------------------------------------------------------------------------
  reach(f) { return f.a.radius + THREE.MathUtils.clamp(f.a.height * 0.5, 0.7, 1.3); }
  attackers() { return this.enemies.filter((e) => e.state === 'attack' || e.warning).length; }
  opponents(f) { return (f.team === 'hero' ? this.enemies : [this.player]).filter((o) => o && o.alive && !o.buried); }

  static inBody(t, p, pad) {
    return t.edge(p.x, p.z) < pad && p.y > t.pos.y - pad && p.y < t.pos.y + t.a.height + pad;
  }

  // the signature move's hit frame: melee checks reach + arc in front, ranged launches a projectile
  _onHit(att, clip) {
    if (att.strike) return att.strike.run(this, att);  // a monster's own move (monsters.js)
    if (this.show && att === this.player) return;       // (the bestiary: only for show, codex.js)
    if (att === this.player) this.train?.blow(att.atk?.kind);
    const A = att.a, fwd = A.forward();
    const ranged = RANGED[A.move.name];
    const hand = A.bonePos('handR', 0.6);
    const color = att.team === 'hero' ? '#ffd27a' : '#ff7a4a';
    if (ranged) {
      const from = hand.clone().addScaledVector(fwd, 0.2);
      from.y = Math.max(from.y, A.root.position.y + A.height * 0.45);
      const target = att.team === 'hero' ? (att.aimTarget?.alive ? att.aimTarget : null) : this.player;
      // (a hunting orb close in front of the hero comes first)
      const orb = att.team === 'hero' && this.hunters.map((o) => o.pos.clone().sub(from)).filter((v) => v.length() < 6 && v.dot(fwd) > 0.3 * v.length())
        .sort((a, b) => a.length() - b.length())[0];
      const dir = orb ? orb.normalize() : target ? target.a.bonePos('chest', 0.6).sub(from).normalize() : fwd;
      // opponents' shots are slow enough to read and sidestep (the aim line warned during the wind-up)
      const kind = att.team === 'hero' ? att.atk?.kind : null;
      const spec = att.team === 'hero' ? { ...ranged, tag: 'hero' }
        : { ...ranged, fixedSpeed: ranged.kind === 'orb' ? 7 : 8.5, color: ranged.color || '#ffb08a', tag: 'foe' };
      // charged: one big, fast shot that pierces everything in its line (it stops only at walls);
      // dash: a fan of three
      if (kind === 'charged') Object.assign(spec, { scale: 2.4, fixedSpeed: 34, color: '#ffd27a' });
      else if (att.atk?.finisher) spec.scale = 1.6;
      this.events.push({ type: 'shoot', kind: ranged.kind, team: att.team, at: from.clone() });
      const blow = this._blow(att);  // decided when fired, not when it lands
      const dirs = kind === 'dash' ? [-0.2, 0, 0.2].map((a) => dir.clone().applyAxisAngle(UP, a)) : [dir];
      for (const d of dirs) {
        const pierced = new Set();
        this.fx.shoot(from, d, spec, kind === 'charged' ? 32 : 26, (p) => {
          if (att.team === 'hero') {
            const u = this.props.at(p) || this.braziers.at(p) || this.pillars.at(p);
            this.traps.graze(p, att);
            if (u && kind === 'charged') { this._struck(u, d, true); return null; }
            if (u) return u;
            if (popHunters(this, (o) => o.distanceTo(p) < 0.55) && kind !== 'charged') return 'wall';
          }
          if (this.level.solidAt(p.x, p.y, p.z, 0)) return 'wall';
          const t = this.opponents(att).find((o) => Game.inBody(o, p, kind === 'charged' ? 0.3 : 0.12) && !pierced.has(o));
          if (t?.state === 'dodge') return this._evade(t);  // flies straight through a dodge
          if (t && t.wardT > 0) { this.events.push({ type: 'block', at: p.clone() }); return 'wall'; }  // qinglian's umbrella
          if (t && kind === 'charged') { pierced.add(t); this._damage(t, att, d, blow.amount, blow.big); this._onIce(att, t); return null; }
          return t || null;
        }, (hit) => {
          if (hit instanceof Player) { this._damage(hit, att, d, blow.amount, blow.big); if (blow.big) this._onIce(att, hit); }
          else if (hit) this._struck(hit, d, blow.big);
        });
      }
      return;
    }
    const kind = att.team === 'hero' ? att.atk?.kind : null;
    const reach = this.reach(att) + (HEAVY_HIT[kind]?.reach ?? 0), arc = Math.cos(THREE.MathUtils.degToRad(70));
    const wide = WIDE.has(A.move.name) || kind === 'charged';  // the charged blow sweeps all the way round
    const blow = this._blow(att);
    if (kind === 'charged') {
      const at = att.pos.clone().setY(att.pos.y + 0.08);
      this.fx.shockwave(at, reach, 0.28, '#ffd27a');
      this.fx.sparks(at.setY(att.pos.y + 0.5), '#ffd27a', 40, 1.4);
      this.cam.shake = Math.max(this.cam.shake, 0.2);
    }
    if (att.atk?.finisher && !kind) {  // the third of the chain comes down hard
      const at = att.pos.clone().addScaledVector(fwd, reach * 0.55).setY(att.pos.y + 0.08);
      this.fx.shockwave(at, reach * 0.6, 0.22, color);
      this.cam.shake = Math.max(this.cam.shake, 0.1);
    }
    let landed = false;
    if (att.team === 'hero') {
      landed = popHunters(this, (o) => {
        const dx = o.x - att.pos.x, dz = o.z - att.pos.z, d = Math.hypot(dx, dz);
        return d < reach + 0.9 && o.y < att.pos.y + A.height + 0.8 && (wide || d < 0.9 || (dx * fwd.x + dz * fwd.z) / d > -0.1);  // (generous: they are small and quick)
      });
      for (const kind of this.props.hitMelee(att, reach, fwd, wide, arc)) { landed = true; this._broke(kind); }
      if (this.braziers.hitMelee(att, reach, fwd, wide, arc)) { landed = true; this.events.push({ type: 'topple', at: att.pos.clone() }); }
      if (this._loosen(this.pillars.hitMelee(att, reach, fwd, wide, arc, blow.big), att.pos.x, att.pos.y, att.pos.z)) landed = true;
      if (this.traps.hitMelee(att, reach, fwd, wide, arc, blow.big)) landed = true;
    } else if (this.traps.kind === 'bell') this.traps.hitMelee(att, reach, fwd, wide, arc);   // (whoever strikes it, it rings for the hero)
    for (const t of this.opponents(att)) {
      const q = t.nearest(att.pos.x, att.pos.z), dx = q.x - att.pos.x, dz = q.z - att.pos.z, d = Math.hypot(dx, dz);
      if (d - q.r > reach) continue;
      const dy = t.pos.y - att.pos.y;
      // jumped over it / standing far below (a swing reaches at least 0.8 m up: a chibi can hit a foe on the low wall)
      if (dy > Math.max(A.height * 0.6, 0.8) || dy < -t.a.height) continue;
      if (!wide && d > Math.max(1e-3, t.a.body ? q.r : 0) && (dx * fwd.x + dz * fwd.z) / d < arc) continue;   // (up against a great beast, anywhere will do)
      if (t.state === 'dodge') { this._evade(t); continue; }
      this._damage(t, att, new THREE.Vector3(dx, 0, dz).normalize(), blow.amount, blow.big);
      landed = true;
    }
    if (!landed) {  // a whiff still shows where the blow went
      const at = A.root.position.clone().addScaledVector(fwd, A.radius + A.height * 0.32);
      at.y = hand.y;
      this.fx.sparks(at, color, 12, 0.5);
    }
  }

  // a blow or shot that would have connected met a dodge: count it once per dodge
  _evade(t) {
    if (!t.evaded) {
      t.evaded = true;
      if (t === this.player) { this.stats.evades++; this.boons.evaded(); }
      this.events.push({ type: 'evade', team: t.team, at: t.a.bonePos('chest', 0.6) });
    }
    return null;
  }

  // ---- E skills (skills.js) --------------------------------------------------------------------------
  // the skill's effect starts at its clip's hit frame (or def.fire), if the hero is still at it
  // (an elite casting one plays it slower - Player._skill - and glows red until it fires, at least 0.45 s)
  _skill(f, def) {
    const speed = (def.speed ?? 1) * (f.team === 'foe' ? 0.75 : 1);
    const hit = def.clip === 'Wave' ? 0.35 : (f.a.move.userData?.hit ?? 0.45 * f.a.move.duration) / speed;
    const fire = f.team === 'foe' ? Math.max(0.45, (def.fire ?? hit) / 0.75) : def.fire ?? hit;
    f.skillFire = fire;
    this.events.push({ type: 'skill', name: def.name, team: f.team, at: f.a.bonePos('chest', 0.9) });
    this.later(fire, () => { if (f.alive && f.state === 'skill') def.run(this, f); });
  }

  // skills mark their target areas: gold for the hero's, red for an elite's
  markColor(f) { return f.team === 'hero' ? '#ffd27a' : '#ff3b24'; }

  later(delay, fn) { this.timers.push({ t: delay, fn, run: this.run }); }
  zone(z) { this.zones.push(z); }
  ground(x, z, y) { return this.level.groundAt(x, z, y + 1, 0.36, 0); }

  // the nearest opponent within `max` and in front (within ~75 deg of facing), else null
  skillTarget(f, max) {
    let best = null, score = Infinity;
    for (const e of this.opponents(f)) {
      const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z, d = Math.hypot(dx, dz);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - f.yaw), Math.cos(Math.atan2(dx, dz) - f.yaw)));
      if (d > max || off > 1.3) continue;
      if (d + off * 3 < score) { score = d + off * 3; best = e; }
    }
    return best;
  }

  // every opponent within R of `at` (dodgers evade); returns those hit
  skillArea(f, at, R, dmg, opts = {}) {
    const hits = [];
    for (const t of this.opponents(f)) {
      if (opts.hitSet?.has(t)) continue;
      const dx = t.pos.x - at.x, dz = t.pos.z - at.z, d = Math.hypot(dx, dz);
      if (t.edge(at.x, at.z) > R || Math.abs(t.pos.y - at.y) > 1.8) continue;
      if (t.state === 'dodge') { this._evade(t); continue; }
      opts.hitSet?.add(t);
      this.skillHit(f, t, d > 1e-3 ? new THREE.Vector3(dx / d, 0, dz / d) : new THREE.Vector3(0, 0, 1), dmg, opts);
      hits.push(t);
    }
    if (f === this.player && !opts.soft) this._rattle(at.x, at.y, at.z, R * 0.7, f);
    return hits;
  }

  // one skill hit: a full blow (stagger, hit-stop) or `soft` (ticks: no stagger); burning adds 1.5x;
  // skills do not refill the burst meter. stun / slow in seconds (the boss shrugs off most of a stun)
  skillHit(f, t, dir, dmg, { stun, stunColor, slow, soft } = {}) {
    if (this.show && t === this.player) return;          // (the bestiary: nothing is in earnest)
    if (!t.alive) return;
    const amount = Math.round(dmg * (f.power > 0 ? 1.5 : 1) * (f.team === 'foe' ? ELITE.skillDmg : 1));
    if (soft && t === this.player) {  // an elite's ticks on the hero: no stagger, the difficulty's damage scale
      const d = Math.max(1, Math.round(amount * this.RD.dmg));
      t.hp = Math.max(least(t), t.hp - d);
      this.stats.taken += d;
      this.combo.n = 0;
      t.a.flash.value = Math.max(t.a.flash.value, 0.3);
      this.events.push({ type: 'hurt', dmg: d, at: t.a.bonePos('chest', 0.6) });
      this.boons.saved();
      if (t.hp <= 0) t.die(dir, 3);
      return;
    }
    if (soft) {
      if (t.a.spec.ward?.(t, dir, true)?.k === 0) return;   // (spinning: nothing gets in)
      const dmg = Math.round((f === this.player ? this.boons.deal(t, amount, true) : amount) * (t.open || 1)), real = Math.min(dmg, t.hp);
      t.hp = Math.max(least(t), t.hp - dmg);
      if (f === this.player) { this.boons.landed(t, real, true); this.train?.hit(t, dmg, { soft: true }); }
      t.a.flash.value = Math.max(t.a.flash.value, 0.35);
      const at = t.a.bonePos('chest', 0.6);
      this.fx.sparks(at, '#ffd27a', 10, 0.6);
      this.events.push({ type: 'hit', dmg, at, big: false, soft: true, weak: !!t.open });
      this._phase(t, at);
      if (t.hp <= 0) this._kill(t, dir, at);
    } else {
      this.blasting = true;
      this._damage(t, f, dir, amount, true);
      this.blasting = false;
    }
    if (t.team !== 'foe') return;  // the hero is not stunned or slowed by an elite's skill
    if (stun && t.alive) { t.stunT = Math.max(t.stunT || 0, t.boss ? stun * 0.35 : stun); t.stunColor = stunColor; }
    if (slow && t.alive) t.slowT = Math.max(t.slowT || 0, slow);
  }

  // a glowing bubble that soaks `hp` damage for `time` s; cocoa's then bursts round her (burst), an elite's
  // shield just breaks
  shieldUp(f, hp, time, { burst = true, color = '#e8a860' } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    mat.userData.outlineParameters = NO_OUTLINE;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat);
    mesh.scale.setScalar(Math.max(f.a.radius * 1.9, f.a.height * 0.62));
    this.scene.add(mesh);
    f.shield = { hp, t: time };
    this.zone({
      update: (dt) => {
        const S = f.shield;
        if (!S) return false;
        S.t -= dt;
        mesh.position.set(f.pos.x, f.pos.y + f.a.height * 0.5, f.pos.z);
        mat.opacity = 0.05 + 0.07 * (S.hp / hp) + 0.025 * Math.sin(this.time * 8);  // faint: the hero must stay visible
        if (S.t > 0 && S.hp > 0 && f.alive) return true;
        f.shield = null;
        if (f.alive && !burst) this.fx.sparks(f.a.bonePos('chest', 0.6), color, 40, 1.4);  // broken
        else if (f.alive) {
          const at = f.pos.clone();
          this.fx.shockwave(at.clone().setY(at.y + 0.06), 3, 0.35, '#ffcf8a');
          this.fx.sparks(at.clone().setY(at.y + 0.8), '#ffcf8a', 40, 1.6);
          this.events.push({ type: 'blast', at });
          this.skillArea(f, at, 3, 35);
        }
        return false;
      },
      dispose: () => { this.scene.remove(mesh); mesh.geometry.dispose(); mat.dispose(); },
    });
  }

  // the hero's blow: the combo finisher hits 1.6x, the heavy attacks per HEAVY_HIT, burning (ember orb) 1.5x on top
  _blow(att, kind = att.atk?.kind) {
    if (att.team !== 'hero') return { amount: null, big: false };
    const big = !!att.atk?.finisher || !!kind;
    // (a shooter's dash fires three arrows that can all land on one close target: 0.9x each)
    const mult = kind === 'dash' && att.ranged ? 0.9 : HEAVY_HIT[kind]?.mult ?? (att.atk?.finisher ? 1.6 : 1);
    return { amount: Math.round(DAMAGE.hero * mult * (att.power > 0 ? 1.5 : 1) * (big ? this.boons.heavy : 1)), big };
  }

  // a shot struck a pot / crate (smashed), a brazier (knocked over) or a cracked column
  _struck(it, dir, big = false) {
    if (it.pieces) this._loosen(this.pillars.strike(it, dir, big, this.player) ? 1 : 0, it.x, 0, it.z);
    else if (it.spot) this._smash(it, dir);
    else if (it.flame && this.braziers.topple(it, dir)) this.events.push({ type: 'topple', at: new THREE.Vector3(it.x, 1, it.z) });
  }

  // the plunge lands: a small shockwave round the spot
  _plungeHit(p) {
    const at = p.pos.clone(), R = HEAVY_HIT.plunge.R;
    this.fx.shockwave(at.clone().setY(at.y + 0.06), R, 0.3, '#ffd27a');
    this.fx.sparks(at.clone().setY(at.y + 0.1), '#cbb497', 30, 1.2, { dust: true });
    this.fx.sparks(at.clone().setY(at.y + 0.4), '#ffd27a', 26, 1.2);
    this.cam.shake = Math.max(this.cam.shake, 0.28);
    this.events.push({ type: 'plunge', at: at.clone() });
    this.train?.blow('plunge');
    this._rattle(at.x, at.y, at.z, R * 0.8, p);
    for (const kind of this.props.blast(at.x, at.y, at.z, R * 0.8)) this._broke(kind);
    if (this.braziers.blast(at.x, at.y, at.z, R * 0.8)) this.events.push({ type: 'topple', at });
    const blow = this._blow(p, 'plunge');
    for (const t of this.opponents(p)) {
      const dx = t.pos.x - at.x, dz = t.pos.z - at.z, d = Math.hypot(dx, dz);
      if (t.edge(at.x, at.z) > R || Math.abs(t.pos.y - at.y) > 1.4) continue;
      if (t.state === 'dodge') { this._evade(t); continue; }
      this._damage(t, p, d > 1e-3 ? new THREE.Vector3(dx / d, 0, dz / d) : new THREE.Vector3(0, 0, 1), blow.amount, true);
    }
  }

  // a blast shakes the cracked columns, shuts the clams, sets off the geysers
  _rattle(x, y, z, r, by = null, big = true) {
    this.traps.blast(x, y, z, r, by, big);
    return this._loosen(this.pillars.blast(x, y, z, r, by, big), x, y, z);
  }

  // n columns felt a blow at (x, z): stone cracking
  _loosen(n, x, y, z) {
    if (n) this.events.push({ type: 'crack', at: new THREE.Vector3(x, y + 1, z), fall: this.pillars.items.some((it) => it.state === 'falling' && it.t === 0) });
    return n;
  }

  // a cracked column came down along a..b (pillars.js): on the opponents if the hero felled it, on the hero if a boss did
  _crush({ a, b, by, dir }) {
    const L = a.distanceTo(b), K = this.pillars.kind, mid = a.clone().lerp(b, 0.55), y = (x, z) => this.level.groundAt(x, z, 1, 0.2, 0);
    this.shake(mid, 0.42);
    this.events.push({ type: 'crush', at: mid });
    for (let s = 0.3; s <= L; s += 1.05) {
      const q = a.clone().addScaledVector(dir, s);
      q.y = y(q.x, q.z);
      this.fx.billow(q, K.dust, 16, 1.5 + 0.12 * s);
      this.fx.sparks(q.clone().setY(q.y + 0.15), K.dust, 20, 1.5, { dust: true });
      if (K.ice || K.fire) this.fx.sparks(q.clone().setY(q.y + 0.4), K.ice ? '#bfe9ff' : '#ff8a3d', 14, 1.3);
      for (const kind of this.props.blast(q.x, q.y, q.z, 0.7, true)) this._broke(kind);
      if (this.braziers.blast(q.x, q.y, q.z, 0.6)) this.events.push({ type: 'topple', at: q });
    }
    this.traps.blast(mid.x, mid.y, mid.z, L * 0.4, by);
    if (K.fire && by?.team === 'hero') this.braziers.spill(b.x, b.z);   // (the fire it carried)
    // under it: how far along, and to which side they are thrown
    const under = (t) => {
      const s = THREE.MathUtils.clamp((t.pos.x - a.x) * dir.x + (t.pos.z - a.z) * dir.z, 0, L), x = a.x + dir.x * s, z = a.z + dir.z * s;
      if (!t.alive || t.edge(x, z) > PILLAR.half || Math.abs(t.pos.y - y(x, z)) > 1.6) return null;
      const side = Math.sign((t.pos.x - x) * dir.z - (t.pos.z - z) * dir.x) || 1;
      return new THREE.Vector3(dir.z * side, 0, -dir.x * side);
    };
    const P = this.player;
    if (by?.team === 'hero') {
      for (const t of this.enemies) {
        const d = under(t);
        if (!d) continue;
        if (t.state === 'dodge') { this._evade(t); continue; }
        this.stats.crushed = (this.stats.crushed || 0) + 1;
        this.skillHit(P, t, d, PILLAR.dmg * this.boons.nature, K.ice || { stun: PILLAR.stun });
      }
      return;
    }
    const d = under(P), att = this.enemies.find((e) => e.boss && e.alive) || this.enemies.find((e) => e.alive);
    if (!d || !att) return;
    if (P.state === 'dodge') this._evade(P);
    else if (P.wardT > 0) this.events.push({ type: 'block', at: P.a.bonePos('chest', 0.6) });
    else this._damage(P, att, d, PILLAR.hurt * this.boons.sheltered, true);
  }

  _smash(it, dir) {
    this._broke(this.props.smash(it, dir));
  }

  _broke(kind) {
    this.stats.broken = (this.stats.broken || 0) + 1;
    this.events.push({ type: 'break', drop: kind });
  }

  _damage(t, att, dir, amount = null, big = false) {
    if (!t.alive || t.invuln > 0) return;
    if (att === this.player) amount = this.boons.deal(t, amount ?? DAMAGE.hero);
    if (t.frozenT > 0 && big && att === this.player) {     // (brittle: thinice.js)
      amount = Math.round((amount ?? DAMAGE.hero) * THIN.brittle);
      this._thaw(t, true);
    }
    let dmg = Math.round((amount ?? att.dmg ?? DAMAGE[att.team]) * (t === this.player ? this.RD.dmg : t.open || 1));   // (open: a lord's weak moment, colossus.js)
    const ward = t.a.spec.ward?.(t, dir, big);           // (a shield held up: monsters.js, the crab)
    if (ward?.k < 1) {
      dmg = Math.ceil(dmg * ward.k);
      if (!ward.k) return void t.a.spec.warded(this, t, dir, ward);
    }
    if (t.shield?.hp > 0) {  // a skill's shield soaks the blow first (cocoa)
      const soak = Math.min(dmg, t.shield.hp);
      t.shield.hp -= soak;
      dmg -= soak;
      this.events.push({ type: 'block', at: t.a.bonePos('chest', 0.8) });
      if (dmg <= 0) { this.fx.sparks(t.a.bonePos('chest', 0.6), '#ffcf8a', 20, 0.8); return; }
    }
    if (att === this.player) this.boons.landed(t, Math.min(dmg, t.hp));
    t.hp = Math.max(least(t), t.hp - dmg);
    const at = t.a.bonePos('chest', 0.6).lerp(att.a.bonePos('chest', 0.6), 0.2);
    const color = att.team === 'hero' ? '#ffd27a' : '#ff6a4a';
    this.fx.sparks(at, color, 44);
    this.fx.pop(at, color);
    t.a.flash.value = ward?.k < 1 ? 0.15 : 0.55;
    t.a.anim.freeze = att.a.anim.freeze = big ? 0.13 : 0.075;  // hit-stop: both fighters hold for a few frames
    if (t === this.player) {
      this.cam.shake = 0.28;
      t.invuln = 0.9;
      this.stats.taken += dmg;
      this.combo.n = 0;
    } else this.cam.shake = Math.max(this.cam.shake, big ? 0.22 : 0.12);
    if (att === this.player) {  // combo counter: hits landed without getting hit, each within 2.5 s of the last
      this.combo.n++;
      this.combo.t = 0;
      this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo.n);
      this.train?.hit(t, dmg);
      if (!this.blasting) this._gain(big ? ULT.big : ULT.hit);
    }
    if (t === this.player) this._gain(dmg * ULT.hurt);
    if (big) this.fx.sparks(at, '#fff2c0', 30, 1.6);
    this._phase(t, at);
    if (t === this.player) this.boons.saved();
    if (t.hp <= 0) this._kill(t, dir, at);
    else if (ward) t.a.spec.warded(this, t, dir, ward);
    else t.hurt(dir, t === this.player ? 4.5 : big ? 7 : 2);  // short shoves keep a combo in reach; the finisher launches
    this.events.push({ type: t === this.player ? 'hurt' : 'hit', dmg, at: at.clone(), big, weak: !!t.open });
  }

  // the boss's second phase: enraged below half health, calls in help
  _phase(t, at) {
    if (!t.boss || t.rage || t.hp <= 0 || t.hp > t.maxHp / 2) return;
    t.rage = true;
    t.speedScale *= 1.25;
    t.lead *= 0.85;
    this.events.push({ type: 'enrage', name: t.bossName || t.a.spec.name, at: at.clone() });
    this.fx.sparks(at, '#ff3b24', 50, 1.8);
    this._summon(BOSS.minions);
  }

  _kill(t, dir, at) {
    t.die(dir, 5);
    if (t.boss) this.director.fell(t);
    else if (t === this.player) this.director.lost(t);
    else if (t.team === 'foe' && this.enemies.every((e) => !e.alive)) this.director.last();
    if (t.boss) {  // its shells still in the air fizzle out
      for (const s of this.shells) s.mark.life = 0;
      this.shells = [];
    }
    if (t.a.spec.fall && !t.molten) t.a.spec.fall(this, t);  // a monster goes its own way (monsters.js)
    if (t.team === 'foe') {
      this.stats.kills++;
      this.events.push({ type: 'kill', at: at.clone(), who: t });
      if (!this.blasting) this._gain(ULT.kill);
      if (t.elite) {  // an elite felled: an orb (heal more often than ember) and a chunk of the burst meter
        this.props._spawnOrb(Math.random() < 0.6 ? 'heal' : 'ember', t.pos.clone().setY(t.pos.y + 0.6));
        this._gain(ELITE.meter);
        this.stats.elites = (this.stats.elites || 0) + 1;
        this.events.push({ type: 'elite', at: at.clone() });
      }
    }
  }

  // fill the burst meter; the moment it is full the page shows the prompt
  _gain(n) {
    const p = this.player;
    if (!p || p.burst >= BURST.full) return;
    p.burst = Math.min(BURST.full, p.burst + n * this.boons.gain);
    if (p.burst >= BURST.full) this.events.push({ type: 'ready' });
  }

  // the burst landing: a golden shockwave that hits every opponent within reach at once (and knocks over
  // urns, crates and braziers)
  _burst(p) {
    p.bursting = false;
    const at = p.pos.clone();
    this.fx.shockwave(at.clone().setY(at.y + 0.08), ULT.R, ULT.ringT, '#ffd27a');
    this.fx.shockwave(at.clone().setY(at.y + 0.1), ULT.R * 0.6, ULT.ringT * 0.7, '#fff2c0');
    this.fx.sparks(at.clone().setY(at.y + 0.3), '#ffd27a', 70, 2.2);
    this.fx.sparks(at.clone().setY(at.y + 0.1), '#cbb497', 30, 1.4, { dust: true });
    this.fx.pop(at.clone().setY(at.y + 1), '#ffd27a');
    this.cam.shake = Math.max(this.cam.shake, 0.4);
    this.events.push({ type: 'burst', at: p.a.bonePos('chest', 0.6) });
    this._rattle(at.x, at.y, at.z, ULT.R, p);
    for (const kind of this.props.blast(at.x, at.y, at.z, ULT.R)) this._broke(kind);
    if (this.braziers.blast(at.x, at.y, at.z, ULT.R)) this.events.push({ type: 'topple', at });
    this.blasting = true;  // the burst's own hits do not refill the meter
    const amount = Math.round(ULT.dmg * (p.power > 0 ? 1.5 : 1));
    for (const t of this.opponents(p)) {
      const dx = t.pos.x - at.x, dz = t.pos.z - at.z, d = Math.hypot(dx, dz);
      if (t.edge(at.x, at.z) > ULT.R || Math.abs(t.pos.y - at.y) > 1.6) continue;
      if (t.state === 'dodge') { this._evade(t); continue; }
      this._damage(t, p, d > 1e-3 ? new THREE.Vector3(dx / d, 0, dz / d) : new THREE.Vector3(0, 0, 1), amount, true);
    }
    this.blasting = false;
  }

  // a spilled brazier's fire: small ticks, no stagger, no hit-stop (opponents only)
  _burn(t, dmg, f) {
    if (!t.alive || t.fireproof) return;
    dmg = Math.round(dmg * this.boons.nature);
    t.hp = Math.max(least(t), t.hp - dmg);
    t.a.flash.value = Math.max(t.a.flash.value, 0.2);
    const at = t.a.bonePos('chest', 0.6);
    this.fx.sparks(at, '#ff8a3d', 8, 0.5);
    this.stats.burned = (this.stats.burned || 0) + dmg;
    this._phase(t, at);
    if (t.hp <= 0) this._kill(t, new THREE.Vector3(t.pos.x - f.x, 0, t.pos.z - f.z).normalize(), at);
    this.events.push({ type: 'burn', dmg, at });
  }

  // ---- lock-on: the camera keeps one opponent ahead (camera.js: focus) and every blow goes to it ----
  // the best to lock on to: near the middle of the view, then near by. dir = -1 / 1: the next one that side of the present one
  _pick(dir = 0) {
    const p = this.player, C = this.camera.position, now = this.lock;
    const bearing = (e) => Math.atan2(e.pos.x - C.x, e.pos.z - C.z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const mid = dir && now ? bearing(now) : this.cam.yaw + Math.PI;
    let best = null, least = Infinity;
    for (const e of this.opponents(p)) {
      const d = e.pos.distanceTo(p.pos), off = wrap(mid - bearing(e));  // off > 0: to the right on the screen
      if (e === now || d > LOCK.range || (dir && off * dir <= 0)) continue;
      const s = dir ? Math.abs(off) + d * 0.004 : d + Math.abs(off) * 9;
      if (s < least) { least = s; best = e; }
    }
    return best;
  }

  setLock(e) {
    if (e === this.lock) return;
    this.lock = e || null;
    this.cam.flick = 0;
    this.lockT = 0;
    if (!e) this.cam.focus = null;
    this.events.push({ type: 'lock', on: !!e });
  }

  _lockStep(dt, inp) {
    const p = this.player, T = this.lock;
    this.lockT = (this.lockT || 0) + dt;
    if (inp.lock) {
      const e = T ? null : this._pick();
      if (T || e) this.setLock(e);
      else this.cam.behind(p);  // nobody to lock on to: the camera swings round behind the hero
    } else if (inp.tap) {  // a finger on an opponent (again: lets go)
      const v = new THREE.Vector3(), w = innerWidth, h = innerHeight;
      let best = null, least = LOCK.finger;
      for (const e of this.opponents(p)) {
        v.set(e.pos.x, e.a.root.position.y + e.a.height * 0.5, e.pos.z).project(this.camera);
        const size = e.a.height * h / (2 * Math.tan(this.camera.fov * Math.PI / 360) * Math.max(1, e.pos.distanceTo(this.camera.position)));
        const d = v.z > 1 ? Infinity : Math.hypot((v.x + 1) / 2 * w - inp.tap.x, (1 - v.y) / 2 * h - inp.tap.y) - size * 0.35;
        if (d < least) { least = d; best = e; }
      }
      if (best) this.setLock(best === T ? null : best);
    } else if (T) {
      const F = this.cam.flick;
      this.cam.flick *= Math.exp(-5 * dt);
      const dir = inp.flick || (Math.abs(F) > LOCK.flick ? Math.sign(F) : 0);
      if (dir && this.lockT > LOCK.pause) {
        const e = this._pick(dir);
        this.cam.flick = 0;
        if (e) this.setLock(e);
      }
    }
    const L = this.lock;
    if (!L) return;
    if (!p.alive || this.mode === 'idle' || L.pos.distanceTo(p.pos) > LOCK.lose) return this.setLock(null);
    if (!L.alive || L.gone) {  // down: on to the next one near by, after a moment
      if ((this.lockDead = (this.lockDead || 0) + dt) < LOCK.next) return;
      this.lockDead = 0;
      const e = this._pick();
      return this.setLock(e && e.pos.distanceTo(p.pos) < LOCK.near ? e : null);
    }
    this.lockDead = 0;
    this.cam.focus = this.cam.focus || new THREE.Vector3();
    this.cam.focus.set(L.pos.x, L.a.root.position.y + L.a.height * 0.5, L.pos.z);
  }

  // soft lock-on for the player's attack: the nearest opponent near the stick direction (or the facing)
  _aim(inp) {
    const p = this.player, ranged = RANGED[p.a.move?.name], T = this.lock;
    if (T?.alive) {  // locked on: always that one
      p.aimTarget = T;
      const d = Math.hypot(T.pos.x - p.pos.x, T.pos.z - p.pos.z);
      p.lunge = !ranged && d < 4.5 + T.a.radius ? { x: T.pos.x, z: T.pos.z, stop: this.reach(p) * 0.7 + T.a.radius * 0.5 } : null;
      return Math.atan2(T.pos.x - p.pos.x, T.pos.z - p.pos.z);
    }
    let yaw = p.yaw;
    if (Math.hypot(inp.x, inp.y) > 0.08) {
      const fx = -Math.sin(this.cam.yaw), fz = -Math.cos(this.cam.yaw);
      yaw = Math.atan2(fx * inp.y - fz * inp.x, fz * inp.y + fx * inp.x);
    }
    let best = null, score = Infinity;
    for (const e of this.opponents(p)) {
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)));
      if (d > (ranged ? 18 : 4.5) || off > (ranged ? 0.6 : 1.3)) continue;
      const s = d + off * 3;
      if (s < score) { score = s; best = e; }
    }
    p.aimTarget = best;
    // melee: step in toward the target so a combo keeps contact (stop a little inside reach)
    p.lunge = !ranged && best ? { x: best.pos.x, z: best.pos.z, stop: this.reach(p) * 0.7 + best.a.radius * 0.5 } : null;
    return best ? Math.atan2(best.pos.x - p.pos.x, best.pos.z - p.pos.z) : null;
  }

  // ------------------------------------------------------------------------------------------------
  // a run: three waves of opponents leaping in from the gate, the dais, the walls and the grove
  // ------------------------------------------------------------------------------------------------
  newRun() {
    this.reset();
    this.RD = this.baseRD = DIFFS[this.diff] || DIFFS.normal;
    this.stats.diff = this.diff in DIFFS ? this.diff : 'normal';
    this.endless = this.runMode === 'endless';
    this.voyage = this.runMode === 'voyage';
    this.stats.mode = this.endless ? 'endless' : this.voyage ? 'voyage' : 'story';
    this.run = (this.run || 0) + 1;
    this.mode = 'play';
    if (this.runMode === 'train') {
      this.RD = this.baseRD = DIFFS.normal;
      this.stats.mode = 'train';
      this.train = new Training(this, { lessons: this.lessons });
      return;
    }
    this.bossKind = Math.random() < 0.5 ? 'witch' : 'mecha';  // story: this run's boss
    this._queueWave();
  }

  // nobody and nothing of the fight left on the field
  _sweep() {
    this.train?.dispose();
    this.train = null;
    for (const e of this.enemies) {
      e.a.dispose();
      if (e.aimLine) { this.scene.remove(e.aimLine); e.aimLine.geometry.dispose(); e.aimLine.material.dispose(); }
    }
    this.enemies = [];
    this.pending = null;
    this.shocks = [];
    this.shells = [];
    this.hunters = [];
    this.nextSpecs = null;  // picked for the last run's hero: a new run (maybe another character) picks afresh
    this.timers = [];
    for (const z of this.zones) z.dispose?.();
    this.zones = [];
    this.summoning = 0;
    this.clearT = 0;
    this.fx.clear();
    this.ice.clear();
    this.lock = this.cam.focus = null;
    this.director.reset();
  }

  // back to the start: no opponents, full health at the spawn point (the select screen)
  reset() {
    this._sweep();
    this.travelling = null;
    this.combo = { n: 0, t: 0 };
    this.props?.reset();
    this.braziers?.reset();
    this.pillars?.reset();
    this.traps?.reset();
    this.tide?.reset();
    this.wave = -1;
    this.stats = { kills: 0, taken: 0, time: 0, evades: 0, wave: 0, maxCombo: 0 };
    this.mode = 'idle';
    const p = this.player;
    this.boons.reset();
    p.hp = p.maxHp;
    p.invuln = 0;
    p.power = 0;
    p.burst = 0;
    p.skillCd = 0;
    p.shield = null;
    p.wardT = 0;
    this._toGate();
  }

  _toGate() {
    const p = this.player, s = this.level.spawns.player;
    p.spawn(s[0], s[1], s[2], Math.PI);
    this.cam.snap(p);
  }

  // expedition: on to the next scene, with the health and the burst meter there are. The page goes dark ('travel') and light again ('arrive')
  async _travel(id) {
    const run = this.run, still = () => this.run === run && this.travelling === id;
    this.travelling = id;
    this.events.push({ type: 'travel', level: id });
    await new Promise((r) => setTimeout(r, FADE * 1000));
    for (let n = 1; still(); n++) {
      try {
        if (!await this._loadLevel(id, (_, n) => { if (still()) this.events.push({ type: 'onway', n }); }, still)) return;
        break;
      } catch (e) {
        if (n === 1 && still()) this.events.push({ type: 'error', message: `${e.message}，重試中…` });
        await new Promise((r) => setTimeout(r, Math.min(8000, 1200 * n)));
      }
    }
    if (!still()) return;
    this._sweep();
    this._toGate();
    this.travelling = null;
    this.events.push({ type: 'arrive', level: id });
    this._queueWave();
  }

  // the wave plan of the run under way (story: WAVES; endless: generated)
  waveAt(k) { return this.endless ? endlessWave(k) : this.voyage ? VOYAGE[k] : WAVES[k]; }
  get waveTotal() { return this.endless ? Infinity : this.voyage ? VOYAGE.length : WAVES.length; }

  // which boss a boss wave brings: the scene's own lord where it has one (lords.js); elsewhere, story - picked at random when
  // the run starts; endless - lord, witch queen, mecha, lord... or mecha, witch queen, the other mecha... (a witch hero always
  // meets a mecha)
  _bossKind(k) {
    const who = this.waveAt(k).who;      // (expedition: it is written down)
    if (who) return who === 'witch' && this.spec.id === 'witch' ? 'mecha' : who;
    const lord = !!LORDS[this.levelId], m = (k + 1) / 5 - 1;
    if (lord && (!this.endless || m % 3 === 0)) return 'lord';
    const kind = this.endless ? (m % (lord ? 3 : 2) === 1 ? 'witch' : 'mecha') : this.bossKind;
    return kind === 'witch' && this.spec.id !== 'witch' ? 'witch' : 'mecha';
  }

  _pickWave(k) {
    // the boss: a giant mecha (the other one when the player is a mecha; endless mechas take turns) or the
    // witch queen
    const W = this.waveAt(k);
    if (W.boss) {
      const kind = this._bossKind(k);
      if (kind === 'lord') return [LORDS[W.level || this.levelId]];
      if (kind === 'witch') return [ROSTER.find((c) => c.id === 'witch')];
      const [a, b] = W.alt || (this.endless && (k + 1) % 20 === 15) ? ['nightowl', 'ironhawk'] : ['ironhawk', 'nightowl'];
      return [ROSTER.find((c) => c.id === (this.spec.id === a ? b : a))];
    }
    const mobs = this._mobs(W.mob || 0, W.stray);
    if (W.chief && mobs.length) mobs.splice(0, 1, mobs[0].chiefSpec);
    const shoot = mobs[0]?.reach === 'ranged' ? 1 : 0;
    const pool = ROSTER.filter((c) => c.id !== this.spec.id).sort(() => Math.random() - 0.5);
    // two shooters kiting at once overwhelm a melee hero early on: at most 1, 1, 2 ranged per wave
    const regular = WAVES.filter((w) => !w.boss).length, pick = [];
    const maxRanged = Math.max(0, (W.ranged ?? (k + 1 < regular ? 1 : 2)) - shoot);
    for (const c of pool) {
      if (pick.length >= W.n - (W.mob || 0) + (k > 0 ? this.RD.extra : 0)) break;
      if (c.reach === 'ranged' && pick.filter((x) => x.reach === 'ranged').length >= maxRanged) continue;
      pick.push(c);
    }
    return [...pick, ...mobs];  // (rivals first: the elites are taken from the front)
  }

  // the monsters for n places in a wave: this scene's own kind (stray: another scene's)
  _mobs(n, stray = false) {
    const own = MONSTERS[this.levelId] || MONSTERS.ember, others = Object.values(MONSTERS).filter((m) => m !== own);
    const m = stray ? others[Math.floor(Math.random() * others.length)] : own;
    return Array(Math.min(4, Math.round(n * (m.swarm || 1)))).fill(m);
  }

  // between two waves: a blessing to choose (boons.js). The page asks for it and answers with bless(id); without a page at the
  // wheel (the checks step the game by themselves) one is taken at random. askBoon = true / false decides it outright
  _bless() {
    if (this.wave < 0 || this.wave + 1 >= this.waveTotal || !this.boons.offer(this.wave)) return this._queueWave();
    if (this.askBoon ?? this.running) this.events.push({ type: 'boons' });
    else this.bless(this.boons.choice[Math.floor(Math.random() * this.boons.choice.length)]);
  }

  bless(id) {
    if (!this.boons.choice?.includes(id)) return;
    this.boons.take(id);
    this._queueWave();
  }

  _queueWave() {
    const k = this.wave + 1;
    if (k >= this.waveTotal) {
      this.mode = 'won';
      this.director.won(this.player);
      this.events.push({ type: 'won', stats: { ...this.stats } });
      return;
    }
    const there = this.waveAt(k).level;
    if (there && there !== this.levelId) return void this._travel(there);
    this.wave = k;
    this.stats.wave = k + 1;
    if (k > 0) {  // breather between waves; the broken urns and crates are back
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.RD.heal * (this.voyage ? VOYAGE_HEAL : 1)));
      this.props.restock();
      this.braziers.relight();
      this.pillars.restore();
      this.traps.restore();
    }
    const run = this.run, specs = this.nextSpecs || this._pickWave(k);
    const W = { ...this.waveAt(k), specs, actors: null, readyAt: this.time + 1.8 };
    W.n = specs.length;
    if (W.boss && specs[0].lord) Object.assign(W, { kind: 'lord', scale: 1 });   // (its own size)
    else if (W.boss && specs[0].id === 'witch') Object.assign(W, { kind: 'witch', hp: W.hp * WITCH.hpMul, scale: WITCH.scale });
    // the first few of the wave are elites (easy: none; hard: one more), each with a random trait
    const eliteN = W.elites && !W.boss ? Math.max(0, W.elites + this.RD.elite - (specs.some((c) => c.chief) ? 1 : 0)) : 0, traits = Object.keys(ELITE_TRAITS);
    W.elite = specs.map((c, i) => (i < eliteN && SKILLS[c.id] ? traits[Math.floor(Math.random() * traits.length)] : null));
    this.pending = W;
    const mob = specs.find((c) => c.monster && !c.chief), chief = specs.find((c) => c.chief);
    this.events.push({ type: 'wave', k: k + 1, total: this.waveTotal, n: W.n, chief, mob, mobs: specs.filter((c) => c.monster && !c.chief).length, hint: W.kind === 'lord' ? specs[0].hint : '', boss: W.boss ? (W.kind === 'lord' ? specs[0].title : W.kind === 'witch' ? WITCH.title : `巨型 ${specs[0].name}`) : null });
    // (a download that fails is tried again: without its opponents the run could not go on)
    const fetchThem = (n) => Promise.all(specs.map((c, i) => Actor.load(c, null, c.lod || c.url, (W.scale || 1) * (W.elite[i] ? ELITE.scale : 1)))).then((actors) => {
      if (this.run !== run || this.pending !== W) return actors.forEach((a) => a.dispose());
      W.actors = actors;
      this._warm(actors);
    }).catch((e) => {
      if (this.run !== run || this.pending !== W) return;
      if (n === 1) this.events.push({ type: 'error', message: `${e.message}，重試中…` });
      setTimeout(() => { if (this.run === run && this.pending === W) fetchThem(n + 1); }, Math.min(8000, 1200 * n));
    });
    fetchThem(1);
    // download the following wave while this one is fought
    this.nextSpecs = k + 1 < this.waveTotal ? this._pickWave(k + 1) : null;
    for (const c of [...specs, ...this.nextSpecs || []]) for (const u of [c.lod || c.url, ...c.needs || []]) loadModel(u).catch(() => {});
  }

  _spawnWave(W) {
    const p = this.player;
    const spots = this.level.spawns.enemies.map((s) => ({ s, d: Math.hypot(s[0] - p.pos.x, s[2] - p.pos.z) }))
      .sort((a, b) => b.d - a.d).map((x) => x.s);
    W.actors.forEach((actor, i) => {
      const s = spots[i % spots.length], j = Math.floor(i / spots.length);
      // land between the spawn point and the player, a few metres in, so the fight comes to the arena
      const [x, z] = this.level.drySpot(s[0] * 0.72 + (j ? 1.6 : 0), s[2] * 0.72 + (j ? 1.6 : 0), 1);
      const f = new Player(actor, this.level), M = actor.spec.monster ? actor.spec : null;
      f.team = 'foe';
      f.hp = f.maxHp = Math.round(W.hp * this.RD.hp * (M?.hp ?? 1));
      f.lead = (M ? 1 : 0.68) * this.RD.lead;  // a clear wind-up the player can read and dodge (a monster's moves have their own)
      f.speedScale = f.baseSpeed = W.speed * (M?.speed ?? 1);
      if (W.dmg) f.dmg = W.dmg;
      f.onHit = (a, clip) => this._onHit(a, clip);
      const trait = W.elite?.[i];
      actor.marker(trait ? '#b06bff' : M?.ring || '#ff5a36');
      this.scene.add(actor.root);
      f.spawn(x, 0, z, Math.atan2(p.pos.x - x, p.pos.z - z), M?.lord ? 0 : 3.5);   // (a lord flies in by itself)
      if (trait) {
        f.elite = trait;
        f.eliteName = ELITE_TRAITS[trait];
        f.hp = f.maxHp = Math.round(f.maxHp * ELITE.hp);
        f.skillDef = SKILLS[actor.spec.id];
        f.onSkill = (a, def) => this._skill(a, def);
        if (trait === 'frenzy') { f.baseSpeed *= 1.25; f.restMul = 0.65; }
        if (trait === 'guard') f.guard = true;
        if (trait === 'shield') this.shieldUp(f, Math.round(ELITE.shield * this.RD.hp), Infinity, { burst: false, color: '#8ac8ff' });
      }
      if (M) {
        f.guard = !!M.guard;
        f.restMul = M.rest ?? 1;
        f.fireproof = !!M.fireproof;
        f.lordDmg = f.dmg ? f.dmg / DAMAGE.foe : 1;   // (what lordkit.js multiplies a chief's blows by)
        if (M.chief) { f.elite = 'chief'; f.eliteName = M.name; M.live?.(this, f); }
        f.onStrike = (a, st) => {
          if (st.name) this._cast(a, st.name);
          if (st.warn) this.events.push({ type: 'growl', kind: M.id, at: a.pos.clone() });
          if (st.play) perform(this, a, () => st.play(this, a));
          else st.start?.(this, a);
        };
      }
      f.brain = new (M?.lord ? LordBrain : M ? MonsterBrain : Brain)(f, this);
      if (M?.lord) {
        f.boss = f.armor = true;
        f.lordDmg = W.lordDmg ?? 1;
        f.turnRate = M.turn;
        f.dodgeCd = Infinity;
      } else if (W.boss && W.kind === 'witch') {
        f.boss = f.armor = true;
        f.witch = true;
        f.bossName = WITCH.name;
        f.dmg = WITCH.bolt;
        f.lead = 0.75 * this.RD.lead;
        f.dodgeCd = Infinity;
        f.brain = new WitchBrain(f, this);
      } else if (W.boss) {
        f.boss = f.armor = true;
        f.dmg = BOSS.beam;
        f.lead = 0.8 * this.RD.lead;
        f.dodgeCd = Infinity;
        f.brain = new BossBrain(f, this);
        f.onLand = (b, leap) => { if (leap) { this._shock(b); b.brain.landed(); } };
      }
      this.enemies.push(f);
      if (f.boss) this.director.debut = f;
      if (!M?.lord) this.fx.sparks(new THREE.Vector3(x, f.pos.y - 3.5 + 0.3, z), '#ff8a3d', 30, 0.8);
    });
    if (!W.summon) this.pending = null;
  }

  // the boss calls in help at half health: the scene's monsters leap in (already cached LOD models)
  _summon(n) {
    const run = this.run, specs = this._mobs(n);
    this.summoning++;
    this.events.push({ type: 'summon', n: specs.length });
    Promise.all(specs.map((c) => Actor.load(c, null, c.lod || c.url))).then((actors) => {
      this.summoning--;
      if (this.run !== run || this.mode !== 'play') return actors.forEach((a) => a.dispose());
      this._spawnWave({ actors, hp: BOSS.minionHp, speed: 0.8, summon: true });
    }).catch((e) => { this.summoning--; this.events.push({ type: 'error', message: e.message }); });
  }

  // a boss special by name (ai.js): seconds it takes, or 0 when it cannot be done from here
  bossMove(f, name) {
    return (f.a.spec.moves?.[name]?.run || { sweep, rush, star, hunt }[name])(this, f);
  }

  // the special's name floats up off the boss
  _cast(f, name) { this.events.push({ type: 'cast', name, at: f.a.bonePos('chest', 1.0) }); }

  // boss slam, step 1: crouch and mark the landing spot (Player.slam leaps when the wind-up ends)
  bossSlam(f, x, z, wind = 0.75) {
    [x, z] = this.level.drySpot(x, z, f.a.radius);  // (never into lava)
    f.slam(x, z, wind);
    const y = this.level.groundAt(x, z, f.pos.y + 1, 0.36, 0) + 0.04;
    f.mark = this.fx.target(new THREE.Vector3(x, y, z), f.a.radius + 0.9);
    this._cast(f, '震地躍擊');
    this.events.push({ type: 'charge', at: f.pos.clone() });
  }

  // step 2, on landing: crush whoever is underneath, then send the shockwave ring out
  _shock(f) {
    if (f.mark) f.mark.life = 0;
    f.mark = null;
    const at = f.pos.clone(), P = this.player;
    this.fx.shockwave(at.clone().setY(at.y + 0.06), BOSS.R, BOSS.ringT);
    this.fx.sparks(at.clone().setY(at.y + 0.1), '#cbb497', 40, 1.6, { dust: true });
    this.shocks.push({ x: at.x, z: at.z, y: at.y, t: 0, att: f, done: false, R: BOSS.R, T: BOSS.ringT, dmg: BOSS.ring });
    this.events.push({ type: 'slam', at });
    const d = Math.hypot(P.pos.x - at.x, P.pos.z - at.z);
    this.cam.shake = Math.max(this.cam.shake, 0.35 * Math.max(0.3, 1 - d / 20));
    if (d < f.a.radius + P.a.radius + 0.4 && P.alive && P.grounded) {
      if (P.state === 'dodge') this._evade(P);
      else this._damage(P, f, new THREE.Vector3(P.pos.x - at.x, 0, P.pos.z - at.z).normalize(), BOSS.crush);
    }
  }

  // a ring rolling out over the ground from `at` (a stone guard's fists; jump it, dodge through, stand on something)
  quake(f, at, { R, time, dmg, color }) {
    this.fx.shockwave(at.clone().setY(at.y + 0.06), R, time, color);
    this.fx.shockwave(at.clone().setY(at.y + 0.09), R * 0.55, time * 0.6, '#fff0d0');
    this.fx.sparks(at.clone().setY(at.y + 0.1), '#8d7c6c', 44, 1.7, { dust: true });
    this.fx.sparks(at.clone().setY(at.y + 0.2), color, 26, 1.4);
    this.shocks.push({ x: at.x, z: at.z, y: at.y, t: 0, att: f, done: false, R, T: time, dmg });
    this.events.push({ type: 'slam', at });
    for (const kind of this.props.blast(at.x, at.y, at.z, 1.2)) this._broke(kind);
    this.shake(at, 0.34);
  }

  // the ground shudders at `at`: less the further off the hero is
  shake(at, k) {
    const d = Math.hypot(this.player.pos.x - at.x, this.player.pos.z - at.z);
    this.cam.shake = Math.max(this.cam.shake, k * Math.max(0.15, 1 - d / 14));
  }

  // a small burn: no stagger (slag left on the ground)
  singe(t, dmg) {
    if (!t.alive || t.invuln > 0 || this.mode !== 'play') return;
    const d = Math.max(1, Math.round(dmg * this.RD.dmg));
    t.hp = Math.max(least(t), t.hp - d);
    this.stats.taken += d;
    t.a.flash.value = Math.max(t.a.flash.value, 0.3);
    this.events.push({ type: 'hurt', dmg: d, at: t.a.bonePos('chest', 0.6) });
    this.boons.saved();
    if (t.hp <= 0) t.die(new THREE.Vector3(0, 0, 1), 1);
  }

  // barrage: the boss raises an arm and calls shells down around the player: the first on the player's
  // spot, the rest scattered 2-6.5 m round it, at least 1.9 m apart; each circle fills as its shell nears
  // ---- the witch queen's spells (WitchBrain picks them) -------------------------------------------------
  // a slow ring of orbs out from her at knee height (rage: a second, offset ring 0.55 s behind)
  witchRing(f) {
    f.channel(WITCH.ringT + 0.25, f.a.move.name, 0.55);
    this._cast(f, '星環');
    this.events.push({ type: 'charge', at: f.pos.clone() });
    const fire = (offset) => {
      if (!f.alive || this.mode !== 'play') return;
      const n = f.rage ? WITCH.rageOrbs : WITCH.orbs, y = f.pos.y + WITCH.orbY;
      for (let i = 0; i < n; i++) {
        const a = ((i + offset) / n) * Math.PI * 2, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        const from = new THREE.Vector3(f.pos.x + d.x * (f.a.radius + 0.3), y, f.pos.z + d.z * (f.a.radius + 0.3));
        this._foeShot(f, from, d, { kind: 'orb', color: '#c78bff', fixedSpeed: WITCH.orbSpeed * (f.rage ? 1.15 : 1), tag: 'foe' }, 18, WITCH.orb);
      }
      this.fx.shockwave(f.pos.clone().setY(f.pos.y + 0.1), 2.2, 0.3, '#c78bff');
      this.events.push({ type: 'shoot', kind: 'orb', team: 'foe', at: f.pos.clone() });
    };
    this.later(WITCH.ringT, () => fire(0));
    if (f.rage) this.later(WITCH.ringT + 0.55, () => fire(0.5));
  }

  // blink: vanish in a puff, reappear 6.5-9 m from the hero on the far side of her, then a quick bolt
  witchBlink(f) { this.blink(f); }

  // gone, and a moment later somewhere r0 .. r0 + r1 metres from the hero (the witch queen; the fox wraith)
  blink(f, { color = '#c78bff', r0 = 6.5, r1 = 2.5 } = {}) {
    const P = this.player;
    this.fx.sparks(f.a.bonePos('chest', 0.6), color, 50, 1.6);
    this.events.push({ type: 'blink', at: f.pos.clone() });
    f.channel(WITCH.blinkT, f.a.move.name, 0.01);  // (hidden meanwhile)
    f.invuln = WITCH.blinkT + 0.1;
    f.a.root.visible = false;
    this.later(WITCH.blinkT, () => {
      if (!f.alive) { f.a.root.visible = true; return; }
      const away = Math.atan2(f.pos.x - P.pos.x, f.pos.z - P.pos.z);
      let spot = null;
      for (let k = 0; k < 24 && !spot; k++) {
        const a = away + (Math.random() - 0.5) * 2.2, r = r0 + Math.random() * r1;
        const x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
        if (f.boss && Math.hypot(x, z) > 8) continue;  // stay inside the arena ring
        const y = this.ground(x, z, P.pos.y + 1);
        if (!this.level.isDry(x, z, 0.4)) continue;
        if (!(Math.abs(y - P.pos.y) < 1.2) || this.level.solidAt(x, y + 1, z, f.a.radius)) continue;
        spot = { x, y, z };
      }
      if (spot) { f.pos.set(spot.x, spot.y, spot.z); f.visY = spot.y; f.vel.set(0, 0, 0); }
      f.yaw = Math.atan2(P.pos.x - f.pos.x, P.pos.z - f.pos.z);
      f.a.root.visible = true;
      f._apply();
      this.fx.sparks(f.a.bonePos('chest', 0.6), color, 50, 1.6);
      this.events.push({ type: 'blink', at: f.pos.clone() });
    });
  }

  // poison pools: three circles marked round the hero, each a pool of poison once the mark fills
  witchPools(f) {
    const P = this.player, spots = [];
    f.channel(0.7, 'Wave', 1.1);
    this._cast(f, '毒沼');
    for (let tries = 0; spots.length < WITCH.pools && tries < 200; tries++) {
      const r = spots.length ? 2.2 + Math.random() * 2.2 : 0.6, a = Math.random() * Math.PI * 2;
      const x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < WITCH.poolR * 1.6)) continue;
      const y = this.ground(x, z, P.pos.y + 1);
      if (!(Math.abs(y - P.pos.y) < 1.5) || this.level.isLava(x, z)) continue;
      spots.push({ x, y, z });
    }
    for (const s of spots) {
      const at = new THREE.Vector3(s.x, s.y + 0.05, s.z);
      this.fx.target(at, WITCH.poolR, WITCH.poolWarn).life = WITCH.poolWarn;
      this.later(WITCH.poolWarn, () => {
        if (!f.alive || this.mode !== 'play') return;
        this.fx.decal(at, WITCH.poolR, WITCH.poolT, '#7ad94a', { opacity: 0.4 });
        this.fx.sparks(at.clone().setY(at.y + 0.3), '#9cff6a', 26, 1.1);
        let T = 0, tick = 0;
        this.zone({
          update: (dt) => {
            T += dt;
            if ((tick -= dt) <= 0 && f.alive) {
              tick = 0.5;
              if (Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < WITCH.poolR + P.a.radius * 0.5 && P.pos.y - at.y < 1 && P.state !== 'dodge') {
                this.skillHit(f, P, new THREE.Vector3(0, 0, 1), WITCH.pool / ELITE.skillDmg, { soft: true });
              }
            }
            if (Math.random() < dt * 8) {
              const a = Math.random() * Math.PI * 2, r = WITCH.poolR * Math.sqrt(Math.random());
              this.fx.sparks(new THREE.Vector3(at.x + Math.cos(a) * r, at.y + 0.1, at.z + Math.sin(a) * r), '#9cff6a', 2, 0.3);
            }
            return T < WITCH.poolT;
          },
        });
      });
    }
    this.events.push({ type: 'barrage', at: f.pos.clone(), n: spots.length });
  }

  // an opponent's shot from anywhere (the witch's orbs): stops at walls, flies through a dodge, turned aside
  // by a ward; `dmg` to the hero
  _foeShot(att, from, dir, spec, range, dmg) {
    this.fx.shoot(from, dir, spec, range, (p) => {
      if (this.level.solidAt(p.x, p.y, p.z, 0)) return 'wall';
      const t = this.opponents(att).find((o) => Game.inBody(o, p, 0.12));
      if (t?.state === 'dodge') return this._evade(t);
      if (t && t.wardT > 0) { this.events.push({ type: 'block', at: p.clone() }); return 'wall'; }
      return t || null;
    }, (hit) => { if (hit instanceof Player) this._damage(hit, att, dir, dmg); });
  }

  bossBarrage(f) {
    const P = this.player, n = f.rage ? BOSS.rageShells : BOSS.shells, spots = [];
    f.channel(1.2, 'Wave', 1.2);
    this._cast(f, '飛彈齊射');
    for (let tries = 0; spots.length < n && tries < 300; tries++) {
      const r = spots.length ? 2 + Math.random() * 4.5 : 0, a = Math.random() * Math.PI * 2;
      const x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.9)) continue;
      const y = this.level.groundAt(x, z, P.pos.y + 1.5, 0.36, 0);
      if (!(y > P.pos.y - 3) || this.level.isLava(x, z)) continue;  // over a drop or off the map
      spots.push({ x, y, z });
    }
    spots.forEach((s, i) => {
      const at = new THREE.Vector3(s.x, s.y + 0.05, s.z), T = BOSS.shellT + i * BOSS.shellGap;
      this.shells.push({ ...s, t: -T, att: f, fell: false, mark: this.fx.target(at, BOSS.shellR, T) });
    });
    // launch: a volley of glowing shells streaks up out of the boss's shoulders
    const up = f.a.bonePos('chest', 0.7);
    for (let k = 0; k < Math.min(n, 6); k++) {
      const from = up.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8));
      const dir = new THREE.Vector3((Math.random() - 0.5) * 0.25, 1, (Math.random() - 0.5) * 0.25);
      this.fx.shoot(from, dir, { kind: 'orb', color: '#ff8a3d', fixedSpeed: 22 + k * 2 }, 16, () => null);
    }
    this.fx.sparks(up, '#ffb070', 24, 0.9);
    this.events.push({ type: 'barrage', at: f.pos.clone(), n: spots.length });
  }

  // each shell drops in over its last 0.45 s, then blasts its circle: the hero is hit unless outside it,
  // mid-dodge or well above it; urns and crates inside shatter
  _shells(dt) {
    const P = this.player;
    for (const s of this.shells) {
      s.t += dt;
      if (!s.fell && s.t >= -BOSS.fallT) {
        s.fell = true;
        this.fx.fall(new THREE.Vector3(s.x, s.y, s.z), Math.max(0.05, -s.t));
      }
      if (s.t < 0 || s.done) continue;
      s.done = true;
      s.mark.life = 0;
      const at = new THREE.Vector3(s.x, s.y + 0.1, s.z);
      this.fx.shockwave(at, BOSS.shellR * 1.3, 0.32, '#ff8a3d');
      this.fx.sparks(at, '#ffb070', 34, 1.4);
      this.fx.sparks(at, '#cbb497', 16, 1, { dust: true });
      this.fx.pop(at.clone().setY(at.y + 0.6), '#ff8a3d');
      for (const kind of this.props.blast(s.x, s.y, s.z, BOSS.shellR)) this._broke(kind);
      if (this.braziers.blast(s.x, s.y, s.z, BOSS.shellR)) this.events.push({ type: 'topple', at });
      const d = Math.hypot(P.pos.x - s.x, P.pos.z - s.z);
      this.cam.shake = Math.max(this.cam.shake, 0.18 * Math.max(0, 1 - d / 14));
      this.events.push({ type: 'blast', at });
      if (this.mode !== 'play' || !P.alive || d > BOSS.shellR + P.a.radius * 0.5 || P.pos.y - s.y > 1.1 || P.pos.y - s.y < -1.5) continue;
      if (P.state === 'dodge') this._evade(P);
      else this._damage(P, s.att, new THREE.Vector3(P.pos.x - s.x, 0, P.pos.z - s.z).normalize(), BOSS.shell);
    }
    this.shells = this.shells.filter((s) => !s.done);
  }

  // shockwave rings: the hero is hit as the rim sweeps past, unless in the air or mid-dodge
  _shocks(dt) {
    const P = this.player;
    for (const w of this.shocks) {
      w.t += dt;
      if (w.done || !P.alive) continue;
      const r = shockR(w.R, w.t / w.T), d = Math.hypot(P.pos.x - w.x, P.pos.z - w.z);
      if (Math.abs(d - r) > 0.45) {
        if (r > d + 0.45) w.done = true;  // already swept past
        continue;
      }
      w.done = true;
      if (P.grounded && P.pos.y - w.y > 0.6) continue;  // standing up on the dais / a wall: it rolls past below
      if (!P.grounded && P.pos.y - this.level.terrain(P.pos.x, P.pos.z) > 0.3) {  // jumped over the rim
        this.stats.evades++;
        this.events.push({ type: 'evade', team: 'hero', at: P.a.bonePos('chest', 0.6) });
      }
      else if (P.state === 'dodge') this._evade(P);
      else this._damage(P, w.att, new THREE.Vector3(P.pos.x - w.x, 0, P.pos.z - w.z).normalize(), w.dmg);
    }
    this.shocks = this.shocks.filter((w) => w.t < w.T);
  }

  // ranged opponents show a thin aim line from the weapon hand to the player while they wind up
  _aimLines() {
    for (const e of this.enemies) {
      const S = e.a.anim.shot, winding = e.alive && e.brain.ranged && !e.strike && e.state === 'attack' && S && e.atk && S.t < e.atk.hitT;
      if (!winding) { if (e.aimLine) e.aimLine.visible = false; continue; }
      if (!e.aimLine) {
        const m = new THREE.LineBasicMaterial({ color: '#ff5a36', transparent: true, depthWrite: false, fog: false });
        m.userData.outlineParameters = NO_OUTLINE;
        e.aimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), m);
        e.aimLine.frustumCulled = false;
        this.scene.add(e.aimLine);
      }
      const a = e.a.bonePos('handR', 0.6), b = this.player.a.bonePos('chest', 0.6);
      e.aimLine.geometry.attributes.position.setXYZ(0, a.x, a.y, a.z);
      e.aimLine.geometry.attributes.position.setXYZ(1, b.x, b.y, b.z);
      e.aimLine.geometry.attributes.position.needsUpdate = true;
      e.aimLine.material.opacity = 0.35 + 0.5 * (S.t / e.atk.hitT);  // brightens as the shot nears
      e.aimLine.visible = true;
    }
  }

  // keep bodies from overlapping (the level pushes each one out of walls on its own update)
  _separate() {
    const all = [this.player, ...this.enemies].filter((f) => f.alive && f.state !== 'fly');   // (one on the wing or in a dash goes past)
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
        const R = a.a.radius + b.a.radius;
        if (d >= R || d < 1e-4 || Math.abs(a.pos.y - b.pos.y) > 1) continue;
        const k = (R - d) / d, w = a.a.body ? 0 : b.a.body ? 1 : 0.5;   // (a great beast does not budge)
        a.pos.x -= dx * k * w; a.pos.z -= dz * k * w;
        b.pos.x += dx * k * (1 - w); b.pos.z += dz * k * (1 - w);
        a.offCliff(); b.offCliff();
      }
    }
  }

  // one simulation step (also used by headless tests with a fixed dt and scripted input)
  step(dt, inp) {
    const p = this.player;
    if (!p) return;
    const real = dt;
    dt = this.director.pace(real);
    inp = this.director.take(inp);
    this.time += dt;
    if (this.travelling) { inp = { x: 0, y: 0 }; p.invuln = Math.max(p.invuln, 0.2); }   // (nobody comes to harm in the dark)
    this._lockStep(dt, inp);
    p.update(dt, inp, this.cam.yaw);
    if (p.bursting && !p._pb) this.director.burst(p);
    p._pb = p.bursting;
    const L = SUN_DIR;
    p.a.update(dt, p.animSpeed, L, this.time);
    this.nav?.update(dt, p.pos);
    for (const e of this.enemies) {
      // skills' statuses: stunned / rooted (no input), slowed (half speed)
      e.stunT = Math.max(0, (e.stunT || 0) - dt);
      e.slowT = Math.max(0, (e.slowT || 0) - dt);
      e.wardT = Math.max(0, (e.wardT || 0) - dt);
      if (e.baseSpeed) e.speedScale = e.baseSpeed * (e.rage ? 1.25 : 1) * (e.slowT > 0 ? 0.5 : 1);
      // elites: a red flicker while winding up a skill (read it and get clear), a hot glow when in a frenzy
      if (e.a.spec.monster && e.alive) {
        const S = e.a.anim.shot, wind = e.warning || (e.strike?.warn && e.state === 'attack' && S && e.atk && S.t < e.atk.hitT);
        e.a.tint.value.set(1, 0.15, 0.08, wind ? 0.22 + 0.14 * Math.sin(this.time * 30) : 0);
      }
      if (e.elite && e.alive && !e.a.spec.monster) {
        const wind = e.state === 'skill' && e.stateT < (e.skillFire ?? 0);
        e.a.tint.value.set(1, 0.15, 0.08, wind ? 0.3 + 0.15 * Math.sin(this.time * 30) : e.elite === 'frenzy' ? 0.1 + 0.05 * Math.sin(this.time * 6) : 0);
      }
      const stiff = e.frozenT > 0 && e.alive;                 // frozen where they stand (_plunged)
      if (e.frozenT > 0 && ((e.frozenT -= dt) <= 0 || !e.alive)) this._thaw(e);
      else if (stiff) { e.a.tint.value.set(0.42, 0.78, 1, 0.5); e.a.flash.value = Math.max(0, e.a.flash.value - 3 * dt); }
      if (e.stunT > 0 && e.alive && !stiff && (e.stunFx = (e.stunFx || 0) + dt) > 0.12) {
        e.stunFx = 0;
        this.fx.sparks(e.a.bonePos('head', 1.0).setY(e.pos.y + e.a.height * 1.05), e.stunColor || '#fff2a0', 3, 0.25);
      }
      let think = (e.stunT > 0 && e.alive) || this.director.holds(e) ? { x: 0, y: 0 } : e.brain.think(dt);
      if (this.tide) think = this.tide.aside(e, think);
      think = this.traps.aside(e, think);
      e.update(dt, this.nav ? this.nav.guard(e, think, p.pos) : think, 0);
      e.a.update(stiff ? dt * 0.02 : dt, e.animSpeed, L, this.time, this.extra || !this._onScreen(e));
      if (e.a.ring) e.a.ring.material.opacity = e.alive ? 0.75 : Math.max(0, 0.75 - e.stateT);
      if (e.mark && (!e.alive || !['charge', 'attack'].includes(e.state) && !e.leaping)) { e.mark.life = 0; e.mark = null; }  // slam cut short
    }
    p.wardT = Math.max(0, (p.wardT || 0) - dt);
    this.boons.update(dt);
    for (const c of [p, ...this.enemies]) this._skid(c, dt);
    for (const T of this.timers) if (!T.done && (T.t -= dt) <= 0) { T.done = true; if (T.run === this.run) T.fn(); }
    this.timers = this.timers.filter((T) => !T.done);
    // (a zone may start another - a potion landing makes a pool: collect into a fresh list so none is lost)
    const zones = this.zones;
    this.zones = [];
    for (const z of zones) if (z.update(dt) !== false) this.zones.push(z); else z.dispose?.();
    this._separate();
    this._lava(dt);
    this._wind(dt);
    this._tide(dt);
    this._traps(dt);
    this._aimLines();
    this._shocks(dt);
    this._shells(dt);
    for (const b of this.braziers.update(dt, this.enemies)) this._burn(b.f, b.dmg, b.from);
    for (const it of this.pillars.update(dt, [p, ...this.enemies])) this._crush(it);
    for (const kind of this.props.update(dt, p)) {
      const at = p.a.bonePos('chest', 0.6);
      if (kind === 'heal') p.hp = Math.min(p.maxHp, p.hp + DROPS.heal.hp);
      else p.power = DROPS.ember.time;
      this.fx.sparks(at, DROPS[kind].color, 24, 0.7);
      this.events.push({ type: 'pickup', kind, at });
    }
    if ((this.combo.t += dt) > 2.5) this.combo.n = 0;
    // glows: the enraged boss pulses red, a burning hero orange (Actor.tint, mixed in after lighting)
    for (const e of this.enemies) if (e.witch && !e.rage) e.a.tint.value.set(0.75, 0.45, 1, e.alive ? 0.09 + 0.04 * Math.sin(this.time * 3) : 0);
    for (const e of this.enemies) if (e.rage) {
      if (e.a.spec.lord) e.a.tint.value.set(1, 0.1, 0.03, e.alive ? 0.055 + 0.025 * Math.sin(this.time * 7) : 0);   // (a dark hide: little is a lot)
      else e.a.tint.value.set(1, 0.1, 0.03, e.alive ? 0.22 + 0.1 * Math.sin(this.time * 7) : 0);
      if (e.alive && (e.rageT = (e.rageT || 0) + dt) > 0.07) {
        e.rageT = 0;
        const at = e.a.bonePos('chest', 0.6);
        at.x += (Math.random() - 0.5) * e.a.radius * 2;
        at.z += (Math.random() - 0.5) * e.a.radius * 2;
        this.fx.sparks(at, '#ff4a2a', 3, 0.5);
      }
    }
    p.a.tint.value.set(1, 0.45, 0.12, p.power > 0 ? 0.07 + 0.04 * Math.sin(this.time * 9) : 0);
    if (p.state === 'windup') {  // winding up a charged blow: a rising gold glow, sparks at the weapon hand; pulsing once full
      p.a.tint.value.set(1, 0.78, 0.3, p.charged ? 0.24 + 0.08 * Math.sin(this.time * 18) : 0.04 + 0.16 * Math.min(1, p.stateT / HEAVY.full));
      if ((this.windT = (this.windT || 0) + dt) > 0.05) {
        this.windT = 0;
        this.fx.sparks(p.a.bonePos('handR', 0.6), '#ffd27a', p.charged ? 5 : 2, 0.35);
      }
    }
    if (p.power > 0 && (this.emberT = (this.emberT || 0) + dt) > 0.09) {  // burning: embers rise off the hero
      this.emberT = 0;
      const at = p.a.bonePos('chest', 0.6);
      at.x += (Math.random() - 0.5) * p.a.radius * 2;
      at.z += (Math.random() - 0.5) * p.a.radius * 2;
      this.fx.sparks(at, '#ff8a3d', 3, 0.35);
    }
    for (const f of [p, ...this.enemies]) {  // state changes the page turns into sounds
      const striking = f.state === 'attack';
      if (striking && f.atk !== f._patk) {  // (each strike of a chain is an attack of its own)
        f._patk = f.atk;
        this.events.push({ type: 'swing', team: f.team, at: f.pos.clone(), ranged: !!RANGED[f.a.move?.name], big: !!f.atk?.finisher });
      }
      if (f.a.trail === undefined) f.a.trail = Trail.for(f.a, f.team === 'foe');
      f.a.trail?.update(dt, striking || f.state === 'plunge' || f.state === 'skill' || f.loose, f.loose ? 0.22 : f.atk?.finisher || f.atk?.kind ? 0.24 : 0.17);
      if (f.state !== f._ps) {
        const at = f.pos.clone(), team = f.team;
        if (f === p && f.state === 'air' && f.vy > 0) this.events.push({ type: 'jump', team, at });
        else if (f === p && f.state === 'land') this.events.push({ type: 'land', team, at });
        if (f.state === 'dodge') {
          this.events.push({ type: 'dodge', team, at });
          this.fx.sparks(at.clone().setY(at.y + 0.08), '#cbb497', 14, 0.6, { dust: true });
        }
        f._ps = f.state;
      }
    }
    for (const e of this.enemies.filter((x) => x.gone)) {
      e.a.dispose();
      if (e.aimLine) { this.scene.remove(e.aimLine); e.aimLine.geometry.dispose(); e.aimLine.material.dispose(); }
    }
    this.enemies = this.enemies.filter((x) => !x.gone);
    if (this.mode === 'play') {
      this.stats.time += dt;
      if (this.pending?.actors && this.time >= this.pending.readyAt) this._spawnWave(this.pending);
      if (this.train) this.train.update(dt);
      else if (p.alive && !this.pending && !this.travelling && !this.summoning && this.enemies.every((e) => !e.alive)) {  // (both down at once: that is a defeat)
        this.clearT += dt;
        if (this.clearT > 1.4 && !this.boons.choice && !this.director.on) { this.clearT = 0; this._bless(); }
      }
      if (!p.alive && p.stateT > 1.8) {
        this.mode = 'lost';
        this.events.push({ type: 'lost', stats: { ...this.stats } });
      }
    }
    // the camera eases back behind a runner only when the stick points mostly forward (strafing round it would
    // otherwise spiral) and never while the mouse is steering it (pointer lock)
    const mag = Math.hypot(inp.x, inp.y);
    this.cam.mouseLook = !!this.input?.locked;
    const lord = this.enemies.find((e) => e.a.spec.lord && e.alive);
    this.cam.beast = lord ? lord.a.bonePos('chest', 0.6) : null;
    this.cam.update(real, p, mag > 0.1 && inp.y / mag > 0.5);
    this.director.place(real);
    this.sky.position.copy(this.camera.position);
    this._airStep(dt);
    this.sky.material.uniforms.time.value = this.time;
    for (const m of this.level.lavaMats) m.uniforms.time.value = this.time;
    this.fx.update(dt);
    this.flames.u.hero.value.set(this.player.pos.x, this.player.pos.y, this.player.pos.z, this.mode === 'play' ? 1 : 0);
    this.flames.update(dt);
    this.ice.update(dt);
    this.grass?.update(dt, [p, ...this.enemies].filter((f) => f.alive), this.camera.position);
    // the sun's shadow box follows the player, snapped to its texels so edges do not crawl
    const c = this.director.subject || p.a.root.position, texel = 30 / this.sun.shadow.mapSize.x;
    const sx = Math.round(c.x / texel) * texel, sz = Math.round(c.z / texel) * texel;
    this.sun.target.position.set(sx, c.y, sz);
    this.sun.position.set(sx, c.y, sz).addScaledVector(SUN_DIR, 40);
    for (const f of this.flicker)
      f.L.intensity = f.base * (0.85 + 0.15 * Math.sin(this.time * 13 + f.seed) * Math.sin(this.time * 7.3 + f.seed * 2));
  }

  render() {
    this.outline.render(this.scene, this.camera);
  }

  // 'high': every pixel of the screen (up to 2x) and sharp shadows, whatever it costs. 'low': one pixel per point,
  // coarser shadows, and the hero as the light model the opponents use. 'auto': starts high (a phone a little lower)
  // and gives ground only when frames run late, see _perf.
  setQuality(q) {
    const was = QUALITY[this.quality].grass;
    this.quality = q in QUALITY ? q : 'auto';
    if (QUALITY[this.quality].grass !== was) this._plant();
    const Q = QUALITY[this.quality], hand = globalThis.matchMedia?.('(pointer: coarse)').matches;
    const max = Math.min(devicePixelRatio || 1, hand ? Q.hand : Q.res);
    Object.assign(this.res, { max, min: Math.min(max, 0.75), sum: 0, n: 0, slow: 0 });
    this._shadows(hand ? Math.min(Q.shadow, Q.hand > 1.5 ? 2048 : 1024) : Q.shadow);
    LIMITS.texture = hand && this.quality !== 'high' ? 2048 : 4096;            // (for what is loaded from now on)
    this.renderer.setPixelRatio(max);
    this.resize();
    if (this.player && !this.running) this.render();   // (a new size wipes the picture behind the menu)
  }

  _shadows(size) {
    const S = this.sun.shadow;
    if (S.mapSize.x === size) return;
    S.mapSize.set(size, size);
    S.map?.dispose();
    S.map = null;      // three makes a new one at the next frame
  }

  // frame-time watch: two 1.5 s windows in a row under ~45 fps -> first the shadows get coarser, then a quarter less
  // pixel density each time (down to 0.75); never raised again by itself, so it cannot see-saw against a 60 Hz cap.
  // Hitches (> 0.25 s: a tab switch, a shader compile when a wave lands) are ignored
  _perf(raw) {
    const R = this.res;
    if (this.quality !== 'auto' || raw > 0.25) return;
    R.sum += raw;
    R.n++;
    if (R.sum < 1.5) return;
    const slow = R.sum / R.n > 1 / 45;
    R.sum = R.n = 0;
    R.slow = slow ? R.slow + 1 : 0;
    if (R.slow < 2) return;
    R.slow = 0;
    const pr = this.renderer.getPixelRatio();
    if (this.sun.shadow.mapSize.x > 1024) this._shadows(1024);
    else if (pr > R.min) {
      this.renderer.setPixelRatio(Math.max(R.min, pr - 0.25));
      this.resize();
    }
  }

  // may any of this body show in the picture? (generous: a miss would let its cloth stand still in view)
  _onScreen(f) {
    const at = SEEN.copy(f.pos);
    at.y += f.a.height * 0.5;
    const r = f.a.height * 1.2, cam = this.camera;
    at.applyMatrix4(cam.matrixWorldInverse);
    if (at.z > r) return false;
    const h = Math.tan(cam.fov * Math.PI / 360) * -at.z, w = h * cam.aspect;
    return Math.abs(at.x) < w + r * 1.5 && Math.abs(at.y) < h + r * 1.5;
  }

  // a wave's materials and textures go to the GPU while the banner is up, not in the frame they appear
  _warm(actors) {
    for (const a of actors) {
      a.root.traverse((o) => { for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (o.material?.[k]) this.renderer.initTexture(o.material[k]); });
      this.renderer.compile(a.root, this.camera, this.scene);
    }
  }

  stop() {
    this.running = false;
    this.input?.turn(false);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.input.turn(true);
    this.clock.getDelta();
    const gen = (this.gen = (this.gen || 0) + 1);  // a stop() + start() within one frame must not leave two loops
    const loop = () => {
      if (!this.running || gen !== this.gen) return;
      const raw = this.clock.getDelta(), dt = Math.min(raw, 0.05);
      this._perf(raw);
      const inp = this.input.read(dt);
      // physics in <= 1/60 s slices so a slow frame cannot tunnel through a pillar
      const n = Math.ceil(dt / (1 / 60));
      // (the opponents' cloth moves once a frame: a second slice only comes when the machine is late already)
      for (let i = 0; i < n; i++) { this.extra = i > 0; this.step(dt / n, i === 0 ? inp : { ...inp, jump: false, attack: false, wave: false, dodge: false, ult: false, skill: false, lock: false, tap: null, flick: 0 }); }
      this.extra = false;
      this.render();
      this.hud?.(this);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
