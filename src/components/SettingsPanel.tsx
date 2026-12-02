import type { Settings } from '../engine/composition'

interface Props { settings: Settings; update: (settings: Settings) => void; regenerate: () => void }

export function SettingsPanel({ settings, update, regenerate }: Props) {
  return <div className="settings">
    <label>Font palette<select value={settings.palette} onChange={e => update({ ...settings, palette: e.target.value as Settings['palette'] })}>
      <option value="mixed">Mixed</option><option value="editorial">Editorial</option><option value="industrial">Industrial</option>
    </select></label>
    <label>Background<select value={settings.background} onChange={e => update({ ...settings, background: e.target.value as Settings['background'] })}>
      <option value="charcoal">Charcoal</option><option value="grain">Grain</option><option value="rust">Rust</option><option value="acid">Acid</option><option value="reactive">Audio reactive</option>
    </select></label>
    <label>Text color<select value={settings.color} onChange={e => update({ ...settings, color: e.target.value as Settings['color'] })}>
      <option value="default">Scene palette</option><option value="white">White</option>
    </select></label>
    {([
      ['scale', 'Text scale', 0.55, 1.6, 0.05], ['intensity', 'Animation intensity', 0, 1, 0.05],
      ['variety', 'Composition variety', 0, 1, 0.05], ['speed', 'Transition speed', 0.4, 2, 0.05],
      ['offset', 'Lyrics timing offset (seconds)', -6, 6, 0.05],
    ] as const).map(([key, label, min, max, step]) => <label key={key}>
      <span>{label} <output>{settings[key].toFixed(2)}</output></span>
      <input type="range" min={min} max={max} step={step} value={settings[key]}
        onChange={e => update({ ...settings, [key]: e.target.valueAsNumber })} />
    </label>)}
    <label className="check"><input type="checkbox" checked={settings.reduced} onChange={e => update({ ...settings, reduced: e.target.checked })} /> Reduced motion</label>
    <label className="check"><input type="checkbox" checked={settings.persistence} onChange={e => update({ ...settings, persistence: e.target.checked })} /> Longer transitions</label>
    <button type="button" className="secondary" onClick={regenerate}>Regenerate composition</button>
  </div>
}
