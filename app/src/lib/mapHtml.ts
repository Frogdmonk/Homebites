// The OpenStreetMap page shown inside the app (react-native-webview on phones, an iframe on the web).
// Leaflet + OSM tiles: free, no account, no API key, no billing (spec §8.1, §20.3).
// It only reports where the map centre is; the pin itself is drawn by React Native on top of it.
export function mapHtml(lat: number, lng: number, zoom = 17, interactive = true) {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
  html,body,#m{height:100%;margin:0;background:#F3EAD9}
  .leaflet-control-attribution{font:11px/1.4 system-ui,sans-serif;background:rgba(255,248,236,.92)!important;color:#2A1A2B}
  .leaflet-control-attribution a{color:#4A2545}
</style></head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
  function post(o){var s=JSON.stringify(o); if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(s)} else {parent.postMessage(s,'*')}}
  try {
    var map = L.map('m', { zoomControl:false, attributionControl:true, dragging:${interactive}, touchZoom:${interactive}, scrollWheelZoom:${interactive}, doubleClickZoom:${interactive}, boxZoom:false, keyboard:false })
      .setView([${lat}, ${lng}], ${zoom});
    map.attributionControl.setPrefix(false);
    // keepBuffer: extra tiles around the view, so moving never flashes blank tiles
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, keepBuffer: 6, attribution: '© OpenStreetMap contributors' }).addTo(map);
    function centre(t){var c=map.getCenter(); post({type:t, lat:c.lat, lng:c.lng, zoom:map.getZoom()})}
    map.on('movestart', function(){ centre('movestart') });
    map.on('moveend', function(){ centre('moveend') });
    // moves from the app glide (flyTo) instead of jumping and reloading every tile
    function handle(d){ if(d && d.type==='set'){ map.flyTo([d.lat, d.lng], d.zoom || map.getZoom(), { duration: 0.9, easeLinearity: 0.3 }) } }
    window.hbHandle = handle;
    window.addEventListener('message', function(e){ try { handle(typeof e.data==='string' ? JSON.parse(e.data) : e.data) } catch(_){} });
    document.addEventListener('message', function(e){ try { handle(JSON.parse(e.data)) } catch(_){} });
    centre('ready');
  } catch (err) { post({ type:'error', message:String(err) }) }
</script></body></html>`;
}
