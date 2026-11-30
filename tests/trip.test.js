import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {devices, firefox, webkit} from 'playwright-core';
import {preview} from 'vite';

function fixture(name) {
  return fileURLToPath(new URL('./fixtures/' + name, import.meta.url));
}

async function chooseFiles(page, buttonName, files) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', {name:buttonName, exact:true}).click();
  await (await picker).setFiles(files);
}

async function openAtlas(t) {
  const server = await preview({base:'/303/', preview:{host:'127.0.0.1', port:0, open:false}});
  t.after(() => server.close());
  const mobile = process.env.PHOTO_ATLAS_BROWSER === 'webkit';
  const browser = await (mobile ? webkit : firefox).launch();
  t.after(() => browser.close());
  const page = await browser.newPage(mobile ? devices['iPhone 13'] : {});

  // Тест проверяет локальные маркеры Leaflet и не обращается к серверу тайлов.
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.goto(server.resolvedUrls.local[0]);
  return page;
}

test('пополнение поездки, просмотр места и экспорт найденного кадра', async t => {
  const page = await openAtlas(t);
  await chooseFiles(page, 'Выбрать фотографии', fixture('cafe.heic'));
  await page.getByText('На карте: 1 · Без GPS: 0 · Не удалось прочитать: 0').waitFor();
  await page.getByRole('button', {name:'Смотреть фотографии'}).click();
  await page.locator('#photo').evaluate(image => image.decode());
  assert.equal(await page.locator('#name').innerText(), 'cafe.heic');
  await page.getByRole('button', {name:'Закрыть', exact:true}).click();
  await chooseFiles(page, 'Добавить фотографии', [fixture('lake.jpg'), fixture('cafe.heic')]);
  await page.getByText('На карте: 2 · Без GPS: 0 · Не удалось прочитать: 0').waitFor();
  await page.getByText('Последнее добавление · Новых файлов: 1 · Повторных: 1').waitFor();
  await page.getByLabel('Поиск по имени файла').fill('LAKE');

  await page.locator('#places').getByRole('button', {name:'lake.jpg'}).click();
  await page.locator('#photo').evaluate(img => img.decode());
  await page.getByRole('button', {name:'Показать на карте', exact:true}).click();
  assert.equal(await page.locator('.leaflet-popup-content p').innerText(), 'lake.jpg');
  await page.getByRole('button', {name:'Вернуться к фото'}).click();
  assert.equal(await page.locator('#name').innerText(), 'lake.jpg');
  await page.keyboard.press('Escape');

  const pendingDownload = page.waitForEvent('download');
  await page.getByRole('button', {name:'Скачать места (GeoJSON)'}).click();
  const download = await pendingDownload;
  const collection = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(collection.type, 'FeatureCollection');
  assert.equal(collection.features.length, 1);
  const [place] = collection.features;
  assert.deepEqual(place.geometry, {type:'Point', coordinates:[37,44]});
  assert.deepEqual(place.properties.filenames, ['lake.jpg']);
});

test('повторный файл учитывается в итоге добавления, новая поездка очищает итог', async t => {
  const page = await openAtlas(t);
  await page.locator('#files').setInputFiles(fixture('lake.jpg'));
  await page.getByText('На карте: 1 · Без GPS: 0 · Не удалось прочитать: 0').waitFor();
  await chooseFiles(page, 'Добавить фотографии', fixture('lake.jpg'));
  await page.getByText('Последнее добавление · Новых файлов: 0 · Повторных: 1').waitFor();
  await chooseFiles(page, 'Начать новую поездку', fixture('lake.jpg'));
  await page.getByText('На карте: 1 · Без GPS: 0 · Не удалось прочитать: 0').waitFor();
  assert.equal(await page.locator('#import-note').isVisible(), false);
});

test('добавление более раннего дня сохраняет выбранную дату и поиск', async t => {
  const page = await openAtlas(t);
  await chooseFiles(page, 'Выбрать фотографии', [fixture('lake.jpg'), fixture('lake-may-03.jpg')]);
  const day = page.getByRole('slider', {name:'День поездки'});
  await day.press('End');
  const selectedDate = await day.getAttribute('aria-valuetext');
  const search = page.getByLabel('Поиск по имени файла');
  await search.fill('LAKE');
  await page.getByText('На карте: 1 из 2', {exact:true}).waitFor();

  await chooseFiles(page, 'Добавить фотографии', fixture('lake-may-02.jpg'));
  await page.getByText('На карте: 1 из 3', {exact:true}).waitFor();
  assert.equal(await day.inputValue(), '3');
  assert.equal(await day.getAttribute('aria-valuetext'), selectedDate);
  assert.equal(await search.inputValue(), 'LAKE');
  assert.deepEqual(await page.locator('#places button').allTextContents(), ['lake-may-03.jpg']);

  await day.press('ArrowLeft');
  assert.deepEqual(await page.locator('#places button').allTextContents(), ['lake-may-02.jpg']);
});
