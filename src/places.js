import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import {byId} from './dom.js';
import {bindRoute} from './route.js';
import {captureTime} from './photos.js';

const map = L.map('map').setView([53, 39], 4);
export const setRoutePhotos = bindRoute(map);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  referrerPolicy: 'strict-origin-when-cross-origin',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

function icon(label, cluster = false) {
  const size = cluster ? 42 : 32;
  return L.divIcon({className: cluster ? 'pin cluster' : 'pin', html: String(label), iconSize:[size,size]});
}
const layer = L.markerClusterGroup({
  showCoverageOnHover:false,
  iconCreateFunction: cluster => icon(cluster.getAllChildMarkers().reduce((n, m) => n + m.options.photos, 0), true)
}).addTo(map);

function fitPlaces() {
  map.closePopup();
  map.fitBounds(layer.getBounds(), {padding:[32,32], maxZoom:16});
}

const fitButton = document.createElement('button');
fitButton.type = 'button';
fitButton.textContent = 'Показать все места';
fitButton.hidden = true;
fitButton.onclick = fitPlaces;
L.DomEvent.disableClickPropagation(fitButton);
const fitControl = L.control({position:'topright'});
fitControl.onAdd = () => fitButton;
fitControl.addTo(map);

export function closeLocation() {
  map.closePopup();
}

export function showLocation({lat, lng, file}, onResume) {
  map.setView([lat, lng], 17, {animate:false});
  const content = document.createElement('div');
  const caption = document.createElement('p');
  caption.textContent = file.name;
  const resume = document.createElement('button');
  resume.textContent = 'Вернуться к фото';
  resume.onclick = onResume;
  content.append(caption, resume);
  L.popup().setLatLng([lat, lng]).setContent(content).openOn(map);
  resume.focus({preventScroll:true});
}

const placeDateFormat = new Intl.DateTimeFormat('ru-RU', {
  year:'numeric', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'
});

function placeTimeRange(photos) {
  let earliest = Infinity;
  let latest = -Infinity;
  for (const photo of photos) {
    const time = captureTime(photo);
    if (!Number.isFinite(time)) continue;
    earliest = Math.min(earliest, time);
    latest = Math.max(latest, time);
  }
  return {earliest, latest};
}

const orderSelect = byId('place-order');
let placeRows = [];
function orderPlaces() {
  const rows = [...placeRows];
  if (orderSelect.value === 'early') rows.sort((a, b) => a.earliest - b.earliest);
  if (orderSelect.value === 'late') rows.sort((a, b) => b.latest - a.latest);
  byId('places').replaceChildren(...rows.map(row => row.element));
}
orderSelect.onchange = orderPlaces;

export function clearPlaces() {
  map.closePopup();
  fitButton.hidden = true;
  placeRows = [];
  byId('order-label').hidden = true;
  layer.clearLayers();
  const places = byId('places');
  for (const image of places.querySelectorAll('img')) URL.revokeObjectURL(image.src);
  places.replaceChildren();
}

function addPlace(photos, openGallery) {
  const first = photos[0];
  const marker = L.marker([first.lat, first.lng], {icon:icon(photos.length), photos:photos.length, title:first.file.name});
  const open = () => openGallery(photos);
  marker.on('click', open);
  layer.addLayer(marker);
  const button = document.createElement('button');
  button.textContent = first.file.name + (photos.length > 1 ? ' · ' + photos.length + ' фото' : '');
  const thumbnail = document.createElement('img');
  thumbnail.alt = '';
  thumbnail.width = 64;
  thumbnail.height = 48;
  thumbnail.loading = 'lazy';
  thumbnail.decoding = 'async';
  thumbnail.src = URL.createObjectURL(first.preview);
  button.prepend(thumbnail);
  button.onclick = () => { map.setView(marker.getLatLng(), 17); open(); };
  const li = document.createElement('li');
  const mapLink = document.createElement('a');
  mapLink.href = 'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent([first.lat, first.lng].join(','));
  mapLink.textContent = 'Открыть место в Google Картах';
  mapLink.target = '_blank';
  mapLink.rel = 'noopener noreferrer';
  const timeRange = document.createElement('p');
  timeRange.className = 'place-time';
  const {earliest, latest} = placeTimeRange(photos);
  timeRange.textContent = Number.isFinite(earliest)
    ? placeDateFormat.formatRange(earliest, latest)
    : 'Дата съёмки неизвестна';
  li.append(button, timeRange, mapLink);
  placeRows.push({element: li, earliest, latest});
}

export function displayPlaces(groups, openGallery) {
  clearPlaces();
  for (const photos of groups.values()) addPlace(photos, openGallery);
  orderPlaces();
  byId('order-label').hidden = groups.size < 2;
  fitButton.hidden = groups.size === 0;
  if (groups.size) fitPlaces();
}
