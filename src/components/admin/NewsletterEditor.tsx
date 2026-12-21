import React from 'react';
import EmailMediaLibrary, { EmailImageBlock, EmailMediaAsset } from './EmailMediaLibrary';

export type NewsletterContentBlock = {
  id: string;
  type: 'heading' | 'paragraph' | 'image' | 'cta';
  text?: string;
  label?: string;
  url?: string;
  assetId?: string | null;
  assetVersion?: number;
  alt?: string;
  align?: 'left' | 'center' | 'right';
  href?: string;
  width?: number;
};

export type NewsletterDraft = {
  id?: string;
  name: string;
  creationMode: 'automatic' | 'assisted' | 'manual';
  subject: string;
  preheader: string;
  headline: string;
  segment: string;
  productLinkId: string;
  discountCode: string;
  contentBlocks: NewsletterContentBlock[];
};

type NewsletterEditorProps = {
  draft: NewsletterDraft;
  assets: EmailMediaAsset[];
  onChange: (draft: NewsletterDraft) => void;
  onLibraryChange: () => Promise<void> | void;
  postAction: (body: Record<string, unknown>) => Promise<Record<string, unknown>>;
};

function imageBlocksFromContent(blocks: NewsletterContentBlock[]): EmailImageBlock[] {
  return blocks
    .filter((block) => block.type === 'image')
    .map((block) => ({
      id: block.id,
      assetId: block.assetId,
      assetVersion: block.assetVersion,
      url: block.url || '',
      alt: block.alt || '',
      align: block.align || 'center',
      href: block.href || '',
      width: block.width || 552,
    }));
}

