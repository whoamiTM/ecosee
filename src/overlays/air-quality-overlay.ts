import { LitElement, html, css, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import type { IndoorAirModel } from '../air/indoor-air';

/** The device's Clean → Poor bar: eight segments, blue through green to red. */
const SEGMENTS = [
  '#2f7fd8',
  '#3f9be0',
  '#3fbcc4',
  '#5cc46a',
  '#a8c94a',
  '#e0b54a',
  '#e57f4a',
  '#e5504a',
];

/**
 * `<ecosee-air-quality-overlay>` — the Indoor Air Quality section,
 * laid out as the device's: "Main Menu" › "Indoor Air Quality", the label large,
 * the eight-segment Clean → Poor bar with a ▼ marker, a short message, then the
 * estimated pollutant levels. Read-only; it renders the IndoorAirModel the card
 * derives from the configured sensors (see `toIndoorAirModel`).
 */
@customElement('ecosee-air-quality-overlay')
export class EcoseeAirQualityOverlay extends LitElement {
  @property({ attribute: false }) model?: IndoorAirModel;

  static override styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    /* Same frame as the Sensors section: header near the top, content beneath, the
       tab bar's zone reserved at the bottom (the shell owns --ecosee-tabbar-inset). */
    .air {
      container-type: inline-size;
      box-sizing: border-box;
      width: var(--ecosee-base-size, 460px);
      height: var(--ecosee-base-size, 460px);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      gap: calc(3.5 * var(--ecosee-u, 4.6px));
      padding: calc(13 * var(--ecosee-u, 4.6px)) calc(8 * var(--ecosee-u, 4.6px))
        var(--ecosee-tabbar-inset, calc(8 * var(--ecosee-u, 4.6px)));
      text-align: center;
      color: var(--ecosee-accent, #62cfe9);
    }

    .header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1cqw;
    }
    .title {
      margin: 0;
      font-size: 7.5cqw;
      font-weight: 600;
      letter-spacing: 0.02em;
    }
    .subtitle {
      margin: 0;
      font-size: 5.5cqw;
      font-weight: 500;
    }

    .label {
      margin: 0;
      font-size: 9cqw;
      font-weight: 500;
      color: var(--ecosee-fg, #d4eff9);
    }

    /* "CLEAN [ eight segments ] POOR", the marker riding above the segments. */
    .scale {
      display: flex;
      align-items: center;
      gap: 2.4cqw;
      font-size: 3.6cqw;
      font-weight: 700;
      letter-spacing: 0.02em;
      color: var(--ecosee-fg, #d4eff9);
    }
    .track {
      position: relative;
      display: flex;
      gap: 0.8cqw;
      width: 50cqw;
      padding-top: 4cqw;
    }
    .seg {
      flex: 1;
      height: 1.6cqw;
      border-radius: 1cqw;
    }
    .marker {
      position: absolute;
      top: 0;
      width: 0;
      height: 0;
      transform: translateX(-50%);
      border-left: 1.6cqw solid transparent;
      border-right: 1.6cqw solid transparent;
      border-top: 2.4cqw solid var(--ecosee-fg, #d4eff9);
    }

    .message {
      margin: 0;
      max-width: 76cqw;
      font-size: 4.4cqw;
      font-weight: 500;
      line-height: 1.3;
      color: var(--ecosee-fg, #d4eff9);
    }

    .pollutants {
      display: flex;
      flex-direction: column;
      gap: 1.2cqw;
      font-size: 4.2cqw;
      color: var(--ecosee-fg, #d4eff9);
    }
    .pollutants .head {
      font-weight: 700;
    }
    .pollutants b {
      font-weight: 700;
    }
  `;

  private _renderScale(position: number): TemplateResult {
    return html`
      <div class="scale" aria-hidden="true">
        <span>CLEAN</span>
        <div class="track">
          ${SEGMENTS.map(
            (color) => html`<span class="seg" style=${styleMap({ background: color })}></span>`,
          )}
          <span
            class="marker"
            style=${styleMap({ left: `${(position * 100).toFixed(1)}%` })}
          ></span>
        </div>
        <span>POOR</span>
      </div>
    `;
  }

  override render(): TemplateResult | typeof nothing {
    const model = this.model;
    if (!model) return nothing;
    return html`
      <div class="air">
        <div class="header">
          <h2 class="title">Main Menu</h2>
          <p class="subtitle">Indoor Air Quality</p>
        </div>
        ${
          // The score can drop out while this screen is open; say so, not a blank.
          model.available ? this._renderReading(model) : html`<p class="label">Unavailable</p>`
        }
      </div>
    `;
  }

  private _renderReading(model: IndoorAirModel): TemplateResult {
    return html`
      <p class="label">${model.label}</p>
      ${this._renderScale(model.position)}
      <p class="message">${model.message}</p>
      ${
        model.pollutants.length
          ? html`<div class="pollutants">
              <span class="head">Estimated pollutant levels</span>
              ${model.pollutants.map((p) => html`<span>${p.name}: <b>${p.level}</b></span>`)}
            </div>`
          : nothing
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ecosee-air-quality-overlay': EcoseeAirQualityOverlay;
  }
}
