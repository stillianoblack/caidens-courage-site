import React, { useEffect, useMemo, useRef, useState } from 'react';
import { browserRuntimeHeaders } from '../../../lib/supabaseRuntimeContext';
import EmailMediaLibrary, { EmailImageBlock, EmailMediaAsset } from '../EmailMediaLibrary';
import NewsletterEditor, { NewsletterContentBlock, NewsletterDraft } from '../NewsletterEditor';
import '../admin-customer-engagement.css';

type Metric = {
  value: number | null;
  display: string;
  source: string;
  available: boolean;
};

type Analytics = Record<string, Metric>;

type Contact = {
  id: string;
  email: string;
  firstName: string;
  classification: string;
  organizationName?: string | null;
  source?: string;
  notes?: string;
  zipCode?: string;
  communityRecommendationsOptIn?: boolean;
  marketingConsent?: boolean;
  consentDocumentedAt?: string | null;
  recommendedJourney?: string | null;
  verifiedPurchase?: boolean;
  academyActivatedAt?: string | null;
  lastActivityAt?: string | null;
  unsubscribedAt?: string | null;
  purchaseHistory?: Array<{ productKey: string; status: string; verified: boolean }>;
  isChild?: boolean;
  status?: string;
};

type Organization = {
  id: string;
  name: string;
  kind: string;
  contactCount?: number;
  notes?: string;
};

type GrowthProspect = {
  id: string;
  organizationName: string;
  location: string;
  state: string;
  website: string;
  contactEmail: string;
  contactRole: string;
  sourceUrl: string;
  category: string;
  partnershipOpportunity: string;
  relevance: string;
  recommendedAction: string;
  recommendedOutreachMessage?: string;
  status: string;
  discoveredAt: string;
  priority?: boolean;
  outreachDraft?: { subject?: string; body?: string; ctaLabel?: string; approved?: boolean; sent?: boolean };
};

type GrowthSnapshot = {
  prospects: GrowthProspect[];
  stages: string[];
  categories: string[];
  analytics: Analytics;
  report?: {
    generatedAt?: string;
    newOpportunities?: number;
    recommendedPriorities?: Array<{ organizationName: string; state: string; status: string; recommendedAction: string }>;
    fabricated?: boolean;
  } | null;
  revenueJourneys?: Array<{ id: string; name: string; status: string }>;
  starterKit?: { name: string; status: string; requiresAdultOptIn?: boolean };
  config?: { nationwide?: boolean; liveDiscovery?: boolean; liveOutreach?: boolean; priorityStates?: string[] };
};

type Journey = {
  id: string;
  name: string;
  classification: string;
  trigger: string;
  status?: string;
};

type Template = {
  id: string;
  subject: string;
  preheader?: string;
  preview: string;
  text: string;
  html?: string;
  classification: string;
  imageBlocks?: EmailImageBlock[];
};

type Activity = {
  id: string;
  type: string;
  at: string;
  detail: string;
};

type QueueJob = {
  id: string;
  email: string;
  journeyId: string;
  status: string;
  scheduledFor?: string;
};

type Campaign = {
  id: string;
  name: string;
  kind: string;
  status: string;
  segment: string;
  subject: string;
  preheader?: string;
  reviewed?: boolean;
  scheduledFor?: string | null;
  discountCode?: string;
  imageId?: string;
  imageBlocks?: EmailImageBlock[];
  productLinkId?: string;
  creationMode?: 'automatic' | 'assisted' | 'manual';
  headline?: string;
  editionTitle?: string;
  contentBlocks?: NewsletterContentBlock[];
  weekKey?: string;
};

type SchedulerHealth = {
  lastSuccessfulRun?: string | null;
  nextScheduledRun?: string | null;
  pending?: number;
  failed?: number;
  suppressed?: number;
  emergencyStop?: boolean;
};

const SUBTABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'organizations', label: 'Organizations' },
  { id: 'growth', label: 'Growth Intelligence' },
  { id: 'automations', label: 'Automations' },
  { id: 'campaigns', label: 'Campaigns' },
  { id: 'templates', label: 'Templates' },
  { id: 'activity', label: 'Activity' },
] as const;

type Subtab = typeof SUBTABS[number]['id'];

const METRIC_LABELS: Array<{ key: string; label: string }> = [
  { key: 'totalContacts', label: 'Total contacts' },
  { key: 'newContacts', label: 'New contacts' },
  { key: 'potentialCustomers', label: 'Potential customers' },
  { key: 'verifiedBookPurchasers', label: 'Verified book purchasers' },
  { key: 'academyActivations', label: 'Academy activations' },
  { key: 'activeAdultMembers', label: 'Active adult members' },
  { key: 'inactiveAdultMembers', label: 'Inactive adult members' },
  { key: 'schoolProspects', label: 'School prospects' },
  { key: 'institutionalPartners', label: 'Institutional partners' },
  { key: 'emailsDelivered', label: 'Emails delivered' },
  { key: 'clickThroughRate', label: 'Click-through rate' },
  { key: 'unsubscribes', label: 'Unsubscribes' },
  { key: 'customerConversions', label: 'Customer conversions' },
  { key: 'bookSales', label: 'Book sales' },
  { key: 'workbookSales', label: 'Workbook sales' },
  { key: 'revenue', label: 'Revenue' },
  { key: 'newSubscribers', label: 'New subscribers' },
  { key: 'returningFamilies', label: 'Returning families' },
  { key: 'campaignConversions', label: 'Campaign conversions' },
  { key: 'institutionalLeads', label: 'Institutional leads' },
  { key: 'quoteRequests', label: 'Quote requests' },
  { key: 'schoolPartnershipConversions', label: 'School partnership conversions' },
];

const CLASSIFICATIONS = [
  ['potential_customer', 'Potential customer'],
  ['verified_book_purchaser', 'Verified book purchaser'],
  ['academy_adult_member', 'Academy adult member'],
  ['educator', 'Educator'],
  ['school_prospect', 'School prospect'],
  ['institutional_partner', 'Institutional partner'],
] as const;

const CLASSIFICATION_LABELS = Object.fromEntries(CLASSIFICATIONS);

function newsletterDraftFromCampaign(campaign: Campaign): NewsletterDraft {
  return {
    id: campaign.id,
    name: campaign.name,
    creationMode: campaign.creationMode || 'manual',
    subject: campaign.subject,
    preheader: campaign.preheader || '',
    headline: campaign.headline || campaign.editionTitle || campaign.name,
    segment: campaign.segment,
    productLinkId: campaign.productLinkId || 'bookstore',
    discountCode: campaign.discountCode || '',
    contentBlocks: campaign.contentBlocks || [],
  };
}

function classificationLabel(value: string) {
  return CLASSIFICATION_LABELS[value] || value;
}

function recommendedJourneyLabel(classification: string) {
  if (classification === 'educator' || classification === 'school_prospect') {
    return 'Bring Courage to Your Classroom';
  }
  if (classification === 'verified_book_purchaser') return 'Beyond the Pages';
  if (classification === 'academy_adult_member') return 'Welcome to Focus Flame Academy';
  return 'Welcome to the Journey';
}

function formatActivityTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

async function crmFetch(view: string, init?: RequestInit) {
  const response = await fetch(`/.netlify/functions/admin-crm?view=${encodeURIComponent(view)}`, {
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...browserRuntimeHeaders(),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...init,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || 'unavailable');
    (error as Error & { status?: number; body?: unknown }).status = response.status;
    (error as Error & { body?: unknown }).body = body;
    throw error;
  }
  return body;
}

