import {byId} from './dom.js';
import {captureTime} from './photos.js';
import {clearPlaces, displayPlaces, setRoutePhotos} from './places.js';
import {openGallery, resetGallery} from './gallery.js';
import {downloadPlaces} from './geojson.js';
import {bindImport} from './import.js';
import './style.css';

const daySlider = byId('day');
const dayFormat = new Intl.DateTimeFormat('ru-RU', {dateStyle:'full'});
let tripPhotos = [];
let dayOptions = [];
let importSummary = '';

const galleryButton = byId('open-gallery');
const exportButton = byId('export-places');
const searchInput = byId('photo-search');
function renderDay() {
  const option = dayOptions[daySlider.valueAsNumber];
  const query = searchInput.value.trim().toLowerCase();
  const visible = tripPhotos.filter(photo =>
    (!option.key || photo.day === option.key) && photo.file.name.toLowerCase().includes(query)
  );
  galleryButton.hidden = visible.length === 0;
  galleryButton.onclick = () => {
    openGallery([...visible].sort((a, b) => captureTime(a) - captureTime(b)));
  };
  byId('day-label').textContent = option.label;
  daySlider.setAttribute('aria-valuetext', option.label);
  const groups = new Map();
  for (const photo of visible) {
    const key = [photo.lat, photo.lng].join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(photo);
  }
  exportButton.hidden = groups.size === 0;
  exportButton.onclick = () => downloadPlaces(groups, option.key);
  displayPlaces(groups, openGallery);
  setRoutePhotos(visible);
  if (query && !visible.length) byId('status').textContent = 'По этому имени снимков не найдено.';
  else if (option.key || query) byId('status').textContent = 'На карте: ' + visible.length + ' из ' + tripPhotos.length;
  else byId('status').textContent = importSummary;
}
daySlider.oninput = renderDay;
searchInput.oninput = renderDay;

function beginImport(append) {
  const selectedDay = append ? dayOptions[daySlider.valueAsNumber].key : '';
  if (!append) searchInput.value = '';
  byId('append').hidden = true;
  byId('search-box').hidden = true;
  galleryButton.hidden = true;
  galleryButton.onclick = null;
  exportButton.hidden = true;
  exportButton.onclick = null;
  setRoutePhotos([]);
  resetGallery();
  clearPlaces();
  byId('day-filter').hidden = true;
  if (!append) tripPhotos = [];
  return {selectedDay, photos: [...tripPhotos]};
}

function finishImport(loaded, missingCount, failedCount, selectedDay) {
  tripPhotos = loaded;
  const dates = new Map(loaded.map(photo => [photo.day, photo.date]));
  byId('append').hidden = false;
  byId('choose').textContent = 'Начать новую поездку';
  byId('search-box').hidden = loaded.length === 0;
  dayOptions = [{key:'', label:'Все дни'}];
  for (const key of [...dates.keys()].sort()) {
    const label = key === 'undated' ? 'Без даты' : dayFormat.format(dates.get(key));
    dayOptions.push({key, label});
  }
  daySlider.max = String(dayOptions.length - 1);
  daySlider.value = String(Math.max(0, dayOptions.findIndex(option => option.key === selectedDay)));
  byId('day-filter').hidden = dates.size < 2;
  importSummary = 'На карте: ' + loaded.length + ' · Без GPS: ' + missingCount + ' · Не удалось прочитать: ' + failedCount;
  renderDay();
}

bindImport(beginImport, finishImport);
