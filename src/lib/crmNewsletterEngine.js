'use strict';

const {
  BRAND,
  brandedEmailHtml,
  escapeHtml,
} = require('./crmEmailDesign');
const {
  defaultImageBlock,
  findAsset,
  publicEmailMediaUrl,
  sanitizeImageBlocks,
  seedAssetById,
} = require('./crmEmailMedia');
const {
  communitySectionForContact,
  kindnessChallengeForWeek,
} = require('./crmCommunityDiscovery');

const BOOKSTORE_PATH = '/story/books';
const HOLIDAY_NOTICE = 'Holiday orders placed this week are expected after Christmas. Delivery before Christmas is not guaranteed.';
const DISCOUNT_NOTICE = 'Code seasonofcourage10 is intended for 10% off eligible adventure bundles after verification. It is not applied automatically.';

const CONTACT_PATH = '/contact';
const CONTACT_EMAIL = 'stills@caidenscourage.com';

const EDITORIAL_EDITIONS = Object.freeze([
  Object.freeze({
    id: 'courage-kindness',
    theme: 'courage_and_kindness',
    subject: 'A quiet kind of courage',
    preheader: 'One small kindness is enough for this week.',
    headline: 'A quiet kind of courage',
    imageId: null,
    paragraphs: [
      'Courage is often quiet. It can be a phone call you have been putting off, a patient answer, or a seat saved for someone who looks unsure. This week, pick one small kindness and do it before the day gets away from you.',
      'If you have a few minutes tonight, call a friend. Ask how they are, and stay with the conversation. Those ordinary moments are how people remember they are not alone.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
  Object.freeze({
    id: 'giving-back',
    theme: 'giving_back',
    subject: 'A simple way to give back',
    preheader: 'Community care can start with one useful hour.',
    headline: 'Giving back, close to home',
    imageId: null,
    paragraphs: [
      'Giving back does not have to be grand. A library shelf, a food drive box, or an hour at a neighborhood cleanup can change the feel of a whole block. If a local opportunity is listed below, check the date and source before you go.',
      'If nothing nearby is confirmed this week, donate a book your family has finished. A story that has already been loved can still find a new reader.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
  Object.freeze({
    id: 'friendship',
    theme: 'friendship',
    subject: 'Make room for a real conversation',
    preheader: 'Friendship grows when someone feels heard.',
    headline: 'Friendship and meaningful connection',
    imageId: 'gallery-interior-spread',
    paragraphs: [
      'Children notice who sits with them, who waits, and who comes back. Adults do too. This week, choose one person and give them your full attention for a few minutes, without a screen in between.',
      'If you are reading together as a family, pause on a page where someone needs a friend. Ask what you would do, then listen to the answer all the way through.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
  Object.freeze({
    id: 'empathy',
    theme: 'empathy_and_inclusion',
    subject: 'Leave a little more room at the table',
    preheader: 'Inclusion can be as simple as making space.',
    headline: 'Empathy and inclusion',
    imageId: null,
    paragraphs: [
      'Empathy starts with noticing. Who is standing at the edge of the group? Who has not been asked a question yet? A small invitation can change the whole afternoon.',
      'Help a neighbor if you can, even in a practical way: carry a bag, share a meal, or check in after a long week. Kindness lands best when it is specific.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
  Object.freeze({
    id: 'reading-creativity',
    theme: 'reading_and_creativity',
    subject: 'Read a little, then make something',
    preheader: 'A shared story can turn into a drawing, a question, or a new idea.',
    headline: 'Reading and creativity',
    imageId: 'gallery-coloring-pages',
    paragraphs: [
      'Set aside twenty quiet minutes to read together as a family. Afterward, invite everyone to draw one scene, invent a new ending, or talk about a character who tried again.',
      'Creativity does not need a perfect result. It needs time, paper, and someone willing to look at the work with interest.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
  Object.freeze({
    id: 'family-activity',
    theme: 'family_activities',
    subject: 'A slow hour at home',
    preheader: 'One simple activity is enough.',
    headline: 'A family activity for this week',
    imageId: 'gallery-workbook-opened',
    paragraphs: [
      'Choose one unhurried hour this week. Put the phones in another room, read together, and let the conversation wander. If younger children want to color or work a maze, sit with them and ask what they notice.',
      'The point is not to finish a project. It is to be in the same room, paying attention to one another.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
  Object.freeze({
    id: 'gratitude',
    theme: 'gratitude_and_generosity',
    subject: 'Name one thing you are grateful for',
    preheader: 'Gratitude is easier to practice out loud.',
    headline: 'Gratitude and generosity',
    imageId: null,
    paragraphs: [
      'At dinner or bedtime, invite each person to name one thing they are grateful for. Keep it ordinary: a warm meal, a friend, a dry coat, a story that made someone laugh.',
      'Then choose one generous act for the week. Share an act of kindness with a neighbor, a teacher, or a friend who has been carrying a lot.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
  Object.freeze({
    id: 'seasonal',
    theme: 'seasonal_reflections',
    subject: 'A quieter week, if you can make one',
    preheader: 'The season can be full. A small pause still counts.',
    headline: 'A seasonal reflection',
    imageId: null,
    paragraphs: [
      'This time of year can fill up quickly. If the calendar is crowded, protect one slower evening. Read together, call a friend, or take a short walk and notice what the neighborhood looks like after dark.',
      'You do not have to make the season perfect. A little rest, a little generosity, and a little attention will do.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
  Object.freeze({
    id: 'creator-note',
    theme: 'creator_message',
    subject: 'A note from me this week',
    preheader: 'Thank you for reading with your family.',
    headline: 'A personal note',
    imageId: 'gallery-hardcover-cover',
    paragraphs: [
      'I started Caiden’s Courage because I wanted children to see that courage can grow in ordinary days: trying again, telling the truth, and looking out for a friend. Thank you for making room for those stories at home.',
      'If your family has a story you would like to share, write to us through the contact page. We read every note. We never publish a submission or a child’s photograph without permission and review.',
    ],
    cta: { label: 'Visit the Caiden’s Courage website', path: '/' },
  }),
]);

const APPROVED_NEWSLETTER_CONTENT = EDITORIAL_EDITIONS;

function editorialWordCount(edition = {}) {
  const text = (edition.contentBlocks || [])
    .filter((block) => block.type === 'heading' || block.type === 'paragraph')
    .map((block) => block.text || '')
    .join(' ');
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function submissionInvitation() {
  return `If your family would like to share a story or photograph, write to us at ${CONTACT_EMAIL} or through the contact page. We never publish a submission or a child’s photograph without permission and moderation.`;
}

function safeText(value, max = 400) {
  const text = String(value || '').trim();
  return text ? text.slice(0, max) : '';
}

function weekKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const utc = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day));
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(values.weekday);
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const monday = new Date(utc + mondayOffset * 24 * 60 * 60 * 1000);
  return monday.toISOString().slice(0, 10);
}

function zonedParts(now, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const read = (type) => parts.find((part) => part.type === type)?.value;
  return {
    year: Number(read('year')),
    month: Number(read('month')),
    day: Number(read('day')),
    weekday: read('weekday'),
    hour: Number(read('hour')),
  };
}

function wednesdayTenAmIso(now = new Date(), timeZone = 'America/Los_Angeles') {
  const target = new Date(now);
  for (let step = 0; step < 10; step += 1) {
    const parts = zonedParts(target, timeZone);
    if (parts.weekday === 'Wed') {
      const guess = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 18, 0, 0));
      for (let hour = 0; hour < 24; hour += 1) {
        const candidate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, hour, 0, 0));
        const local = zonedParts(candidate, timeZone);
        if (local.weekday === 'Wed' && local.hour === 10 && local.day === parts.day) {
          return candidate.toISOString();
        }
      }
      return guess.toISOString();
    }
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return now.toISOString();
}

function defaultNewsletterConfig() {
  return {
    seriesName: 'The Courage Chronicle',
    generationMode: 'draft',
    publishingMode: false,
    editorialFocus: 'community',
    creationModes: ['automatic', 'assisted', 'manual'],
    cadence: {
      weekday: 'Wednesday',
      hour: 10,
      timezoneMode: 'recipient',
    },
  };
}

function imageBlockFromAsset(assetId, mediaLibrary, origin, extras = {}) {
  const seed = seedAssetById(assetId);
  const asset = findAsset(mediaLibrary, assetId);
  const version = asset?.currentVersion || 1;
  return {
    id: extras.id || `${assetId}-image`,
    type: 'image',
    assetId,
    assetVersion: version,
    url: asset ? publicEmailMediaUrl(assetId, version, origin || BRAND.site) : `${BRAND.site}${seed?.sourcePath || ''}`,
    alt: extras.alt || asset?.alt || seed?.alt || '',
    align: extras.align || 'center',
    href: extras.href || '',
    width: extras.width || 552,
  };
}

function approvedImageBlocks(mediaLibrary, origin) {
  return sanitizeImageBlocks(
    EDITORIAL_EDITIONS.filter((item) => item.imageId).map((item, index) => imageBlockFromAsset(item.imageId, mediaLibrary, origin, { id: `auto-image-${index + 1}` })),
    mediaLibrary,
    origin || BRAND.site,
    'courage_chronicle',
  );
}

function seasonOfCourageEdition(now = new Date(), mediaLibrary, origin) {
  const cover = imageBlockFromAsset('gallery-hardcover-cover', mediaLibrary, origin, {
    id: 'season-cover',
    href: `${BRAND.site}${BOOKSTORE_PATH}`,
  });
  const workbook = imageBlockFromAsset('gallery-workbook-cover', mediaLibrary, origin, {
    id: 'season-workbook',
    href: `${BRAND.site}${BOOKSTORE_PATH}`,
  });
  const opened = imageBlockFromAsset('gallery-workbook-opened', mediaLibrary, origin, {
    id: 'season-workbook-opened',
  });
  return {
    name: 'Season of Courage',
    editionTitle: 'Season of Courage',
    headline: 'Season of Courage',
    kind: 'newsletter',
    creationMode: 'manual',
    customEdition: true,
    seriesName: 'The Courage Chronicle',
    weekKey: weekKey(now),
    segment: 'consented_adults',
    subject: 'This Season, Give the Gift of Courage',
    preheader: 'Celebrate the Season of Courage with 10% off our adventure bundles.',
    productLinkId: 'bookstore',
    discountCode: 'seasonofcourage10',
    discountNote: DISCOUNT_NOTICE,
    holidayNotice: HOLIDAY_NOTICE,
    intro: 'This Season of Courage, families and educators can share Caiden Vale and the Focus Flame with the Courage Companion Activity Workbook.',
    body: 'The current graphic novel and companion workbook are featured with approved bookstore imagery.',
    contentBlocks: [
      { id: 'season-h1', type: 'heading', text: 'Season of Courage' },
      { id: 'season-p1', type: 'paragraph', text: 'This season, give the gift of courage with Caiden Vale and the Focus Flame and the Courage Companion Activity Workbook.' },
      cover,
      { id: 'season-p2', type: 'paragraph', text: 'The graphic novel and companion workbook are available from the bookstore for families, educators, and gift-givers.' },
      workbook,
      opened,
      { id: 'season-p3', type: 'paragraph', text: DISCOUNT_NOTICE },
      { id: 'season-p4', type: 'paragraph', text: HOLIDAY_NOTICE },
      { id: 'season-cta', type: 'cta', label: 'Visit the bookstore', url: `${BRAND.site}${BOOKSTORE_PATH}` },
    ],
    imageBlocks: [cover, workbook, opened],
    ctas: [{ label: 'Visit the bookstore', url: `${BRAND.site}${BOOKSTORE_PATH}` }],
    reviewed: false,
    status: 'Draft',
    weekKey: '2026-12-21',
    plannedSendAt: '2026-12-23T18:00:00.000Z',
    cadenceNote: 'Wednesday, December 23, 2026 at 10:00 a.m. recipient local time',
  };
}

function weekOffsetFromDate(now = new Date()) {
  const key = weekKey(now);
  return Math.floor(Date.parse(`${key}T00:00:00Z`) / (7 * 24 * 60 * 60 * 1000));
}

function assembleAutomaticEdition(now = new Date(), mediaLibrary, origin, weekOffset) {
  const offset = Number.isFinite(weekOffset) ? weekOffset : weekOffsetFromDate(now);
  const edition = EDITORIAL_EDITIONS[Math.abs(offset) % EDITORIAL_EDITIONS.length];
  const challenge = kindnessChallengeForWeek(offset);
  const contentBlocks = [
    { id: 'auto-h1', type: 'heading', text: edition.headline },
    ...edition.paragraphs.map((text, index) => ({ id: `auto-p-${index + 1}`, type: 'paragraph', text })),
  ];
  if (edition.imageId) {
    contentBlocks.push(imageBlockFromAsset(edition.imageId, mediaLibrary, origin, { id: 'auto-image-1' }));
  }
  contentBlocks.push({ id: 'auto-kindness', type: 'paragraph', text: `${challenge.title}: ${challenge.body}` });
  contentBlocks.push({ id: 'auto-submit', type: 'paragraph', text: submissionInvitation() });
  contentBlocks.push({
    id: 'auto-cta',
    type: 'cta',
    label: edition.cta.label,
    url: `${BRAND.site}${edition.cta.path}`,
  });
  const assembled = {
    name: `The Courage Chronicle · ${weekKey(now)}`,
    editionTitle: 'The Courage Chronicle',
    headline: edition.headline,
    kind: 'newsletter',
    creationMode: 'automatic',
    customEdition: false,
    autoGenerated: true,
    seriesName: 'The Courage Chronicle',
    weekKey: weekKey(now),
    segment: 'consented_adults',
    subject: edition.subject,
    preheader: edition.preheader,
    productLinkId: 'story',
    discountCode: '',
    theme: edition.theme,
    editorialKind: 'evergreen',
    includeLocalizedRecommendations: true,
    allowLocalizedRecommendations: false,
    requiresEditorialReview: false,
    intro: edition.paragraphs[0],
    body: edition.paragraphs.join(' '),
    contentBlocks,
    imageBlocks: edition.imageId ? [imageBlockFromAsset(edition.imageId, mediaLibrary, origin, { id: 'auto-image-1' })] : [],
    ctas: [{ label: edition.cta.label, url: `${BRAND.site}${edition.cta.path}` }],
    reviewed: false,
    status: 'Draft',
    preapprovedContent: true,
    textOnly: !edition.imageId,
    plannedSendAt: wednesdayTenAmIso(now),
    cadenceNote: 'Wednesday at 10:00 a.m. recipient local time',
  };
  assembled.wordCount = editorialWordCount(assembled);
  return assembled;
}

function assembleAssistedEdition(now = new Date(), mediaLibrary, origin) {
  const automatic = assembleAutomaticEdition(now, mediaLibrary, origin, 1);
  return {
    ...automatic,
    name: `Assisted Courage Chronicle · ${weekKey(now)}`,
    creationMode: 'assisted',
    autoGenerated: false,
    customEdition: true,
    subject: 'A Courage Chronicle draft for your review',
    preheader: 'Review this week’s community letter before scheduling.',
    editorialKind: 'evergreen',
  };
}

function emptyManualEdition(now = new Date()) {
  return {
    name: 'Untitled newsletter',
    editionTitle: '',
    headline: '',
    kind: 'newsletter',
    creationMode: 'manual',
    customEdition: true,
    seriesName: 'The Courage Chronicle',
    weekKey: weekKey(now),
    segment: 'consented_adults',
    subject: '',
    preheader: '',
    productLinkId: 'bookstore',
    discountCode: '',
    intro: '',
    body: '',
    contentBlocks: [
      { id: 'manual-h1', type: 'heading', text: '' },
      { id: 'manual-p1', type: 'paragraph', text: '' },
    ],
    imageBlocks: [],
    ctas: [{ label: 'Visit the bookstore', url: `${BRAND.site}${BOOKSTORE_PATH}` }],
    reviewed: false,
    status: 'Draft',
  };
}

function sanitizeContentBlocks(blocks, mediaLibrary, origin) {
  if (!Array.isArray(blocks)) return [];
  return blocks.slice(0, 16).map((block, index) => {
    const id = safeText(block?.id, 80) || `block-${index + 1}`;
    if (block?.type === 'image') {
      const [image] = sanitizeImageBlocks([block], mediaLibrary, origin || BRAND.site, 'courage_chronicle');
      return { ...image, id, type: 'image' };
    }
    if (block?.type === 'cta') {
      return {
        id,
        type: 'cta',
        label: safeText(block.label, 80),
        url: safeText(block.url, 240),
      };
    }
    if (block?.type === 'heading') {
      return { id, type: 'heading', text: safeText(block.text, 140) };
    }
    return { id, type: 'paragraph', text: safeText(block.text, 800) };
  }).filter((block) => block.type === 'image' || block.type === 'cta' || block.text);
}

function newsletterParagraphs(edition) {
  const fromBlocks = (edition.contentBlocks || [])
    .filter((block) => block.type === 'paragraph' || block.type === 'heading')
    .map((block) => escapeHtml(block.text || ''));
  if (fromBlocks.length) return fromBlocks;
  return [edition.intro, edition.body, edition.discountNote, edition.holidayNotice]
    .filter(Boolean)
    .map((paragraph) => escapeHtml(paragraph));
}

function renderNewsletter(edition = {}, contact = {}, { mediaLibrary, origin, templateOverrides, store, now } = {}) {
  const override = templateOverrides?.courage_chronicle || {};
  let contentBlocks = sanitizeContentBlocks(
    edition.contentBlocks || override.contentBlocks,
    mediaLibrary,
    origin,
  );
  if (edition.includeLocalizedRecommendations === true) {
    const section = communitySectionForContact(contact, store, now || new Date(), {
      allowLocalized: edition.allowLocalizedRecommendations === true,
    });
    const alreadyPresent = contentBlocks.some((block) => block.id === 'community-section' || block.id === 'auto-kindness');
    if (section.type === 'verified_opportunity' || !alreadyPresent) {
      const insertAt = Math.max(0, contentBlocks.findIndex((block) => block.type === 'cta'));
      const communityBlocks = [
        { id: 'community-heading', type: 'heading', text: section.heading },
        { id: 'community-section', type: 'paragraph', text: section.url ? `${section.body} ${section.url}` : section.body },
      ];
      if (insertAt >= 0) contentBlocks = [...contentBlocks.slice(0, insertAt), ...communityBlocks, ...contentBlocks.slice(insertAt)];
      else contentBlocks = [...contentBlocks, ...communityBlocks];
    }
  }
  const imageBlocks = contentBlocks.filter((block) => block.type === 'image');
  const fallbackImages = imageBlocks.length
    ? imageBlocks
    : sanitizeImageBlocks(edition.imageBlocks, mediaLibrary, origin || BRAND.site, 'courage_chronicle');
  const headline = safeText(edition.headline || edition.editionTitle || override.headline, 140) || 'The Courage Chronicle';
  const subject = safeText(edition.subject || override.subject, 140) || 'The Courage Chronicle';
  const preheader = safeText(edition.preheader || override.preheader, 180) || '';
  const ctas = Array.isArray(edition.ctas) && edition.ctas.length
    ? edition.ctas
    : contentBlocks.filter((block) => block.type === 'cta');
  const html = brandedEmailHtml({
    preheader,
    title: headline,
    greeting: 'Hi {{firstName}},',
    paragraphs: newsletterParagraphs({ ...edition, contentBlocks }),
    imageBlocks: fallbackImages,
    contentBlocks: contentBlocks.length ? contentBlocks : undefined,
    ctaLabel: contentBlocks.length ? undefined : (ctas[0]?.label || 'Visit the bookstore'),
    ctaUrl: contentBlocks.length ? undefined : (ctas[0]?.url || `${BRAND.site}${BOOKSTORE_PATH}`),
    ctas: contentBlocks.length ? undefined : ctas.slice(1),
    unsubscribeUrl: `${BRAND.site}/.netlify/functions/engagement-unsubscribe?token={{unsubscribeToken}}`,
    transactional: false,
  });
  const firstName = contact.firstName || 'Friend';
  const renderedHtml = String(html).replace(/\{\{firstName\}\}/g, escapeHtml(firstName));
  const textLines = [
    `Hi ${firstName},`,
    '',
    headline,
    '',
    ...((contentBlocks.length ? contentBlocks : []).flatMap((block) => {
      if (block.type === 'cta') return [`${block.label}: ${block.url}`];
      if (block.type === 'image') return [];
      return [block.text];
    })),
    '',
    'Unsubscribe: {{unsubscribeUrl}}',
  ];
  return {
    id: edition.id || 'courage_chronicle',
    name: edition.name || edition.editionTitle || 'The Courage Chronicle',
    subject,
    preheader,
    title: headline,
    headline,
    contentBlocks,
    imageBlocks: fallbackImages,
    html: origin ? renderedHtml.split(BRAND.site).join(String(origin).replace(/\/$/, '')) : renderedHtml,
    text: textLines.join('\n'),
    classification: 'marketing',
    essential: false,
  };
}

function campaignsForWeek(store, key) {
  return (store.campaigns || []).filter((campaign) => campaign.kind === 'newsletter' && campaign.weekKey === key);
}

function customNewsletterForWeek(store, key) {
  return campaignsForWeek(store, key).find((campaign) => (
    campaign.customEdition === true
    && campaign.status !== 'Completed'
    && !campaign.cancelledAt
  ));
}

function newsletterAlreadyDelivered(store, key) {
  return (store.campaigns || []).some((campaign) => (
    campaign.kind === 'newsletter' && (campaign.deliveredWeekKeys || []).includes(key)
  ));
}

function suppressAutomaticEdition(store, key, reason) {
  for (const campaign of campaignsForWeek(store, key)) {
    if (campaign.creationMode === 'automatic' && campaign.status !== 'Completed') {
      campaign.status = 'Suppressed';
      campaign.suppressedReason = reason;
    }
  }
}

function createNewsletterEdition(store, input, now = new Date()) {
  store.campaigns = store.campaigns || [];
  store.newsletterConfig = store.newsletterConfig || defaultNewsletterConfig();
  const mode = ['automatic', 'assisted', 'manual'].includes(input.creationMode) ? input.creationMode : 'manual';
  const base = mode === 'automatic'
    ? assembleAutomaticEdition(now, store.emailMedia)
    : mode === 'assisted'
      ? assembleAssistedEdition(now, store.emailMedia)
      : emptyManualEdition(now);
  const campaign = {
    id: input.id || `campaign-${store.campaigns.length + 1}`,
    ...base,
    ...input,
    kind: 'newsletter',
    creationMode: mode,
    weekKey: input.weekKey || weekKey(now),
    status: 'Draft',
    reviewed: false,
    contentBlocks: sanitizeContentBlocks(input.contentBlocks || base.contentBlocks, store.emailMedia),
    createdAt: now.toISOString(),
    history: [],
    deliveredImageUrls: [],
    recurrence: 'weekly',
  };
  campaign.imageBlocks = (campaign.contentBlocks || []).filter((block) => block.type === 'image');
  store.campaigns.push(campaign);
  if (campaign.customEdition) {
    suppressAutomaticEdition(store, campaign.weekKey, 'custom_newsletter_scheduled_or_created');
  }
  return { ok: true, campaign };
}

function updateNewsletterEdition(store, campaignId, input, now = new Date()) {
  const campaign = (store.campaigns || []).find((row) => row.id === campaignId);
  if (!campaign) return { ok: false, error: 'campaign_not_found' };
  const fields = [
    'name', 'editionTitle', 'headline', 'subject', 'preheader', 'segment', 'productLinkId',
    'discountCode', 'discountNote', 'holidayNotice', 'intro', 'body', 'creationMode',
  ];
  for (const field of fields) {
    if (input[field] != null) campaign[field] = input[field];
  }
  if (Array.isArray(input.contentBlocks)) {
    campaign.contentBlocks = sanitizeContentBlocks(input.contentBlocks, store.emailMedia);
    campaign.imageBlocks = campaign.contentBlocks.filter((block) => block.type === 'image');
  }
  if (Array.isArray(input.imageBlocks)) campaign.imageBlocks = input.imageBlocks;
  if (Array.isArray(input.ctas)) campaign.ctas = input.ctas;
  campaign.updatedAt = now.toISOString();
  campaign.reviewed = false;
  campaign.allowLocalizedRecommendations = false;
  if (campaign.discountCode) {
    campaign.requiresEditorialReview = true;
    campaign.preapprovedContent = false;
    campaign.editorialKind = 'promotional';
  }
  if (campaign.status === 'Scheduled') campaign.status = 'Draft';
  return { ok: true, campaign };
}

function duplicateNewsletterEdition(store, campaignId, now = new Date()) {
  const campaign = (store.campaigns || []).find((row) => row.id === campaignId);
  if (!campaign) return { ok: false, error: 'campaign_not_found' };
  const copy = {
    ...JSON.parse(JSON.stringify(campaign)),
    id: `campaign-${store.campaigns.length + 1}`,
    name: `${campaign.name} copy`,
    status: 'Draft',
    reviewed: false,
    scheduledFor: null,
    cancelledAt: null,
    createdAt: now.toISOString(),
    history: [],
    deliveredImageUrls: [],
  };
  store.campaigns.push(copy);
  return { ok: true, campaign: copy };
}

function generateAutomaticNewsletter(store, now = new Date()) {
  store.newsletterConfig = store.newsletterConfig || defaultNewsletterConfig();
  const key = weekKey(now);
  if (newsletterAlreadyDelivered(store, key)) {
    return { ok: false, error: 'duplicate_weekly_delivery', weekKey: key };
  }
  const custom = customNewsletterForWeek(store, key);
  if (custom) {
    suppressAutomaticEdition(store, key, 'custom_newsletter_for_week');
    return { ok: true, suppressed: true, reason: 'custom_newsletter_for_week', campaign: custom, weekKey: key };
  }
  const existing = campaignsForWeek(store, key).find((campaign) => campaign.creationMode === 'automatic' && campaign.status !== 'Completed' && campaign.status !== 'Suppressed');
  if (existing) {
    if ((store.communityOpportunities || []).some((row) => row.status === 'pending_review')) {
      existing.requiresEditorialReview = true;
      existing.preapprovedContent = false;
    }
    maybePublishAutomaticEdition(store, existing, now);
    return { ok: true, campaign: existing, existed: true, weekKey: key, publishingMode: store.newsletterConfig.publishingMode === true };
  }
  const created = createNewsletterEdition(store, {
    ...assembleAutomaticEdition(now, store.emailMedia),
    creationMode: 'automatic',
    customEdition: false,
  }, now);
  if ((store.communityOpportunities || []).some((row) => row.status === 'pending_review')) {
    created.campaign.requiresEditorialReview = true;
    created.campaign.preapprovedContent = false;
  }
  maybePublishAutomaticEdition(store, created.campaign, now);
  return { ok: true, campaign: created.campaign, weekKey: key, publishingMode: store.newsletterConfig.publishingMode === true };
}

function maybePublishAutomaticEdition(store, campaign, now) {
  if (!campaign || campaign.creationMode !== 'automatic') return campaign;
  if (store.newsletterConfig?.publishingMode !== true) return campaign;
  if (campaign.preapprovedContent !== true) return campaign;
  if (campaign.discountCode) return campaign;
  if (campaign.requiresEditorialReview === true) return campaign;
  if (campaign.editorialKind && campaign.editorialKind !== 'evergreen') return campaign;
  if ((store.communityOpportunities || []).some((row) => row.status === 'pending_review')) return campaign;
  campaign.reviewed = true;
  campaign.allowLocalizedRecommendations = false;
  campaign.status = 'Scheduled';
  campaign.scheduledFor = campaign.scheduledFor || now.toISOString();
  return campaign;
}

function seedSeasonOfCourage(store, now = new Date()) {
  store.campaigns = store.campaigns || [];
  store.newsletterConfig = store.newsletterConfig || defaultNewsletterConfig();
  if (store.campaigns.some((campaign) => campaign.name === 'Season of Courage')) {
    return store.campaigns.find((campaign) => campaign.name === 'Season of Courage');
  }
  const created = createNewsletterEdition(store, seasonOfCourageEdition(now, store.emailMedia), now);
  created.campaign.id = 'newsletter-season-of-courage';
  created.campaign.weekKey = '2026-12-21';
  created.campaign.plannedSendAt = '2026-12-23T18:00:00.000Z';
  created.campaign.cadenceNote = 'Wednesday, December 23, 2026 at 10:00 a.m. recipient local time';
  created.campaign.status = 'Draft';
  created.campaign.reviewed = false;
  return created.campaign;
}

function setNewsletterPublishingMode(store, enabled) {
  store.newsletterConfig = store.newsletterConfig || defaultNewsletterConfig();
  store.newsletterConfig.publishingMode = enabled === true;
  store.newsletterConfig.generationMode = enabled === true ? 'publish' : 'draft';
  return store.newsletterConfig;
}

module.exports = {
  APPROVED_NEWSLETTER_CONTENT,
  BOOKSTORE_PATH,
  CONTACT_EMAIL,
  CONTACT_PATH,
  DISCOUNT_NOTICE,
  EDITORIAL_EDITIONS,
  HOLIDAY_NOTICE,
  editorialWordCount,
  assembleAssistedEdition,
  assembleAutomaticEdition,
  createNewsletterEdition,
  customNewsletterForWeek,
  defaultNewsletterConfig,
  duplicateNewsletterEdition,
  emptyManualEdition,
  generateAutomaticNewsletter,
  newsletterAlreadyDelivered,
  renderNewsletter,
  wednesdayTenAmIso,
  sanitizeContentBlocks,
  seasonOfCourageEdition,
  seedSeasonOfCourage,
  setNewsletterPublishingMode,
  suppressAutomaticEdition,
  updateNewsletterEdition,
  weekKey,
};
