import {byId} from './dom.js';
import {closeLocation, showLocation} from './places.js';

const viewer = byId('viewer');
let album = [];
let current = 0;
let photoUrl;
function releasePhoto() {
  byId('photo').removeAttribute('src');
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = undefined;
}
function show(index) {
  if (index < 0 || index >= album.length) return;
  closeLocation();
  current = index;
  releasePhoto();
  const {file, preview, date, lat, lng} = album[index];
  byId('coordinates').textContent = lat.toFixed(6) + ', ' + lng.toFixed(6);
  byId('copy-status').textContent = '';
  photoUrl = URL.createObjectURL(preview);
  byId('photo').src = photoUrl;
  byId('photo').alt = file.name;
  byId('name').textContent = file.name;
  byId('date').textContent = date instanceof Date && Number.isFinite(+date) ? date.toLocaleString('ru-RU') : 'Дата съёмки неизвестна';
  byId('count').textContent = (index + 1) + ' / ' + album.length;
  byId('prev').disabled = index === 0;
  byId('next').disabled = index === album.length - 1;
  if (!viewer.open) viewer.showModal();
}
byId('prev').onclick = () => show(current - 1);
byId('next').onclick = () => show(current + 1);
viewer.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  show(current + (event.key === 'ArrowRight' ? 1 : -1));
});

const photo = byId('photo');
let swipeStart;
photo.addEventListener('touchstart', event => {
  swipeStart = event.touches.length === 1 ? event.touches[0] : undefined;
}, {passive:true});
photo.addEventListener('touchcancel', () => { swipeStart = undefined; });
photo.addEventListener('touchend', event => {
  const start = swipeStart;
  swipeStart = undefined;
  if (!start || event.touches.length) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  const dy = end.clientY - start.clientY;
  if (Math.abs(dx) >= 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
    show(current + (dx < 0 ? 1 : -1));
  }
}, {passive:true});
byId('copy-coordinates').onclick = async () => {
  const displayed = album[current];
  const coordinates = byId('coordinates');
  let message;
  try {
    await navigator.clipboard.writeText(coordinates.textContent);
    message = 'Координаты скопированы.';
  } catch {
    if (!viewer.open || album[current] !== displayed) return;
    const range = document.createRange();
    range.selectNodeContents(coordinates);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    message = 'Координаты выделены. Используйте команду «Копировать».';
  }
  if (viewer.open && album[current] === displayed) byId('copy-status').textContent = message;
};

byId('photo-location').onclick = () => {
  viewer.close();
  showLocation(album[current], () => show(current));
};
byId('close').onclick = () => viewer.close();
viewer.addEventListener('close', () => { if (!viewer.open) releasePhoto(); });

export function openGallery(photos) {
  album = photos;
  show(0);
}

export function resetGallery() {
  if (viewer.open) viewer.close();
  album = [];
}
