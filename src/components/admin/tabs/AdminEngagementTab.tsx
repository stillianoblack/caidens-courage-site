import React, { useEffect, useMemo, useState } from 'react';
import { buildEngagementPreview, prepareCampaign, renderTemplate } from '../../../lib/engagementEngine';
import { preparedCoverage } from '../../../lib/purchaserCoverage';
import { browserRuntimeHeaders } from '../../../lib/supabaseRuntimeContext';

type LiveCounts = {
  purchasers: number | null;
  bookUnregistered: number | null;
  bundleUnredeemed: number | null;
  notStarted: number | null;
  inactiveSevenDays: number | null;
  firstAdventure: number | null;
  explorerCandidates: number | null;
  suppressed: number | null;
  historicalPurchasers: number | null;
  newPurchasers: number | null;
  consentGranted?: number | null;
  consentUnknown?: number | null;
  consentDenied?: number | null;
  unsubscribed?: number | null;
  deliveryQueued?: number | null;
  deliverySent?: number | null;
  deliveryFailed?: number | null;
};

type DraftCampaign = {
  title?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  status?: string;
  send?: boolean;
  recipientCount?: number | null;
  suppressed?: Record<string, number>;
};

type LiveReport = {
  label?: string;
  mode?: string;
  refreshedAt?: string;
  completeness?: string;
  limitations?: string[];
  historicalCutoff?: string | null;
  sendsEnabled?: boolean;
  counts?: Partial<LiveCounts>;
  draft?: DraftCampaign;
};

type EngagementTabProps = {
  now?: Date;
  source?: 'demo' | 'live';
};

const COUNT_FIELDS: Array<{ key: keyof LiveCounts; label: string }> = [
  { key: 'purchasers', label: 'Known adult purchasers' },
  { key: 'bookUnregistered', label: 'Paperback and hardcover, not registered' },
  { key: 'bundleUnredeemed', label: 'Bundle claims not redeemed' },
  { key: 'notStarted', label: 'Registered, no activity after 48 hours' },
  { key: 'inactiveSevenDays', label: 'Inactive for seven days' },
  { key: 'firstAdventure', label: 'First adventure completed' },
  { key: 'explorerCandidates', label: 'Free Explorer candidates' },
  { key: 'suppressed', label: 'Suppressed, refunded, or disputed' },
  { key: 'historicalPurchasers', label: 'Historical purchasers' },
  { key: 'newPurchasers', label: 'New purchases' },
  { key: 'consentGranted', label: 'Consent confirmed' },
  { key: 'consentUnknown', label: 'Consent unknown' },
  { key: 'consentDenied', label: 'Consent denied' },
  { key: 'unsubscribed', label: 'Unsubscribed' },
  { key: 'deliveryQueued', label: 'Recorded deliveries queued' },
  { key: 'deliverySent', label: 'Recorded deliveries sent' },
  { key: 'deliveryFailed', label: 'Recorded deliveries failed' },
];

function displayCount(value: number | null | undefined) {
  return value == null ? 'Unknown' : String(value);
}

