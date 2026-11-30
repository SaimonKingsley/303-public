export function downloadPlaces(groups, day) {
  const features = Array.from(groups.values(), photos => {
    const first = photos[0];
    return {
      type: 'Feature',
      geometry: {type: 'Point', coordinates: [first.lng, first.lat]},
      properties: {
        name: first.file.name,
        count: photos.length,
        filenames: photos.map(photo => photo.file.name)
      }
    };
  });
  const json = JSON.stringify({type: 'FeatureCollection', features}, null, 2);
  const url = URL.createObjectURL(new Blob([json], {type: 'application/geo+json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'photoatlas-' + (day || 'trip') + '.geojson';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
