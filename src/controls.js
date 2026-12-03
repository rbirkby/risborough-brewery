import * as THREE from 'three';
import {
  mapToWorld,
  breweryLocalToWorld,
  brewerySeLocalToWorld,
  stablesLocalToWorld,
  BREWERY_LAYOUT,
  MALTHOUSE_LAYOUT
} from './mapLayout.js';

const vMap = (px, py, y) => {
  const p = mapToWorld(px, py);
  return new THREE.Vector3(p.x, y, p.z);
};

const vBrew = (lx, y, lz) => {
  const p = breweryLocalToWorld(lx, lz);
  return new THREE.Vector3(p.x, y, p.z);
};

const vBrewSe = (sx, y, sz) => {
  const p = brewerySeLocalToWorld(sx, sz);
  return new THREE.Vector3(p.x, y, p.z);
};

const vStables = (nx, y, nz) => {
  const p = stablesLocalToWorld(nx, nz);
  return new THREE.Vector3(p.x, y, p.z);
};

// 7 Curated Historic & Architectural Viewpoints aligned to the 1910s OS Map & 1914 Survey!
export const VIEWPOINTS = [
  {
    id: 'postcard',
    name: 'Market Square Postcard',
    subtitle: 'Classic Edwardian panorama — Tudor Houses, Market Hall, Bank, Duke St & Lion Arch',
    mode: 'walk',
    pos: vMap(478, 344, 1.92),
    lookAt: vMap(456, 200, 4.4)
  },
  {
    id: 'dukestreet',
    name: 'Duke Street Approach',
    subtitle: 'Market Hall, Twin-Gabled Houses, Bank & Duke Street looking North',
    mode: 'walk',
    pos: vMap(462, 336, 1.72),
    lookAt: vMap(466, 150, 4.0)
  },
  {
    id: 'lionarch',
    name: 'Beneath the Lion Arch',
    subtitle: 'Red brick archway, red terra cotta lion & solid panelled carriage doors',
    mode: 'walk',
    pos: vBrew(-11.0, 1.72, 0.4),
    lookAt: new THREE.Vector3(BREWERY_LAYOUT.x, 4.8, BREWERY_LAYOUT.z)
  },
  {
    id: 'breweryyard',
    name: 'Inside the Brewery Yard',
    subtitle: 'Denner Hill stone yard, angled walled Flower Garden, rounded Copper Room, 4-story Brewhouse with Arches & Back Lane gates',
    mode: 'walk',
    pos: vBrew(23.5, 1.72, -0.6),
    lookAt: vBrew(44.5, 6.2, 2.5)
  },
  {
    id: 'stables',
    name: 'Rear Stables & Dray Sheds',
    subtitle: 'Lot Two across Back Lane — 7-Stall Stables & Sack Hoist Staging, Cart Shed, Store Room, Sugar Store, Coopers Shop & Dray Sheds',
    mode: 'walk',
    pos: vStables(2.5, 2.05, 12.8),
    lookAt: vStables(20.0, 3.6, 5.5)
  },
  {
    id: 'malthouse',
    name: 'Church End & Malthouse',
    subtitle: 'Plot 443 — Brick malting range & circular Malt Kiln with wind cowl',
    mode: 'walk',
    pos: vMap(86, 358, 2.8),
    lookAt: new THREE.Vector3(MALTHOUSE_LAYOUT.kilnWorld.x + 1.5, 6.8, MALTHOUSE_LAYOUT.kilnWorld.z + 9.5)
  },
  {
    id: 'aerial',
    name: 'Aerial 1910s OS Map',
    subtitle: 'North-up bird’s-eye orbit over Market Square, Brewery, Back Lane & Stables',
    mode: 'aerial',
    target: vMap(560, 195, 2.0),
    radius: 185,
    theta: 0.0,
    phi: 0.34
  }
];

