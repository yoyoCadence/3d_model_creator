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
    this.yaw -= dx * 0.0045 * this.sens;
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

  update(dt, player, moving) {
    const goal = player.a.root.position.clone();
    goal.y = Math.max(goal.y + this.h * 0.62, this.floor + 0.7);
    this.target.x += (goal.x - this.target.x) * (1 - Math.exp(-14 * dt));
    this.target.z += (goal.z - this.target.z) * (1 - Math.exp(-14 * dt));
    this.target.y += (goal.y - this.target.y) * (1 - Math.exp(-6 * dt));  // jumps do not bob the view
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

  _place(dt) {
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    // march out from the character; stop just before the first solid thing
    let free = this.dist;
    const p = new THREE.Vector3();
    for (let s = 0.3; s <= this.dist; s += 0.2) {
      p.copy(this.target).addScaledVector(dir, s);
      if (p.y < this.floor || this.level.solidAt(p.x, p.y, p.z, 0.22, false)) { free = Math.max(0.6, s - 0.25); break; }
    }
    // pull in at once, ease back out
    this.cur = free < this.cur ? free : this.cur + (free - this.cur) * (1 - Math.exp(-3 * dt));
    this.camera.position.copy(this.target).addScaledVector(dir, this.cur);
    this.camera.lookAt(this.target);
  }
}
