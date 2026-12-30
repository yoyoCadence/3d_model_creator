// Blessings (祝福): when a wave has been beaten and another is to come, one of three may be taken along to the end of the run -
// one that hits harder, one that keeps the hero alive, one for the way they fight. Taken again it grows, up to `max`. What each
// does is worked out here (main.js asks: deal, blow, gain, evaded, felled ...); the card itself is the page's (game.html)
import * as THREE from 'three';

export const KINDS = {
  attack: { name: '攻', color: '#ff8a3d' },
  guard: { name: '守', color: '#7fd6a0' },
  craft: { name: '技', color: '#7fc8f0' },
};

const pc = (x) => `${Math.round(x * 100)}%`;
// glyph: the one character on its medal; say(n): what it does with n of it
export const BOONS = {
  might: { glyph: '烈', name: '烈刃', kind: 'attack', max: 5, k: 0.12, say: (n) => `所有傷害提高 ${pc(0.12 * n)}` },
  breaker: { glyph: '破', name: '破軍', kind: 'attack', max: 3, k: 0.3, say: (n) => `第三擊、蓄力、下落與閃避後的重擊，傷害提高 ${pc(0.3 * n)}` },
  ember: { glyph: '燼', name: '餘燼之刃', kind: 'attack', max: 3, tick: 4, time: 3, say: (n) => `攻擊命中後，對手燃燒 3 秒，共 ${24 * n} 點傷害` },
  streak: { glyph: '連', name: '連綿', kind: 'attack', max: 3, k: 0.04, say: (n) => `每 3 連擊，傷害再提高 ${pc(0.04 * n)}，最多 ${pc(0.2 * n)}` },
  hunter: { glyph: '獵', name: '獵王', kind: 'attack', max: 3, k: 0.15, say: (n) => `對精英與首領的傷害提高 ${pc(0.15 * n)}` },

  vigor: { glyph: '生', name: '生機', kind: 'guard', max: 4, hp: 25, say: (n) => `生命上限提高 ${25 * n}，並立刻回復 25` },
  stone: { glyph: '磐', name: '磐石', kind: 'guard', max: 4, k: 0.9, say: (n) => `受到的傷害減少 ${pc(1 - 0.9 ** n)}` },
  leech: { glyph: '飲', name: '飲魂', kind: 'guard', max: 3, k: 0.02, say: (n) => `每造成 100 點傷害，回復 ${2 * n} 點生命` },
  spring: { glyph: '癒', name: '晨露', kind: 'guard', max: 3, hp: 15, say: (n) => `每一波開始前，多回復 ${15 * n} 點生命` },
  phoenix: { glyph: '凰', name: '不滅', kind: 'guard', max: 1, hp: 0.4, say: () => '倒下時帶著四成生命站起來，震開身邊的對手（只有一次）' },

  swift: { glyph: '迅', name: '疾風', kind: 'craft', max: 3, cool: 0.78, run: 0.05, say: (n) => `閃避冷卻縮短 ${pc(1 - 0.78 ** n)}，跑得快 ${pc(0.05 * n)}` },
  focus: { glyph: '訣', name: '凝神', kind: 'craft', max: 3, cool: 0.84, say: (n) => `技能冷卻縮短 ${pc(1 - 0.84 ** n)}` },
  tide: { glyph: '湧', name: '湧泉', kind: 'craft', max: 3, k: 0.3, say: (n) => `爆發累積加快 ${pc(0.3 * n)}` },
  counter: { glyph: '返', name: '返照', kind: 'craft', max: 3, k: 0.6, time: 3, say: (n) => `閃避成功後 3 秒內，下一擊的傷害提高 ${pc(0.6 * n)}` },
  thunder: { glyph: '雷', name: '雷步', kind: 'craft', max: 3, dmg: 18, R: 3.4, say: (n) => `閃避成功時落雷，身邊的對手受到 ${18 * n} 點傷害並麻痺` },
  borrow: { glyph: '借', name: '借勢', kind: 'craft', max: 2, k: 0.5, say: (n) => `石柱、機關與火盆傷對手多 ${pc(0.5 * n)}，傷你自己少 ${pc(1 - 0.5 ** n)}` },
};

