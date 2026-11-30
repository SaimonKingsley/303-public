import exifr from 'exifr';

async function readHeifMetadata(file) {
  const {default: reader} = await import('exifreader');
  const tags = reader.load(await file.arrayBuffer(), {expanded:true});
  const stamp = tags.exif?.DateTimeOriginal?.description;
  // EXIF stores the local wall-clock time as YYYY:MM:DD HH:MM:SS.
  const iso = stamp?.replace(/^(\d{4}):(\d{2}):(\d{2}) /, '$1-$2-$3T');
  return {
    latitude:tags.gps?.Latitude,
    longitude:tags.gps?.Longitude,
    DateTimeOriginal:iso ? new Date(iso) : undefined
  };
}

export async function readPhoto(file) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isJpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  let preview = file;
  if (isJpeg) {
    const bitmap = await createImageBitmap(file, {resizeWidth:32, resizeHeight:32});
    bitmap.close();
  } else {
    const format = String.fromCharCode(...header.slice(4));
    if (!/^ftyp(heic|heix|hevc|hevx|mif1|msf1)$/.test(format)) {
      throw new Error('Неизвестный формат снимка');
    }
    const {heicTo} = await import('heic-to');
    preview = await heicTo({blob:file, type:'image/jpeg', quality:0.85});
  }
  const data = isJpeg ? await exifr.parse(file, {pick:['GPSLatitude','GPSLatitudeRef','GPSLongitude','GPSLongitudeRef','DateTimeOriginal']}) : await readHeifMetadata(file);
  if (!Number.isFinite(data?.latitude) || !Number.isFinite(data.longitude) || Math.abs(data.latitude)>90 || Math.abs(data.longitude)>180) return;
  return {file, preview, date:data.DateTimeOriginal, lat:data.latitude, lng:data.longitude};
}

export function dayOf(date) {
  if (!(date instanceof Date) || !Number.isFinite(+date)) return 'undated';
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'),
    String(date.getDate()).padStart(2,'0')].join('-');
}

export function captureTime(photo) {
  return photo.day === 'undated' ? Infinity : photo.date.getTime();
}
