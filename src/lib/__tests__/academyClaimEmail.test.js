const { academyClaimEmailHtml, academyPurchaseCodeEmailHtml } = require('../../../netlify/functions/_lib/emailProvider');

describe('academy invitation email', () => {
  const claimUrl = 'https://caidens-courage-staging.netlify.app/story/books/claim';

  test('links to the claim page without a token', () => {
    const html = academyClaimEmailHtml({
      claimUrl,
      days: 30,
      productTitle: 'Paperback Adventure Bundle',
    });

    expect(html).toContain('Your adventure starts here.');
    expect(html).toContain('Paperback Adventure Bundle');
    expect(html).toContain('30 days');
    expect(html).toContain('Included access begins when you activate it.');
    expect(html).toContain('No paid subscription is created.');
    expect(html).toContain('expires in 10 minutes and works once');
    expect(html).toContain('Helvetica Neue');
    expect(html).toContain('background:#ffffff');
    expect(html).toContain('background:#e5c06a');
    expect(html).toContain(`href="${claimUrl}"`);
    expect(html).not.toContain('#token=');
    expect(html).not.toContain('/story/books/claim/');
    expect(html).not.toContain('font-family:Inter');
  });

  test('names the hardcover bundle and its 90 days', () => {
    const html = academyClaimEmailHtml({
      claimUrl,
      days: 90,
      productTitle: 'courage_adventure_bundle',
    });

    expect(html).toContain("Founder's Reserve");
    expect(html).toContain('90 days');
    expect(html).not.toContain('courage_adventure_bundle');
  });

  test('the purchase code email contains the code and no link', () => {
    const html = academyPurchaseCodeEmailHtml({
      code: '12345678',
      days: 90,
      productTitle: 'Founder\'s Reserve',
    });

    expect(html).toContain('12345678');
    expect(html).toContain("Founder's Reserve");
    expect(html).toContain('90 days');
    expect(html).toContain('expires in 10 minutes and works once');
    expect(html).toContain('Helvetica Neue');
    expect(html).not.toContain('href=');
    expect(html).not.toContain('/story/books/claim');
  });
});