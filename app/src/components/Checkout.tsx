// Razorpay Standard Checkout inside the app (react-native-webview, works in Expo Go): UPI only,
// Google Pay and PhonePe first. UPI app links (upi://, tez://, phonepe://, intent://) are handed to the phone.
// The result shown here is only a hint: the order is confirmed by the signed Razorpay webhook on the server.
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import { C } from '@/theme/tokens';

// react-native-webview 14 ships class typings that don't line up with React 19's JSX types yet.
const WebView = RNWebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<RNWebView> }>;

export type CheckoutInfo = {
  key_id: string; rzp_order_id: string; amount: number; currency: string; order_number: string;
  business_name: string; prefill: { name: string; contact: string };
};
export type CheckoutEvent = { type: 'paid' | 'dismissed' | 'failed' | 'app_missing'; message?: string };

export function checkoutHtml(c: CheckoutInfo) {
  const options = {
    key: c.key_id, amount: c.amount, currency: c.currency, order_id: c.rzp_order_id,
    name: c.business_name, description: `Lunch order ${c.order_number}`,
    prefill: { name: c.prefill.name, contact: c.prefill.contact },
    theme: { color: '#4A2545', backdrop_color: '#F8F5F0' },
    config: {
      display: {
        blocks: {
          upi: {
            name: 'Pay with UPI',
            instruments: [
              { method: 'upi', flows: ['intent'], apps: ['google_pay', 'phonepe'] },
              { method: 'upi', flows: ['intent', 'collect', 'qr'] },
            ],
          },
        },
        sequence: ['block.upi'],
        hide: [{ method: 'card' }, { method: 'netbanking' }, { method: 'wallet' }, { method: 'emi' }, { method: 'paylater' }, { method: 'cardless_emi' }],
        preferences: { show_default_blocks: false },
      },
    },
  };
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;height:100%;background:#F8F5F0;font-family:system-ui,sans-serif;color:#4A2545}
.w{height:100%;display:flex;align-items:center;justify-content:center;font-size:16px}</style></head>
<body><div class="w">Opening secure UPI payment…</div>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
  function post(o){ window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(o)) }
  try {
    var o = ${JSON.stringify(options)};
    o.handler = function(){ post({ type: 'paid' }) };
    o.modal = { ondismiss: function(){ post({ type: 'dismissed' }) }, escape: false, confirm_close: true };
    var rzp = new Razorpay(o);
    rzp.on('payment.failed', function(r){ post({ type: 'failed', message: (r && r.error && r.error.description) || 'Payment failed' }) });
    rzp.open();
  } catch (e) { post({ type: 'failed', message: 'Couldn\\'t open the payment page. Check your internet.' }) }
</script></body></html>`;
}

/** Android sends UPI apps as intent://…#Intent;scheme=upi;…;end — turn that into upi://… */
function toAppUrl(url: string) {
  if (!url.startsWith('intent://')) return url;
  const scheme = /;scheme=([^;]+);/.exec(url)?.[1] ?? 'upi';
  return `${scheme}://${url.slice('intent://'.length).split('#Intent')[0]}`;
}

export function Checkout({ info, onEvent }: { info: CheckoutInfo; onEvent: (e: CheckoutEvent) => void }) {
  const [html] = useState(() => checkoutHtml(info));
  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <WebView
        source={{ html, baseUrl: 'https://checkout.razorpay.com/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        style={{ flex: 1, backgroundColor: C.cream }}
        onMessage={(e: WebViewMessageEvent) => { try { onEvent(JSON.parse(e.nativeEvent.data)); } catch { /* ignore */ } }}
        onShouldStartLoadWithRequest={(req) => {
          if (/^(https?|about|data|blob):/i.test(req.url)) return true;
          Linking.openURL(toAppUrl(req.url)).catch(() => onEvent({ type: 'app_missing', message: 'That UPI app isn’t on this phone. Pick another app or use your UPI ID.' }));
          return false;
        }}
      />
    </View>
  );
}
