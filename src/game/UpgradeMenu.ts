import type { Economy } from './Economy';
import type { Progression, UpgradeOption } from './Progression';

/**
 * Upgrade button + bottom sheet. The button shows a badge with how many upgrades are affordable;
 * a toast appears when that number goes up. Tapping Buy calls Progression.buy.
 * All elements carry data-ui so taps never reach the joystick.
 */
export class UpgradeMenu {
  private readonly button: HTMLButtonElement;
  private readonly badge: HTMLSpanElement;
  private readonly sheet: HTMLDivElement;
  private readonly list: HTMLDivElement;
  private readonly toast: HTMLDivElement;
  private lastAffordable = 0;
  private toastTimer = 0;
  private open = false;

  constructor(
    private readonly progression: Progression,
    private readonly economy: Economy,
  ) {
    this.button = document.getElementById('upgrade-btn') as HTMLButtonElement;
    this.badge = document.getElementById('upgrade-badge') as HTMLSpanElement;
    this.sheet = document.getElementById('upgrade-sheet') as HTMLDivElement;
    this.list = document.getElementById('upgrade-list') as HTMLDivElement;
    this.toast = document.getElementById('toast') as HTMLDivElement;

    this.button.addEventListener('click', () => this.setOpen(!this.open));
    document.getElementById('upgrade-close')!.addEventListener('click', () => this.setOpen(false));
    this.sheet.addEventListener('click', (e) => {
      if (e.target === this.sheet) this.setOpen(false); // tap on the dimmed backdrop
    });
    this.list.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest<HTMLButtonElement>('button[data-id]');
      if (!btn || btn.disabled) return;
      if (this.progression.buy(btn.dataset.id!)) {
        btn.closest('.up-row')?.classList.add('bought');
        this.render();
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'u' || e.key === 'U') this.setOpen(!this.open);
      if (e.key === 'Escape') this.setOpen(false);
    });

    economy.onChange(() => this.refresh());
    progression.onChange(() => this.refresh());
    this.refresh();
  }

  close() {
    this.setOpen(false);
  }

  private setOpen(on: boolean) {
    this.open = on;
    this.sheet.classList.toggle('open', on);
    if (on) this.render();
  }

  private refresh() {
    const n = this.progression.affordableCount();
    this.badge.textContent = String(n);
    this.badge.hidden = n === 0;
    this.button.classList.toggle('ready', n > 0);
    if (n > this.lastAffordable && !this.open) this.showToast(n === 1 ? 'Upgrade available!' : `${n} upgrades available!`);
    this.lastAffordable = n;
    if (this.open) this.render();
  }

  private showToast(text: string) {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), 2200);
  }

  private render() {
    const opts = this.progression.options();
    const groups: Record<string, UpgradeOption[]> = {};
    for (const o of opts) (groups[o.group] ??= []).push(o);
    const cash = this.economy.cash;
    const pips = (o: UpgradeOption) =>
      o.maxLevel === 0 ? '' : Array.from({ length: o.maxLevel }, (_, i) => `<i class="${i < o.level ? 'on' : ''}"></i>`).join('');
    const buyBtn = (o: UpgradeOption, compact = false) =>
      o.cost === null
        ? `<span class="up-max">MAX</span>`
        : `<button data-id="${o.id}" class="${compact ? 'plus' : ''}" ${o.cost > cash ? 'disabled' : ''}>${
            compact ? '+ ' : o.verb ? `${o.verb} ` : ''
          }<span class="coin sm"></span>${o.cost}</button>`;

    let html = '';
    for (const [group, rows] of Object.entries(groups)) {
      html += `<h3>${group}</h3>`;
      const cards = new Map<string, UpgradeOption[]>();
      for (const o of rows) {
        if (o.card) {
          if (!cards.has(o.card.id)) cards.set(o.card.id, []);
          cards.get(o.card.id)!.push(o);
          continue;
        }
        html += `<div class="up-row">
          <div class="up-icon">${o.icon}</div>
          <div class="up-text"><b>${o.name}</b><div class="pips">${pips(o)}</div><small>${o.effect}</small></div>
          ${buyBtn(o)}
        </div>`;
      }
      // One card per worker: name + role, then a compact line per stat with its own + button.
      for (const stats of cards.values()) {
        const c = stats[0].card!;
        html += `<div class="up-row up-card">
          <div class="up-icon">${stats[0].icon}</div>
          <div class="up-text"><b>${c.title}</b> <small class="role">${c.subtitle}</small>
            ${stats
              .map(
                (o) => `<div class="stat"><span class="stat-name">${o.stat}</span><div class="pips">${pips(o)}</div>${buyBtn(o, true)}</div>`,
              )
              .join('')}
          </div>
        </div>`;
      }
    }
    this.list.innerHTML = html;
  }
}
