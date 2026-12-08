import type { Worker } from './staff/Worker';

/** "You hired Emma!" welcome card shown when a new worker joins. */
export class HireCard {
  private readonly el: HTMLDivElement;

  constructor() {
    this.el = document.getElementById('hire-card') as HTMLDivElement;
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el || (e.target as Element).closest('button')) this.hide();
    });
  }

  show(w: Worker) {
    // Names and roles come from our own data tables; still set as text, never markup.
    const q = <T extends HTMLElement>(sel: string) => this.el.querySelector<T>(sel)!;
    q('.hc-avatar').textContent = w.role.icon;
    q('.hc-title').textContent = `You hired ${w.name}!`;
    q('.hc-sub').textContent = `Welcome, ${w.name} the ${w.role.title.toLowerCase()}.`;
    q('.hc-line').textContent = w.role.welcome;
    q('.hc-job').textContent = w.role.blurb;
    this.el.classList.add('open');
  }

  hide() {
    this.el.classList.remove('open');
  }
}