function EmailPreview({
  subject,
  preheader,
  text,
  html,
  viewport,
}: {
  subject?: string;
  preheader?: string;
  text: string;
  html?: string;
  viewport: 'desktop' | 'mobile';
}) {
  return (
    <div className="adminCustomerEngagement-email">
      {subject ? <div className="adminCustomerEngagement-emailMeta">Subject: {subject}</div> : null}
      {preheader ? <div className="adminCustomerEngagement-emailMeta">Preheader: {preheader}</div> : null}
      {html ? (
        <div className={`adminCustomerEngagement-previewFrame adminCustomerEngagement-previewFrame--${viewport}`}>
          <iframe title={`${subject || 'Email'} ${viewport} preview`} srcDoc={html} />
        </div>
      ) : (
        <div className="adminCustomerEngagement-emailBody">{text}</div>
      )}
    </div>
  );
}

export default function AdminCustomerEngagementTab() {
  const [subtab, setSubtab] = useState<Subtab>('overview');
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [label, setLabel] = useState('DEMO');
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [limitations, setLimitations] = useState<string[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [growth, setGrowth] = useState<GrowthSnapshot | null>(null);
  const [growthState, setGrowthState] = useState('ALL');
  const [growthCategory, setGrowthCategory] = useState('ALL');
  const [growthStage, setGrowthStage] = useState('ALL');
  const [selectedProspectId, setSelectedProspectId] = useState('');
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [queue, setQueue] = useState<QueueJob[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignReporting, setCampaignReporting] = useState<Array<{ id: string; name: string; status: string; reviewed?: boolean; plannedSendAt?: string | null; delivered?: number; queued?: number }>>([]);
  const [leadCaptures, setLeadCaptures] = useState<Array<{ id: string; email: string; journey: string; marketingConsent?: boolean; subscribed?: boolean; campaign?: string | null }>>([]);
  const [communityOpportunities, setCommunityOpportunities] = useState<Array<{ id: string; title: string; zipCode: string; status: string; location: string; sourceUrl: string }>>([]);
  const [newsletterSubmissions, setNewsletterSubmissions] = useState<Array<{ id: string; fromEmail: string; story: string; status: string; includesChild?: boolean; hasPhotograph?: boolean }>>([]);
  const [mediaAssets, setMediaAssets] = useState<EmailMediaAsset[]>([]);
  const [newsletterPublishing, setNewsletterPublishing] = useState(false);
  const [newsletterDraft, setNewsletterDraft] = useState<NewsletterDraft>({
    name: 'Season of Courage',
    creationMode: 'manual',
    subject: 'This Season, Give the Gift of Courage',
    preheader: 'Celebrate the Season of Courage with 10% off our adventure bundles.',
    headline: 'Season of Courage',
    segment: 'consented_adults',
    productLinkId: 'bookstore',
    discountCode: 'seasonofcourage10',
    contentBlocks: [],
  });
  const [scheduler, setScheduler] = useState<SchedulerHealth | null>(null);
  const [emergencyStop, setEmergencyStop] = useState(false);
  const [campaignForm, setCampaignForm] = useState({
    name: 'The Courage Chronicle',
    kind: 'newsletter',
    segment: 'consented_adults',
    subject: 'The Courage Chronicle',
    preheader: 'The weekly Caiden’s Courage newsletter for opted-in adults.',
    imageId: 'gallery-hardcover-cover',
    imageBlocks: [] as EmailImageBlock[],
    productLinkId: 'bookstore',
    discountCode: '',
    body: '',
    scheduledFor: '',
  });
  const [selectedEmail, setSelectedEmail] = useState<string>('');
  const [preview, setPreview] = useState<{ subject?: string; preheader?: string; text: string; html?: string } | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [message, setMessage] = useState<string | null>(null);
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [templateDrafts, setTemplateDrafts] = useState<Record<string, { subject: string; preheader: string; imageBlocks: EmailImageBlock[] }>>({});
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    classification: 'potential_customer',
    organizationName: '',
    source: 'admin_manual',
    notes: '',
    zipCode: '',
    communityRecommendationsOptIn: false,
    marketingConsent: false,
  });

  const selected = useMemo(
    () => contacts.find((contact) => contact.email === selectedEmail) || contacts[0] || null,
    [contacts, selectedEmail],
  );

  const visibleProspects = useMemo(() => {
    return (growth?.prospects || []).filter((prospect) => {
      if (growthState !== 'ALL' && prospect.state !== growthState) return false;
      if (growthCategory !== 'ALL' && prospect.category !== growthCategory) return false;
      if (growthStage !== 'ALL' && prospect.status !== growthStage) return false;
      return true;
    });
  }, [growth, growthState, growthCategory, growthStage]);

  const selectedProspect = visibleProspects.find((prospect) => prospect.id === selectedProspectId) || visibleProspects[0] || null;

  async function refresh() {
    setPhase('loading');
    setMessage(null);
    try {
      const [overview, contactBody, organizationBody, growthBody, automationBody, campaignBody, templateBody, activityBody, mediaBody] = await Promise.all([
        crmFetch('overview'),
        crmFetch('contacts'),
        crmFetch('organizations'),
        crmFetch('growth'),
        crmFetch('automations'),
        crmFetch('campaigns'),
        crmFetch('templates'),
        crmFetch('activity'),
        crmFetch('media'),
      ]);
      setLabel(overview.label || 'DEMO');
      setAnalytics(overview.analytics || null);
      setLimitations(overview.limitations || []);
      setContacts(contactBody.contacts || []);
      setOrganizations(organizationBody.organizations || []);
      setGrowth(growthBody);
      setJourneys(automationBody.journeys || overview.journeys || []);
      setQueue(automationBody.queue || overview.queue || []);
      setCampaigns(campaignBody.campaigns || []);
      setCampaignReporting(campaignBody.campaignReporting || []);
      setLeadCaptures(campaignBody.leadCaptures || []);
      setCommunityOpportunities(campaignBody.communityOpportunities || []);
      setNewsletterSubmissions(campaignBody.newsletterSubmissions || []);
      setNewsletterPublishing(campaignBody.newsletterConfig?.publishingMode === true);
      const listed = campaignBody.campaigns || [];
      setNewsletterDraft((current) => {
        const unsaved = !current.id && current.contentBlocks.length > 0;
        if (unsaved) return current;
        const selected = (current.id && listed.find((campaign: Campaign) => campaign.id === current.id))
          || listed.find((campaign: Campaign) => campaign.name === 'Season of Courage')
          || listed.find((campaign: Campaign) => campaign.kind === 'newsletter');
        return selected ? newsletterDraftFromCampaign(selected) : current;
      });
      setMediaAssets(mediaBody.assets || templateBody.media || campaignBody.media || []);
      setScheduler(automationBody.scheduler || overview.scheduler || null);
      setEmergencyStop(Boolean(automationBody.emergencyStop || overview.emergencyStop));
      const nextTemplates = templateBody.templates || [];
      setTemplates(nextTemplates);
      setTemplateDrafts(Object.fromEntries(nextTemplates.map((template: Template) => [
        template.id,
        { subject: template.subject, preheader: template.preheader || '', imageBlocks: template.imageBlocks || [] },
      ])));
      if (!campaignForm.imageBlocks.length && (mediaBody.assets || []).length) {
        const first = (mediaBody.assets as EmailMediaAsset[]).find((asset) => asset.id === 'gallery-hardcover-cover') || mediaBody.assets[0];
        setCampaignForm((current) => ({
          ...current,
          imageId: first.id,
          imageBlocks: [{
            id: 'campaign-image-1',
            assetId: first.id,
            assetVersion: first.currentVersion || 1,
            url: first.previewUrl,
            alt: first.alt,
            align: 'center',
            href: '',
            width: 552,
          }],
        }));
      }
      setActivity(activityBody.activity || []);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }

  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    void refreshRef.current();
  }, []);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      await crmFetch('contacts', {
        method: 'POST',
        body: JSON.stringify({ action: 'create_contact', ...form }),
      });
      setForm({
        email: '',
        firstName: '',
        classification: 'potential_customer',
        organizationName: '',
        source: 'admin_manual',
        notes: '',
        zipCode: '',
        communityRecommendationsOptIn: false,
        marketingConsent: false,
      });
      await refresh();
      setMessage('Adult contact saved. Quiet hours do not block contact creation. No email was sent.');
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'save_failed';
      setMessage(reason === 'duplicate_contact' ? 'That email is already a contact.' : `Contact could not be saved: ${reason}`);
    }
  }

  async function postAction(payload: Record<string, unknown>) {
    return crmFetch('automations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function handlePreview(journeyId: string) {
    if (!selected) return;
    setMessage(null);
    try {
      const body = await postAction({ action: 'preview', email: selected.email, journeyId });
      setPreview({
        subject: body.preview?.subject,
        preheader: body.preview?.preheader,
        text: body.preview?.text || body.plan?.reason || 'Preview unavailable.',
        html: body.preview?.html,
      });
      if (body.plan?.reason && !body.plan.preview && !String(body.plan.reason).includes('eligible')) {
        setMessage(`Preview only. ${body.plan.reason}.`);
      }
    } catch {
      setMessage('Email preview is unavailable.');
    }
  }

  async function handleEnroll(journeyId: string) {
    if (!selected) return;
    setMessage(null);
    try {
      const body = await postAction({ action: 'enroll', email: selected.email, journeyId });
      await refresh();
      const status = body.enrollment?.status || 'Active';
      setMessage(status === 'Scheduled'
        ? 'Contact enrolled. Delivery is scheduled until quiet hours end. Sending stays off.'
        : 'Contact enrolled in the isolated preview. Sending stays off.');
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'enroll_failed';
      setMessage(`Enrollment blocked: ${reason}`);
    }
  }

  async function handleConsent() {
    if (!selected) return;
    setMessage(null);
    try {
      await postAction({ action: 'record_consent', email: selected.email });
      await refresh();
      setMessage('Marketing consent recorded for this adult contact.');
    } catch {
      setMessage('Consent could not be recorded.');
    }
  }

  async function handleJourneyAction(journeyId: string, action: 'enable_journey' | 'pause_journey' | 'resume_journey' | 'disable_journey') {
    setMessage(null);
    try {
      await postAction({ action, journeyId });
      await refresh();
      setMessage('Automation status updated.');
    } catch {
      setMessage('Automation status could not be updated.');
    }
  }

  async function handleEmergencyStop(enabled: boolean) {
    setMessage(null);
    try {
      await postAction({ action: enabled ? 'emergency_stop' : 'clear_emergency_stop' });
      await refresh();
      setMessage(enabled ? 'Engagement emergency stop is on.' : 'Engagement emergency stop cleared.');
    } catch {
      setMessage('Emergency stop could not be updated.');
    }
  }

  async function handleCreateCampaign(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      await postAction({ action: 'create_campaign', ...campaignForm });
      await refresh();
      setMessage('Campaign saved as a draft. Unreviewed content will not send.');
    } catch {
      setMessage('Campaign could not be saved.');
    }
  }

  async function handlePrepareNewsletter(creationMode: NewsletterDraft['creationMode']) {
    setMessage(null);
    try {
      const body = await postAction({ action: 'prepare_newsletter', creationMode });
      const campaign = (body.campaign || body) as Campaign;
      setNewsletterDraft(newsletterDraftFromCampaign({ ...campaign, creationMode: campaign.creationMode || creationMode }));
      if (creationMode === 'automatic') await refresh();
      setMessage(creationMode === 'automatic'
        ? 'Automatic edition prepared in draft mode. A custom edition for this week suppresses the automatic newsletter.'
        : 'Newsletter draft loaded for review.');
    } catch {
      setMessage('Newsletter draft could not be prepared.');
    }
  }

  async function handleSaveNewsletter() {
    setMessage(null);
    try {
      const saved = newsletterDraft.id
        ? await postAction({ action: 'update_campaign', campaignId: newsletterDraft.id, ...newsletterDraft, kind: 'newsletter' })
        : await postAction({ action: 'create_campaign', kind: 'newsletter', customEdition: true, ...newsletterDraft });
      const campaign = saved.campaign as Campaign | undefined;
      if (campaign) setNewsletterDraft(newsletterDraftFromCampaign(campaign));
      const previewBody = await postAction({
        action: 'preview_campaign',
        campaignId: campaign?.id || newsletterDraft.id,
        ...newsletterDraft,
        kind: 'newsletter',
      });
      setPreview(previewBody.preview as { subject?: string; preheader?: string; text: string; html?: string });
      await refresh();
      setMessage('Newsletter saved as a draft. Unreviewed content will not send.');
    } catch {
      setMessage('Newsletter could not be saved.');
    }
  }

  async function handleTemplateSave(templateId: string) {
    const draft = templateDrafts[templateId];
    if (!draft) return;
    setMessage(null);
    try {
      await crmFetch('templates', {
        method: 'POST',
        body: JSON.stringify({
          action: 'update_template',
          templateId,
          subject: draft.subject,
          preheader: draft.preheader,
          imageBlocks: draft.imageBlocks,
        }),
      });
      await refresh();
      setMessage('Template subject, preheader, and image blocks saved in the isolated preview.');
    } catch {
      setMessage('Template could not be saved.');
    }
  }

  async function handleProcessQueue() {
    setMessage(null);
    try {
      const body = await postAction({ action: 'process_queue' });
      await refresh();
      setMessage(`Queue processed in simulation. ${body.processed || 0} item(s) reviewed. Live marketing sends remain off.`);
    } catch {
      setMessage('Queue could not be processed.');
    }
  }

  return (
    <section className="adminCustomerEngagement" aria-labelledby="customer-engagement-heading">
      <header className="adminCustomerEngagement-header">
        <div>
          <h2 id="customer-engagement-heading" className="adminCustomerEngagement-title">Customer Engagement</h2>
          <p className="adminCustomerEngagement-sub">
            Adult contacts, organizations, and email journeys. Marketing sends, Kit activation, and campaign approval stay off.
          </p>
        </div>
        {phase === 'ready' ? <p className="adminCustomerEngagement-meta">{label}</p> : null}
      </header>

      <div className="adminCustomerEngagement-tabs" role="tablist" aria-label="Customer Engagement sections">
        {SUBTABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subtab === tab.id}
            className="adminCustomerEngagement-tab"
            onClick={() => {
              setSubtab(tab.id);
              setMessage(null);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {phase === 'loading' ? <p className="adminCustomerEngagement-note">Loading customer engagement.</p> : null}
      {phase === 'error' ? (
        <p className="adminCustomerEngagement-alert" role="alert">
          Customer engagement data is unavailable. Demo figures are not shown in their place.
        </p>
      ) : null}
      {message ? <p className="adminCustomerEngagement-status" role="status">{message}</p> : null}

      {phase === 'ready' && subtab === 'overview' ? (
        <div>
          <p className="adminCustomerEngagement-note">
            Metrics use recorded sources only. Unavailable values stay unavailable.
            {limitations.length ? ` Limitations: ${limitations.join(', ')}.` : ''}
          </p>
          <div className="adminCustomerEngagement-tableWrap">
            <table className="adminCustomerEngagement-table">
              <thead>
                <tr>
                  <th scope="col">Metric</th>
                  <th scope="col">Value</th>
                  <th scope="col">Source</th>
                </tr>
              </thead>
              <tbody>
                {METRIC_LABELS.map((metric) => {
                  const item = analytics?.[metric.key];
                  const available = Boolean(item?.available);
                  return (
                    <tr key={metric.key}>
                      <td>{metric.label}</td>
                      <td className={available ? 'adminCustomerEngagement-num' : 'adminCustomerEngagement-unavailable'}>
                        {available ? item?.display : 'Unavailable'}
                      </td>
                      <td>{item?.source || 'source unavailable'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {phase === 'ready' && subtab === 'contacts' ? (
        <div>
          <form className="adminCustomerEngagement-form" onSubmit={(event) => void handleCreate(event)}>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="crm-email">Email address</label>
              <input id="crm-email" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="crm-first-name">First name</label>
              <input id="crm-first-name" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} />
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="crm-classification">Customer classification</label>
              <select id="crm-classification" value={form.classification} onChange={(event) => setForm({ ...form, classification: event.target.value })}>
                {CLASSIFICATIONS.map(([value, labelText]) => (
                  <option key={value} value={value}>{labelText}</option>
                ))}
              </select>
            </div>
            <label className="adminCustomerEngagement-check">
              <input
                type="checkbox"
                checked={form.marketingConsent}
                onChange={(event) => setForm({ ...form, marketingConsent: event.target.checked })}
              />
              {' '}
              Documented marketing consent for this adult contact
            </label>
            <p className="adminCustomerEngagement-note adminCustomerEngagement-field--full">
              Classification does not imply payment or Academy entitlement. Recommended journey: {recommendedJourneyLabel(form.classification)}
            </p>
            <div className="adminCustomerEngagement-field--full">
              <button type="button" className="adminCustomerEngagement-btn" onClick={() => setShowOptionalFields((value) => !value)}>
                {showOptionalFields ? 'Hide optional details' : 'Add optional details'}
              </button>
            </div>
            {showOptionalFields ? (
              <>
                <div className="adminCustomerEngagement-field">
                  <label htmlFor="crm-organization">Organization</label>
                  <input id="crm-organization" value={form.organizationName} onChange={(event) => setForm({ ...form, organizationName: event.target.value })} />
                </div>
                <div className="adminCustomerEngagement-field">
                  <label htmlFor="crm-source">Source</label>
                  <input id="crm-source" value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })} />
                </div>
                <div className="adminCustomerEngagement-field adminCustomerEngagement-field--full">
                  <label htmlFor="crm-notes">Notes</label>
                  <textarea id="crm-notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
                </div>
                <div className="adminCustomerEngagement-field">
                  <label htmlFor="crm-zip">ZIP code</label>
                  <input id="crm-zip" inputMode="numeric" maxLength={5} value={form.zipCode} onChange={(event) => setForm({ ...form, zipCode: event.target.value.replace(/\D/g, '').slice(0, 5) })} />
                </div>
                <label className="adminCustomerEngagement-check adminCustomerEngagement-field--full">
                  <input
                    type="checkbox"
                    checked={form.communityRecommendationsOptIn}
                    onChange={(event) => setForm({ ...form, communityRecommendationsOptIn: event.target.checked })}
                  />
                  {' '}
                  Adult opted in to localized community recommendations
                </label>
              </>
            ) : null}
            <div className="adminCustomerEngagement-field--full">
              <button type="submit" className="adminCustomerEngagement-btn adminCustomerEngagement-btn--primary">Add Contact</button>
            </div>
          </form>

          <div className="adminCustomerEngagement-split">
            <div className="adminCustomerEngagement-tableWrap">
              <table className="adminCustomerEngagement-table">
                <thead>
                  <tr>
                    <th scope="col">Contact</th>
                    <th scope="col">Classification</th>
                    <th scope="col">Purchase</th>
                    <th scope="col">Academy</th>
                    <th scope="col">Consent</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {contacts.filter((contact) => !contact.isChild).map((contact) => (
                    <tr key={contact.id} className={selected?.id === contact.id ? 'is-selected' : undefined}>
                      <td>
                        <button type="button" className="adminCustomerEngagement-link" onClick={() => setSelectedEmail(contact.email)}>
                          {contact.firstName}
                        </button>
                        <div>{contact.email}</div>
                      </td>
                      <td>{classificationLabel(contact.classification)}</td>
                      <td>{contact.verifiedPurchase ? 'verified purchase' : 'No verified purchase'}</td>
                      <td>{contact.academyActivatedAt ? 'Academy activated' : 'Academy not activated'}</td>
                      <td>
                        {contact.unsubscribedAt ? 'unsubscribed' : contact.marketingConsent ? 'marketing consent documented' : 'marketing consent missing'}
                      </td>
                      <td className="adminCustomerEngagement-statusText">{contact.status || 'Draft'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selected ? (
              <aside className="adminCustomerEngagement-panel" aria-label="Selected contact">
                <div className="adminCustomerEngagement-panelHead">
                  <h3>{selected.firstName}</h3>
                </div>
                <div className="adminCustomerEngagement-panelBody">
                  <dl className="adminCustomerEngagement-dl">
                    <dt>Email</dt>
                    <dd>{selected.email}</dd>
                    <dt>Classification</dt>
                    <dd>{classificationLabel(selected.classification)}</dd>
                    <dt>Status</dt>
                    <dd>{selected.status || 'Draft'}</dd>
                    <dt>Purchase history</dt>
                    <dd>
                      {selected.purchaseHistory?.length
                        ? selected.purchaseHistory.map((row) => `${row.productKey} (${row.status})`).join(', ')
                        : (selected.verifiedPurchase ? 'Verified purchase recorded' : 'No verified purchase')}
                    </dd>
                    <dt>Academy</dt>
                    <dd>{selected.academyActivatedAt || 'Not activated'}</dd>
                    <dt>Consent</dt>
                    <dd>{selected.marketingConsent ? `Recorded${selected.consentDocumentedAt ? ` ${formatActivityTime(selected.consentDocumentedAt)}` : ''}` : 'Not recorded'}</dd>
                    <dt>Suppression</dt>
                    <dd>{selected.unsubscribedAt ? 'Unsubscribed' : 'Not suppressed'}</dd>
                    <dt>Notes</dt>
                    <dd>{selected.notes || 'None'}</dd>
                    <dt>ZIP code</dt>
                    <dd>{selected.zipCode || 'Not provided'}</dd>
                    <dt>Community recommendations</dt>
                    <dd>{selected.communityRecommendationsOptIn ? 'Opted in' : 'Not opted in'}</dd>
                  </dl>
                  <div className="adminCustomerEngagement-form">
                    <div className="adminCustomerEngagement-field">
                      <label htmlFor="crm-selected-zip">Update ZIP code</label>
                      <input
                        id="crm-selected-zip"
                        inputMode="numeric"
                        maxLength={5}
                        defaultValue={selected.zipCode || ''}
                        key={`${selected.id}-zip`}
                      />
                    </div>
                    <label className="adminCustomerEngagement-check adminCustomerEngagement-field--full">
                      <input id="crm-selected-community-opt-in" type="checkbox" defaultChecked={selected.communityRecommendationsOptIn === true} key={`${selected.id}-opt`} />
                      {' '}
                      Opt in to localized community recommendations
                    </label>
                    <div className="adminCustomerEngagement-field--full">
                      <button
                        type="button"
                        className="adminCustomerEngagement-btn"
                        onClick={() => {
                          const zipInput = document.getElementById('crm-selected-zip') as HTMLInputElement | null;
                          const optInput = document.getElementById('crm-selected-community-opt-in') as HTMLInputElement | null;
                          void postAction({
                            action: 'update_community_preferences',
                            email: selected.email,
                            zipCode: zipInput?.value || '',
                            communityRecommendationsOptIn: optInput?.checked === true,
                          }).then(() => refresh()).catch(() => setMessage('Community preferences could not be saved.'));
                        }}
                      >
                        Save community preferences
                      </button>
                    </div>
                  </div>
                  <p className="adminCustomerEngagement-note">Classification does not imply payment or Academy entitlement.</p>
                  <div className="adminCustomerEngagement-actions">
                    {!selected.marketingConsent ? (
                      <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleConsent()}>
                        Record consent
                      </button>
                    ) : null}
                    <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handlePreview(selected.recommendedJourney || 'welcome_caidens_courage')}>
                      Preview email
                    </button>
                    <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleEnroll(selected.recommendedJourney || 'welcome_caidens_courage')}>
                      Enroll in recommended journey
                    </button>
                  </div>
                  {preview ? (
                    <>
                      <div className="adminCustomerEngagement-actions">
                        <button type="button" className="adminCustomerEngagement-btn" aria-pressed={previewViewport === 'desktop'} onClick={() => setPreviewViewport('desktop')}>Desktop preview</button>
                        <button type="button" className="adminCustomerEngagement-btn" aria-pressed={previewViewport === 'mobile'} onClick={() => setPreviewViewport('mobile')}>Mobile preview</button>
                      </div>
                      <EmailPreview subject={preview.subject} preheader={preview.preheader} text={preview.text} html={preview.html} viewport={previewViewport} />
                    </>
                  ) : null}
                </div>
              </aside>
            ) : null}
          </div>
        </div>
      ) : null}

      {phase === 'ready' && subtab === 'organizations' ? (
        <div className="adminCustomerEngagement-tableWrap">
          <table className="adminCustomerEngagement-table">
            <thead>
              <tr>
                <th scope="col">Organization</th>
                <th scope="col">Type</th>
                <th scope="col">Contacts</th>
                <th scope="col">Notes</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((organization) => (
                <tr key={organization.id}>
                  <td>{organization.name}</td>
                  <td>{organization.kind.replace(/_/g, ' ')}</td>
                  <td className="adminCustomerEngagement-num">{organization.contactCount ?? 0}</td>
                  <td>{organization.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {phase === 'ready' && subtab === 'growth' ? (
        <div>
          <p className="adminCustomerEngagement-note">
            Nationwide discovery covers all 50 states and Washington, D.C., with Georgia, South Carolina, and California reviewed first. Isolated preview uses synthetic public-directory records. Live discovery, live outreach, and international expansion stay off. Discovered organizations are not added to the newsletter list.
          </p>
          <div className="adminCustomerEngagement-form">
            <div className="adminCustomerEngagement-field">
              <label htmlFor="growth-state">State</label>
              <select id="growth-state" value={growthState} onChange={(event) => setGrowthState(event.target.value)}>
                <option value="ALL">All jurisdictions</option>
                {Array.from(new Set((growth?.prospects || []).map((prospect) => prospect.state))).sort().map((state) => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="growth-category">Category</label>
              <select id="growth-category" value={growthCategory} onChange={(event) => setGrowthCategory(event.target.value)}>
                <option value="ALL">All categories</option>
                {(growth?.categories || []).map((category) => (
                  <option key={category} value={category}>{category.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="growth-stage">Pipeline stage</label>
              <select id="growth-stage" value={growthStage} onChange={(event) => setGrowthStage(event.target.value)}>
                <option value="ALL">All stages</option>
                {(growth?.stages || []).map((stage) => (
                  <option key={stage} value={stage}>{stage}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="adminCustomerEngagement-tableWrap">
            <table className="adminCustomerEngagement-table">
              <thead>
                <tr>
                  <th scope="col">Organization</th>
                  <th scope="col">Location</th>
                  <th scope="col">Category</th>
                  <th scope="col">Status</th>
                  <th scope="col">Public contact</th>
                </tr>
              </thead>
              <tbody>
                {visibleProspects.map((prospect) => (
                  <tr key={prospect.id}>
                    <td>
                      <button type="button" className="adminCustomerEngagement-btn" onClick={() => setSelectedProspectId(prospect.id)}>
                        {prospect.organizationName}
                      </button>
                    </td>
                    <td>{prospect.location}</td>
                    <td>{prospect.category.replace(/_/g, ' ')}</td>
                    <td>{prospect.status}</td>
                    <td>{prospect.contactEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selectedProspect ? (
            <div className="adminCustomerEngagement-panel">
              <div className="adminCustomerEngagement-panelHead">
                <h3>{selectedProspect.organizationName}</h3>
              </div>
              <div className="adminCustomerEngagement-panelBody">
                <p className="adminCustomerEngagement-note">{selectedProspect.relevance}</p>
                <p>Website: {selectedProspect.website}</p>
                <p>Role: {selectedProspect.contactRole}</p>
                <p>Source: {selectedProspect.sourceUrl}</p>
                <p>Opportunity: {selectedProspect.partnershipOpportunity}</p>
                <p>Recommended action: {selectedProspect.recommendedAction}</p>
                <p>Discovered: {selectedProspect.discoveredAt}</p>
                <div className="adminCustomerEngagement-emailBody">{selectedProspect.outreachDraft?.body || selectedProspect.recommendedOutreachMessage}</div>
                <div className="adminCustomerEngagement-actions">
                  <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'prepare_outreach', prospectId: selectedProspect.id }).then(() => refresh()).catch(() => setMessage('Outreach draft could not be prepared.'))}>Prepare draft</button>
                  <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'approve_outreach', prospectId: selectedProspect.id }).then(() => refresh()).then(() => setMessage('Outreach approved in preview. Live sending remains off.')).catch(() => setMessage('Outreach could not be approved.'))}>Approve draft</button>
                  <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'schedule_follow_up', prospectId: selectedProspect.id }).then(() => refresh()).catch(() => setMessage('Follow-up could not be scheduled.'))}>Schedule follow-up</button>
                  <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'record_outreach_response', prospectId: selectedProspect.id }).then(() => refresh()).catch(() => setMessage('Response could not be recorded.'))}>Record response</button>
                  <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'cancel_outreach', prospectId: selectedProspect.id }).then(() => refresh()).catch(() => setMessage('Outreach could not be cancelled.'))}>Cancel</button>
                </div>
              </div>
            </div>
          ) : null}
          <div className="adminCustomerEngagement-panel">
            <div className="adminCustomerEngagement-panelHead">
              <h3>Weekly business performance</h3>
            </div>
            <div className="adminCustomerEngagement-panelBody">
              <p className="adminCustomerEngagement-note">Verified metrics only. Unavailable values stay unavailable. This report does not invent revenue.</p>
              <div className="adminCustomerEngagement-tableWrap">
                <table className="adminCustomerEngagement-table">
                  <thead>
                    <tr>
                      <th scope="col">Metric</th>
                      <th scope="col">Value</th>
                      <th scope="col">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(growth?.analytics || {}).map(([key, metric]) => (
                      <tr key={key}>
                        <td>{METRIC_LABELS.find((item) => item.key === key)?.label || key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</td>
                        <td className={metric.available ? 'adminCustomerEngagement-num' : 'adminCustomerEngagement-unavailable'}>
                          {metric.available ? metric.display : 'Unavailable'}
                        </td>
                        <td>{metric.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>New opportunities this week: {growth?.report?.newOpportunities ?? 'Unavailable'}</p>
              <ul>
                {(growth?.report?.recommendedPriorities || []).map((item) => (
                  <li key={`${item.state}-${item.organizationName}`}>{item.organizationName} ({item.state}): {item.recommendedAction}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="adminCustomerEngagement-panel">
            <div className="adminCustomerEngagement-panelHead">
              <h3>Revenue journeys and Courage Starter Kit</h3>
            </div>
            <div className="adminCustomerEngagement-panelBody">
              <p className="adminCustomerEngagement-note">
                Workbook recommendations, Academy introductions, referrals, school reorders, quote follow-ups, author visits, and product announcements remain drafts. The Courage Starter Kit requires explicit adult opt-in and does not subscribe discovered contacts.
              </p>
              <ul>
                {(growth?.revenueJourneys || []).map((journey) => (
                  <li key={journey.id}>{journey.name}: {journey.status}</li>
                ))}
              </ul>
              <p>{growth?.starterKit?.name || 'Courage Starter Kit'}: {growth?.starterKit?.status || 'proposed'}</p>
            </div>
          </div>
        </div>
      ) : null}

      {phase === 'ready' && subtab === 'automations' ? (
        <div>
          <p className="adminCustomerEngagement-note">
            Journeys enroll from verified server-side events. Quiet hours delay delivery. Live marketing sends stay off.
          </p>
          <div className="adminCustomerEngagement-tableWrap">
            <table className="adminCustomerEngagement-table">
              <tbody>
                <tr><td>Scheduler health</td><td>{scheduler?.lastSuccessfulRun ? 'Last run recorded' : 'No successful run yet'}</td></tr>
                <tr><td>Last successful run</td><td>{scheduler?.lastSuccessfulRun || '—'}</td></tr>
                <tr><td>Next scheduled run</td><td>{scheduler?.nextScheduledRun || '—'}</td></tr>
                <tr><td>Pending messages</td><td className="adminCustomerEngagement-num">{scheduler?.pending ?? 0}</td></tr>
                <tr><td>Failed messages</td><td className="adminCustomerEngagement-num">{scheduler?.failed ?? 0}</td></tr>
                <tr><td>Suppressed messages</td><td className="adminCustomerEngagement-num">{scheduler?.suppressed ?? 0}</td></tr>
              </tbody>
            </table>
          </div>
          <div className="adminCustomerEngagement-actions">
            <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleProcessQueue()}>
              Process due queue
            </button>
            <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'run_scheduler' }).then(() => refresh())}>
              Run eligibility check
            </button>
            {emergencyStop ? (
              <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleEmergencyStop(false)}>Clear emergency stop</button>
            ) : (
              <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleEmergencyStop(true)}>Emergency stop</button>
            )}
          </div>
          <div className="adminCustomerEngagement-tableWrap">
            <table className="adminCustomerEngagement-table">
              <thead>
                <tr>
                  <th scope="col">Journey</th>
                  <th scope="col">Type</th>
                  <th scope="col">Trigger</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {journeys.map((journey) => (
                  <tr key={journey.id}>
                    <td>{journey.name}</td>
                    <td>{journey.classification}</td>
                    <td>{journey.trigger}</td>
                    <td className="adminCustomerEngagement-statusText">{journey.status || 'Active'}</td>
                    <td>
                      <div className="adminCustomerEngagement-actions">
                        {selected ? (
                          <>
                            <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handlePreview(journey.id)}>Preview</button>
                            <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleEnroll(journey.id)}>Enroll selected contact</button>
                          </>
                        ) : 'Select a contact'}
                        {journey.status === 'Disabled' || journey.status === 'Draft' ? (
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleJourneyAction(journey.id, 'enable_journey')}>Enable</button>
                        ) : null}
                        {journey.status === 'Paused' ? (
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleJourneyAction(journey.id, 'resume_journey')}>Resume</button>
                        ) : null}
                        {journey.status === 'Active' || !journey.status ? (
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleJourneyAction(journey.id, 'pause_journey')}>Pause</button>
                        ) : null}
                        {journey.status !== 'Disabled' ? (
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleJourneyAction(journey.id, 'disable_journey')}>Disable</button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {queue.length ? (
            <div className="adminCustomerEngagement-tableWrap" style={{ marginTop: '0.85rem' }}>
              <table className="adminCustomerEngagement-table">
                <thead>
                  <tr>
                    <th scope="col">Queue</th>
                    <th scope="col">Journey</th>
                    <th scope="col">Status</th>
                    <th scope="col">Scheduled</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((job) => (
                    <tr key={job.id}>
                      <td>{job.email}</td>
                      <td>{job.journeyId}</td>
                      <td className="adminCustomerEngagement-statusText">{job.status}</td>
                      <td>{job.scheduledFor ? formatActivityTime(job.scheduledFor) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {preview ? (
            <>
              <div className="adminCustomerEngagement-actions">
                <button type="button" className="adminCustomerEngagement-btn" aria-pressed={previewViewport === 'desktop'} onClick={() => setPreviewViewport('desktop')}>Desktop preview</button>
                <button type="button" className="adminCustomerEngagement-btn" aria-pressed={previewViewport === 'mobile'} onClick={() => setPreviewViewport('mobile')}>Mobile preview</button>
              </div>
              <EmailPreview subject={preview.subject} preheader={preview.preheader} text={preview.text} html={preview.html} viewport={previewViewport} />
            </>
          ) : null}
        </div>
      ) : null}

      {phase === 'ready' && subtab === 'campaigns' ? (
        <div>
          <p className="adminCustomerEngagement-note">
            The Courage Chronicle is a community letter for opted-in adults. Editions are planned for Wednesday at 10:00 a.m. in the recipient’s time zone. Custom scheduled editions override the automatic weekly letter. Automatic editions stay in draft mode unless evergreen publishing is enabled. Newly discovered local events, unverified claims, and promotional offers need editorial review. Live sends remain off.
          </p>
          <div className="adminCustomerEngagement-modeBar">
            <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handlePrepareNewsletter('automatic')}>Automatic</button>
            <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handlePrepareNewsletter('assisted')}>Assisted</button>
            <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handlePrepareNewsletter('manual')}>Manual</button>
            <button
              type="button"
              className="adminCustomerEngagement-btn"
              aria-pressed={newsletterPublishing}
              onClick={() => void postAction({ action: 'set_newsletter_publishing', publishingMode: !newsletterPublishing }).then(() => refresh()).catch(() => setMessage('Newsletter publishing mode could not be updated.'))}
            >
              {newsletterPublishing ? 'Automatic publishing on' : 'Automatic publishing off'}
            </button>
          </div>
          <NewsletterEditor
            draft={newsletterDraft}
            assets={mediaAssets}
            onChange={setNewsletterDraft}
            onLibraryChange={refresh}
            postAction={postAction}
          />
          <div className="adminCustomerEngagement-panel">
            <div className="adminCustomerEngagement-panelHead">
              <h3>Community discovery and submissions</h3>
            </div>
            <div className="adminCustomerEngagement-panelBody">
              <p className="adminCustomerEngagement-note">
                Localized recommendations use only an adult subscriber’s opted-in ZIP code. Student locations, shipping addresses, and other personal records are not used. If no verified local opportunity is available, the newsletter uses a kindness challenge. Live public-source lookup stays off in this preview.
              </p>
              <p className="adminCustomerEngagement-note">
                Families may send stories through the existing contact page. Submissions and children’s photographs are never published automatically.
              </p>
              {communityOpportunities.length ? (
                <ul>
                  {communityOpportunities.map((opportunity) => (
                    <li key={opportunity.id}>
                      {opportunity.title} · {opportunity.zipCode} · {opportunity.status}
                      {opportunity.status === 'pending_review' ? (
                        <>
                          {' '}
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'review_community_opportunity', opportunityId: opportunity.id, decision: 'approve' }).then(() => refresh()).catch(() => setMessage('Opportunity could not be approved.'))}>Approve opportunity</button>
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'review_community_opportunity', opportunityId: opportunity.id, decision: 'reject' }).then(() => refresh()).catch(() => setMessage('Opportunity could not be rejected.'))}>Reject opportunity</button>
                        </>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="adminCustomerEngagement-note">No verified local opportunities are on file. Automatic editions will use a kindness challenge.</p>
              )}
              {newsletterSubmissions.length ? (
                <ul>
                  {newsletterSubmissions.map((submission) => (
                    <li key={submission.id}>
                      {submission.fromEmail} · {submission.status}
                      {submission.status === 'pending_moderation' ? (
                        <>
                          {' '}
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'moderate_newsletter_submission', submissionId: submission.id, decision: 'approve_archive' }).then(() => refresh()).catch(() => setMessage('Submission needs documented permission before it can be archived.'))}>Archive unpublished</button>
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'moderate_newsletter_submission', submissionId: submission.id, decision: 'reject' }).then(() => refresh()).catch(() => setMessage('Submission could not be rejected.'))}>Reject submission</button>
                        </>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="adminCustomerEngagement-note">No family submissions are waiting for moderation.</p>
              )}
            </div>
          </div>
          <div className="adminCustomerEngagement-actions">
            <button type="button" className="adminCustomerEngagement-btn adminCustomerEngagement-btn--primary" onClick={() => void handleSaveNewsletter()}>Save draft</button>
            <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'preview_campaign', ...newsletterDraft, kind: 'newsletter' }).then((body) => setPreview(body.preview as { subject?: string; preheader?: string; text: string; html?: string })).catch(() => setMessage('Newsletter preview could not be loaded.'))}>Preview edition</button>
            {newsletterDraft.id ? (
              <>
                <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'duplicate_campaign', campaignId: newsletterDraft.id }).then(async (body) => {
                  const campaign = body.campaign as Campaign | undefined;
                  if (campaign) setNewsletterDraft(newsletterDraftFromCampaign(campaign));
                  await refresh();
                }).catch(() => setMessage('Edition could not be duplicated.'))}>Duplicate edition</button>
                <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'test_campaign', campaignId: newsletterDraft.id, testInbox: '' }).then(() => setMessage('Test send stayed simulated. An authorized inbox and separate approval are required.')).catch(() => setMessage('Test send requires an explicitly authorized inbox.'))}>Send test</button>
                <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'review_campaign', campaignId: newsletterDraft.id, ...newsletterDraft }).then(() => refresh()).catch(() => setMessage('Edition could not be marked reviewed.'))}>Mark reviewed</button>
                <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'schedule_campaign', campaignId: newsletterDraft.id, scheduledFor: new Date().toISOString() }).then(() => refresh()).catch(() => setMessage('Unreviewed newsletter content cannot be scheduled.'))}>Schedule</button>
                <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'cancel_campaign', campaignId: newsletterDraft.id }).then(() => refresh()).catch(() => setMessage('Edition could not be cancelled.'))}>Cancel</button>
              </>
            ) : null}
          </div>
          <form className="adminCustomerEngagement-form" onSubmit={(event) => void handleCreateCampaign(event)}>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="campaign-name">Campaign name</label>
              <input id="campaign-name" value={campaignForm.name} onChange={(event) => setCampaignForm({ ...campaignForm, name: event.target.value })} />
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="campaign-kind">Type</label>
              <select id="campaign-kind" value={campaignForm.kind} onChange={(event) => setCampaignForm({ ...campaignForm, kind: event.target.value })}>
                <option value="newsletter">Weekly newsletter</option>
                <option value="promotional">One-off promotion</option>
              </select>
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="campaign-segment">Audience</label>
              <select id="campaign-segment" value={campaignForm.segment} onChange={(event) => setCampaignForm({ ...campaignForm, segment: event.target.value })}>
                <option value="consented_adults">Consented adults</option>
                <option value="verified_book_purchaser">Verified book purchasers</option>
                <option value="academy_adult_member">Academy adult members</option>
                <option value="educator">Educators and schools</option>
              </select>
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="campaign-subject">Subject line</label>
              <input id="campaign-subject" value={campaignForm.subject} onChange={(event) => setCampaignForm({ ...campaignForm, subject: event.target.value })} />
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="campaign-preheader">Preheader text</label>
              <input id="campaign-preheader" value={campaignForm.preheader} onChange={(event) => setCampaignForm({ ...campaignForm, preheader: event.target.value })} />
            </div>
            <div className="adminCustomerEngagement-field--full">
              <label>Email image</label>
              <EmailMediaLibrary
                assets={mediaAssets}
                blocks={campaignForm.imageBlocks}
                onChange={(imageBlocks) => setCampaignForm({ ...campaignForm, imageBlocks, imageId: imageBlocks[0]?.assetId || campaignForm.imageId })}
                onLibraryChange={refresh}
                postAction={postAction}
              />
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="campaign-link">Product link</label>
              <select id="campaign-link" value={campaignForm.productLinkId} onChange={(event) => setCampaignForm({ ...campaignForm, productLinkId: event.target.value })}>
                <option value="bookstore">Bookstore</option>
                <option value="story">Story</option>
                <option value="academy">Focus Flame Academy</option>
              </select>
            </div>
            <div className="adminCustomerEngagement-field">
              <label htmlFor="campaign-discount">Discount code</label>
              <input id="campaign-discount" value={campaignForm.discountCode} onChange={(event) => setCampaignForm({ ...campaignForm, discountCode: event.target.value })} />
            </div>
            <div className="adminCustomerEngagement-field--full">
              <label htmlFor="campaign-body">Approved content</label>
              <textarea id="campaign-body" value={campaignForm.body} onChange={(event) => setCampaignForm({ ...campaignForm, body: event.target.value })} />
            </div>
            <div className="adminCustomerEngagement-field--full">
              <button type="submit" className="adminCustomerEngagement-btn">Save draft</button>
            </div>
          </form>
          <div className="adminCustomerEngagement-tableWrap">
            <table className="adminCustomerEngagement-table">
              <thead>
                <tr>
                  <th scope="col">Campaign</th>
                  <th scope="col">Type</th>
                  <th scope="col">Audience</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((campaign) => (
                  <tr key={campaign.id}>
                    <td>{campaign.name}</td>
                    <td>{campaign.kind}</td>
                    <td>{campaign.segment.replace(/_/g, ' ')}</td>
                    <td className="adminCustomerEngagement-statusText">{campaign.status}</td>
                    <td>
                      <div className="adminCustomerEngagement-actions">
                        {campaign.kind === 'newsletter' ? (
                          <button type="button" className="adminCustomerEngagement-btn" onClick={() => setNewsletterDraft(newsletterDraftFromCampaign(campaign))}>Edit edition</button>
                        ) : null}
                        <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'preview_campaign', campaignId: campaign.id }).then((body) => { setPreview(body.preview); }).catch(() => setMessage('Campaign preview could not be loaded.'))}>Preview</button>
                        <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'review_campaign', campaignId: campaign.id, subject: campaign.subject, preheader: campaign.preheader }).then(() => refresh()).catch(() => setMessage('Campaign could not be marked reviewed.'))}>Mark reviewed</button>
                        <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'schedule_campaign', campaignId: campaign.id, scheduledFor: campaignForm.scheduledFor || new Date().toISOString() }).then(() => refresh()).catch(() => setMessage('Unreviewed promotional content cannot be scheduled.'))}>Schedule</button>
                        <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'cancel_campaign', campaignId: campaign.id }).then(() => refresh()).catch(() => setMessage('Campaign could not be cancelled.'))}>Cancel</button>
                        <button type="button" className="adminCustomerEngagement-btn" onClick={() => void postAction({ action: 'test_campaign', campaignId: campaign.id, testInbox: '' }).then(() => setMessage('Test send stayed simulated. An authorized inbox and separate approval are required.')).catch(() => setMessage('Test send requires an explicitly authorized inbox.'))}>Send test</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview ? (
            <>
              <div className="adminCustomerEngagement-actions">
                <button type="button" className="adminCustomerEngagement-btn" aria-pressed={previewViewport === 'desktop'} onClick={() => setPreviewViewport('desktop')}>Desktop preview</button>
                <button type="button" className="adminCustomerEngagement-btn" aria-pressed={previewViewport === 'mobile'} onClick={() => setPreviewViewport('mobile')}>Mobile preview</button>
              </div>
              <EmailPreview subject={preview.subject} preheader={preview.preheader} text={preview.text} html={preview.html} viewport={previewViewport} />
            </>
          ) : null}
          <div className="adminCustomerEngagement-panel">
            <div className="adminCustomerEngagement-panelHead">
              <h3>Campaign reporting</h3>
            </div>
            <div className="adminCustomerEngagement-panelBody">
              <p className="adminCustomerEngagement-note">Verified campaign status only. Live sends remain off until final release review.</p>
              <div className="adminCustomerEngagement-tableWrap">
                <table className="adminCustomerEngagement-table">
                  <thead>
                    <tr>
                      <th scope="col">Campaign</th>
                      <th scope="col">Status</th>
                      <th scope="col">Reviewed</th>
                      <th scope="col">Planned send</th>
                      <th scope="col">Delivered</th>
                      <th scope="col">Queued</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaignReporting.map((row) => (
                      <tr key={row.id}>
                        <td>{row.name}</td>
                        <td>{row.status}</td>
                        <td>{row.reviewed ? 'Yes' : 'No'}</td>
                        <td>{row.plannedSendAt || 'Unavailable'}</td>
                        <td className="adminCustomerEngagement-num">{row.delivered ?? 0}</td>
                        <td className="adminCustomerEngagement-num">{row.queued ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className="adminCustomerEngagement-panel">
            <div className="adminCustomerEngagement-panelHead">
              <h3>Adult lead captures</h3>
            </div>
            <div className="adminCustomerEngagement-panelBody">
              <p className="adminCustomerEngagement-note">Public resource requests stay separate from discovered institutional prospects. Newsletter enrollment requires an explicit adult opt-in.</p>
              {leadCaptures.length ? (
                <ul>
                  {leadCaptures.map((capture) => (
                    <li key={capture.id}>{capture.email} · {capture.journey.replace(/_/g, ' ')} · {capture.subscribed ? 'subscribed with consent' : 'not subscribed'}{capture.campaign ? ` · ${capture.campaign}` : ''}</li>
                  ))}
                </ul>
              ) : (
                <p>No isolated lead captures yet.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {phase === 'ready' && subtab === 'templates' ? (
        <div>
          <div className="adminCustomerEngagement-actions">
            <button type="button" className="adminCustomerEngagement-btn" aria-pressed={previewViewport === 'desktop'} onClick={() => setPreviewViewport('desktop')}>Desktop preview</button>
            <button type="button" className="adminCustomerEngagement-btn" aria-pressed={previewViewport === 'mobile'} onClick={() => setPreviewViewport('mobile')}>Mobile preview</button>
          </div>
          {templates.map((template) => (
            <article key={template.id} className="adminCustomerEngagement-template">
              <div className="adminCustomerEngagement-form">
                <div className="adminCustomerEngagement-field">
                  <label htmlFor={`subject-${template.id}`}>Subject line</label>
                  <input
                    id={`subject-${template.id}`}
                    value={templateDrafts[template.id]?.subject || template.subject}
                    onChange={(event) => setTemplateDrafts({
                      ...templateDrafts,
                      [template.id]: {
                        subject: event.target.value,
                        preheader: templateDrafts[template.id]?.preheader || template.preheader || '',
                        imageBlocks: templateDrafts[template.id]?.imageBlocks || template.imageBlocks || [],
                      },
                    })}
                  />
                </div>
                <div className="adminCustomerEngagement-field">
                  <label htmlFor={`preheader-${template.id}`}>Preheader text</label>
                  <input
                    id={`preheader-${template.id}`}
                    value={templateDrafts[template.id]?.preheader || template.preheader || ''}
                    onChange={(event) => setTemplateDrafts({
                      ...templateDrafts,
                      [template.id]: {
                        subject: templateDrafts[template.id]?.subject || template.subject,
                        preheader: event.target.value,
                        imageBlocks: templateDrafts[template.id]?.imageBlocks || template.imageBlocks || [],
                      },
                    })}
                  />
                </div>
                <div className="adminCustomerEngagement-field--full">
                  <label>Email images</label>
                  <EmailMediaLibrary
                    assets={mediaAssets}
                    blocks={templateDrafts[template.id]?.imageBlocks || template.imageBlocks || []}
                    onChange={(imageBlocks) => setTemplateDrafts({
                      ...templateDrafts,
                      [template.id]: {
                        subject: templateDrafts[template.id]?.subject || template.subject,
                        preheader: templateDrafts[template.id]?.preheader || template.preheader || '',
                        imageBlocks,
                      },
                    })}
                    onLibraryChange={refresh}
                    postAction={postAction}
                  />
                </div>
                <div className="adminCustomerEngagement-field--full">
                  <button type="button" className="adminCustomerEngagement-btn" onClick={() => void handleTemplateSave(template.id)}>Save template</button>
                </div>
              </div>
              <EmailPreview
                subject={templateDrafts[template.id]?.subject || template.subject}
                preheader={templateDrafts[template.id]?.preheader || template.preheader}
                text={template.text}
                html={template.html}
                viewport={previewViewport}
              />
            </article>
          ))}
        </div>
      ) : null}

      {phase === 'ready' && subtab === 'activity' ? (
        <div className="adminCustomerEngagement-tableWrap">
          <table className="adminCustomerEngagement-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Event</th>
                <th scope="col">Detail</th>
              </tr>
            </thead>
            <tbody>
              {activity.map((item) => (
                <tr key={item.id}>
                  <td>{formatActivityTime(item.at)}</td>
                  <td>{item.type.replace(/_/g, ' ')}</td>
                  <td>{item.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
