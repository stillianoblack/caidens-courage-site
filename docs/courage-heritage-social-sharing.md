# Heritage social sharing

Public Caiden's Courage routes use one campaign image:

- Source, preserved unchanged: `assets/courage-social-sharing/Caiden's Courage — Courage Begins Within-social-sharing.webp`
- Social derivative: `https://caidenscourage.com/images/courage-heritage-social-2027-v2.jpg`
- Size: 1200 × 630 JPEG, under 500 KB

The derivative keeps the approved artwork: Caiden reading in the heritage library, with the Caiden's Courage logo, “Courage Begins Within.” and “For extraordinary minds and fearless hearts.” grouped in the bottom-left corner. The source is 2800 × 1600. The JPEG is scaled proportionally to 1200 pixels wide, then cropped from the top so the bottom-left campaign lockup stays fully visible. The crop does not stretch the character, logo, or campaign line. The source file had no gray presentation border.

## Server-delivered metadata

The site is a Create React App single-page application. Netlify serves `index.html` for public routes through the SPA fallback in `public/_redirects`. Link-preview crawlers do not reliably run that JavaScript, so route titles cannot depend on `PublicPageSeo` alone.

`netlify/edge-functions/social-metadata.js` rewrites the HTML response for document requests. It leaves application routing, static files, and functions unchanged. Each public route keeps its page title, description, and canonical URL, and every public route uses the same Heritage image. Query strings are omitted from canonical and Open Graph URLs.

Payment confirmation, supporter thank-you, portal, account, download, and certificate-adjacent routes receive generic campaign metadata and `noindex, nofollow`. They do not publish session identifiers, student details, payment results, or personalized certificate information.

## Platform caching

Facebook, Messenger, LinkedIn, WhatsApp, X, and Apple Messages cache link previews. A platform may keep an earlier image or title after a later deploy until its cache expires or the URL is rescraped.

- Facebook and Messenger: use the Sharing Debugger to rescrape a URL after the image is live.
- LinkedIn: use Post Inspector to refresh a URL.
- X: cards can lag until the cached card is refreshed.
- WhatsApp and iMessage: previews are fetched by the device or messaging service and can remain stale on a phone that already opened the link. A new query string is sometimes used to force a fresh fetch, but canonical tags on this site intentionally omit query strings.
- The image filename is versioned (`courage-heritage-social-2027-v2.jpg`) so the updated artwork is distinct from the earlier derivative and cached previews can refresh from the new URL.

This work is not a production deploy. The canonical HTTPS image URL becomes publicly reachable only after an approved deploy that publishes the JPEG.
