import React, { useEffect, useMemo, useState } from 'react';
import { browserRuntimeHeaders } from '../../../lib/supabaseRuntimeContext';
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
  productLinkId?: string;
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
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [queue, setQueue] = useState<QueueJob[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [scheduler, setScheduler] = useState<SchedulerHealth | null>(null);
  const [emergencyStop, setEmergencyStop] = useState(false);
  const [campaignForm, setCampaignForm] = useState({
    name: 'The Courage Chronicle',
    kind: 'newsletter',
    segment: 'consented_adults',
    subject: 'The Courage Chronicle',
    preheader: 'The weekly Caiden’s Courage newsletter for opted-in adults.',
    imageId: 'cover',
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
  const [templateDrafts, setTemplateDrafts] = useState<Record<string, { subject: string; preheader: string }>>({});
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    classification: 'potential_customer',
    organizationName: '',
    source: 'admin_manual',
    notes: '',
    marketingConsent: false,
  });

  const selected = useMemo(
    () => contacts.find((contact) => contact.email === selectedEmail) || contacts[0] || null,
    [contacts, selectedEmail],
  );

  async function refresh() {
    setPhase('loading');
    setMessage(null);
    try {
      const [overview, contactBody, organizationBody, automationBody, campaignBody, templateBody, activityBody] = await Promise.all([
        crmFetch('overview'),
        crmFetch('contacts'),
        crmFetch('organizations'),
        crmFetch('automations'),
        crmFetch('campaigns'),
        crmFetch('templates'),
        crmFetch('activity'),
      ]);
      setLabel(overview.label || 'DEMO');
      setAnalytics(overview.analytics || null);
      setLimitations(overview.limitations || []);
      setContacts(contactBody.contacts || []);
      setOrganizations(organizationBody.organizations || []);
      setJourneys(automationBody.journeys || overview.journeys || []);
      setQueue(automationBody.queue || overview.queue || []);
      setCampaigns(campaignBody.campaigns || []);
      setScheduler(automationBody.scheduler || overview.scheduler || null);
      setEmergencyStop(Boolean(automationBody.emergencyStop || overview.emergencyStop));
      const nextTemplates = templateBody.templates || [];
      setTemplates(nextTemplates);
      setTemplateDrafts(Object.fromEntries(nextTemplates.map((template: Template) => [
        template.id,
        { subject: template.subject, preheader: template.preheader || '' },
      ])));
      setActivity(activityBody.activity || []);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }

  useEffect(() => {
    void refresh();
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
        }),
      });
      await refresh();
      setMessage('Template subject and preheader saved in the isolated preview.');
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
                  </dl>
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
            Drafts stay unpublished until an administrator reviews the content. Recurring newsletters never send unreviewed editions.
          </p>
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
            <div className="adminCustomerEngagement-field">
              <label htmlFor="campaign-image">Image</label>
              <select id="campaign-image" value={campaignForm.imageId} onChange={(event) => setCampaignForm({ ...campaignForm, imageId: event.target.value })}>
                <option value="cover">Book cover</option>
                <option value="opened">Opened book</option>
                <option value="character">Caiden portrait</option>
              </select>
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
                      },
                    })}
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
