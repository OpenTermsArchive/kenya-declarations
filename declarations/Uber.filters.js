const UBER_HOSTS = '(?:www\\.)?uber\\.com|www\\.uberhealth\\.com|merchants\\.ubereats\\.com';
const LOCALE_PATH = new RegExp(`^(https://(?:${UBER_HOSTS}))/[a-z]{2}/[a-z]{2}(?:-[a-z]{2,4})?/`);

export function pinLinkLocaleToKenya(document) {
  document.querySelectorAll('a[href]').forEach(link => {
    const href = link.getAttribute('href');
    const pinned = href.replace(LOCALE_PATH, '$1/ke/en/');

    if (pinned !== href) {
      link.setAttribute('href', pinned);
    }
  });
}
