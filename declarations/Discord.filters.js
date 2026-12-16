export function removeBlankParagraphs(document) {
  document.querySelectorAll('p').forEach(paragraph => {
    if (/^[\sㅤ‍]*$/.test(paragraph.textContent)) { // only spacers made of Hangul fillers and zero-width joiners, never content
      paragraph.remove();
    }
  });
}
