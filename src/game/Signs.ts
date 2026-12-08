import * as THREE from 'three';

// World-space signage drawn to canvas textures: floor pads and billboard icons.
// These replace DOM pop-ups so labels scale with the scene and never cover the screen.

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** A flat floor pad showing an icon and a live label (e.g. "3/6"). Call set() to redraw. */
export class FloorPad {
  readonly mesh: THREE.Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly tex: THREE.CanvasTexture;
  private last = '';

  constructor(
    private readonly icon: string,
    private readonly color: string,
    size = 1.25,
  ) {
    this.canvas.width = this.canvas.height = 256;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false }),
    );
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.renderOrder = 1;
    this.set('', false);
  }

  set(label: string, full: boolean) {
    const key = `${label}|${full}`;
    if (key === this.last) return;
    this.last = key;
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, 256, 256);
    rounded(g, 10, 10, 236, 236, 40);
    g.fillStyle = this.color;
    g.globalAlpha = 0.9;
    g.fill();
    g.globalAlpha = 1;
    g.setLineDash([22, 14]);
    g.lineWidth = 10;
    g.strokeStyle = full ? '#ff5a5f' : '#ffffff';
    g.stroke();
    g.setLineDash([]);
    g.font = `120px ${EMOJI_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(this.icon, 128, label ? 108 : 128);
    if (label) {
      g.font = 'bold 50px Fredoka, system-ui, sans-serif';
      g.fillStyle = '#ffffff';
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 8;
      g.strokeText(label, 128, 205);
      g.fillText(label, 128, 205);
    }
    this.tex.needsUpdate = true;
  }
}

/** Upright round badge that always faces the camera: product icon plus level stars. */
export class IconBadge {
  readonly mesh: THREE.Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly tex: THREE.CanvasTexture;

  constructor(
    private readonly icon: string,
    size = 1.2,
  ) {
    this.canvas.width = this.canvas.height = 256;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false }),
    );
    this.mesh.renderOrder = 3;
    this.setLevel(1);
  }

  setLevel(level: number) {
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, 256, 256);
    g.beginPath();
    g.arc(128, 116, 104, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = 10;
    g.strokeStyle = '#f2a65a';
    g.stroke();
    g.font = `120px ${EMOJI_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(this.icon, 128, 112);
    // Level stars on a ribbon under the badge.
    rounded(g, 48, 206, 160, 44, 22);
    g.fillStyle = '#4a3b2c';
    g.fill();
    g.font = 'bold 34px system-ui, sans-serif';
    g.fillStyle = '#ffd23f';
    g.fillText('★'.repeat(level), 128, 230);
    this.tex.needsUpdate = true;
  }

  face(camera: THREE.Camera) {
    this.mesh.quaternion.copy(camera.quaternion);
  }
}

/** Thin billboard progress bar. */
export class ProgressBar {
  readonly group = new THREE.Group();
  private readonly fill: THREE.Mesh;

  constructor(width = 1.0) {
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.08, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x4a3b2c, transparent: true, opacity: 0.85, depthTest: false }),
    );
    const geo = new THREE.PlaneGeometry(width, 0.12);
    geo.translate(width / 2, 0, 0);
    this.fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffb627, depthTest: false }));
    this.fill.position.set(-width / 2, 0, 0.001);
    bg.renderOrder = 4;
    this.fill.renderOrder = 5;
    this.group.add(bg, this.fill);
    this.group.visible = false;
  }

  set(progress: number | null, camera: THREE.Camera) {
    this.group.visible = progress !== null;
    if (progress === null) return;
    this.fill.scale.x = Math.max(0.001, Math.min(1, progress));
    this.group.quaternion.copy(camera.quaternion);
  }
}

/** Grey dashed footprint marking where locked equipment will appear. */
export function ghostFootprint(icon: string, w: number, d: number): THREE.Mesh {
  const px = 96; // canvas pixels per metre
  const c = document.createElement('canvas');
  c.width = Math.round(w * px);
  c.height = Math.round(d * px);
  const g = c.getContext('2d')!;
  g.beginPath();
  g.roundRect(6, 6, c.width - 12, c.height - 12, 18);
  g.fillStyle = 'rgba(90, 80, 70, 0.28)';
  g.fill();
  g.setLineDash([18, 12]);
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  g.stroke();
  g.globalAlpha = 0.55;
  g.font = `${Math.round(c.height * 0.55)}px ${EMOJI_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`🔒${icon}`, c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  return mesh;
}

/** Small camera-facing name tag, e.g. "🥛 Emma". */
export function nameTag(text: string, accent = '#4a3b2c'): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.font = `bold 60px Fredoka, ${EMOJI_FONT}, system-ui`;
  const w = Math.min(500, g.measureText(text).width + 60);
  g.beginPath();
  g.roundRect((512 - w) / 2, 14, w, 100, 50);
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = accent;
  g.stroke();
  g.fillStyle = '#4a3b2c';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.55),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.renderOrder = 3;
  return mesh;
}
