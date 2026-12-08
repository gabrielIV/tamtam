import * as THREE from 'three';

// Minimal tween runner. Game logic changes ownership immediately; visuals catch up here.

type Tween = { t: number; duration: number; step: (k: number) => void; done?: () => void };

export class Tweens {
  private active: Tween[] = [];

  add(duration: number, step: (k: number) => void, done?: () => void) {
    this.active.push({ t: 0, duration, step, done });
  }

  /**
   * Fly an object in world space along a parabolic arc to a (possibly moving) target.
   * `to` is re-evaluated every frame so items can chase a walking player.
   */
  arc(obj: THREE.Object3D, to: () => THREE.Vector3, opts: { duration?: number; height?: number; spin?: boolean } = {}, done?: () => void) {
    const from = obj.position.clone();
    const height = opts.height ?? 1.6;
    const startRot = obj.rotation.y;
    this.add(
      opts.duration ?? 0.28,
      (k) => {
        const target = to();
        obj.position.lerpVectors(from, target, k);
        obj.position.y += Math.sin(Math.PI * k) * height;
        if (opts.spin) obj.rotation.y = startRot + k * Math.PI * 2;
      },
      done,
    );
  }

  /** Pop-in: overshooting scale from 0 to 1. */
  pop(obj: THREE.Object3D, duration = 0.3) {
    obj.scale.setScalar(0.001);
    this.add(duration, (k) => obj.scale.setScalar(Math.max(0.001, easeOutBack(k))));
  }

  update(dt: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const tw = this.active[i];
      tw.t = Math.min(tw.t + dt, tw.duration);
      tw.step(tw.t / tw.duration);
      if (tw.t >= tw.duration) {
        this.active.splice(i, 1);
        tw.done?.();
      }
    }
  }
}

export function easeOutBack(k: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
}
