// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import type { LitElement } from 'lit';
import '../src/ecosee-card';
import type { EcoseeCard } from '../src/ecosee-card';
import { toIndoorAirModel } from '../src/air/indoor-air';
import { parseConfig } from '../src/config';
import { fakeHass, climateEntity } from './helpers/fake-hass';
import type { HassEntityBase } from '../src/types/hass';

// Indoor air quality: the label beside the Home Screen humidity, which opens the
// Indoor Air Quality section, also reachable as a Main Menu tab.

const SCORE = 'sensor.air_quality_index';
const VOC = 'sensor.voc';
const CO2 = 'sensor.co2';
const ENTITIES = {
  indoor_air_quality_entity: SCORE,
  indoor_voc_entity: VOC,
  indoor_co2_entity: CO2,
};
const UG = '\u03bcg/m³';

const sensor = (entity_id: string, state: string, unit?: string): HassEntityBase => ({
  entity_id,
  state,
  attributes: unit ? { unit_of_measurement: unit } : {},
});
const air = (score: number | string, voc: number | string, co2: number | string) => [
  sensor(SCORE, String(score)),
  sensor(VOC, String(voc), UG),
  sensor(CO2, String(co2), 'ppm'),
];
const THERMO = climateEntity('heat_cool', {
  current_temperature: 71,
  current_humidity: 58,
  target_temp_low: 68,
  target_temp_high: 73,
  min_temp: 45,
  max_temp: 95,
});
const config = (extra: Record<string, unknown> = {}) => ({
  type: 'custom:ecosee-card',
  entity: 'climate.t',
  ...extra,
});
const model = (entities: HassEntityBase[], extra: Record<string, unknown> = ENTITIES) =>
  toIndoorAirModel(fakeHass({ entities }).hass, parseConfig(config(extra)));

afterEach(() => {
  document.body.innerHTML = '';
});

describe('toIndoorAirModel', () => {
  // Each row is a photo of a Smart Thermostat Premium next to the sensor readings at
  // that minute. The marker is read off the photo by eye, hence the tolerance.
  it.each([
    [54, 557, 523, 'Clean', 0.25, 'Low', 'Low'],
    [103, 1667, 1031, 'Fair', 0.38, 'Moderate', 'Moderate'],
    [108, 1901, 1088, 'Fair', 0.38, 'Moderate', 'Moderate'],
    [168, 7333, 1684, 'Fair', 0.5, 'High', 'Moderate'],
    [181, 9778, 1811, 'Fair', 0.5, 'High', 'High'],
    [241, 38810, 2419, 'Poor', 0.63, 'High', 'High'],
  ])(
    'matches the device at score %d, VOC %d, CO2 %d',
    (score, voc, co2, label, marker, vocLevel, co2Level) => {
      const m = model(air(score, voc, co2));
      expect(m).toMatchObject({ available: true, label });
      expect(Math.abs(m.position - marker)).toBeLessThanOrEqual(0.05);
      expect(m.pollutants).toEqual([
        { name: 'Volatile organic compounds', level: vocLevel },
        { name: 'Carbon dioxide', level: co2Level },
      ]);
    },
  );

  it("uses the device's message for each label", () => {
    expect(model(air(54, 1, 1)).message).toBe('Great job! Enjoy a fresh and clean home.');
    expect(model(air(150, 1, 1)).message).toBe('Try opening a window to improve ventilation.');
    expect(model(air(241, 1, 1)).message).toBe(
      'We strongly recommend that you open a window to improve ventilation.',
    );
  });

  it('keeps the marker inside the bar, in the gaps between segments', () => {
    const positions = [0, 50, 51, 100, 101, 150, 151, 200, 201, 250, 251, 350, 351, 9999];
    expect(positions.map((s) => model(air(s, 1, 1)).position * 8)).toEqual([
      1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7,
    ]);
  });

  it('moves the label, marker and levels together with configured bands', () => {
    const bands = { score: [40, 80], voc: [200, 400], co2: [600, 900] };
    const m = model(air(81, 300, 901), { ...ENTITIES, indoor_air_quality_bands: bands });
    expect(m.label).toBe('Poor');
    expect(m.position).toBe(5 / 8);
    expect(m.pollutants.map((p) => p.level)).toEqual(['Moderate', 'High']);
    const clean = model(air(40, 200, 600), { ...ENTITIES, indoor_air_quality_bands: bands });
    expect(clean).toMatchObject({ label: 'Clean', position: 2 / 8 });
    expect(clean.pollutants.map((p) => p.level)).toEqual(['Low', 'Low']);
  });

  it('keeps the defaults for bands left unset', () => {
    const m = model(air(103, 1667, 1031), {
      ...ENTITIES,
      indoor_air_quality_bands: { co2: [2000, 3000] },
    });
    expect(m.label).toBe('Fair');
    expect(m.pollutants.map((p) => p.level)).toEqual(['Moderate', 'Low']);
  });

  it.each(['unavailable', 'unknown', 'Clean', '-5002'])('is unavailable at score %s', (state) => {
    expect(model(air(state, 557, 523)).available).toBe(false);
  });

  it('is unavailable when the score entity is unset or missing', () => {
    expect(model(air(54, 557, 523), { indoor_voc_entity: VOC }).available).toBe(false);
    expect(model([sensor(VOC, '557', UG)]).available).toBe(false);
  });

  it('drops only the pollutant without a usable reading', () => {
    expect(model(air(54, 'unavailable', 523)).pollutants.map((p) => p.name)).toEqual([
      'Carbon dioxide',
    ]);
    expect(model(air(54, 557, 523), { indoor_air_quality_entity: SCORE }).pollutants).toEqual([]);
  });

  it('accepts either spelling of µg/m³, and a sensor without a unit', () => {
    for (const unit of ['\u00b5g/m³', '\u03bcg/m³', undefined]) {
      const m = model([sensor(SCORE, '54'), sensor(VOC, '557', unit)]);
      expect(m.pollutants).toEqual([{ name: 'Volatile organic compounds', level: 'Low' }]);
    }
  });

  it('hides a sensor in another unit until its own bands are configured', () => {
    const entities = [sensor(SCORE, '54'), sensor(VOC, '500', 'ppb')];
    expect(model(entities).pollutants).toEqual([]);
    expect(
      model(entities, { ...ENTITIES, indoor_air_quality_bands: { voc: [220, 660] } }).pollutants,
    ).toEqual([{ name: 'Volatile organic compounds', level: 'Moderate' }]);
  });
});

