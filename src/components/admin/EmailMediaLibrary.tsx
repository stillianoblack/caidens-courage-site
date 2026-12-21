import React, { useMemo, useState } from 'react';

export type EmailMediaAsset = {
  id: string;
  name: string;
  alt: string;
  archived?: boolean;
  currentVersion?: number;
  previewUrl: string;
  emailBytes?: number | null;
};

export type EmailImageBlock = {
  id: string;
  assetId?: string | null;
  assetVersion?: number;
  url: string;
  alt: string;
  align: 'left' | 'center' | 'right';
  href?: string;
  width?: number;
};

type EmailMediaLibraryProps = {
  assets: EmailMediaAsset[];
  blocks: EmailImageBlock[];
  onChange: (blocks: EmailImageBlock[]) => void;
  onLibraryChange: () => Promise<void> | void;
  postAction: (body: Record<string, unknown>) => Promise<Record<string, unknown>>;
};

function formatBytes(value?: number | null) {
  if (!value) return '—';
  if (value < 1024) return `${value} B`;
  return `${Math.round(value / 1024)} KB`;
}

async function fileToBase64(file: File) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

export default function EmailMediaLibrary({
  assets,
  blocks,
  onChange,
  onLibraryChange,
  postAction,
}: EmailMediaLibraryProps) {
  const [open, setOpen] = useState(false);
  const [targetBlockId, setTargetBlockId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { name: string; alt: string }>>({});
  const activeAssets = useMemo(() => assets.filter((asset) => asset.archived !== true), [assets]);

  function openSelector(blockId?: string) {
    setTargetBlockId(blockId || null);
    setOpen(true);
    setMessage(null);
  }

  function applyAsset(asset: EmailMediaAsset) {
    if (targetBlockId) {
      onChange(blocks.map((block) => (
        block.id === targetBlockId
          ? {
            ...block,
            assetId: asset.id,
            assetVersion: asset.currentVersion || 1,
            url: asset.previewUrl,
            alt: block.alt || asset.alt,
          }
          : block
      )));
    } else {
      onChange([
        ...blocks,
        {
          id: `image-${Date.now()}`,
          assetId: asset.id,
          assetVersion: asset.currentVersion || 1,
          url: asset.previewUrl,
          alt: asset.alt,
          align: 'center',
          href: '',
          width: 552,
        },
      ]);
    }
    setOpen(false);
  }

  async function handleUpload(file: File | undefined, replaceAssetId?: string) {
    if (!file) return;
    setMessage(null);
    try {
      const dataBase64 = await fileToBase64(file);
      await postAction({
        action: replaceAssetId ? 'replace_media' : 'upload_media',
        assetId: replaceAssetId,
        filename: file.name,
        contentType: file.type,
        dataBase64,
        name: file.name.replace(/\.[^.]+$/, ''),
        alt: file.name.replace(/\.[^.]+$/, ''),
      });
      await onLibraryChange();
      setMessage(replaceAssetId ? 'Image replaced. Earlier versions remain available for previously saved emails.' : 'Image added to the gallery.');
    } catch {
      setMessage('The image could not be uploaded. Use a JPEG, PNG, or WebP file under 5 MB.');
    }
  }

  async function saveAsset(asset: EmailMediaAsset) {
    const draft = drafts[asset.id] || { name: asset.name, alt: asset.alt };
    await postAction({ action: 'update_media', assetId: asset.id, name: draft.name, alt: draft.alt });
    await onLibraryChange();
    setMessage('Image name and alternative text saved.');
  }

  async function archiveAsset(asset: EmailMediaAsset) {
    await postAction({ action: asset.archived ? 'restore_media' : 'archive_media', assetId: asset.id });
    await onLibraryChange();
    setMessage(asset.archived ? 'Image restored to the gallery.' : 'Image archived. Previously saved email URLs stay available.');
  }

  return (
    <div className="adminCustomerEngagement-media">
      <div className="adminCustomerEngagement-mediaBlocks">
        {blocks.map((block) => (
          <div key={block.id} className="adminCustomerEngagement-mediaBlock">
            <img src={block.url} alt={block.alt} className="adminCustomerEngagement-mediaThumb" />
            <div className="adminCustomerEngagement-form adminCustomerEngagement-form--nested">
              <div className="adminCustomerEngagement-field">
                <label htmlFor={`alt-${block.id}`}>Alternative text</label>
                <input
                  id={`alt-${block.id}`}
                  value={block.alt}
                  onChange={(event) => onChange(blocks.map((row) => (row.id === block.id ? { ...row, alt: event.target.value } : row)))}
                />
              </div>
              <div className="adminCustomerEngagement-field">
                <label htmlFor={`align-${block.id}`}>Alignment</label>
                <select
                  id={`align-${block.id}`}
                  value={block.align}
                  onChange={(event) => onChange(blocks.map((row) => (row.id === block.id ? { ...row, align: event.target.value as EmailImageBlock['align'] } : row)))}
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
              <div className="adminCustomerEngagement-field">
                <label htmlFor={`href-${block.id}`}>Destination link</label>
                <input
                  id={`href-${block.id}`}
                  value={block.href || ''}
                  placeholder="https://caidenscourage.com/bookstore"
                  onChange={(event) => onChange(blocks.map((row) => (row.id === block.id ? { ...row, href: event.target.value } : row)))}
                />
              </div>
              <div className="adminCustomerEngagement-field">
                <label htmlFor={`width-${block.id}`}>Display width</label>
                <input
                  id={`width-${block.id}`}
                  type="number"
                  min={120}
                  max={552}
                  value={block.width || 552}
                  onChange={(event) => onChange(blocks.map((row) => (row.id === block.id ? { ...row, width: Number(event.target.value) } : row)))}
                />
              </div>
              <div className="adminCustomerEngagement-field--full adminCustomerEngagement-actions">
                <button type="button" className="adminCustomerEngagement-btn" onClick={() => openSelector(block.id)}>Replace image</button>
                <button type="button" className="adminCustomerEngagement-btn" onClick={() => onChange(blocks.filter((row) => row.id !== block.id))}>Remove image</button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="adminCustomerEngagement-actions">
        <button type="button" className="adminCustomerEngagement-btn" onClick={() => openSelector()}>Add image block</button>
        <button type="button" className="adminCustomerEngagement-btn" onClick={() => openSelector(blocks[0]?.id)}>Choose from Email Media Library</button>
      </div>

      {open ? (
        <div className="adminCustomerEngagement-panel adminCustomerEngagement-mediaLibrary" role="dialog" aria-label="Email Media Library">
          <div className="adminCustomerEngagement-panelHead">
            <h3>Email Media Library</h3>
          </div>
          <div className="adminCustomerEngagement-panelBody">
            <p className="adminCustomerEngagement-note">
              Approved public email images only. Uploads stay in dedicated email-media storage.
            </p>
            <div className="adminCustomerEngagement-actions">
              <label className="adminCustomerEngagement-btn">
                Add to Gallery
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(event) => {
                    void handleUpload(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
              <button type="button" className="adminCustomerEngagement-btn" onClick={() => setOpen(false)}>Close</button>
            </div>
            {message ? <p className="adminCustomerEngagement-status" role="status">{message}</p> : null}
            <div className="adminCustomerEngagement-mediaGrid">
              {assets.map((asset) => (
                <article key={asset.id} className={`adminCustomerEngagement-mediaCard${asset.archived ? ' is-archived' : ''}`}>
                  <img src={asset.previewUrl} alt={asset.alt} />
                  <div className="adminCustomerEngagement-field">
                    <label htmlFor={`media-name-${asset.id}`}>Name</label>
                    <input
                      id={`media-name-${asset.id}`}
                      value={drafts[asset.id]?.name ?? asset.name}
                      onChange={(event) => setDrafts({
                        ...drafts,
                        [asset.id]: { name: event.target.value, alt: drafts[asset.id]?.alt ?? asset.alt },
                      })}
                    />
                  </div>
                  <div className="adminCustomerEngagement-field">
                    <label htmlFor={`media-alt-${asset.id}`}>Alternative text</label>
                    <input
                      id={`media-alt-${asset.id}`}
                      value={drafts[asset.id]?.alt ?? asset.alt}
                      onChange={(event) => setDrafts({
                        ...drafts,
                        [asset.id]: { name: drafts[asset.id]?.name ?? asset.name, alt: event.target.value },
                      })}
                    />
                  </div>
                  <p className="adminCustomerEngagement-note">{formatBytes(asset.emailBytes)} email version{asset.archived ? ' · Archived' : ''}</p>
                  <div className="adminCustomerEngagement-actions">
                    {asset.archived ? null : (
                      <button type="button" className="adminCustomerEngagement-btn adminCustomerEngagement-btn--primary" onClick={() => applyAsset(asset)}>Select</button>
                    )}
                    <button type="button" className="adminCustomerEngagement-btn" onClick={() => void saveAsset(asset)}>Save details</button>
                    <label className="adminCustomerEngagement-btn">
                      Replace file
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                        onChange={(event) => {
                          void handleUpload(event.target.files?.[0], asset.id);
                          event.target.value = '';
                        }}
                      />
                    </label>
                    <button type="button" className="adminCustomerEngagement-btn" onClick={() => void archiveAsset(asset)}>
                      {asset.archived ? 'Restore' : 'Archive'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            {activeAssets.length === 0 ? <p className="adminCustomerEngagement-note">No active gallery images.</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