export default function NewsletterEditor({
  draft,
  assets,
  onChange,
  onLibraryChange,
  postAction,
}: NewsletterEditorProps) {
  function updateBlock(id: string, patch: Partial<NewsletterContentBlock>) {
    onChange({
      ...draft,
      contentBlocks: draft.contentBlocks.map((block) => (block.id === id ? { ...block, ...patch } : block)),
    });
  }

  function addBlock(type: NewsletterContentBlock['type']) {
    const id = `${type}-${Date.now()}`;
    const next: NewsletterContentBlock = type === 'cta'
      ? { id, type, label: 'Visit the bookstore', url: 'https://caidenscourage.com/story/books' }
      : type === 'image'
        ? { id, type, url: '', alt: '', align: 'center', width: 552 }
        : { id, type, text: '' };
    onChange({ ...draft, contentBlocks: [...draft.contentBlocks, next] });
  }

  return (
    <div className="adminCustomerEngagement-newsletter">
      <div className="adminCustomerEngagement-form">
        <div className="adminCustomerEngagement-field">
          <label htmlFor="newsletter-name">Edition title</label>
          <input id="newsletter-name" value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value, headline: draft.headline || event.target.value })} />
        </div>
        <div className="adminCustomerEngagement-field">
          <label htmlFor="newsletter-mode">Creation mode</label>
          <input id="newsletter-mode" value={draft.creationMode} readOnly />
        </div>
        <div className="adminCustomerEngagement-field">
          <label htmlFor="newsletter-subject">Subject line</label>
          <input id="newsletter-subject" value={draft.subject} onChange={(event) => onChange({ ...draft, subject: event.target.value })} />
        </div>
        <div className="adminCustomerEngagement-field">
          <label htmlFor="newsletter-preheader">Preheader text</label>
          <input id="newsletter-preheader" value={draft.preheader} onChange={(event) => onChange({ ...draft, preheader: event.target.value })} />
        </div>
        <div className="adminCustomerEngagement-field">
          <label htmlFor="newsletter-headline">Headline</label>
          <input id="newsletter-headline" value={draft.headline} onChange={(event) => onChange({ ...draft, headline: event.target.value })} />
        </div>
        <div className="adminCustomerEngagement-field">
          <label htmlFor="newsletter-segment">Audience</label>
          <select id="newsletter-segment" value={draft.segment} onChange={(event) => onChange({ ...draft, segment: event.target.value })}>
            <option value="consented_adults">Consented adults</option>
            <option value="verified_book_purchaser">Verified book purchasers</option>
            <option value="academy_adult_member">Academy adult members</option>
            <option value="educator">Educators and schools</option>
          </select>
        </div>
        <div className="adminCustomerEngagement-field">
          <label htmlFor="newsletter-link">Product link</label>
          <select id="newsletter-link" value={draft.productLinkId} onChange={(event) => onChange({ ...draft, productLinkId: event.target.value })}>
            <option value="bookstore">Bookstore</option>
            <option value="story">Story</option>
            <option value="academy">Focus Flame Academy</option>
          </select>
        </div>
        <div className="adminCustomerEngagement-field">
          <label htmlFor="newsletter-discount">Promotional code</label>
          <input id="newsletter-discount" value={draft.discountCode} onChange={(event) => onChange({ ...draft, discountCode: event.target.value })} />
        </div>
      </div>
      <p className="adminCustomerEngagement-note">
        Editorial length: {draft.contentBlocks.filter((block) => block.type === 'heading' || block.type === 'paragraph').map((block) => block.text || '').join(' ').trim().split(/\s+/).filter(Boolean).length} words. Automatic editions stay between 75 and 150 words.
      </p>

      {draft.contentBlocks.map((block) => (
        <div key={block.id} className="adminCustomerEngagement-panel adminCustomerEngagement-newsletterBlock">
          <div className="adminCustomerEngagement-panelHead">
            <h3>{block.type === 'cta' ? 'Call to action' : block.type === 'image' ? 'Image block' : block.type === 'heading' ? 'Heading' : 'Body copy'}</h3>
          </div>
          <div className="adminCustomerEngagement-panelBody">
            {block.type === 'heading' || block.type === 'paragraph' ? (
              <div className="adminCustomerEngagement-field">
                <label htmlFor={`block-${block.id}`}>{block.type === 'heading' ? 'Heading' : 'Body copy'}</label>
                {block.type === 'heading' ? (
                  <input id={`block-${block.id}`} value={block.text || ''} onChange={(event) => updateBlock(block.id, { text: event.target.value })} />
                ) : (
                  <textarea id={`block-${block.id}`} value={block.text || ''} onChange={(event) => updateBlock(block.id, { text: event.target.value })} />
                )}
              </div>
            ) : null}
            {block.type === 'cta' ? (
              <div className="adminCustomerEngagement-form adminCustomerEngagement-form--nested">
                <div className="adminCustomerEngagement-field">
                  <label htmlFor={`cta-label-${block.id}`}>Button label</label>
                  <input id={`cta-label-${block.id}`} value={block.label || ''} onChange={(event) => updateBlock(block.id, { label: event.target.value })} />
                </div>
                <div className="adminCustomerEngagement-field">
                  <label htmlFor={`cta-url-${block.id}`}>Destination</label>
                  <input id={`cta-url-${block.id}`} value={block.url || ''} onChange={(event) => updateBlock(block.id, { url: event.target.value })} />
                </div>
              </div>
            ) : null}
            {block.type === 'image' ? (
              <EmailMediaLibrary
                assets={assets}
                blocks={imageBlocksFromContent([block]).filter((image) => image.url)}
                onChange={(images) => {
                  const image = images[0];
                  if (!image) {
                    onChange({ ...draft, contentBlocks: draft.contentBlocks.filter((row) => row.id !== block.id) });
                    return;
                  }
                  updateBlock(block.id, {
                    assetId: image.assetId,
                    assetVersion: image.assetVersion,
                    url: image.url,
                    alt: image.alt,
                    align: image.align,
                    href: image.href,
                    width: image.width,
                  });
                }}
                onLibraryChange={onLibraryChange}
                postAction={postAction}
              />
            ) : null}
            <div className="adminCustomerEngagement-actions">
              <button
                type="button"
                className="adminCustomerEngagement-btn"
                onClick={() => onChange({ ...draft, contentBlocks: draft.contentBlocks.filter((row) => row.id !== block.id) })}
              >
                Remove block
              </button>
            </div>
          </div>
        </div>
      ))}

      <div className="adminCustomerEngagement-actions">
        <button type="button" className="adminCustomerEngagement-btn" onClick={() => addBlock('heading')}>Add heading</button>
        <button type="button" className="adminCustomerEngagement-btn" onClick={() => addBlock('paragraph')}>Add body copy</button>
        <button type="button" className="adminCustomerEngagement-btn" onClick={() => addBlock('image')}>Add image block</button>
        <button type="button" className="adminCustomerEngagement-btn" onClick={() => addBlock('cta')}>Add call to action</button>
      </div>
    </div>
  );
}
