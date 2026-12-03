export interface SeoOptions {
  title: string;
  description: string;
  keywords?: string;
  type?: 'website' | 'article';
  image?: string;
  imageAlt?: string;
  robots?: string;
  publishedTime?: string;
  modifiedTime?: string;
  schemaJson?: Record<string, unknown>;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function setRobotsMeta(robots = 'index, follow') {
  setMetaTag('name', 'robots', robots);
}

export function applyPageSeo(opts: SeoOptions) {
  document.title = opts.title;
  setMetaTag('name', 'description', opts.description);
  setRobotsMeta(opts.robots || 'index, follow');
  setMetaTag('property', 'og:title', opts.title);
  setMetaTag('property', 'og:description', opts.description);
  setMetaTag('property', 'og:type', opts.type || 'website');
  setMetaTag('name', 'twitter:title', opts.title);
  setMetaTag('name', 'twitter:description', opts.description);

  const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
  setMetaTag('property', 'og:url', canonicalUrl);

  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);

  if (opts.keywords) {
    setMetaTag('name', 'keywords', opts.keywords);
  }
  if (opts.image) {
    const absImage = opts.image.startsWith('http') ? opts.image : `${window.location.origin}${opts.image}`;
    setMetaTag('property', 'og:image', absImage);
    setMetaTag('name', 'twitter:image', absImage);
  }
  if (opts.imageAlt) {
    setMetaTag('property', 'og:image:alt', opts.imageAlt);
  }
  if (opts.publishedTime) {
    setMetaTag('property', 'article:published_time', opts.publishedTime);
  }
  if (opts.modifiedTime) {
    setMetaTag('property', 'article:modified_time', opts.modifiedTime);
  }

  const dynamicSchemaId = 'mp-sarkari-dynamic-schema';
  let scriptEl = document.getElementById(dynamicSchemaId);
  if (opts.schemaJson) {
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = dynamicSchemaId;
      scriptEl.setAttribute('type', 'application/ld+json');
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(opts.schemaJson);
  } else if (scriptEl) {
    scriptEl.remove();
  }
}
