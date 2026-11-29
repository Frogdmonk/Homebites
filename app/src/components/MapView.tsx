// OpenStreetMap view for phones (react-native-webview, works in Expo Go). The web build uses MapView.web.tsx.
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { mapHtml } from '@/lib/mapHtml';
import { C } from '@/theme/tokens';

// react-native-webview 14 ships class typings that don't line up with React 19's JSX types yet.
const WebView = RNWebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<RNWebView> }>;

export type MapMove = { type: 'ready' | 'movestart' | 'moveend' | 'error'; lat: number; lng: number; zoom?: number; message?: string };
export type MapHandle = { setCenter: (lat: number, lng: number, zoom?: number) => void };
export type MapViewProps = {
  lat: number; lng: number; zoom?: number; interactive?: boolean;
  onMove?: (m: MapMove) => void; style?: StyleProp<ViewStyle>; ref?: Ref<MapHandle>;
};

// Tiles are requested "from" the project's own address, as OpenStreetMap's tile policy asks for.
const BASE = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://homebite.invalid') + '/';

export function MapView({ lat, lng, zoom = 17, interactive = true, onMove, style, ref }: MapViewProps) {
  const wv = useRef<RNWebView>(null);
  // built once (a stable object, so the page never reloads on re-render); later moves go through setCenter
  const [source] = useState(() => ({ html: mapHtml(lat, lng, zoom, interactive), baseUrl: BASE }));
  useImperativeHandle(ref, () => ({
    setCenter: (la, ln, z) => wv.current?.injectJavaScript(`window.hbHandle && window.hbHandle(${JSON.stringify({ type: 'set', lat: la, lng: ln, zoom: z })}); true;`),
  }), []);
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: C.map }, style]}>
      <WebView
        ref={wv}
        source={source}
        originWhitelist={['*']}
        javaScriptEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setBuiltInZoomControls={false}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        onMessage={(e: WebViewMessageEvent) => { try { onMove?.(JSON.parse(e.nativeEvent.data)); } catch { /* ignore */ } }}
      />
    </View>
  );
}
