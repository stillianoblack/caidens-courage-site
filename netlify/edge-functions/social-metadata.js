const ORIGIN = 'https://caidenscourage.com';
const SOCIAL_IMAGE = `${ORIGIN}/images/courage-heritage-social-2027-v2.jpg`;
const SOCIAL_IMAGE_ALT =
  "Caiden reading in the heritage library beside the Caiden's Courage logo and the words Courage Begins Within. For extraordinary minds and fearless hearts.";
const DEFAULT_TITLE = "Caiden's Courage — Courage Begins Within";
const DEFAULT_DESCRIPTION =
  'Stories, learning experiences and a world of imagination for extraordinary minds and fearless hearts.';

const GALLERY_ARTWORK = {
  'season-courage-coloring-1': {
    title: 'Season of Courage coloring 01 | The Courage Gallery',
    description: 'Completed Season of Courage coloring page with B-4, a Christmas tree, and Caiden',
  },
  'season-courage-coloring-2': {
    title: 'Season of Courage coloring 02 | The Courage Gallery',
    description:
      'Completed Season of Courage coloring page with B-4, a Christmas tree, and Caiden holding an ornament',
  },
};

const PUBLIC_ROUTES = {
  '/': { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION },
  '/store': {
    title: "Store | Caiden's Courage",
    description:
      'The Courage Shop: hardcover, paperback, and bundle editions of Caiden Vale and the Focus Flame, with Focus Flame Academy for families.',
  },
  '/store/caiden-vale': {
    title: "Caiden Vale and the Focus Flame | Caiden's Courage",
    description: 'Hardcover, paperback, and bundle editions of Caiden Vale and the Focus Flame.',
  },
  '/academy': {
    title: "Focus Flame Academy | Caiden's Courage",
    description:
      'Focus Flame Academy brings story-powered learning, emotional awareness, and focus practice to families, educators, and community programs.',
  },
  '/academy/families': {
    title: "Focus Flame Academy for Families | Caiden's Courage",
    description: 'Help your child build confidence, focus, and emotional language at home.',
  },
  '/academy/educators': {
    title: "Focus Flame Academy for Teachers | Caiden's Courage",
    description: 'Story-powered SEL lessons for one classroom.',
  },
  '/academy/programs': {
    title: "Focus Flame Academy Programs | Caiden's Courage",
    description:
      'Camps, community programs, and school or district pilots for Focus Flame Academy, including existing pricing, eligibility, and inquiry destinations.',
  },
  '/academy/resources': {
    title: "Focus Flame Academy Resources | Caiden's Courage",
    description:
      'Discover Courage Club collections for creating, practicing, and playing, without duplicating the full resource library.',
  },
  '/parents': {
    title: "Focus Flame Academy for Families | Caiden's Courage",
    description: 'Help your child build confidence, focus, and emotional language at home.',
  },
  '/teachers': {
    title: "Focus Flame Academy for Teachers | Caiden's Courage",
    description: 'Story-powered SEL lessons for one classroom.',
  },
  '/camps': {
    title: "Focus Flame Academy for Camps | Caiden's Courage",
    description: 'An easy-to-run SEL adventure for camps, after-school programs, and youth groups.',
  },
  '/schools': {
    title: "Focus Flame Academy for Schools & Districts | Caiden's Courage",
    description: 'A story-powered SEL pilot for classrooms, counselors, and school communities.',
  },
  '/story': {
    title: "The World of Courage | Caiden's Courage",
    description: 'Discover a world of courage, friendship and extraordinary minds.',
  },
  '/story/caiden-vale': {
    title: "Discover Caiden Vale | Caiden's Courage",
    description:
      'Enter the fictional Caiden Vale universe, where the Focus Flame awakens courage, friendship, and extraordinary minds.',
  },
  '/story/cast': {
    title: "Meet the Characters | Caiden's Courage",
    description: 'Meet Caiden, Miranda, Ezekiel, Charlie, and B-4 from the Caiden Vale story world.',
  },
  '/story/characters': {
    title: "Meet the Characters | Caiden's Courage",
    description: 'Meet Caiden, Miranda, Ezekiel, Charlie, and B-4 from the Caiden Vale story world.',
  },
  '/story/collection': {
    title: "Caiden Vale and the Focus Flame | Caiden's Courage",
    description: 'Caiden Vale and the Focus Flame, its story, and the available editions.',
  },
  '/story/books': {
    title: "Caiden Vale and the Focus Flame | Caiden's Courage",
    description: 'Caiden Vale and the Focus Flame, its story, and the available editions.',
  },
  '/the-story': {
    title: "The Dragon's Nest | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
  '/courage-club': {
    title: "The Courage Club | Caiden's Courage",
    description:
      'Free creative resources for extraordinary minds, including coloring pages, wallpapers, worksheets, and play experiences.',
  },
  '/courage-club/coloring-pages': {
    title: "The Courage Club | Caiden's Courage",
    description:
      'Free creative resources for extraordinary minds, including coloring pages, wallpapers, worksheets, and play experiences.',
  },
  '/courage-club/activities': {
    title: "The Courage Club | Caiden's Courage",
    description:
      'Free creative resources for extraordinary minds, including coloring pages, wallpapers, worksheets, and play experiences.',
  },
  '/courage-club/resources': {
    title: "The Courage Club | Caiden's Courage",
    description:
      'Free creative resources for extraordinary minds, including coloring pages, wallpapers, worksheets, and play experiences.',
  },
  '/courage-club/gallery': {
    title: "The Courage Gallery | Caiden's Courage",
    description:
      'Every extraordinary mind sees the world differently. Discover the creativity of young artists bringing Courage to life.',
  },
  '/support': {
    title: "The Courage Fund | Caiden's Courage",
    description:
      "Believe in extraordinary minds. Support the continued development and growth of Caiden's Courage.",
  },
  '/about': {
    title: "About | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
  '/mission': {
    title: "Our Mission | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
  '/contact': {
    title: "Contact | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
  '/privacy': {
    title: "Privacy Policy | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
  '/terms': {
    title: "Terms of Service | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
  '/world': {
    title: "Explore Caiden's World | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
  '/journey': {
    title: "World Updates | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
  '/holiday': {
    title: "The Season of Courage | Caiden's Courage",
    description: DEFAULT_DESCRIPTION,
  },
};

const PRIVATE_PREFIXES = [
  '/portal',
  '/family-hub',
  '/family-portal',
  '/admin',
  '/program-dashboard',
  '/pilot-dashboard',
  '/kids/login',
  '/play',
  '/facilitator',
  '/store/order-confirmation',
  '/support/thank-you',
  '/story/books/download',
  '/story/books/library',
  '/story/books/claim',
  '/claim',
  '/b4-results-admin',
];

const STATIC_EXTENSION = /\.(?:avif|css|gif|ico|jpe?g|js|json|map|mjs|mp3|mp4|pdf|png|svg|txt|webmanifest|webp|woff2?|xml)$/i;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function normalizePublicPath(pathname) {
  let path = pathname || '/';
  try {
    path = decodeURIComponent(path);
  } catch {
    path = pathname || '/';
  }
  path = path.split('?')[0].split('#')[0];
  if (!path.startsWith('/')) path = `/${path}`;
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path || '/';
}

function isPrivatePath(path) {
  return PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export function resolveSocialMetadata(pathname) {
  const path = normalizePublicPath(pathname);
  const canonical = `${ORIGIN}${path === '/' ? '/' : path}`;

  if (isPrivatePath(path)) {
    return {
      path,
      canonical: `${ORIGIN}${path}`,
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      noindex: true,
      private: true,
    };
  }

  const galleryMatch = path.match(/^\/courage-club\/gallery\/([^/]+)$/);
  if (galleryMatch) {
    const artwork = GALLERY_ARTWORK[galleryMatch[1]];
    return {
      path,
      canonical,
      title: artwork ? artwork.title : "The Courage Gallery | Caiden's Courage",
      description: artwork
        ? artwork.description
        : 'Every extraordinary mind sees the world differently. Discover the creativity of young artists bringing Courage to life.',
      noindex: !artwork,
      private: false,
    };
  }

  const route = PUBLIC_ROUTES[path];
  return {
    path,
    canonical: path === '/' ? `${ORIGIN}/` : canonical,
    title: route ? route.title : DEFAULT_TITLE,
    description: route ? route.description : DEFAULT_DESCRIPTION,
    noindex: false,
    private: false,
  };
}

function socialBlock(meta) {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const canonical = escapeHtml(meta.canonical);
  const robots = meta.noindex
    ? '    <meta name="robots" content="noindex, nofollow" />\n'
    : '';
  return `${robots}    <link rel="canonical" href="${canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Caiden's Courage" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${SOCIAL_IMAGE}" />
    <meta property="og:image:secure_url" content="${SOCIAL_IMAGE}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(SOCIAL_IMAGE_ALT)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${SOCIAL_IMAGE}" />
    <meta name="twitter:image:alt" content="${escapeHtml(SOCIAL_IMAGE_ALT)}" />`;
}

export function applySocialMetadata(html, pathname) {
  const meta = resolveSocialMetadata(pathname);
  let next = String(html);
  next = next.replace(/<meta\b[^>]*(?:property|name)=["'](?:og:[^"']+|twitter:[^"']+)["'][^>]*>\s*/gi, '');
  next = next.replace(/<meta\b[^>]*(?:property|name)=["'](?:og:[^"']+|twitter:[^"']+)["'][^>]*>\s*/gi, '');
  next = next.replace(/<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi, '');
  next = next.replace(/<meta\b[^>]*name=["']robots["'][^>]*>\s*/gi, '');
  next = next.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(meta.title)}</title>`);
  if (/<meta\b[^>]*name=["']description["'][^>]*>/i.test(next)) {
    next = next.replace(
      /<meta\b[^>]*name=["']description["'][^>]*>/i,
      `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    );
  } else {
    next = next.replace(/<\/head>/i, `    <meta name="description" content="${escapeHtml(meta.description)}" />\n  </head>`);
  }
  next = next.replace(/<\/head>/i, `${socialBlock(meta)}\n  </head>`);
  return next;
}

export function shouldBypassSocialMetadata(pathname) {
  const path = pathname || '/';
  if (path.startsWith('/.netlify/')) return true;
  if (path.startsWith('/static/')) return true;
  if (path.startsWith('/images/')) return true;
  return STATIC_EXTENSION.test(path);
}

export default async function handler(request, context) {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return context.next();
  if (shouldBypassSocialMetadata(url.pathname)) return context.next();

  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return response;

  const html = await response.text();
  const nextHtml = applySocialMetadata(html, url.pathname);
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.set('content-type', 'text/html; charset=utf-8');
  return new Response(request.method === 'HEAD' ? null : nextHtml, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
