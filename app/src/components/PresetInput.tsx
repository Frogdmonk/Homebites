// Quick choices + "Other" for any value (chef delivery distance and charge). Limits match the server:
// distance 0.5–10 km (register_chef / chef_update_kitchen), charge ₹0–₹200 (register_chef).
import { useState } from 'react';
import { View } from 'react-native';
import { Field, Segmented } from '@/components/ui';

type Kind = 'km' | 'rupees';
const SPEC: Record<Kind, { min: number; max: number; scale: number; field: string; hint: string; prefix?: string; bad: string }> = {
  km: { min: 500, max: 10000, scale: 1000, field: 'Distance in km', hint: 'Anything from 0.5 to 10 km, e.g. 3.5', bad: 'Enter a distance from 0.5 to 10 km.' },
  rupees: { min: 0, max: 20000, scale: 100, field: 'Charge per order (₹)', hint: 'Anything from ₹0 to ₹200', prefix: '₹', bad: 'Enter a charge from ₹0 to ₹200.' },
};
const label = (k: Kind, v: number) => (k === 'km' ? `${v / 1000} km` : v ? `₹${v / 100}` : 'Free');

/** value / onCommit are in metres (km) or paise (rupees). `live` commits while typing (forms without a server call). */
export function PresetInput({ kind, presets, value, onCommit, live }: { kind: Kind; presets: number[]; value: number; onCommit: (n: number) => void; live?: boolean }) {
  const sp = SPEC[kind];
  const [other, setOther] = useState(!presets.includes(value));
  const [text, setText] = useState(String(value / sp.scale));
  const [err, setErr] = useState<string | null>(null);

  const parse = (t: string) => {
    const n = Number(t.replace(/[^\d.]/g, ''));
    if (!t.trim() || Number.isNaN(n)) return null;
    const v = Math.round(n * sp.scale);
    return v < sp.min || v > sp.max ? null : v;
  };
  const commit = (t = text) => {
    const v = parse(t);
    if (v == null) { setErr(sp.bad); return; }
    setErr(null);
    if (v !== value) onCommit(v);
  };

  return (
    <View style={{ gap: 8 }}>
      <Segmented options={[...presets.map((p) => ({ value: String(p), label: label(kind, p) })), { value: 'other', label: 'Other' }]}
        value={other ? 'other' : String(value)}
        onChange={(v) => {
          if (v === 'other') { setOther(true); setText(String(value / sp.scale)); return; }
          setOther(false); setErr(null); onCommit(Number(v));
        }} />
      {other ? (
        <Field label={sp.field} value={text} prefix={sp.prefix} keyboardType="decimal-pad" returnKeyType="done" error={err} hint={sp.hint}
          onChangeText={(t) => { setText(t); if (live && parse(t) != null) { setErr(null); onCommit(parse(t)!); } }}
          onEndEditing={() => commit()} onSubmitEditing={() => commit()} />
      ) : null}
    </View>
  );
}
