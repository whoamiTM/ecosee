// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import type { LitElement } from 'lit';
import '../src/ecosee-card';
import type { EcoseeCard } from '../src/ecosee-card';
import { fakeHass, climateEntity } from './helpers/fake-hass';

const BARS = 'M4.5 6.5 H19.5 M4.5 12 H19.5 M4.5 17.5 H19.5';

// As on the device: ≡ opens the menu from the Home Screen, and the gear appears only
// as the System tab inside it.
describe('menu icon', () => {
  it('shows three bars on the Home Screen, and keeps the gear for the System tab', async () => {
    const card = document.createElement('ecosee-card') as EcoseeCard;
    card.setConfig({ type: 'custom:ecosee-card', entity: 'climate.t' });
    card.hass = fakeHass({
      entities: [climateEntity('heat', { temperature: 68, hvac_modes: ['off', 'heat'] })],
    }).hass;
    document.body.appendChild(card);
    await card.updateComplete;
    const home = card.shadowRoot!.querySelector('ecosee-home-screen') as LitElement;
    await home.updateComplete;
    const button = home.shadowRoot!.querySelector('button.menu') as HTMLButtonElement;
    expect(button.querySelector('path')!.getAttribute('d')).toBe(BARS);

    button.click();
    await card.updateComplete;
    const shell = card.shadowRoot!.querySelector('ecosee-overlay') as LitElement;
    await shell.updateComplete;
    const gear = shell.shadowRoot!.querySelector('[aria-label="System"] path')!;
    expect(gear).not.toBeNull();
    expect(gear.getAttribute('d')).not.toBe(BARS);
  });
});
