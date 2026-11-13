import { useState } from 'react'
import { Knob } from './Knob.tsx'
import { dropDevice } from './Session.tsx'
import type { Device, DeviceType, Dispatch, Track } from './model.ts'

const W = 168, H = 60

/** Small device icon used in the Browser and device headers. */
export function DeviceGlyph({ type }: { type: DeviceType }) {
  const d = type === 'Auto Filter' ? 'M1 5 H7 Q10 5 11 9 L13 13' : type === 'Compressor' ? 'M1 13 L7 7 L13 5' : 'M1 4 L3 4 L4 12 M5 6 L6 12 M7 8 L8 12 M9 10 L10 12'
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
      {thresholdY !== null && <line x1={0} x2={W} y1={thresholdY} y2={thresholdY} className="disp-guide" />}
    </svg>
  )
}

const PARAMS: Record<DeviceType, { key: string; label: string; min: number; max: number; def: number; log?: boolean; fmt: (v: number) => string }[]> = {
  'Auto Filter': [
    { key: 'freq', label: 'Frequency', min: 20, max: 20000, def: 20000, log: true, fmt: v => (v >= 1000 ? `${(v / 1000).toFixed(2)} kHz` : `${Math.round(v)} Hz`) },
    { key: 'res', label: 'Resonance', min: 0, max: 1, def: 0.2, fmt: v => `${Math.round(v * 100)} %` },
  ],
  Compressor: [
    { key: 'threshold', label: 'Threshold', min: -60, max: 0, def: -12, fmt: v => `${v.toFixed(1)} dB` },
    { key: 'ratio', label: 'Ratio', min: 1, max: 20, def: 2, log: true, fmt: v => `${v.toFixed(1)}:1` },
  ],
  Reverb: [
    { key: 'decay', label: 'Decay', min: 0.2, max: 10, def: 2, log: true, fmt: v => `${v.toFixed(2)} s` },
    { key: 'mix', label: 'Dry/Wet', min: 0, max: 1, def: 0.3, fmt: v => `${Math.round(v * 100)} %` },
  ],
}

export function DeviceChain({ t, track, dispatch }: { t: number; track: Track; dispatch: Dispatch }) {
  const [over, setOver] = useState(false)
  const add = (type: DeviceType) => dispatch({ type: 'addDevice', t, device: type })
  return (
    <div className={`chain ${over ? 'drop' : ''}`} style={{ '--tc': track.color } as React.CSSProperties}
      onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true) }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
      onDrop={e => { setOver(false); dropDevice(e, add) }}>
      {track.devices.map((d, i) => (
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
                format={p.fmt} size={48} onChange={v => dispatch({ type: 'param', t, id: d.id, key: p.key, value: v })} />
            ))}
          </div>
          {i < track.devices.length - 1 && <span className="chain-arrow" aria-hidden>→</span>}
        </section>
      ))}
      <div className="chain-drop">{track.devices.length ? 'Drop more effects here' : <>Drop Audio Effects here<br /><small>or double-click one in the Browser</small></>}</div>
    </div>
  )
}