export function createWalkerController(camera, domElement, colliders, onViewChange) {
  const EYE_HEIGHT = 1.70;
  const WALK_SPEED = 5.4;
  const RUN_SPEED = 9.8;

  let mode = 'walk'; // 'walk' | 'aerial'
  let yaw = 0;
  let pitch = 0;
  let bobTimer = 0;

  // Aerial orbit state
  const aerialTarget = new THREE.Vector3(10, 2, -8);
  let aerialRadius = 74;
  let aerialTheta = 0.62;
  let aerialPhi = 0.72;

  // Smooth transition state between viewpoints
  let transition = null;

  // Input state
  const keys = new Set();
  let isDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let isPointerLocked = false;

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpLookMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();

  function computeYawPitchFromLookAt(fromPos, targetPos) {
    tmpLookMat.lookAt(fromPos, targetPos, new THREE.Vector3(0, 1, 0));
    tmpQuat.setFromRotationMatrix(tmpLookMat);
    euler.setFromQuaternion(tmpQuat, 'YXZ');
    return { yaw: euler.y, pitch: Math.max(-1.25, Math.min(1.25, euler.x)) };
  }

  function goToViewpoint(id, instant = false) {
    const vp = VIEWPOINTS.find((v) => v.id === id) || VIEWPOINTS[0];

    if (vp.mode === 'aerial') {
      mode = 'aerial';
      if (document.pointerLockElement === domElement) {
        document.exitPointerLock();
      }
      aerialTarget.copy(vp.target);
      aerialRadius = vp.radius;
      aerialTheta = vp.theta;
      aerialPhi = vp.phi;

      const destPos = new THREE.Vector3(
        aerialTarget.x + aerialRadius * Math.sin(aerialPhi) * Math.sin(aerialTheta),
        aerialTarget.y + aerialRadius * Math.cos(aerialPhi),
        aerialTarget.z + aerialRadius * Math.sin(aerialPhi) * Math.cos(aerialTheta)
      );
      if (instant) {
        camera.position.copy(destPos);
        camera.lookAt(aerialTarget);
        transition = null;
      } else {
        transition = {
          t: 0,
          duration: 1.15,
          startPos: camera.position.clone(),
          endPos: destPos,
          startQuat: camera.quaternion.clone(),
          endQuat: new THREE.Quaternion().setFromRotationMatrix(
            new THREE.Matrix4().lookAt(destPos, aerialTarget, new THREE.Vector3(0, 1, 0))
          )
        };
      }
    } else {
      mode = 'walk';
      const angles = computeYawPitchFromLookAt(vp.pos, vp.lookAt);
      if (instant) {
        camera.position.copy(vp.pos);
        yaw = angles.yaw;
        pitch = angles.pitch;
        euler.set(pitch, yaw, 0, 'YXZ');
        camera.quaternion.setFromEuler(euler);
        transition = null;
      } else {
        const endEuler = new THREE.Euler(angles.pitch, angles.yaw, 0, 'YXZ');
        transition = {
          t: 0,
          duration: 1.05,
          startPos: camera.position.clone(),
          endPos: vp.pos.clone(),
          startQuat: camera.quaternion.clone(),
          endQuat: new THREE.Quaternion().setFromEuler(endEuler),
          endYaw: angles.yaw,
          endPitch: angles.pitch
        };
      }
    }

    if (onViewChange) onViewChange(vp);
  }

  // Keyboard listeners
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  // Mouse drag look + Pointer Lock support
  domElement.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    transition = null;
    isDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    domElement.style.cursor = 'grabbing';
  });

  window.addEventListener('mouseup', () => {
    isDragging = false;
    domElement.style.cursor = isPointerLocked ? 'none' : 'grab';
  });

  window.addEventListener('mousemove', (e) => {
    if (isPointerLocked) {
      transition = null;
      if (mode === 'walk') {
        yaw -= e.movementX * 0.0022;
        pitch = Math.max(-1.25, Math.min(1.25, pitch - e.movementY * 0.0022));
      }
      return;
    }
    if (!isDragging) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    if (mode === 'walk') {
      yaw -= dx * 0.0038;
      pitch = Math.max(-1.25, Math.min(1.25, pitch - dy * 0.0038));
    } else {
      aerialTheta -= dx * 0.006;
      aerialPhi = Math.max(0.18, Math.min(1.38, aerialPhi - dy * 0.006));
    }
  });

  // Mouse wheel zoom in Aerial Mode
  domElement.addEventListener('wheel', (e) => {
    if (mode === 'aerial') {
      e.preventDefault();
      transition = null;
      aerialRadius = Math.max(22, Math.min(220, aerialRadius + e.deltaY * 0.08));
    }
  }, { passive: false });

  // Double-click canvas to toggle immersive Pointer Lock while walking!
  domElement.addEventListener('dblclick', () => {
    if (mode === 'walk' && document.pointerLockElement !== domElement) {
      domElement.requestPointerLock?.();
    }
  });

  document.addEventListener('pointerlockchange', () => {
    isPointerLocked = document.pointerLockElement === domElement;
    domElement.style.cursor = isPointerLocked ? 'none' : 'grab';
    document.body.classList.toggle('pointer-locked', isPointerLocked);
  });

  function requestWalkLock() {
    if (mode !== 'walk') {
      goToViewpoint('postcard', false);
    }
    domElement.requestPointerLock?.();
  }

  function update(dt) {
    // 1. Active smooth viewpoint glide transition
    if (transition) {
      transition.t = Math.min(1, transition.t + dt / transition.duration);
      // Cubic ease-in-out
      const s = transition.t < 0.5
        ? 4 * transition.t * transition.t * transition.t
        : 1 - Math.pow(-2 * transition.t + 2, 3) / 2;

      camera.position.lerpVectors(transition.startPos, transition.endPos, s);
      camera.quaternion.slerpQuaternions(transition.startQuat, transition.endQuat, s);

      if (transition.t >= 1) {
        if (transition.endYaw !== undefined) {
          yaw = transition.endYaw;
          pitch = transition.endPitch;
        }
        transition = null;
      }
      return;
    }

    if (mode === 'aerial') {
      // Smooth orbit + optional WASD panning in aerial mode
      const panSpeed = 28 * dt;
      const sinT = Math.sin(aerialTheta);
      const cosT = Math.cos(aerialTheta);
      if (keys.has('KeyW') || keys.has('ArrowUp')) {
        aerialTarget.x -= sinT * panSpeed;
        aerialTarget.z -= cosT * panSpeed;
      }
      if (keys.has('KeyS') || keys.has('ArrowDown')) {
        aerialTarget.x += sinT * panSpeed;
        aerialTarget.z += cosT * panSpeed;
      }
      if (keys.has('KeyA') || keys.has('ArrowLeft')) {
        aerialTarget.x -= cosT * panSpeed;
        aerialTarget.z += sinT * panSpeed;
      }
      if (keys.has('KeyD') || keys.has('ArrowRight')) {
        aerialTarget.x += cosT * panSpeed;
        aerialTarget.z -= sinT * panSpeed;
      }

      camera.position.set(
        aerialTarget.x + aerialRadius * Math.sin(aerialPhi) * Math.sin(aerialTheta),
        aerialTarget.y + aerialRadius * Math.cos(aerialPhi),
        aerialTarget.z + aerialRadius * Math.sin(aerialPhi) * Math.cos(aerialTheta)
      );
      camera.lookAt(aerialTarget);
      return;
    }

    // 2. Walk Mode: Apply rotation & WASD / Arrow movement with wall collision
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);

    let moveF = 0;
    let moveR = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;

    if (moveF !== 0 || moveR !== 0) {
      tmpForward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
      tmpRight.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

      const len = Math.hypot(moveF, moveR);
      moveF /= len;
      moveR /= len;

      const isFast = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const spd = (isFast ? RUN_SPEED : WALK_SPEED) * dt;

      let nx = camera.position.x + (tmpForward.x * moveF + tmpRight.x * moveR) * spd;
      let nz = camera.position.z + (tmpForward.z * moveF + tmpRight.z * moveR) * spd;

      // Clamp to town bounds (Church End & Malthouse across Back Lane to Stables N/P/O; Duke St to High St)
      nx = Math.max(-105, Math.min(165, nx));
      nz = Math.max(-96, Math.min(62, nz));

      // Smooth sliding collision resolution
      const res = colliders.resolve(nx, nz, 0.44);
      camera.position.x = res.x;
      camera.position.z = res.z;

      // Subtle natural walking head-bob
      bobTimer += dt * (isFast ? 12.0 : 8.5);
      camera.position.y = EYE_HEIGHT + Math.sin(bobTimer) * 0.045;
    } else {
      camera.position.y += (EYE_HEIGHT - camera.position.y) * Math.min(1, dt * 8);
    }
  }

  return {
    goToViewpoint,
    requestWalkLock,
    update,
    getMode: () => mode,
    getYaw: () => yaw
  };
}
