import * as THREE from 'three';

export interface Trouble {
  pos: THREE.Vector3;
  /** 0 fine, 1 waiting, 2 getting angry, 3 about to walk out. */
  level: number;
  icon: string;
}

export interface Area {
  name: string;
  icon: string;
  visible: () => boolean;
  troubles: () => Trouble[];
}

const MOOD = ['😊', '😐', '😠', '😡'];
const MAX_ARROWS = 4;
const EDGE = 44; // px inset of arrows from the screen edge
const TOP_RESERVE = 110; // keep arrows clear of the HUD row and chips

/**
 * Attention layer. Two parts:
 *  - Status chips (top centre): one per area, showing the worst mood in that area.
 *  - Edge arrows: for problems at level 2+ that are off-screen, an arrow at the screen edge
 *    points toward them with an emoji. Test: never lose rating to something you couldn't see.
 */
export class Alerts {
  private readonly chips = new Map<Area, HTMLDivElement>();
  private readonly arrows: HTMLDivElement[] = [];
  private readonly p = new THREE.Vector3();
  private t = 0;

  constructor(
    private readonly areas: Area[],
    chipBar: HTMLElement,
    layer: HTMLElement,
  ) {
    for (const a of areas) {
      const el = document.createElement('div');
      el.className = 'area-chip';
      chipBar.appendChild(el);
      this.chips.set(a, el);
    }
    for (let i = 0; i < MAX_ARROWS; i++) {
      const el = document.createElement('div');
      el.className = 'edge-arrow';
      el.innerHTML = '<span class="ea-tip"></span><span class="ea-face"></span>';
      el.hidden = true;
      layer.appendChild(el);
      this.arrows.push(el);
    }
  }

  update(dt: number, camera: THREE.Camera) {
    this.t += dt;
    const all: Trouble[] = [];
    for (const a of this.areas) {
      const chip = this.chips.get(a)!;
      const on = a.visible();
      chip.hidden = !on;
      if (!on) continue;
      const list = a.troubles();
      all.push(...list);
      const worst = list.reduce((m, x) => Math.max(m, x.level), 0);
      const text = `${a.icon} ${a.name} ${MOOD[worst]}`;
      if (chip.textContent !== text) chip.textContent = text;
      chip.dataset.level = String(worst);
    }
    this.placeArrows(all.filter((x) => x.level >= 2), camera);
  }

  private placeArrows(list: Trouble[], camera: THREE.Camera) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const cx = W / 2;
    const cy = (H + TOP_RESERVE) / 2;
    const off = list
      .map((tr) => {
        this.p.copy(tr.pos).setY(1).project(camera);
        const x = (this.p.x * 0.5 + 0.5) * W;
        const y = (-this.p.y * 0.5 + 0.5) * H;
        const onScreen = x > 20 && x < W - 20 && y > TOP_RESERVE && y < H - 20;
        return { tr, x, y, onScreen };
      })
      .filter((o) => !o.onScreen)
      .sort((a, b) => b.tr.level - a.tr.level)
      .slice(0, MAX_ARROWS);

    this.arrows.forEach((el, i) => {
      const o = off[i];
      if (!o) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      // Intersect the ray from the screen centre toward the target with the inset screen rectangle.
      const dx = o.x - cx;
      const dy = o.y - cy;
      const hw = W / 2 - EDGE;
      const hh = (H - TOP_RESERVE) / 2 - EDGE;
      const s = Math.min(hw / Math.abs(dx || 1e-6), hh / Math.abs(dy || 1e-6));
      const ex = cx + dx * s;
      const ey = cy + dy * s;
      const angle = Math.atan2(dy, dx);
      const pulse = o.tr.level >= 3 ? 1 + Math.sin(this.t * 10) * 0.08 : 1;
      el.style.transform = `translate(${ex.toFixed(1)}px, ${ey.toFixed(1)}px) translate(-50%, -50%) scale(${pulse.toFixed(3)})`;
      el.dataset.level = String(o.tr.level);
      (el.firstElementChild as HTMLElement).style.transform = `rotate(${angle}rad) translateX(30px)`;
      const face = el.lastElementChild as HTMLElement;
      const txt = `${o.tr.icon}${MOOD[o.tr.level]}`;
      if (face.textContent !== txt) face.textContent = txt;
    });
  }
}
