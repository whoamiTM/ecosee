import type { HassEntityBase, HomeAssistant } from '../types/hass';
import type { EcoseeCardConfig } from '../config';
import { num } from '../climate/parse';
import { UNAVAILABLE } from '../climate/home-view';

// Indoor air quality as the device shows it: a Clean / Fair / Poor label beside the
// Home Screen humidity, and a Main Menu section with that label, a Clean → Poor bar
// with a marker, a short message and per-pollutant levels.
//
// Home Assistant exposes only numbers for this (the ecobee integration's score, VOC
// and CO2 sensors), and ecobee publishes no cut points. It also says its rating is
// relative to the home's last four days. So the defaults below are an approximation
// calibrated against photos of one thermostat, not ecobee's own numbers, and
// `indoor_air_quality_bands` overrides them.

export type IndoorAirLabel = 'Clean' | 'Fair' | 'Poor';
export type PollutantLevel = 'Low' | 'Moderate' | 'High';

export interface Pollutant {
  name: string;
  level: PollutantLevel;
}

export interface IndoorAirModel {
  /** False when no usable `indoor_air_quality_entity` is configured. */
  available: boolean;
  label: IndoorAirLabel;
  /** Marker position on the bar, 0 (Clean) – 1 (Poor). */
  position: number;
  /** The device's own wording for the label. */
  message: string;
  /** Only the pollutants whose sensor has a usable reading. */
  pollutants: Pollutant[];
}

/** Scores above `[fair, poor]` read Fair / Poor. */
const DEFAULT_SCORE: readonly [number, number] = [100, 200];
/** VOC readings above `[moderate, high]` in µg/m³, the ecobee sensor's unit. */
const DEFAULT_VOC: readonly [number, number] = [1000, 3000];
/** CO2 readings above `[moderate, high]` in ppm. */
const DEFAULT_CO2: readonly [number, number] = [1000, 1750];

/** Segments on the bar. The device's marker always sits in a gap between two. */
export const BAR_SEGMENTS = 8;

const MESSAGES: Record<IndoorAirLabel, string> = {
  Clean: 'Great job! Enjoy a fresh and clean home.',
  Fair: 'Try opening a window to improve ventilation.',
  Poor: 'We strongly recommend that you open a window to improve ventilation.',
};

const UNAVAILABLE_MODEL: IndoorAirModel = {
  available: false,
  label: 'Clean',
  position: 0,
  message: '',
  pollutants: [],
};

/** A configured sensor's entity and non-negative numeric reading, or `null`. */
function reading(
  hass: HomeAssistant,
  entityId: string | undefined,
): { entity: HassEntityBase; value: number } | null {
  const entity = entityId ? hass.states[entityId] : undefined;
  if (!entity || UNAVAILABLE.has(entity.state)) return null;
  const value = num(entity.state);
  return value === null || value < 0 ? null : { entity, value };
}

function label(score: number, [fair, poor]: readonly [number, number]): IndoorAirLabel {
  if (score <= fair) return 'Clean';
  return score <= poor ? 'Fair' : 'Poor';
}

/** The marker's gap, 1–7: two for Clean, two for Fair, three for Poor, spaced from
 *  the same two cut points as the label so the marker and label always agree. The
 *  defaults give 50 / 100 / 150 / 200 / 250 / 350. */
function gap(score: number, [fair, poor]: readonly [number, number]): number {
  const half = (poor - fair) / 2;
  const cuts = [fair / 2, fair, fair + half, poor, poor + half, poor + 3 * half];
  return 1 + cuts.filter((cut) => score > cut).length;
}

/** A pollutant's level, or nothing when it has no usable reading. The default bands
 *  only mean something in their own unit, so a sensor in another one (a VOC sensor
 *  in ppb, say) shows only once its own bands are configured. */
function pollutant(
  hass: HomeAssistant,
  name: string,
  entityId: string | undefined,
  bands: readonly [number, number] | undefined,
  defaults: readonly [number, number],
  defaultUnit: string,
): Pollutant[] {
  const source = reading(hass, entityId);
  if (!source) return [];
  const unit = source.entity.attributes.unit_of_measurement;
  if (!bands && typeof unit === 'string' && normalizeUnit(unit) !== defaultUnit) return [];
  const [moderate, high] = bands ?? defaults;
  const { value } = source;
  return [{ name, level: value > high ? 'High' : value > moderate ? 'Moderate' : 'Low' }];
}

/** Home Assistant has written "µ" as both U+00B5 (micro sign) and U+03BC (mu). */
function normalizeUnit(unit: string): string {
  return unit.replace('\u00b5', '\u03bc');
}

export function toIndoorAirModel(hass: HomeAssistant, config: EcoseeCardConfig): IndoorAirModel {
  const score = reading(hass, config.indoor_air_quality_entity)?.value;
  if (score === undefined) return UNAVAILABLE_MODEL;
  const bands = config.indoor_air_quality_bands;
  const cuts = bands?.score ?? DEFAULT_SCORE;
  const text = label(score, cuts);
  return {
    available: true,
    label: text,
    position: gap(score, cuts) / BAR_SEGMENTS,
    message: MESSAGES[text],
    pollutants: [
      ...pollutant(
        hass,
        'Volatile organic compounds',
        config.indoor_voc_entity,
        bands?.voc,
        DEFAULT_VOC,
        '\u03bcg/m³',
      ),
      ...pollutant(
        hass,
        'Carbon dioxide',
        config.indoor_co2_entity,
        bands?.co2,
        DEFAULT_CO2,
        'ppm',
      ),
    ],
  };
}
