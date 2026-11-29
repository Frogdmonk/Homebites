// OpenStreetMap view for the web build (same page as on phones, inside an iframe).
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { View } from 'react-native';
import { mapHtml } from '@/lib/mapHtml';
import { C } from '@/theme/tokens';
import type { MapViewProps } from './MapView';

export type { MapHandle, MapMove, MapViewProps } from './MapView';

export function MapView({ lat, lng, zoom = 17, interactive = true, onMove, style, ref }: MapViewProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html] = useState(() => mapHtml(lat, lng, zoom, interactive));
  useImperativeHandle(ref, () => ({
    setCenter: (la, ln, z) => frame.current?.contentWindow?.postMessage(JSON.stringify({ type: 'set', lat: la, lng: ln, zoom: z }), '*'),
  }), []);
  useEffect(() => {
    const h = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      try { onMove?.(JSON.parse(e.data)); } catch { /* ignore */ }
    };
    window.addEventListener('message', h);
    return () => window.removeEventListener('message', h);
  }, [onMove]);
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: C.map }, style]}>
      <iframe ref={frame} srcDoc={html} title="Map" style={{ border: 0, width: '100%', height: '100%' }} />
    </View>
  );
}
