import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import GlobalNotification from '../components/GlobalNotification';
import { RESOURCES, getThumbnailUrl, type Audience, type ResourceType } from '../data/resources';
import {
  B4_GUIDE_PATH,
  BMC_RESET_TOOLS_PATH,
  COURAGE_CLUB_ACTIVITIES_PATH,
  COURAGE_CLUB_COLORING_PATH,
  FOCUS_FLAME_LAB_PATH,
  GAMES_PATH,
} from '../config/courageRoutes';
import { submitNetlifyForm } from '../utils/netlifyForms';
import '../styles/academy-2027.css';
import '../styles/courage-club.css';

const FAQ = [
  ['Are these resources free?', 'Yes. All resources on this page are free to download and designed to support courage, creativity, and neurodiverse kids.'],
  ['Do I need an account to download?', 'No account needed. Simply click the download button on any resource to get started.'],
  ['What ages are these for?', 'Most resources are designed for ages 6-12, but many can be adapted for younger or older kids. Check the age range on each resource card.'],
  ['Can I use these in the classroom?', 'Absolutely! Many resources are designed for classroom use. Look for the "Classroom & Home" or "Classroom" tag on resource cards.'],
  ['Can I print these worksheets?', "Yes! All printable resources are designed to be printed at home or in the classroom. They're formatted for standard letter-size paper."],
  ['How do I use the SEL worksheets?', 'SEL worksheets can be used one-on-one, in small groups, or as a class activity. Each worksheet includes guidance for use at home or in the classroom.'],
  ["What if I can't open the file?", "Most resources are PDFs, which can be opened with any PDF reader. If you're having trouble, try using a different browser or device. Contact us if you need help."],
  ['Will you add more resources?', "Yes! We're always creating new resources. Check back regularly or sign up to be notified when new downloads are available."],
] as const;

const COLLECTIONS = [
  { id: 'create', label: 'Create', types: ['coloring', 'wallpaper'] as ResourceType[] },
  { id: 'practice', label: 'Practice', types: ['worksheet', 'teacher-pack'] as ResourceType[] },
  { id: 'play', label: 'Play', types: [] as ResourceType[] },
] as const;

