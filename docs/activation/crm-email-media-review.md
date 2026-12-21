# Email Media Library review package

This package stays on `crm/phase-2-engagement`. Production is unchanged. Do not apply migrations, deploy, enable live sends, or email customers until a separate approval.

## Initial gallery

The library is seeded only with the six current high-resolution bookstore preview images used by production `/story/books`:

- `/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp`
- `/images/Caiden-vale-book/BookPreview_CaidenVale/2_bookslide_opened_2.webp`
- `/images/Caiden-vale-book/BookPreview_CaidenVale/3_workbook_video.webp`
- `/images/Caiden-vale-book/BookPreview_CaidenVale/4_coloring_pages_mobile.webp`
- `/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp`
- `/images/Caiden-vale-book/BookPreview_CaidenVale/6_slide_mobile.webp`

Student imagery, protected curriculum, and the rest of the website image collection are excluded.

## Storage

Isolated preview stores originals and email-optimized copies in a dedicated local directory. Proposed production storage is a new public bucket, `email-marketing-assets`, documented in `docs/activation/crm-email-media.sql`. Existing private buckets are unchanged.

Delivered image URLs use `/.netlify/functions/email-media-asset?assetId=&version=`. Those URLs are public, do not expire, and keep serving archived or replaced versions.

## Activation still required

1. Review the isolated Templates and Campaigns image selector.
2. Approve the dedicated public email-media bucket and tables.
3. Keep `ENGAGEMENT_EMAILS_ENABLED` and `CRM_MARKETING_SENDS_ACTIVATED` off until a later approval.
