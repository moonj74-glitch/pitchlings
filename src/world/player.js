// Player character on guided trails. The avatar never roams freely: it stands
// at a stop or walks a route along the trails between stops. The camera is
// fixed-angle (no rotation, no drag) and only follows, so the view is always
// predictable — an angled 2.5D presentation of the 3D island.
import * as THREE from 'three';

export const WALK_SPEED = 13;      // m/s along trails (brisk: travel is not the game)
export const CAM_YAW = 0;          // camera always on the +z (south) side, looking north
export const CAM_PITCH = 0.92;     // ~53° down
const CAM_DIST = { landscape: 17, portrait: 23 };

export class Player {
  constructor(scene, world) {
    this.world = world;
    this.pos = new THREE.Vector3(0, 0, 14);
    this.pos.y = world.groundHeight(this.pos.x, this.pos.z);
    this.heading = Math.PI;      // facing -z (toward the fountain)
    this.camYaw = CAM_YAW;       // constant; kept as a field for tests/debug
    this.camPitch = CAM_PITCH;
    this.moving = false;
    this.walkPhase = 0;
    this.focus = null;           // optional { x, z } the camera frames instead of the avatar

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

    // Destination marker.
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.8, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.marker.visible = false;
    scene.add(this.marker);
    this.travelRoute = null;
    this.travelTarget = null;
    this.travelArrived = false;
    this.travelBlocked = false; // kept for compatibility; trail routes cannot block

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
    this.updateCamera(1);
  }

  // Place the avatar directly at a point (restoring a saved stop, skipping a walk).
  teleportTo(x, z) {
    this.pos.set(x, this.world.groundHeight(x, z), z);
    this.clearTravel();
    this.updateCamera(1);
  }

  // Walk through a list of points. The last point is the destination.
  setTravelRoute(points) {
    const route = (points ?? []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.z)).map((p) => ({ x: p.x, z: p.z }));
    if (route.length === 0) { this.clearTravel(); return; }
    const last = route[route.length - 1];
    this.travelRoute = route;
    this.travelTarget = route[0];
    this.travelArrived = false;
    this.marker.visible = true;
    this.marker.position.set(last.x, this.world.groundHeight(last.x, last.z) + 0.06, last.z);
  }

  // Arrive immediately (tap the destination again to skip the walk).
  finishTravel() {
    if (!this.travelRoute) return false;
    const last = this.travelRoute[this.travelRoute.length - 1];
    this.teleportTo(last.x, last.z);
    this.travelArrived = true;
    return true;
  }

  get traveling() { return !!this.travelRoute; }

  clearTravel() {
    this.travelRoute = null;
    this.travelTarget = null;
    this.marker.visible = false;
  }

  update(dt) {
    let wx = 0, wz = 0;
    this.moving = false;
    if (this.travelTarget && !this.world.frozen) {
      let step = WALK_SPEED * dt;
      // Consume the route by distance so speed is frame-rate independent.
      while (this.travelTarget && step > 0) {
        const dx = this.travelTarget.x - this.pos.x;
        const dz = this.travelTarget.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 1e-6) { wx = dx / d; wz = dz / d; }
        if (d <= step) {
          this.pos.x = this.travelTarget.x; this.pos.z = this.travelTarget.z;
          step -= d;
          this.travelRoute.shift();
          this.travelTarget = this.travelRoute[0] ?? null;
          if (!this.travelTarget) { this.clearTravel(); this.travelArrived = true; }
        } else {
          this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step;
          step = 0;
        }
      }
      this.moving = true;
      this.pos.y = this.world.groundHeight(this.pos.x, this.pos.z);
      const targetHeading = Math.atan2(wx, wz);
      let dh = targetHeading - this.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      this.heading += dh * Math.min(1, dt * 12);
      this.walkPhase += dt * 13;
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

  // Fixed-angle follow camera: same direction and tilt at all times.
  updateCamera(dt = 0.016) {
    const portrait = (globalThis.innerWidth ?? 1) < (globalThis.innerHeight ?? 0);
    const dist = portrait ? CAM_DIST.portrait : CAM_DIST.landscape;
    const fx = this.focus?.x ?? this.pos.x;
    const fz = this.focus?.z ?? this.pos.z;
    const fy = this.world.groundHeight(fx, fz);
    const target = new THREE.Vector3(
      fx + Math.sin(CAM_YAW) * dist * Math.cos(CAM_PITCH),
      fy + Math.sin(CAM_PITCH) * dist,
      fz + Math.cos(CAM_YAW) * dist * Math.cos(CAM_PITCH),
    );
    const look = new THREE.Vector3(fx, fy + 1, fz);
    if (!this._camPos) { this._camPos = target.clone(); this._camLook = look.clone(); }
    const k = Math.min(1, dt * 5);
    this._camPos.lerp(target, k);
    this._camLook.lerp(look, k);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
    const aspect = (globalThis.innerWidth ?? 1) / (globalThis.innerHeight ?? 1);
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
  }

  resetCamera() { this._camPos = null; this.updateCamera(1); }
}
