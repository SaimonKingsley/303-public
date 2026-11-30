import {byId} from './dom.js';
import {dayOf, readPhoto} from './photos.js';

export function bindImport(beginImport, finishImport) {
  const note = byId('import-note');
  let revision = 0;
  let importedFiles = new Map();
  let importErrors = {missing: [], failed: []};

  async function alreadyImported(file, candidates) {
    if (!candidates.length) return false;
    const bytes = new Uint8Array(await file.arrayBuffer());
    for (const candidate of candidates) {
      const previous = new Uint8Array(await candidate.arrayBuffer());
      if (previous.every((byte, i) => byte === bytes[i])) return true;
    }
    return false;
  }
  async function loadFiles(files, append = false) {
    if (!files.length) return;
    const version = ++revision;
    folderButton.disabled = true;
    note.hidden = true;
    let duplicates = 0;
    const {selectedDay, photos: loaded} = beginImport(append);
    const skipped = byId('skipped');
    skipped.hidden = true;
    skipped.open = false;
    const skippedFiles = byId('skipped-files');
    skippedFiles.replaceChildren();
    const seen = append ? new Map(importedFiles) : new Map();
    const missing = append ? [...importErrors.missing] : [];
    const failed = append ? [...importErrors.failed] : [];
    if (!append) {
      importedFiles.clear();
      importErrors = {missing: [], failed: []};
    }
    for (const [i,file] of files.entries()) {
      byId('status').textContent = 'Читаем фотографии · ' + (i+1) + ' из ' + files.length;
      const key = JSON.stringify([file.name, file.size]);
      const candidates = seen.get(key) || [];
      try {
        const duplicate = await alreadyImported(file, candidates);
        if (version !== revision) return;
        if (duplicate) {
          duplicates++;
          continue;
        }
        seen.set(key, [...candidates, file]);
        const photo = await readPhoto(file);
        if (photo) {
          photo.day = dayOf(photo.date);
          loaded.push(photo);
        } else missing.push(file.name);
      } catch { failed.push(file.name); }
      if (version !== revision) return;
    }
    for (const [names, reason] of [[missing, 'Без GPS'], [failed, 'Не удалось прочитать']]) {
      for (const name of names) {
        const row = document.createElement('li');
        row.textContent = name + ' — ' + reason;
        skippedFiles.append(row);
      }
    }
    skipped.hidden = !skippedFiles.childElementCount;
    importedFiles = seen;
    importErrors = {missing, failed};
    folderButton.disabled = false;
    finishImport(loaded, missing.length, failed.length, selectedDay);
    if (append) {
      note.textContent = 'Последнее добавление · Новых файлов: ' + (files.length - duplicates) +
        ' · Повторных: ' + duplicates;
      note.hidden = false;
    }
  }
  const folderInput = byId('folder-files');
  const folderButton = byId('add-folder');
  folderButton.hidden = !('webkitdirectory' in folderInput);
  folderButton.onclick = () => folderInput.click();
  folderInput.onchange = () => {
    const photos = Array.from(folderInput.files).filter(file =>
      !file.name.startsWith('._') && /\.(?:jpe?g|heic|heif)$/i.test(file.name)
    );
    folderInput.value = '';
    if (photos.length) {
      loadFiles(photos, importedFiles.size > 0);
    } else {
      note.textContent = 'В выбранной папке нет фотографий JPEG, HEIC или HEIF.';
      note.hidden = false;
    }
  };

  let appendSelection = false;
  byId('choose').onclick = () => { appendSelection = false; byId('files').click(); };
  byId('append').onclick = () => { appendSelection = true; byId('files').click(); };
  byId('files').onchange = event => {
    const files = Array.from(event.target.files);
    event.target.value = '';
    loadFiles(files, appendSelection);
    appendSelection = false;
  };
  window.addEventListener('dragover', event => event.preventDefault());
  window.addEventListener('drop', event => {
    event.preventDefault();
    loadFiles(Array.from(event.dataTransfer.files));
  });
}
