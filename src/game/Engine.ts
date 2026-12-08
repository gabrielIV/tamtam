import * as THREE from 'three';
import { CAMERA, PALETTE } from './config';

// Owns renderer, scene, orthographic camera, lighting and the frame loop.
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  readonly sun: THREE.DirectionalLight;

  private readonly timer = new THREE.Timer();
  private readonly updaters: Array<(dt: number, t: number) => void> = [];
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraOffset: THREE.Vector3;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(PALETTE.skyTop);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const pitch = THREE.MathUtils.degToRad(CAMERA.pitchDeg);
    const yaw = THREE.MathUtils.degToRad(CAMERA.yawDeg);
    this.cameraOffset = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ).multiplyScalar(CAMERA.distance);

    // Bright, soft "toy diorama" lighting: sky/ground fill plus one shadow-casting sun.
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8fbf6a, 1.1));
    this.sun = new THREE.DirectionalLight(0xfff3dd, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 4;
    const s = this.sun.shadow.camera;
    s.left = -22; s.right = 22; s.top = 22; s.bottom = -22; s.near = 1; s.far = 80;
    this.scene.add(this.sun, this.sun.target);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Horizontal unit vectors matching the screen's right and up, for camera-relative movement. */
  screenAxes(): { right: THREE.Vector3; up: THREE.Vector3 } {
    const yaw = THREE.MathUtils.degToRad(CAMERA.yawDeg);
    return {
      right: new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)),
      up: new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)),
    };
  }

  onUpdate(fn: (dt: number, t: number) => void) {
    this.updaters.push(fn);
  }

  /** Smoothly follow a world position; the sun's shadow frustum follows too. */
  follow(target: THREE.Vector3, dt: number, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-CAMERA.followLerp * dt);
    this.cameraTarget.lerp(target, k);
    this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateMatrixWorld(); // so HUD projections this frame use the new view
    this.sun.position.copy(this.cameraTarget).add(new THREE.Vector3(12, 30, 8));
    this.sun.target.position.copy(this.cameraTarget);
  }

  start() {
    this.timer.connect(document); // pauses cleanly when the tab is hidden
    this.renderer.setAnimationLoop((now) => {
      this.timer.update(now);
      const dt = Math.min(this.timer.getDelta(), 1 / 20); // clamp after long frames
      const t = this.timer.getElapsed();
      for (const fn of this.updaters) fn(dt, t);
      this.renderer.render(this.scene, this.camera);
    });
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    // Keep a fixed vertical view on portrait phones; widen it on landscape screens.
    const aspect = w / h;
    const viewH = aspect < 1 ? CAMERA.viewHeight : CAMERA.viewHeight * 0.8;
    this.camera.top = viewH / 2;
    this.camera.bottom = -viewH / 2;
    this.camera.left = (-viewH * aspect) / 2;
    this.camera.right = (viewH * aspect) / 2;
    this.camera.updateProjectionMatrix();
  }
}
