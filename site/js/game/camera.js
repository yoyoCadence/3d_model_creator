// Third-person follow camera: orbit by drag / mouse, wheel or pinch zoom, eases behind the character
// while running, and pulls in instead of clipping through pillars, walls and terrain.
import * as THREE from 'three';

export class FollowCam {
  constructor(camera, level) {
    this.camera = camera;
    this.level = level;
    this.yaw = 0;        // camera sits at target + (sin yaw, ., cos yaw) * dist
    this.pitch = 0.3;
    this.dist = 5;
    this.cur = 5;        // distance after collision (eases back out)
    this.target = new THREE.Vector3();
    this.idle = 10;      // seconds since the player last turned the camera
    this.shake = 0;
    // player settings (game.html): look speed, inverted vertical look, drifting back behind a runner, shake
    this.sens = 1;
    this.invertY = false;
    this.follow = true;
    this.shakeScale = 1;
    this.focus = null;       // locked on: the point kept ahead (main.js); turning it sideways then gathers in `flick`
    this.flick = 0;
    this.lead = new THREE.Vector3();
    this.beast = null;       // a great beast in the fight (main.js): the view draws back for it, and looks up when it flies
    this.back = this.up = 0;
    this.swing = null;       // turning round to this yaw by itself
    this.mouseLook = false;  // pointer locked: the mouse steers, so no drifting (main.js sets it every frame)
  }

  frame(height) {
    this.h = height;
    this.min = Math.max(1.6, height * 1.3);
    this.max = Math.max(7, height * 4.5);
    this.dist = THREE.MathUtils.clamp(height * 2.2 + 1.4, this.min, this.max);
    this.cur = this.dist;
  }

  rotate(dx, dy) {
    if (this.focus) this.flick += dx;
    else this.yaw -= dx * 0.0045 * this.sens;
    if (dx) this.swing = null;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0035 * this.sens * (this.invertY ? -1 : 1), -0.3, 1.25);
    this.idle = 0;
  }

  zoom(factor) {
    this.dist = THREE.MathUtils.clamp(this.dist * factor, this.min, this.max);
  }

  // over a sea of cloud it stays above the surface: whoever falls sinks out of sight in it
  get floor() { return this.level.hazard === 'cloud' ? this.level.theme.lava.sea + 1.15 : -Infinity; }

  snap(player) {
    this.target.copy(player.a.root.position).y += this.h * 0.62;
    this.target.y = Math.max(this.target.y, this.floor + 0.7);
    this.yaw = player.yaw + Math.PI;
    this._place(1);
  }

  behind(player) { this.swing = player.yaw + Math.PI; }

  update(dt, player, moving) {
    const goal = player.a.root.position.clone();
    goal.y = Math.max(goal.y + this.h * 0.62, this.floor + 0.7);
    this._lead(dt, player, goal);
    const turn = (to, k) => { const d = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)); this.yaw += d * (1 - Math.exp(-k * dt)); return Math.abs(d); };
    if (this.focus) {  // round behind the hero so that the opponent is straight ahead; slower when they are nose to nose
      const dx = player.pos.x - this.focus.x, dz = player.pos.z - this.focus.z, d = Math.hypot(dx, dz);
      if (d > 0.3) turn(Math.atan2(dx, dz), 7 * THREE.MathUtils.clamp((d - 0.4) / 2.6, 0.12, 1));
      this.pitch += (THREE.MathUtils.clamp(this.pitch, 0.08, 0.7) - this.pitch) * (1 - Math.exp(-4 * dt));
      this.swing = null;
    } else if (this.swing !== null && turn(this.swing, 9) < 0.03) this.swing = null;
    this.target.x += (goal.x - this.target.x) * (1 - Math.exp(-14 * dt));
    this.target.z += (goal.z - this.target.z) * (1 - Math.exp(-14 * dt));
    this.target.y += (goal.y - this.target.y) * (1 - Math.exp(-6 * dt));  // jumps do not bob the view
    const B = this.beast, ease = (v, to, k) => v + (to - v) * (1 - Math.exp(-k * dt));
    this.back = ease(this.back, B ? 1 : 0, 1.5);
    let up = 0;
    if (B) {
      const dx = B.x - this.target.x, dz = B.z - this.target.z, d = Math.hypot(dx, dz) || 1, front = -(dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / d;
      up = THREE.MathUtils.clamp((B.y - this.target.y) / (d + 3), 0, 0.75) * THREE.MathUtils.clamp(front * 2, 0, 1);
    }
    this.up = ease(this.up, up, 3.5);
    this.idle += dt;
    if (this.follow && !this.mouseLook && moving && this.idle > 1.5) {  // drift round behind a runner after the player lets go
      const behind = player.yaw + Math.PI;
      this.yaw += Math.atan2(Math.sin(behind - this.yaw), Math.cos(behind - this.yaw)) * (1 - Math.exp(-0.9 * dt));
    }
    this._place(dt);
    this.shake = Math.max(0, this.shake - dt);
    if (this.shake > 0) {
      const k = (this.shake / 0.25) ** 2 * 0.06 * this.shakeScale;
      this.camera.position.x += Math.sin(performance.now() * 0.091) * k;
      this.camera.position.y += Math.sin(performance.now() * 0.077 + 1) * k;
    }
  }

  // locked on: look a little past the hero towards the opponent (not into a wall)
  _lead(dt, player, goal) {
    const v = new THREE.Vector3();
    if (this.focus) {
      v.set(this.focus.x - player.pos.x, 0, this.focus.z - player.pos.z);
      const d = v.length();
      v.multiplyScalar(d > 0.01 ? Math.min(1.3, d * 0.22) / d : 0);
      v.y = THREE.MathUtils.clamp(this.focus.y - goal.y, -0.4, 0.8);
      if (this.level.solidAt(goal.x + v.x * 1.2, goal.y + v.y, goal.z + v.z * 1.2, 0.3, false)) v.set(0, 0, 0);
    }
    this.lead.lerp(v, 1 - Math.exp(-5 * dt));
    goal.add(this.lead);
  }

  _place(dt) {
    const pitch = this.pitch - this.up * 0.75, dist = this.dist * (1 + 0.22 * this.back + 0.35 * this.up), look = this.target.clone();
    look.y += this.up * 1.3;
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch));
    // march out from the character; stop just before the first solid thing
    let free = dist;
    const p = new THREE.Vector3();
    for (let s = 0.3; s <= dist; s += 0.2) {
      p.copy(look).addScaledVector(dir, s);
      if (p.y < this.floor || this.level.solidAt(p.x, p.y, p.z, 0.22, false)) { free = Math.max(0.6, s - 0.25); break; }
    }
    // pull in at once, ease back out
    this.cur = free < this.cur ? free : this.cur + (free - this.cur) * (1 - Math.exp(-3 * dt));
    this.camera.position.copy(look).addScaledVector(dir, this.cur);
    this.camera.lookAt(look);
  }
}
