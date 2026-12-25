import { describe, it, expect, beforeEach } from 'vitest';
import '../../src/screens/home-screen';
import type { LitElement } from 'lit';

// The `≋ Clean` item sits just above the big current-temperature number, whose
// padded hit box reaches up into the humidity row. A real hit test (this needs a
// real engine) must land on the air item, not on the temperature button.

const settled = (): Promise<void> =>
  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

beforeEach(() => {
  document.body.innerHTML = '';
  document.body.style.margin = '0';
});

describe('Home Screen indoor air quality item', () => {
  it('takes taps anywhere on it, not the temperature button below it', async () => {
    const el = document.createElement('ecosee-home-screen') as LitElement & {
      view: unknown;
    };
    el.style.setProperty('--ecosee-base-size', '460px');
    el.style.display = 'block';
    el.style.width = '460px';
    el.style.height = '460px';
    el.view = {
      available: true,
      name: 'T',
      showName: false,
      currentTemp: 71,
      unit: '°F',
      humidity: 58,
      equipment: null,
      mode: 'heat_cool',
      setpoints: { heat: 68, cool: 73 },
      weatherAvailable: true,
      weatherCondition: 'cloudy',
      fanAvailable: false,
      airQuality: null,
      uvIndex: null,
      indoorAir: 'Clean',
    };
    document.body.appendChild(el);
    await el.updateComplete;
    await settled();
    const air = el.shadowRoot!.querySelector('button.air')!.getBoundingClientRect();
    const cx = (air.left + air.right) / 2;
    // The centre, and the lower part of the button (inside the big number's box).
    for (const y of [(air.top + air.bottom) / 2, air.bottom - 4]) {
      const hit = el.shadowRoot!.elementFromPoint(cx, y);
      expect(hit?.closest('button')?.className).toBe('air');
    }
  });
});