export class Boons {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.lv = {};          // id -> how many
    this.choice = null;    // the three on offer, while the card is open
    this.last = [];        // what was offered last time: rather something else
    this.rerolls = 1;
    this.sips = 0;         // (health on its way that is less than a point: leech)
    this.offered = -1;     // the wave after which there has been an offer
    this.apply();
  }

  n(id) { return this.lv[id] || 0; }

  list() { return Object.keys(BOONS).filter((id) => this.lv[id]).map((id) => ({ id, n: this.lv[id], ...BOONS[id] })); }

  // three to choose from: one of each kind as long as there are any, and not those of the last time if it can be helped
  draw() {
    const open = Object.keys(BOONS).filter((id) => this.n(id) < BOONS[id].max), got = [];
    const pick = (from) => {
      const fresh = from.filter((id) => !this.last.includes(id)), all = fresh.length ? fresh : from;
      const id = all[Math.floor(Math.random() * all.length)];
      if (id) got.push(id);
    };
    for (const kind of Object.keys(KINDS)) pick(open.filter((id) => BOONS[id].kind === kind));
    while (got.length < 3 && got.length < open.length) pick(open.filter((id) => !got.includes(id)));
    this.last = got;
    return got;
  }

  // a wave is beaten: is there something to choose? (once a wave, and only if another is to come)
  offer(wave) {
    if (this.offered >= wave) return false;
    this.offered = wave;
    const ids = this.draw();
    if (!ids.length) return false;
    this.choice = ids;
    return true;
  }

  reroll() {
    if (!this.choice || !this.rerolls) return false;
    this.rerolls--;
    this.choice = this.draw();
    return true;
  }

  take(id) {
    if (!BOONS[id] || this.n(id) >= BOONS[id].max) return;
    this.choice = null;
    this.lv[id] = this.n(id) + 1;
    this.apply();
    const g = this.game, p = g.player, c = KINDS[BOONS[id].kind].color, at = p.pos.clone();
    if (id === 'vigor') p.hp = Math.min(p.maxHp, p.hp + BOONS.vigor.hp);
    g.fx.shockwave(at.clone().setY(at.y + 0.06), 2.2, 0.6, c);
    g.fx.sparks(p.a.bonePos('chest', 0.4), c, 40, 1.1);
    g.fx.pop(p.a.bonePos('chest', 0.8), c);
    g.events.push({ type: 'blessed', id, at: p.a.bonePos('chest', 0.9) });
  }

  // what is simply a number of the hero's or of the run's
  apply() {
    const g = this.game, p = g.player, base = g.baseRD;
    if (base) g.RD = { ...base, dmg: base.dmg * BOONS.stone.k ** this.n('stone'), heal: base.heal + BOONS.spring.hp * this.n('spring') };
    if (!p) return;
    p.maxHp = 100 + BOONS.vigor.hp * this.n('vigor');
    p.dodgeK = BOONS.swift.cool ** this.n('swift');
    p.speedScale = 1 + BOONS.swift.run * this.n('swift');
    p.coolK = BOONS.focus.cool ** this.n('focus');
    if (!this.n('counter')) p.counterT = 0;
  }

  // the hero's blow (or tick) on t: how much of it arrives
  deal(t, amount, soft = false) {
    const g = this.game, p = g.player;
    let k = 1 + BOONS.might.k * this.n('might');
    if (t.elite || t.boss) k *= 1 + BOONS.hunter.k * this.n('hunter');
    if (this.n('streak')) k *= 1 + Math.min(5, Math.floor(g.combo.n / 3)) * BOONS.streak.k * this.n('streak');
    if (!soft && p.counterT > 0) {
      p.counterT = 0;
      k *= 1 + BOONS.counter.k * this.n('counter');
      g.events.push({ type: 'riposte', at: t.a.bonePos('head', 0.9) });
    }
    return amount * k;
  }

  // heavy blows and finishers
  get heavy() { return 1 + BOONS.breaker.k * this.n('breaker'); }
  get gain() { return 1 + BOONS.tide.k * this.n('tide'); }
  // what the place does to an opponent, and to the hero
  get nature() { return 1 + BOONS.borrow.k * this.n('borrow'); }
  get sheltered() { return BOONS.borrow.k ** this.n('borrow'); }

  // the hero's blow has landed for dmg
  landed(t, dmg, soft = false) {
    const p = this.game.player, n = this.n('ember');
    if (n && !soft && t.alive) { t.emberT = BOONS.ember.time; t.emberN ??= 0; }
    if (this.n('leech') && p.alive) {
      this.sips += dmg * BOONS.leech.k * this.n('leech');
      const sip = Math.floor(this.sips);
      if (sip) { this.sips -= sip; p.hp = Math.min(p.maxHp, p.hp + sip); }
    }
  }

  // every step: whoever is alight
  update(dt) {
    const g = this.game, p = g.player, n = this.n('ember');
    p.counterT = Math.max(0, (p.counterT || 0) - dt);
    if (!n) return;
    for (const e of g.enemies) {
      if (!(e.emberT > 0) || !e.alive) continue;
      e.emberT -= dt;
      if ((e.emberN += dt) < 0.5) continue;
      e.emberN -= 0.5;
      g.fx.sparks(e.a.bonePos('chest', 0.5), '#ff7a2a', 7, 0.45);
      g.skillHit(p, e, new THREE.Vector3(0, 0, 1), BOONS.ember.tick * n, { soft: true });
    }
  }

  // the hero got out of the way of a blow
  evaded() {
    const g = this.game, p = g.player;
    if (this.n('counter')) p.counterT = BOONS.counter.time;
    const n = this.n('thunder');
    if (!n) return;
    const at = p.pos.clone();
    g.fx.shockwave(at.clone().setY(at.y + 0.08), BOONS.thunder.R, 0.28, '#a8dcff');
    let any = false;
    for (const t of g.opponents(p)) {
      if (t.edge(at.x, at.z) > BOONS.thunder.R || Math.abs(t.pos.y - at.y) > 1.8) continue;
      const dx = t.pos.x - at.x, dz = t.pos.z - at.z, d = Math.hypot(dx, dz) || 1, top = t.a.bonePos('head', 1.0);
      for (let k = 0; k < 5; k++) g.fx.sparks(top.clone().setY(top.y + 2.4 - k * 0.6), '#d6f0ff', 6, 0.35);
      g.skillHit(p, t, new THREE.Vector3(dx / d, 0, dz / d), BOONS.thunder.dmg * n, { soft: true, stun: 0.6, stunColor: '#a8dcff' });
      any = true;
    }
    g.events.push({ type: 'thunder', at: p.a.bonePos('chest', 0.6), k: any ? 1 : 0.5 });
  }

  // the hero's health has run out: once, they get up again
  saved() {
    const g = this.game, p = g.player;
    if (g.mode !== 'play' || p.hp > 0 || !this.n('phoenix')) return false;
    delete this.lv.phoenix;
    p.hp = Math.round(p.maxHp * BOONS.phoenix.hp);
    p.invuln = 2;
    const at = p.pos.clone();
    g.fx.shockwave(at.clone().setY(at.y + 0.08), 4.2, 0.5, '#ffb347');
    g.fx.sparks(p.a.bonePos('chest', 0.4), '#ffd27a', 80, 2);
    g.fx.pop(p.a.bonePos('chest', 0.8), '#ffb347');
    for (const t of g.opponents(p)) {
      if (t.edge(at.x, at.z) > 4.2) continue;
      t.stunT = Math.max(t.stunT || 0, t.boss ? 0.5 : 1.4);
      t.stunColor = '#ffd27a';
    }
    g.events.push({ type: 'phoenix', at: p.a.bonePos('chest', 0.9) });
    return true;
  }
}
