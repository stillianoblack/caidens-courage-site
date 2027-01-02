import { render } from '@testing-library/react';
import PublicPageSeo from '../../components/courage/PublicPageSeo';
import StoreSeo from '../../components/store/StoreSeo';
import {
  HERITAGE_SOCIAL_IMAGE,
  HERITAGE_SOCIAL_IMAGE_ALT,
} from '../courageSocialMeta';

function metaContents(selector: string) {
  return Array.from(document.head.querySelectorAll(selector)).map((node) => node.getAttribute('content'));
}

describe('universal Heritage social metadata', () => {
  beforeEach(() => {
    document.head.innerHTML = `
      <meta property="og:image" content="https://caidenscourage.com/images/backgrounds/CaidenVale_SocialImage.webp" />
      <meta property="og:image" content="/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp" />
      <meta name="twitter:image" content="https://caidenscourage.com/images/backgrounds/CaidenVale_SocialImage.webp" />
    `;
  });

  test('public pages keep their title and use one Heritage social image', () => {
    render(
      <PublicPageSeo
        title="The Courage Fund | Caiden's Courage"
        description="Believe in extraordinary minds. Support the continued development and growth of Caiden's Courage."
        path="/support"
        image="/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp"
      />,
    );

    expect(document.title).toBe("The Courage Fund | Caiden's Courage");
    expect(metaContents('meta[property="og:image"]')).toEqual([HERITAGE_SOCIAL_IMAGE]);
    expect(metaContents('meta[name="twitter:image"]')).toEqual([HERITAGE_SOCIAL_IMAGE]);
    expect(document.head.querySelector('meta[property="og:image:secure_url"]')).toHaveAttribute('content', HERITAGE_SOCIAL_IMAGE);
    expect(document.head.querySelector('meta[property="og:image:type"]')).toHaveAttribute('content', 'image/jpeg');
    expect(document.head.querySelector('meta[property="og:image:width"]')).toHaveAttribute('content', '1200');
    expect(document.head.querySelector('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
    expect(document.head.querySelector('meta[property="og:image:alt"]')).toHaveAttribute('content', HERITAGE_SOCIAL_IMAGE_ALT);
    expect(document.head.querySelector('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://caidenscourage.com/support');
    expect(document.head.querySelector('meta[property="og:url"]')).toHaveAttribute('content', 'https://caidenscourage.com/support');
  });

  test('store pages ignore product artwork for social previews', () => {
    render(
      <StoreSeo
        title="Caiden Vale and the Focus Flame | Caiden's Courage"
        description="Hardcover, paperback, and bundle editions of Caiden Vale and the Focus Flame."
        path="/store/caiden-vale"
        image="/images/store/product.webp"
      />,
    );

    expect(document.title).toBe("Caiden Vale and the Focus Flame | Caiden's Courage");
    expect(metaContents('meta[property="og:image"]')).toEqual([HERITAGE_SOCIAL_IMAGE]);
    expect(document.head.querySelector('meta[name="twitter:title"]')).toHaveAttribute(
      'content',
      "Caiden Vale and the Focus Flame | Caiden's Courage",
    );
  });
});