export default function AdminEngagementTab({ now, source = 'demo' }: EngagementTabProps) {
  const demo = useMemo(() => buildEngagementPreview(now), [now]);
  const [view, setView] = useState<'demo' | 'live'>(source === 'live' ? 'live' : 'demo');
  const [live, setLive] = useState<LiveReport | null>(null);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'ready' | 'error'>(source === 'live' ? 'loading' : 'idle');
  const [templateId, setTemplateId] = useState(demo.templates[0]?.id || 'explorer_invitation');

  useEffect(() => {
    if (view !== 'live') return undefined;
    let cancelled = false;
    setPhase('loading');
    const headers = browserRuntimeHeaders();
    fetch('/.netlify/functions/admin-engagement?source=live', {
      credentials: 'include',
      cache: 'no-store',
      headers,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('unavailable');
        return response.json();
      })
      .then((report: LiveReport) => {
        if (cancelled) return;
        if (report?.mode !== 'live' || report?.label !== 'LIVE DATA') throw new Error('not-live');
        setLive(report);
        setPhase('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setLive(null);
        setPhase('error');
      });
    return () => { cancelled = true; };
  }, [view]);

  const template = renderTemplate(templateId) || demo.templates[0];
  const demoDraft = useMemo(() => prepareCampaign(demo, 'book_purchase'), [demo]);
  const liveDraft = live?.draft;
  const counts = live?.counts || {};
  const knownCounts = COUNT_FIELDS.map((field) => counts[field.key]);
  const empty = phase === 'ready' && knownCounts.every((value) => value === 0);

  return (
    <section className="adminEngagement" aria-labelledby="engagement-heading">
      <h2 id="engagement-heading" className="adminPortal-cardTitle">Engagement</h2>
      <p className="adminPortal-cardSub">Engagement emails and historical campaigns are off. No premium access is granted from this screen.</p>
      <div className="adminEngagement-modes">
        <button type="button" className="adminPortal-btn" aria-pressed={view === 'live'} onClick={() => setView('live')}>
          Live data
        </button>
        <button type="button" className="adminPortal-btn" aria-pressed={view === 'demo'} onClick={() => setView('demo')}>
          Demo
        </button>
      </div>
      {view === 'demo' ? (
        <div>
          <p className="adminEngagement-label">DEMO</p>
          <p>Synthetic adult accounts. These figures are not production customers.</p>
          <dl className="adminEngagement-metrics">
            <div><dt>Known purchasers</dt><dd>{demo.counts.purchasers}</dd></div>
            <div><dt>Not registered</dt><dd>{demo.counts.unregistered}</dd></div>
            <div><dt>Pending bundle claims</dt><dd>{demo.counts.pendingRedemptions}</dd></div>
          </dl>
        </div>
      ) : (
        <div>
          <p className="adminEngagement-label">LIVE DATA</p>
          {phase === 'loading' ? <p>Loading live customer snapshot.</p> : null}
          {phase === 'error' ? <p role="alert">Live snapshot unavailable. Demo figures are not shown in their place.</p> : null}
          {phase === 'ready' && live ? (
            <>
              <p>Last refreshed {live.refreshedAt}. Source {live.completeness === 'complete' ? 'complete' : 'partial'}.</p>
              {live.historicalCutoff
                ? <p>New purchases are those on or after {live.historicalCutoff}.</p>
                : <p>Activation cutoff is not set. Current purchasers are historical, so new purchases stay unknown.</p>}
              <p>Adult email consent is unknown until a separate preference source is approved.</p>
              {(live.limitations || []).includes('activity_unknown') ? <p>Activity data is incomplete, so inactivity is unknown rather than zero.</p> : null}
              {empty ? <p>No matching adult purchasers.</p> : null}
              <h3>Purchaser coverage</h3>
              <p>Database query {preparedCoverage(live).databaseQuery}. Historical sales coverage is incomplete. A complete database query does not mean every historical purchaser is represented.</p>
              <ul className="adminEngagement-list">
                {preparedCoverage(live).sources.map((source) => (
                  <li key={source.name}>{source.name}: {source.status}. {source.note}</li>
                ))}
              </ul>
              <p>Institutional purchases: Unknown. Last reconciliation {preparedCoverage(live).reconciledAt}.</p>
              <p>Historical Stripe audience is not loaded. Earlier audit counts are not current eligibility.</p>
              <dl className="adminEngagement-metrics">
                {COUNT_FIELDS.map((field) => (
                  <div key={field.key}>
                    <dt>{field.label}</dt>
                    <dd>{displayCount(counts[field.key])}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : null}
        </div>
      )}
      <label className="adminEngagement-template" htmlFor="engagement-template">
        Template preview
        <select id="engagement-template" value={template?.id || ''} onChange={(event) => setTemplateId(event.target.value)}>
          {demo.templates.map((item) => (
            <option key={item.id} value={item.id}>{item.subject}</option>
          ))}
        </select>
      </label>
      {template ? (
        <article className="adminEngagement-preview">
          <h3>{template.subject}</h3>
          <pre>{template.text}</pre>
        </article>
      ) : null}
      <h3>Draft campaign</h3>
      <p>{template?.subject}. Status draft. Send off. No premium access.</p>
      <p>{template?.ctaLabel}: {template?.ctaUrl}</p>
      {view === 'demo' ? (
        <p>{demoDraft.recipientCount} consent-confirmed recipients. Unknown consent stays suppressed.</p>
      ) : liveDraft ? (
        <p>{displayCount(liveDraft.recipientCount)} consent-confirmed recipients. Unknown consent stays suppressed.</p>
      ) : (
        <p>Draft recipient counts stay unavailable until the live snapshot loads.</p>
      )}
      <ul className="adminEngagement-list">
        {Object.entries((view === 'demo' ? demoDraft.suppressed : liveDraft?.suppressed) || {}).map(([reason, count]) => (
          <li key={reason}>{reason}: {count}</li>
        ))}
      </ul>
      <button type="button" className="adminPortal-btn" disabled>
        Approve sends
      </button>
      <p>Sending and campaign approval stay off.</p>
    </section>
  );
}
