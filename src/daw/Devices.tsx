import { useState } from 'react'
import { Knob } from './Knob.tsx'
import { dropDevice } from './Session.tsx'
import { SYNTH_DEFAULTS, SYNTH_PARAMS, deviceAt, synthOf, type DawState, type Device, type DeviceType, type Dispatch, type Kind } from './model.ts'

const W = 168, H = 60

/** Small device icon used in the Browser and device headers. */
export function DeviceGlyph({ type }: { type: DeviceType }) {
  const d = {
    'Auto Filter': 'M1 5 H7 Q10 5 11 9 L13 13', Compressor: 'M1 13 L7 7 L13 5', Delay: 'M2 12 V3 M6 12 V6 M10 12 V9',
    'EQ Eight': 'M1 11 Q3 11 4 7 H6 Q8 2 10 7 H13', Reverb: 'M1 4 L3 4 L4 12 M5 6 L6 12 M7 8 L8 12 M9 10 L10 12',
  }[type]
  return <svg className="fx-icon" viewBox="0 0 14 14" aria-hidden><path d={d} /></svg>
}

/** Live-style display of what the device is doing to the sound. */
function Display({ d }: { d: Device }) {
  let path = '', fill = ''
  if (d.type === 'Auto Filter') {
    const q = 0.7 + d.p.res * 14
    const pts = Array.from({ length: 80 }, (_, i) => {
      const f = 20 * 1000 ** (i / 79), r = f / d.p.freq
      const db = Math.max(-30, Math.min(24, -10 * Math.log10((1 - r * r) ** 2 + (r / q) ** 2)))
      return [(i / 79) * W, H * 0.62 - (db / 30) * H * 0.55]
    })
    path = 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join(' L')
    fill = `${path} L${W} ${H} L0 ${H} Z`
  } else if (d.type === 'Compressor') {
    // Transfer curve: input dB (x) → output dB (y), both -60..0.
    const pts = Array.from({ length: 61 }, (_, i) => {
      const inDb = -60 + i, out = inDb < d.p.threshold ? inDb : d.p.threshold + (inDb - d.p.threshold) / d.p.ratio
      return [(i / 60) * W, H - ((out + 60) / 60) * H]
    })
    path = 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join(' L')
    fill = `${path} L${W} ${H} L0 ${H} Z`
  } else if (d.type === 'EQ Eight') {
    // Response of the two filters, 20 Hz to 20 kHz, +/- 18 dB.
    const pts = Array.from({ length: 80 }, (_, i) => {
      const f = 20 * 1000 ** (i / 79), r = f / d.p.lowcut, w = (f / d.p.freq - d.p.freq / f) * 1.2
      const db = 10 * Math.log10(r ** 4 / ((1 - r * r) ** 2 + (r / 0.71) ** 2)) + d.p.gain / (1 + w * w)
      return [(i / 79) * W, H / 2 - (Math.max(-18, Math.min(18, db)) / 18) * (H / 2 - 3)]
    })
    path = 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join(' L')
    fill = `${path} L${W} ${H / 2} L0 ${H / 2} Z`
  } else if (d.type === 'Delay') {
    // One bar wide: the dry hit, then each repeat, quieter by the feedback amount.
    const gap = (Math.round(d.p.time) / 16) * W
    for (let k = 0, a = 1; k * gap < W && a > 0.03; k++, a = k === 1 ? d.p.mix * 1.4 : a * d.p.feedback) {
      const x = k * gap + 1, y = H - Math.min(1, a) * (H - 6)
      path += `M${x.toFixed(1)} ${H} V${y.toFixed(1)} `
    }
  } else {
    const pts = Array.from({ length: 60 }, (_, i) => {
      const t = (i / 59) * 10
      return [(i / 59) * W, H - Math.exp(-t / (d.p.decay / 3)) * H * (0.25 + d.p.mix * 0.7)]
    })
    path = 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join(' L')
    fill = `${path} L${W} ${H} L0 ${H} Z`
  }
  const thresholdY = d.type === 'Compressor' ? H - ((d.p.threshold + 60) / 60) * H : null
  return (
    <svg className="dev-display" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <path d={fill} className="disp-fill" />
      <path d={path} className="disp-line" />
      {d.type === 'EQ Eight' && <line x1={0} x2={W} y1={H / 2} y2={H / 2} className="disp-guide" />}
      {thresholdY !== null && <line x1={0} x2={W} y1={thresholdY} y2={thresholdY} className="disp-guide" />}
    </svg>
  )
}

