/**
 * La jauge d'endurance (jalon 16) : une petite barre sous Johnny, au bas de l'écran.
 * Elle n'apparaît que pendant l'effort ou la récupération, puis s'efface quand elle est pleine.
 * Rouge quand Johnny est à bout de souffle (il ne peut plus sprinter avant d'avoir récupéré).
 */
export class StaminaBar {
  private readonly el: HTMLElement;
  private readonly fill: HTMLElement;
  private shown = false;
  private lastValue = -1;
  private lastWinded = false;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'stamina';
    this.el.innerHTML = '<span class="stamina-icon">💨</span><div class="stamina-track"><div class="stamina-fill"></div></div>';
    this.fill = this.el.querySelector('.stamina-fill')!;
    parent.appendChild(this.el);
  }

  /** `value` de 0 à 1 ; `winded` : à bout de souffle ; `hidden` : en voiture, menus… */
  update(value: number, winded: boolean, hidden: boolean): void {
    const show = !hidden && value < 0.995;
    if (show !== this.shown) {
      this.shown = show;
      this.el.classList.toggle('visible', show);
    }
    if (!show) return;
    const v = Math.round(value * 200) / 200;
    if (v !== this.lastValue) {
      this.lastValue = v;
      this.fill.style.transform = `scaleX(${v})`;
    }
    if (winded !== this.lastWinded) {
      this.lastWinded = winded;
      this.el.classList.toggle('winded', winded);
    }
  }
}
