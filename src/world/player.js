// Player character: a cute singer-avatar with smooth third-person movement,
// a follow camera with drag-orbit + reset, and circle collision vs obstacles
// and the island edge.
import * as THREE from 'three';

const SPEED = 7.5;          // m/s
const CAM_DIST = 9.5;
const CAM_HEIGHT = 5.2;

// Screen rotation (deg, CSS convention: 0 = arrow points right) for a HUD
// compass arrow that should point from the player toward a target, given the
// camera yaw. Pure and unit-tested.
export function compassAngleDeg(px, pz, tx, tz, camYaw) {
  const worldAngle = Math.atan2(tx - px, tz - pz);
  const forwardAngle = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
  let rel = (worldAngle - forwardAngle) * 180 / Math.PI;
  let deg = -rel - 90;
  while (deg > 180) deg -= 360;
  while (deg < -180) deg += 360;
  return deg;
}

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

    // Tap-to-travel marker.
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.8, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.marker.visible = false;
    scene.add(this.marker);
    this.travelTarget = null;
    this.travelRoute = null;
    this.travelBlocked = false;
    this.travelArrived = false;
    this._stuckTime = 0;
    this._lastTravelDist = null;
    this._camHold = 0; // seconds the camera waits after a manual look-around

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
    this.updateCamera(1);
  }

  // Keep a destination on the island and outside obstacles.
  reachablePoint(x, z) {
    const islandRadius = this.world.islandRadius ?? 46;
    const r = Math.hypot(x, z);
    const maxR = islandRadius - 1.5;
    if (r > maxR) { x *= maxR / r; z *= maxR / r; }
    for (const o of this.world.obstacles ?? []) {
      const dx = x - o.x, dz = z - o.z;
      const d = Math.hypot(dx, dz);
      const minD = o.r + 0.9;
      if (d < minD) {
        if (d > 1e-4) { x = o.x + (dx / d) * minD; z = o.z + (dz / d) * minD; }
        else { x = o.x; z = o.z + minD; } // tapped the obstacle's center: pick an edge point
      }
    }
    return { x, z };
  }

  // Tap-to-travel: walk straight to a ground point. Manual input cancels it.
  setTravelTarget(x, z) {
    const p = this.reachablePoint(x, z);
    this.setTravelRoute([p]);
  }

  // Walk through a list of points (e.g. along a trail). The last point is the
  // destination and gets the ground marker. Manual input cancels it.
  setTravelRoute(points) {
    const route = (points ?? []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.z)).map((p) => ({ x: p.x, z: p.z }));
    if (route.length === 0) { this.clearTravel(); return; }
    const last = route[route.length - 1];
    this.travelRoute = route;
    this.travelTarget = route[0];
    this.travelBlocked = false;
    this.travelArrived = false;
    this._stuckTime = 0;
    this._lastTravelDist = null;
    this.marker.visible = true;
    this.marker.position.set(last.x, this.world.groundHeight(last.x, last.z) + 0.06, last.z);
  }

  clearTravel() {
    this.travelRoute = null;
    this.travelTarget = null;
    this.travelBlocked = false;
    this._stuckTime = 0;
    this._lastTravelDist = null;
    this.marker.visible = false;
  }

  update(dt, input, renderer) {
    const obstacles = this.world.obstacles ?? [];
    const islandRadius = this.world.islandRadius ?? 46;
    const mv = this.world.frozen ? { x: 0, y: 0, moving: false } : input.moveVector();
    if (mv.moving && this.travelTarget) this.clearTravel(); // manual control takes over

    let wx = 0, wz = 0, wantMove = mv.moving;
    if (mv.moving) {
      // Rotate movement into world space using camera yaw.
      const sin = Math.sin(this.camYaw), cos = Math.cos(this.camYaw);
      // Camera sits at player + (sin, cos)*D, so forward (away from camera) is -(sin, cos).
      wx = (mv.x * cos - mv.y * sin) * SPEED;
      wz = (-mv.x * sin - mv.y * cos) * SPEED;
    } else if (this.travelTarget && !this.world.frozen) {
      // Tap-to-travel / trail travel: walk toward the next route point.
      const dx = this.travelTarget.x - this.pos.x;
      const dz = this.travelTarget.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      const finalLeg = (this.travelRoute?.length ?? 1) <= 1;
      if (d < (finalLeg ? 0.9 : 1.4)) {
        if (finalLeg) { this.clearTravel(); this.travelArrived = true; }
        else {
          this.travelRoute.shift();
          this.travelTarget = this.travelRoute[0];
          this._stuckTime = 0;
          this._lastTravelDist = null;
        }
      } else {
        wx = (dx / d) * SPEED;
        wz = (dz / d) * SPEED;
        wantMove = true;
        // Frame-rate independent: "stuck" = covering under 30% of normal speed.
        if (this._lastTravelDist != null && d > this._lastTravelDist - SPEED * dt * 0.3) this._stuckTime += dt;
        else this._stuckTime = 0;
        this._lastTravelDist = d;
        if (this._stuckTime > 1.5) { this.clearTravel(); this.travelBlocked = true; } // e.g. blocked by a shrine
      }
    }
    this.moving = wantMove;

    if (wantMove) {
      let nx = this.pos.x + wx * dt;
      let nz = this.pos.z + wz * dt;

      // Island bounds.
      const r = Math.hypot(nx, nz);
      const maxR = islandRadius - 1.2;
      if (r > maxR) { nx *= maxR / r; nz *= maxR / r; }

      // Obstacle collision (circle vs circle, slide along).
      for (const o of obstacles) {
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

      // Camera follows behind movement so travel feels guided; after a manual
      // look-around it waits a moment before resuming.
      if (this._camHold <= 0) {
        let dy = this.camYaw - (this.heading + Math.PI);
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        this.camYaw -= dy * Math.min(1, dt * 2.2);
      }
    }
    this._camHold = Math.max(0, this._camHold - dt);

    // Camera drag orbit.
    const drag = input.consumeCamDrag();
    if (Math.abs(drag.dx) > 0.01 || Math.abs(drag.dy) > 0.01) {
      this._camHold = 1.2;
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
    // Portrait phones see a narrow slice of the world: pull back a little and
    // aim slightly ahead of the avatar so more of the trail ahead is visible.
    const portrait = (globalThis.innerWidth ?? 1) < (globalThis.innerHeight ?? 0);
    const dist = CAM_DIST * (portrait ? 1.25 : 1);
    const ahead = portrait ? 2.5 : 0;
    const cx = this.pos.x + Math.sin(camYaw) * dist * Math.cos(camPitch);
    const cz = this.pos.z + Math.cos(camYaw) * dist * Math.cos(camPitch);
    const cy = this.pos.y + CAM_HEIGHT + Math.sin(camPitch) * dist;
    const target = new THREE.Vector3(cx, Math.max(cy, this.pos.y + 1.2), cz);
    if (!this._camPos) this._camPos = target.clone();
    this._camPos.lerp(target, Math.min(1, dt * 10));
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this.pos.x - Math.sin(camYaw) * ahead, this.pos.y + 1.6, this.pos.z - Math.cos(camYaw) * ahead);
    if (this.camera.aspect !== innerWidth / innerHeight) {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
    }
  }
}
