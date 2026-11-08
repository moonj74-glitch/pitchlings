// Player character: a cute singer-avatar with smooth third-person movement,
// a follow camera with drag-orbit + reset, and circle collision vs obstacles
// and the island edge.
import * as THREE from 'three';

const SPEED = 7.5;          // m/s
const CAM_DIST = 9.5;
const CAM_HEIGHT = 5.2;

export class Player {
  constructor(scene, world) {
    this.world = world;
    this.pos = new THREE.Vector3(0, 0, 14); // start near the south path
    this.pos.y = world.groundHeight(this.pos.x, this.pos.z);
    this.heading = Math.PI;                  // facing -z (toward fountain)
    this.camYaw = this.heading + Math.PI;    // camera behind player, looking toward fountain
    this.camPitch = 0.42;
    this.moving = false;
    this.walkPhase = 0;

    // ---- avatar ----
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x8e7bff });
    const dress = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.0, 12), bodyMat);
    dress.position.y = 0.5;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.4, 6, 12), bodyMat);
    torso.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 14), new THREE.MeshLambertMaterial({ color: 0xffd9b8 }));
    head.position.y = 1.75;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshLambertMaterial({ color: 0x6b4226 }));
    hair.position.y = 1.82;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2a1b4e });
    const eyes = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMat);
      e.position.set(s * 0.14, 1.78, 0.33);
      eyes.push(e);
    }
    const micBand = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 8, 20), new THREE.MeshLambertMaterial({ color: 0xffd166 }));
    micBand.position.y = 1.9;
    micBand.rotation.x = Math.PI / 2;
    g.add(dress, torso, head, hair, micBand, ...eyes);
    this.avatar = g;
    g.position.copy(this.pos);
    g.rotation.y = this.heading;
    scene.add(g);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
    this.updateCamera(1);
  }

  update(dt, input, renderer) {
    const mv = this.world.frozen ? { x: 0, y: 0, moving: false } : input.moveVector();
    this.moving = mv.moving;

    if (mv.moving) {
      // Rotate movement into world space using camera yaw.
      const sin = Math.sin(this.camYaw), cos = Math.cos(this.camYaw);
      // Camera sits at player + (sin, cos)*D, so forward (away from camera) is -(sin, cos).
      const wx = (mv.x * cos - mv.y * sin) * SPEED;
      const wz = (-mv.x * sin - mv.y * cos) * SPEED;
      let nx = this.pos.x + wx * dt;
      let nz = this.pos.z + wz * dt;

      // Island bounds.
      const r = Math.hypot(nx, nz);
      const maxR = this.world.islandRadius - 1.2;
      if (r > maxR) { nx *= maxR / r; nz *= maxR / r; }

      // Obstacle collision (circle vs circle, slide along).
      for (const o of this.world.obstacles) {
        const dx = nx - o.x, dz = nz - o.z;
        const d = Math.hypot(dx, dz);
        const minD = o.r + 0.55;
        if (d < minD && d > 1e-4) {
          nx = o.x + (dx / d) * minD;
          nz = o.z + (dz / d) * minD;
        }
      }

      this.pos.x = nx; this.pos.z = nz;
      this.pos.y = this.world.groundHeight(nx, nz);
      const targetHeading = Math.atan2(wx, wz);
      let dh = targetHeading - this.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      this.heading += dh * Math.min(1, dt * 12);
      this.walkPhase += dt * 11;

      // Camera gently aligns behind movement.
      let dy = this.camYaw - (this.heading + Math.PI);
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.camYaw -= dy * Math.min(1, dt * 1.6);
    }

    // Camera drag orbit.
    const drag = input.consumeCamDrag();
    if (Math.abs(drag.dx) > 0.01 || Math.abs(drag.dy) > 0.01) {
      this.camYaw -= drag.dx * 0.0075;
      this.camPitch = Math.max(0.12, Math.min(1.15, this.camPitch + drag.dy * 0.005));
    }

    // Avatar pose.
    this.avatar.position.copy(this.pos);
    this.avatar.rotation.y = this.heading;
    if (this.moving) {
      this.avatar.position.y += Math.abs(Math.sin(this.walkPhase)) * 0.08;
      this.avatar.rotation.z = Math.sin(this.walkPhase) * 0.06;
    } else {
      this.avatar.position.y += Math.sin(performance.now() * 0.002) * 0.03;
      this.avatar.rotation.z *= 0.9;
    }

    this.updateCamera(dt);
  }

  resetCamera() {
    this.camYaw = this.heading + Math.PI;
    this.camPitch = 0.42;
  }

  updateCamera(dt = 0.016) {
    const { camYaw, camPitch } = this;
    const cx = this.pos.x + Math.sin(camYaw) * CAM_DIST * Math.cos(camPitch);
    const cz = this.pos.z + Math.cos(camYaw) * CAM_DIST * Math.cos(camPitch);
    const cy = this.pos.y + CAM_HEIGHT + Math.sin(camPitch) * CAM_DIST;
    const target = new THREE.Vector3(cx, Math.max(cy, this.pos.y + 1.2), cz);
    if (!this._camPos) this._camPos = target.clone();
    this._camPos.lerp(target, Math.min(1, dt * 10));
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this.pos.x, this.pos.y + 1.6, this.pos.z);
    if (this.camera.aspect !== innerWidth / innerHeight) {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
    }
  }
}