describe('indoor_air_quality_bands config', () => {
  it.each([
    ['a list', [1, 2]],
    ['one number', { score: 100 }],
    ['three numbers', { score: [1, 2, 3] }],
    ['descending', { voc: [3000, 1000] }],
    ['equal', { co2: [1000, 1000] }],
    ['negative', { score: [-1, 100] }],
    ['strings', { score: ['100', '200'] }],
  ])('rejects %s', (_name, bands) => {
    expect(() => parseConfig(config({ indoor_air_quality_bands: bands }))).toThrow(
      /indoor_air_quality_bands/,
    );
  });
});

async function mount(entities: HassEntityBase[], extra: Record<string, unknown>) {
  const fh = fakeHass({ entities });
  const card = document.createElement('ecosee-card') as EcoseeCard;
  card.setConfig(config(extra));
  card.hass = fh.hass;
  document.body.appendChild(card);
  await card.updateComplete;
  const home = card.shadowRoot!.querySelector('ecosee-home-screen') as LitElement;
  await home.updateComplete;
  return { card, home };
}

describe('indoor air quality wiring', () => {
  it('shows "58% | Clean" on the Home Screen and opens the section with its tab active on tap', async () => {
    const { card, home } = await mount([THERMO, ...air(54, 557, 523)], ENTITIES);
    const hum = home.shadowRoot!.querySelector('.hum')!;
    expect(hum.textContent!.replace(/\s+/g, ' ')).toContain('58% | Clean');
    (hum.querySelector('button.air') as HTMLButtonElement).click();
    await card.updateComplete;
    const overlay = card.shadowRoot!.querySelector('ecosee-air-quality-overlay') as LitElement;
    await overlay.updateComplete;
    const text = overlay.shadowRoot!.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Indoor Air Quality');
    expect(text).toContain('Great job! Enjoy a fresh and clean home.');
    expect(text).toContain('Volatile organic compounds: Low');
    expect(text).toContain('Carbon dioxide: Low');
    const marker = overlay.shadowRoot!.querySelector('.marker') as HTMLElement;
    expect(marker.style.left).toBe('25.0%');
    expect(overlay.shadowRoot!.querySelectorAll('.seg')).toHaveLength(8);
    const shell = card.shadowRoot!.querySelector('ecosee-overlay') as LitElement & {
      tabs?: { items: { target: string; active: boolean }[] };
    };
    expect(shell.tabs!.items[0]).toMatchObject({ target: 'air', active: true });
  });

  it('follows the score while the section is open', async () => {
    const { card, home } = await mount([THERMO, ...air(54, 557, 523)], ENTITIES);
    (home.shadowRoot!.querySelector('button.air') as HTMLButtonElement).click();
    await card.updateComplete;
    card.hass = fakeHass({ entities: [THERMO, ...air(241, 38810, 2419)] }).hass;
    await card.updateComplete;
    const overlay = card.shadowRoot!.querySelector('ecosee-air-quality-overlay') as LitElement;
    await overlay.updateComplete;
    expect(overlay.shadowRoot!.querySelector('.label')!.textContent).toBe('Poor');
  });

  it('shows the label alone, without a divider, when there is no humidity', async () => {
    const dry = climateEntity('heat', { current_temperature: 71, temperature: 68 });
    const { home } = await mount([dry, ...air(54, 557, 523)], ENTITIES);
    const text = home.shadowRoot!.querySelector('.hum')!.textContent!;
    expect(text).toContain('Clean');
    expect(text).not.toMatch(/[|%]/);
  });

  it('shows no air item when not configured', async () => {
    const { home } = await mount([THERMO, ...air(54, 557, 523)], {});
    expect(home.shadowRoot!.querySelector('button.air')).toBeNull();
    expect(home.shadowRoot!.querySelector('.hum')!.textContent).not.toContain('|');
  });
});