export const PARAMS: Record<DeviceType, { key: string; label: string; min: number; max: number; def: number; log?: boolean; fmt: (v: number) => string }[]> = {
  'Auto Filter': [
    { key: 'freq', label: 'Frequency', min: 20, max: 20000, def: 20000, log: true, fmt: v => (v >= 1000 ? `${(v / 1000).toFixed(2)} kHz` : `${Math.round(v)} Hz`) },
    { key: 'res', label: 'Resonance', min: 0, max: 1, def: 0.2, fmt: v => `${Math.round(v * 100)} %` },
  ],
  Compressor: [
    { key: 'threshold', label: 'Threshold', min: -60, max: 0, def: -12, fmt: v => `${v.toFixed(1)} dB` },
    { key: 'ratio', label: 'Ratio', min: 1, max: 20, def: 2, log: true, fmt: v => `${v.toFixed(1)}:1` },
  ],
  Delay: [
    { key: 'time', label: 'Delay Time', min: 1, max: 8, def: 4, fmt: v => `${Math.round(v)} / 16` },
    { key: 'feedback', label: 'Feedback', min: 0, max: 0.95, def: 0.5, fmt: v => `${Math.round(v * 100)} %` },
    { key: 'mix', label: 'Dry/Wet', min: 0, max: 1, def: 0.5, fmt: v => `${Math.round(v * 100)} %` },
  ],
  'EQ Eight': [
    { key: 'lowcut', label: 'Low Cut', min: 20, max: 2000, def: 20, log: true, fmt: v => `${Math.round(v)} Hz` },
    { key: 'freq', label: 'Freq', min: 50, max: 15000, def: 1000, log: true, fmt: v => (v >= 1000 ? `${(v / 1000).toFixed(2)} kHz` : `${Math.round(v)} Hz`) },
    { key: 'gain', label: 'Gain', min: -15, max: 15, def: 0, fmt: v => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
  ],
  Reverb: [
    { key: 'decay', label: 'Decay', min: 0.2, max: 10, def: 2, log: true, fmt: v => `${v.toFixed(2)} s` },
    { key: 'mix', label: 'Dry/Wet', min: 0, max: 1, def: 0.3, fmt: v => `${Math.round(v * 100)} %` },
  ],
}

const WAVE_GLYPH = ['M1 11 L7 3 V11 L13 3', 'M1 11 V3 H7 V11 H13 V3', 'M1 7 L4 3 L10 11 L13 7', 'M1 7 C3 0 5 0 7 7 S11 14 13 7']

/**
 * The synth of a track: Clipdrill's own instrument, first in the chain. It is not a Live device, and the header says
 * so. Every control is one number of the track's patch (model.ts, SYNTH_PARAMS).
 */
function SynthPanel({ t, kind, patch, dispatch }: { t: number; kind: Kind; patch: Record<string, number>; dispatch: Dispatch }) {
  const set = (key: string, value: number) => dispatch({ type: 'synth', t, key, value })
  const def = SYNTH_DEFAULTS[kind]!
  // What the two envelopes do over time: the level of the note (line) and how far the filter is open (fill).
  const W2 = 220, seg = (v: number, max: number) => 6 + (Math.log(v / 0.001) / Math.log(max / 0.001)) * 52
  const a = seg(patch.attack, 1), d = a + seg(patch.decay, 2), hold = d + 40, r = hold + seg(patch.release, 3), sy = H - 4 - patch.sustain * (H - 10)
  const amp = `M0 ${H - 4} L${a.toFixed(1)} 6 L${d.toFixed(1)} ${sy.toFixed(1)} L${hold} ${sy.toFixed(1)} L${Math.min(W2, r).toFixed(1)} ${H - 4}`
  const open = patch.env / 6, fd = 4 + seg(patch.fdecay, 2), fy = (k: number) => H - 4 - k * (H - 10)
  const filt = `M0 ${H} L0 ${fy(open)} L${fd.toFixed(1)} ${fy(open * 0.32)} L${hold} ${fy(open * 0.32)} L${Math.min(W2, r).toFixed(1)} ${H} Z`
  return (
    <section className="device synth" aria-label="Synth" data-t={`synth-${t}`}>
      <header>
        <svg className="fx-icon" viewBox="0 0 14 14" aria-hidden><path d={WAVE_GLYPH[0]} /></svg>
        <span>Synth</span>
        <span className="synth-own" title="Clipdrill's own instrument. Live has its own synths; these controls work the same way on every synth.">Clipdrill</span>
        <button className="synth-reset" data-nav title="Back to the starting sound" onClick={() => SYNTH_PARAMS.forEach(p => set(p.key, def[p.key]))}>Reset</button>
      </header>
      <svg className="dev-display" viewBox={`0 0 ${W2} ${H}`} preserveAspectRatio="none" aria-hidden>
        <path d={filt} className="disp-fill" />
        <path d={amp} className="disp-line" />
      </svg>
      <div className="synth-body">
        {(['Osc', 'Filter', 'Amp'] as const).map(group => (
          <fieldset key={group} className="synth-group">
            <legend>{group === 'Osc' ? 'Oscillator' : group}</legend>
            {SYNTH_PARAMS.filter(p => p.group === group).map(p => p.key === 'wave' ? (
              <div key={p.key} className="synth-waves" role="radiogroup" aria-label="Waveform">
                {WAVE_GLYPH.map((g, i) => (
                  <button key={i} role="radio" data-nav data-t={`synth-${t}-wave-${i}`} aria-checked={Math.round(patch.wave) === i} aria-label={p.fmt(i)} title={p.fmt(i)} onClick={() => set('wave', i)}>
                    <svg viewBox="0 0 14 14" aria-hidden><path d={g} /></svg>
                  </button>
                ))}
              </div>
            ) : (
              <Knob key={p.key} dataT={`synth-${t}-${p.key}`} label={p.label} ariaLabel={`Synth ${p.label}`} value={patch[p.key]} min={p.min} max={p.max} def={def[p.key]} log={p.log} format={p.fmt} size={36} onChange={v => set(p.key, v)} />
            ))}
          </fieldset>
        ))}
      </div>
    </section>
  )
}

/** `at`: the song position while it plays, else null. Automated controls then show their envelope's value. */
const SOURCE = 'No Input'

/** `synth`: show the track's synth panel. A lesson hides it: its steps are about Live's own devices. */
export function DeviceChain({ t, state, at, dispatch, synth = true }: { t: number; state: DawState; at: number | null; dispatch: Dispatch; synth?: boolean }) {
  const track = state.tracks[t]
  const [over, setOver] = useState(false)
  const add = (type: DeviceType) => dispatch({ type: 'addDevice', t, device: type })
  return (
    <div className={`chain ${over ? 'drop' : ''}`} style={{ '--tc': track.color } as React.CSSProperties}
      onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true) }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
      onDrop={e => { setOver(false); dropDevice(e, add) }}>
      {synth && synthOf(track) && <SynthPanel t={t} kind={track.kind} patch={synthOf(track)!} dispatch={dispatch} />}
      {track.devices.map(raw => (at === null ? raw : deviceAt(state, t, raw, at))).map((d, i) => (
        <section key={d.id} className={`device ${d.on ? '' : 'off'}`} aria-label={d.type}>
          <header>
            <button className={`power ${d.on ? 'on' : ''}`} data-t={`power-${t}`} data-nav aria-pressed={d.on} aria-label={`${d.type} on/off`} title="Device on/off"
              onClick={() => dispatch({ type: 'toggleDevice', t, id: d.id })} />
            <DeviceGlyph type={d.type} />
            <span>{d.type}</span>
            <button className="dev-x" data-nav aria-label={`Remove ${d.type}`} title="Remove device" onClick={() => dispatch({ type: 'removeDevice', t, id: d.id })}>×</button>
          </header>
          <Display d={d} />
          <div className="device-body">
            {PARAMS[d.type].map(p => (
              <Knob key={p.key} dataT={`knob-${t}-${p.key}`} label={p.label} value={d.p[p.key]} min={p.min} max={p.max} def={p.def} log={p.log}
                auto={!!state.auto[t][`${d.id}:${p.key}`]} format={p.fmt} size={PARAMS[d.type].length > 2 ? 40 : 48} onChange={v => dispatch({ type: 'param', t, id: d.id, key: p.key, value: v })} />
            ))}
          </div>
          {d.type === 'Compressor' && (
            // Live folds this section away behind a toggle in the device's title bar; here it is always open.
            <label className="sidechain" data-t={`sidechain-${t}`} title="External sidechain: another track triggers this compressor, and is not heard through it">
              <span>Sidechain · Audio From</span>
              <select data-nav value={Math.round(d.p.sc ?? -1)} onChange={e => dispatch({ type: 'param', t, id: d.id, key: 'sc', value: +e.target.value })}>
                <option value={-1}>{SOURCE}</option>
                {state.tracks.map((tr, j) => (j === t ? null : <option key={j} value={j}>{tr.name}</option>))}
              </select>
            </label>
          )}
          {i < track.devices.length - 1 && <span className="chain-arrow" aria-hidden>→</span>}
        </section>
      ))}
      <div className="chain-drop">{track.devices.length ? 'Drop more effects here' : <>Drop Audio Effects here<br /><small>or double-click one in the Browser</small></>}</div>
    </div>
  )
}
