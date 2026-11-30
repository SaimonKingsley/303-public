import L from 'leaflet';
import {byId} from './dom.js';
import {captureTime} from './photos.js';

export function bindRoute(map) {
  const panel = byId('trip-route');
  const mode = byId('route-mode');
  const build = byId('route-build');
  const hide = byId('route-hide');
  const status = byId('route-status');
  const overlay = L.layerGroup().addTo(map);
  let stops = [];
  let request;
  let nextRequest = 0;

  function reset() {
    request?.abort();
    request = undefined;
    overlay.clearLayers();
    status.textContent = '';
    build.disabled = false;
    hide.hidden = true;
  }

  function draw(line, schematic) {
    const path = L.polyline(line, {
      className:'trip-path', color:'#99420c', weight:5,
      dashArray:schematic ? '7 9' : undefined, interactive:false
    }).addTo(overlay);
    // One location can occur several times in a round trip.
    const visits = new Map();
    stops.forEach((point, index) => {
      const key = point.join(',');
      if (!visits.has(key)) visits.set(key, {point, numbers:[]});
      visits.get(key).numbers.push(index + 1);
    });
    for (const {point, numbers} of visits.values()) {
      L.tooltip({permanent:true, direction:'right', offset:[15,0], className:'trip-stop'})
        .setLatLng(point).setContent(numbers.join(' → ')).addTo(overlay);
    }
    map.fitBounds(path.getBounds().extend(L.latLngBounds(stops)), {padding:[38,38], maxZoom:16});
  }

  async function roadRoute(profile, signal) {
    let distance = 0;
    const line = [];
    // Adjacent requests share a stop to keep longer trips connected.
    for (let start = 0; start < stops.length - 1; start += 39) {
      const segment = stops.slice(start, start + 40);
      const coords = segment.map(([lat,lng]) => lng.toFixed(6) + ',' + lat.toFixed(6)).join(';');
      const wait = nextRequest - Date.now();
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      signal.throwIfAborted();
      nextRequest = Date.now() + 1050;
      const radiuses = segment.map(() => '150').join(';');
      const url = 'https://routing.openstreetmap.de/routed-' + profile + '/route/v1/driving/' + coords +
        '?overview=full&geometries=geojson&radiuses=' + radiuses;
      const response = await fetch(url, {signal, credentials:'omit', referrerPolicy:'strict-origin'});
      if (!response.ok) throw new Error();
      const data = await response.json();
      const route = data.routes?.[0];
      if (data.code !== 'Ok' || route?.geometry?.type !== 'LineString' ||
          route.geometry.coordinates.length < 2 || !Number.isFinite(route.distance)) throw new Error();
      for (const [lng,lat] of route.geometry.coordinates) line.push([lat,lng]);
      distance += route.distance;
    }
    return {line, distance};
  }

  mode.onchange = () => {
    reset();
    byId('route-privacy').hidden = mode.value === 'sequence';
  };
  hide.onclick = reset;
  build.onclick = async () => {
    reset();
    hide.hidden = false;
    if (mode.value === 'sequence') {
      draw(stops, true);
      status.textContent = 'Пунктир показывает порядок съёмки.';
      return;
    }
    const active = new AbortController();
    request = active;
    build.disabled = true;
    status.textContent = 'Ищем путь между местами съёмки…';
    const timer = setTimeout(() => active.abort(), 60000);
    try {
      const {line, distance} = await roadRoute(mode.value, active.signal);
      if (request !== active) return;
      draw(line, false);
      const km = (distance / 1000).toLocaleString('ru-RU', {maximumFractionDigits:2});
      status.textContent = 'Расчётный путь · ' + km + ' км. Номера показывают порядок съёмки.';
    } catch {
      if (request !== active) return;
      overlay.clearLayers();
      status.textContent = 'Не удалось построить путь. Повторите попытку или выберите «Порядок снимков».';
    } finally {
      clearTimeout(timer);
      if (request === active) build.disabled = false;
    }
  };

  return function setRoutePhotos(photos) {
    reset();
    stops = [];
    const dated = photos.filter(p => Number.isFinite(captureTime(p)));
    for (const {lat,lng} of dated.sort((a,b) => captureTime(a) - captureTime(b))) {
      const last = stops.at(-1);
      if (!last || lat !== last[0] || lng !== last[1]) stops.push([lat,lng]);
    }
    panel.hidden = stops.length < 2;
  };
}