export default function CourageClubPage() {
  const location = useLocation();
  const [selectedType, setSelectedType] = useState<ResourceType | 'all'>('coloring');
  const [selectedAudience, setSelectedAudience] = useState<Audience | 'all'>('all');
  const [collection, setCollection] = useState<'create' | 'practice' | 'play'>('create');
  const [notifySubmitting, setNotifySubmitting] = useState(false);
  const [notifySuccess, setNotifySuccess] = useState(false);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [notifyShowNotice, setNotifyShowNotice] = useState(false);
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);

  useEffect(() => {
    document.title = "The Courage Club | Caiden's Courage";
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const typeParam = params.get('type');
    const tabParam = params.get('tab');
    const audienceParam = params.get('audience');
    const tabToType: Record<string, ResourceType> = {
      wallpapers: 'wallpaper',
      wallpaper: 'wallpaper',
      coloring: 'coloring',
      'coloring-pages': 'coloring',
      worksheets: 'worksheet',
      worksheet: 'worksheet',
      activities: 'worksheet',
      'teacher-packs': 'teacher-pack',
      'teacher-pack': 'teacher-pack',
    };

    if (location.pathname === COURAGE_CLUB_COLORING_PATH || location.pathname.endsWith('/coloring-pages')) {
      setSelectedType('coloring');
      setCollection('create');
    } else if (location.pathname === COURAGE_CLUB_ACTIVITIES_PATH || location.pathname.endsWith('/activities')) {
      setSelectedType('worksheet');
      setCollection('practice');
    } else if (typeParam === 'all') {
      setSelectedType('coloring');
      setCollection('create');
    } else if (tabParam && tabToType[tabParam]) {
      setSelectedType(tabToType[tabParam]);
      setCollection(tabToType[tabParam] === 'worksheet' || tabToType[tabParam] === 'teacher-pack' ? 'practice' : 'create');
    } else if (typeParam && ['wallpaper', 'coloring', 'worksheet', 'teacher-pack'].includes(typeParam)) {
      setSelectedType(typeParam as ResourceType);
      setCollection(typeParam === 'worksheet' || typeParam === 'teacher-pack' ? 'practice' : 'create');
    }

    if (audienceParam === 'kids') setSelectedAudience('students');
    else if (audienceParam && ['parents', 'teachers', 'all'].includes(audienceParam)) setSelectedAudience(audienceParam as Audience);

    const hash = location.hash.replace('#', '');
    if (hash === 'practice' || hash === 'play' || hash === 'create') setCollection(hash);
    if (hash === 'downloads' || hash === 'library' || hash === 'faq' || hash === 'create' || hash === 'practice' || hash === 'play') {
      const timeoutId = window.setTimeout(() => {
        const target = document.getElementById(hash === 'downloads' || hash === 'library' ? 'downloads' : hash);
        if (!target) return;
        const top = target.getBoundingClientRect().top + window.scrollY - 88;
        window.scrollTo({ top, behavior: 'smooth' });
      }, 150);
      return () => window.clearTimeout(timeoutId);
    }
    return undefined;
  }, [location.search, location.hash, location.pathname]);

  const filteredResources = useMemo(() => {
    return RESOURCES.filter((resource) => {
      if (selectedType !== 'all' && resource.type !== selectedType) return false;
      if (selectedAudience !== 'all' && !resource.audience.includes(selectedAudience)) return false;
      return true;
    });
  }, [selectedType, selectedAudience]);

  const handleDownloadAll = async () => {
    if (filteredResources.length === 0 || isDownloadingAll) return;
    setIsDownloadingAll(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (const resource of filteredResources) {
        const filename = resource.fileUrl.split('/').pop() || `${resource.title.replace(/\s+/g, '-')}.jpg`;
        const res = await fetch(resource.fileUrl);
        if (res.ok) zip.file(filename, await res.blob());
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(zipBlob);
      link.download = `Caiden-Courage-${selectedType}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    } catch {
      filteredResources.forEach((resource, index) => {
        window.setTimeout(() => {
          const link = document.createElement('a');
          link.href = resource.fileUrl;
          link.download = resource.fileUrl.split('/').pop() || resource.title;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }, index * 400);
      });
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const handleResourceNotifySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const email = (form.elements.namedItem('email') as HTMLInputElement)?.value?.trim();
    const botField = (form.elements.namedItem('bot-field') as HTMLInputElement)?.value || '';
    if (!email || !adultConfirmed || notifySubmitting) return;
    setNotifySubmitting(true);
    setNotifyError(null);
    try {
      const res = await submitNetlifyForm('resource_notify', { email, 'bot-field': botField });
      if (res.ok) {
        setNotifySuccess(true);
        setNotifyShowNotice(true);
        (form.elements.namedItem('email') as HTMLInputElement).value = '';
      } else {
        setNotifyError('Please try again in a moment.');
        setNotifyShowNotice(true);
      }
    } catch {
      setNotifyError('Please try again in a moment.');
      setNotifyShowNotice(true);
    } finally {
      setNotifySubmitting(false);
    }
  };

  const downloadAllLabel =
    selectedType === 'coloring' ? 'Download All Coloring Pages'
      : selectedType === 'wallpaper' ? 'Download All Wallpapers'
        : selectedType === 'worksheet' ? 'Download Worksheet'
          : null;

  return (
    <div className="cc-brand-2027 cc-courage-club min-h-screen">
      <CourageHeader />
      <main>
        <section className="cc-club-hero" aria-labelledby="courage-club-heading">
          <p className="cc-brand-kicker cc-brand-kicker--ink">The Courage Club</p>
          <h1 id="courage-club-heading">Made for minds that wander.</h1>
          <p>Free creative resources for extraordinary minds.</p>
        </section>

        <section className="cc-club-collections" aria-label="Courage Club collections">
          {COLLECTIONS.map((item) => (
            <a
              key={item.id}
              id={item.id}
              href={`#${item.id}`}
              className={collection === item.id ? 'is-active' : undefined}
              onClick={() => {
                setCollection(item.id);
                if (item.id === 'create') setSelectedType('coloring');
                if (item.id === 'practice') setSelectedType('worksheet');
              }}
            >
              {item.label}
            </a>
          ))}
        </section>

        {collection !== 'play' ? (
          <section id="downloads" className="cc-club-library" aria-labelledby="courage-club-library-heading">
            <div className="cc-club-library__bar">
              <h2 id="courage-club-library-heading">
                {selectedType === 'wallpaper' ? 'Wallpapers' : selectedType === 'worksheet' ? 'SEL Worksheets' : selectedType === 'teacher-pack' ? 'Sample materials' : 'Coloring Pages'}
              </h2>
              <div className="cc-club-filters">
                {collection === 'create' ? (
                  <>
                    <button type="button" className={selectedType === 'coloring' ? 'is-active' : undefined} onClick={() => setSelectedType('coloring')}>Coloring pages</button>
                    <button type="button" className={selectedType === 'wallpaper' ? 'is-active' : undefined} onClick={() => setSelectedType('wallpaper')}>Wallpapers</button>
                  </>
                ) : (
                  <>
                    <button type="button" className={selectedType === 'worksheet' ? 'is-active' : undefined} onClick={() => setSelectedType('worksheet')}>SEL worksheets</button>
                    <Link to={BMC_RESET_TOOLS_PATH}>B-4 Focus Tools</Link>
                  </>
                )}
              </div>
              {downloadAllLabel && filteredResources.length > 0 ? (
                <button type="button" className="cc-brand-btn cc-club-btn" onClick={() => void handleDownloadAll()} disabled={isDownloadingAll}>
                  {isDownloadingAll ? 'Creating zip…' : downloadAllLabel}
                </button>
              ) : null}
            </div>

            {filteredResources.length === 0 ? (
              <div className="cc-club-empty">
                <p>These sample materials are requested through the existing resource library filters.</p>
                <form name="resource_notify" method="POST" data-netlify="true" data-netlify-honeypot="bot-field" action="/braveminds/notify-success" onSubmit={handleResourceNotifySubmit}>
                  <input type="hidden" name="form-name" value="resource_notify" />
                  <p className="hidden"><label>Don&apos;t fill this out: <input name="bot-field" /></label></p>
                  <label htmlFor="club-empty-email">Adult email address</label>
                  <input id="club-empty-email" type="email" name="email" required autoComplete="email" />
                  <label className="cc-club-consent">
                    <input type="checkbox" checked={adultConfirmed} onChange={(event) => setAdultConfirmed(event.target.checked)} />
                    I am an adult family member, educator, or organization contact.
                  </label>
                  <button type="submit" className="cc-brand-btn cc-club-btn" disabled={notifySubmitting || !adultConfirmed}>
                    {notifySuccess ? 'Subscribed!' : notifySubmitting ? 'Sending…' : 'Notify Me'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="cc-club-grid">
                {filteredResources.map((resource) => (
                  <article key={resource.id} className="cc-club-card">
                    <a href={resource.fileUrl} target="_blank" rel="noopener noreferrer">
                      <img src={getThumbnailUrl(resource.fileUrl)} alt={resource.title} width={800} height={800} />
                    </a>
                    <h3>{resource.title}</h3>
                    <a className="cc-brand-btn cc-club-btn" href={resource.fileUrl} download={resource.title}>Download</a>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="cc-club-library" aria-labelledby="courage-club-play-heading">
            <h2 id="courage-club-play-heading">Play</h2>
            <div className="cc-club-grid">
              <article className="cc-club-card">
                <img src="/images/characters/B4_Robot_Hero.webp" alt="" />
                <h3>B-4 Guide</h3>
                <p>Existing guided focus experience. Access follows the current B-4 Guide requirements.</p>
                <Link className="cc-brand-btn cc-club-btn" to={B4_GUIDE_PATH}>Open B-4 Guide</Link>
              </article>
              <article className="cc-club-card">
                <img src="/images/caidenscourage/Game-Hub/courage-in-the-dark.webp" alt="" />
                <h3>Focus Flame Adventures</h3>
                <p>Existing adventure experience. Pilot access requirements are unchanged.</p>
                <Link className="cc-brand-btn cc-club-btn" to={FOCUS_FLAME_LAB_PATH}>Open Focus Flame Adventures</Link>
              </article>
              <article className="cc-club-card">
                <img src="/images/caidenscourage/Game assets/storygame_thumbnail.webp" alt="" />
                <h3>Games</h3>
                <p>Existing games remain at their current destinations.</p>
                <Link className="cc-brand-btn cc-club-btn" to={GAMES_PATH}>Open games</Link>
              </article>
            </div>
          </section>
        )}

        <section id="faq" className="cc-club-faq" aria-labelledby="courage-club-faq-heading">
          <h2 id="courage-club-faq-heading">Frequently asked questions</h2>
          <p>Parents, teachers, and students can download resources instantly. No login required.</p>
          <div className="cc-academy-groups">
            {FAQ.map(([question, answer]) => (
              <details key={question} className="cc-academy-detail">
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="cc-club-notify" aria-labelledby="courage-club-notify-heading">
          <h2 id="courage-club-notify-heading">Get notified when new free resources are added</h2>
          <p>Adult family members, educators, and organization contacts can join for free tools and updates.</p>
          <form name="resource_notify" method="POST" data-netlify="true" data-netlify-honeypot="bot-field" action="/braveminds/notify-success" onSubmit={handleResourceNotifySubmit}>
            <input type="hidden" name="form-name" value="resource_notify" />
            <p className="hidden"><label>Don&apos;t fill this out: <input name="bot-field" /></label></p>
            <label htmlFor="club-notify-email">Adult email address</label>
            <input id="club-notify-email" type="email" name="email" required autoComplete="email" placeholder="Enter your email" />
            <label className="cc-club-consent">
              <input type="checkbox" checked={adultConfirmed} onChange={(event) => setAdultConfirmed(event.target.checked)} />
              I am an adult family member, educator, or organization contact.
            </label>
            <button type="submit" className="cc-brand-btn cc-club-btn" disabled={notifySubmitting || !adultConfirmed}>
              {notifySuccess ? 'Subscribed!' : notifySubmitting ? 'Sending…' : 'Subscribe'}
            </button>
          </form>
          {notifyShowNotice ? (
            <GlobalNotification
              show={notifyShowNotice}
              title={notifySuccess ? "You're in!" : "Hmm — that didn't send."}
              message={notifySuccess ? "Thanks — we'll email you shortly. Keep an eye on your inbox (and spam folder)." : notifyError || 'Please try again in a moment.'}
              tone={notifySuccess ? 'success' : 'error'}
              durationMs={4000}
              autoClose
              onClose={() => { setNotifyShowNotice(false); setNotifySuccess(false); }}
            />
          ) : null}
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
