export function removeChangeLogLabel(document) {
  document.querySelectorAll('div:has(+ div > div > [role="tablist"])').forEach(label => label.remove());
}

export function addTrailingSlashToInternalLinks(document, { fetch: location }) {
  const { hostname } = new URL(location);

  document.querySelectorAll('a[href]:not([href^="#"]):not([href=""])').forEach(link => {
    try {
      const url = new URL(link.getAttribute('href'), location);
      const lastSegment = url.pathname.split('/').pop();

      if (url.hostname == hostname && lastSegment && !lastSegment.includes('.')) { // skip file names such as `.pdf`
        url.pathname += '/';
        link.setAttribute('href', url.href);
      }
    } catch {
      // Leave invalid URLs as they are
    }
  });
}

// Some Help Center articles (facebook.com/help/*, help.instagram.com/*) contain collapsible sections
// ("HelpContentGalaxyExpandable") whose body is not rendered in the DOM until the section is opened, so no selector can
// reach it. The body is nonetheless shipped in the page's embedded JSON data, from which this filter rebuilds it as plain
// HTML and inserts it after the section heading, so that the extracted document holds the whole article.
export function expandHelpCenterExpandables(document) {
  const container = document.querySelector('#help-center-faq-page-container');

  if (!container) {
    return;
  }

  const EXPANDABLE_TYPE = 'HelpContentGalaxyExpandable';
  const expandables = [];
  const seen = new Set();

  const collect = node => {
    if (typeof node == 'string') {
      if (node.includes(EXPANDABLE_TYPE)) { // Content trees are shipped as JSON strings nested in the page data
        try {
          collect(JSON.parse(node));
        } catch {
          // Not a JSON string
        }
      }

      return;
    }

    if (Array.isArray(node)) {
      node.forEach(collect);

      return;
    }

    if (node && typeof node == 'object') {
      if (node.type == EXPANDABLE_TYPE && node.props?.name) {
        const key = JSON.stringify([ node.props.name, node.children ]);

        if (!seen.has(key)) {
          seen.add(key);
          expandables.push(node);
        }
      }

      Object.values(node).forEach(collect);
    }
  };

  document.querySelectorAll('script[type="application/json"]').forEach(script => {
    if (!script.textContent.includes(EXPANDABLE_TYPE)) {
      return;
    }

    try {
      collect(JSON.parse(script.textContent));
    } catch {
      // Not a JSON script
    }
  });

  if (!expandables.length) {
    return;
  }

  const TAGS = {
    HelpContentGalaxyParagraph: 'p',
    HelpContentGalaxyBold: 'strong',
    HelpContentGalaxyUL: 'ul',
    HelpContentGalaxyOL: 'ol',
    HelpContentGalaxyLI: 'li',
    HelpContentGalaxyH2: 'h2',
    HelpContentGalaxySectionTitle: 'h3',
    HelpContentGalaxyBR: 'br',
    HelpContentGalaxyLink: 'a',
    HelpContentGalaxySection: 'div',
  };

  const render = (node, parent) => {
    if (typeof node == 'string') {
      parent.appendChild(document.createTextNode(node));

      return;
    }

    if (Array.isArray(node)) {
      node.forEach(child => render(child, parent));

      return;
    }

    if (!node || typeof node != 'object') {
      return;
    }

    if (node.type == 'HelpContentGalaxyImage') { // Images are not part of the tracked text
      return;
    }

    if (node.type == EXPANDABLE_TYPE) { // Nested collapsible section
      const heading = document.createElement('h3');

      heading.textContent = node.props.name;
      parent.appendChild(heading);
      render(node.children, parent);

      return;
    }

    const tag = TAGS[node.type];

    if (!tag) { // Unknown or purely functional component: keep its textual content only
      render(node.children, parent);

      return;
    }

    const element = document.createElement(tag);

    if (tag == 'a' && node.props?.href) {
      element.setAttribute('href', node.props.href);
    }

    render(node.children, element);
    parent.appendChild(element);
  };

  expandables.forEach(expandable => {
    const name = expandable.props.name.trim();
    const heading = Array.from(container.querySelectorAll('[aria-expanded]')).find(element => element.textContent.trim() == name);

    if (heading?.getAttribute('aria-expanded') == 'true') { // Section already open: its body is rendered in the DOM
      return;
    }

    const body = document.createElement('div');

    render(expandable.children, body);

    if (heading) {
      heading.after(body);
    } else { // Heading not found in the DOM: append the section at the end of the article so that no content is lost
      const title = document.createElement('h3');

      title.textContent = name;
      container.append(title, body);
    }
  });
}

// Business Help Center articles (facebook.com/business/help/*) show their FAQ cards ("GBMXHPLazyWrapper") through
// client-side mount points that are filled lazily, in random order and only near the viewport, so a capture holds a
// varying subset of the cards. The markup of every card is nonetheless shipped in the page's embedded data, along with
// the FAQ markup in which each card is a placeholder: this filter rebuilds the FAQ from that markup, with every placeholder
// replaced by its card, so that the extracted document holds all the cards whatever the rendering state at capture time.
// When that data is incomplete, the filter fails so that the tracking reports it instead of recording a partial document.
export function renderBusinessHelpLazyCards(document) {
  const container = document.querySelector('#faq-page');

  if (!container) {
    return;
  }

  const data = Array.from(document.querySelectorAll('script'), script => script.textContent).join('\n');
  const withoutHash = key => key.replace(/\\u0040.*$/, ''); // Some captures suffix the keys of their definitions with "@" and a hash, which their references omit
  const markups = new Map(Array.from(data.matchAll(/\["(__markup_[^"]+)",\{"__html":("(?:[^"\\]|\\.)*")\}/g), ([ , key, html ]) => [ withoutHash(key), JSON.parse(html) ]));
  const elementIds = new Map(Array.from(data.matchAll(/\["(__elem_[^"]+)",("(?:[^"\\]|\\.)*"),\d/g), ([ , key, id ]) => [ withoutHash(key), JSON.parse(id) ]));
  const cards = new Map(Array.from(data.matchAll(/"GBMXHPLazyWrapper\.react","(__markup_[^"]+)","HTML","(__elem_[^"]+)"/g), ([ , markup, element ]) => [ elementIds.get(element), markups.get(markup) ]));

  const page = document.createElement('template');

  page.innerHTML = Array.from(markups.values()).find(html => html.includes('id="faq-page"')) ?? '';

  const faqPage = page.content.querySelector('#faq-page');

  if (!faqPage) {
    throw new Error('The embedded data holds no markup of the FAQ');
  }

  const placeholders = faqPage.querySelectorAll('noscript[id]');

  if (!placeholders.length) {
    throw new Error('The FAQ markup holds no card placeholder');
  }

  placeholders.forEach((placeholder, index) => {
    const card = cards.get(placeholder.id);

    if (!card) {
      throw new Error(`The embedded data holds no markup for card ${index + 1} of ${placeholders.length}`);
    }

    const cardContent = document.createElement('template');

    cardContent.innerHTML = card;
    placeholder.replaceWith(cardContent.content);
  });

  container.replaceWith(document.importNode(faqPage, true));
}
