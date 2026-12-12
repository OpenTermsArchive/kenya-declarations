export function removeImages(document) {
  document.querySelectorAll('article img').forEach(image => image.remove());
}
