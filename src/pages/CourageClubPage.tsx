import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import CourageClubBanner from '../components/courage/CourageClubBanner';
import EditorialSectionNav from '../components/courage/EditorialSectionNav';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import GlobalNotification from '../components/GlobalNotification';
import { RESOURCES, getThumbnailUrl, type Audience, type ResourceType } from '../data/resources';
import {
  ACADEMY_PATH,
  BMC_RESET_TOOLS_PATH,
  COURAGE_CLUB_ACTIVITIES_PATH,
  COURAGE_CLUB_COLORING_PATH,
  COURAGE_CLUB_PATH,
  courageClubResourcePath,
} from '../config/courageRoutes';
import { COURAGE_CLUB_NAV } from '../config/courageClubNav';
import { COURAGE_CLUB_FAQ_IMAGE } from '../config/courageClubCampaigns';
import { submitNetlifyForm } from '../utils/netlifyForms';
import '../styles/academy-2027.css';
import '../styles/courage-club.css';
import '../styles/editorial-nav.css';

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

type CollectionId = 'create' | 'wallpapers' | 'practice' | 'play';
type GridDensity = 'editorial' | 'compact';

export default function CourageClubPage() {
  const location = useLocation();
  const [selectedType, setSelectedType] = useState<ResourceType | 'all'>('coloring');
  const [selectedAudience, setSelectedAudience] = useState<Audience | 'all'>('all');
  const [collection, setCollection] = useState<CollectionId>('create');
  const [density, setDensity] = useState<GridDensity>('editorial');
  const [notifySubmitting, setNotifySubmitting] = useState(false);
  const [notifySuccess, setNotifySuccess] = useState(false);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [notifyShowNotice, setNotifyShowNotice] = useState(false);
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);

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
      setCollection(
        tabToType[tabParam] === 'worksheet' || tabToType[tabParam] === 'teacher-pack'
          ? 'practice'
          : tabToType[tabParam] === 'wallpaper'
            ? 'wallpapers'
            : 'create',
      );
    } else if (typeParam && ['wallpaper', 'coloring', 'worksheet', 'teacher-pack'].includes(typeParam)) {
      setSelectedType(typeParam as ResourceType);
      setCollection(
        typeParam === 'worksheet' || typeParam === 'teacher-pack'
          ? 'practice'
          : typeParam === 'wallpaper'
            ? 'wallpapers'
            : 'create',
      );
    }

    if (audienceParam === 'kids') setSelectedAudience('students');
    else if (audienceParam && ['parents', 'teachers', 'all'].includes(audienceParam)) setSelectedAudience(audienceParam as Audience);

    const hash = location.hash.replace('#', '');
    if (hash === 'practice' || hash === 'play' || hash === 'create' || hash === 'wallpapers') setCollection(hash);
    if (hash === 'practice') setSelectedType('worksheet');
    if (hash === 'wallpapers') setSelectedType('wallpaper');
    if (hash === 'create' && !typeParam && !tabParam) setSelectedType('coloring');
    if (!hash && !typeParam && !tabParam && location.pathname === COURAGE_CLUB_PATH) {
      setCollection('create');
      setSelectedType('coloring');
    }
    if (hash === 'downloads' || hash === 'library' || hash === 'faq' || hash === 'create' || hash === 'practice' || hash === 'play' || hash === 'wallpapers') {
      const timeoutId = window.setTimeout(() => {
        const target = document.getElementById(hash === 'downloads' || hash === 'library' ? 'downloads' : hash);
        if (!target) return;
        const top = target.getBoundingClientRect().top + window.scrollY - 120;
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

  const worksheetResources = useMemo(
    () => RESOURCES.filter((resource) => resource.type === 'worksheet'),
    [],
  );
  const showTeacherPack = collection === 'practice' && selectedType === 'teacher-pack';
  const showPractice = collection === 'practice' && !showTeacherPack;
  const showLibrary = collection === 'create' || collection === 'wallpapers' || showTeacherPack;
  const downloadableResources = showPractice ? worksheetResources : filteredResources;

  const handleDownloadAll = async () => {
    if (downloadableResources.length === 0 || isDownloadingAll) return;
    setIsDownloadingAll(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (const resource of downloadableResources) {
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
      downloadableResources.forEach((resource, index) => {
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

  const navActiveId =
    collection === 'play' ? 'play'
      : collection === 'practice' ? 'practice'
        : collection === 'wallpapers' ? 'wallpapers'
          : 'create';

  const collectionKind =
    selectedType === 'wallpaper' ? 'wallpaper'
      : selectedType === 'coloring' ? 'coloring'
        : 'resource';

  return (
    <div className="cc-brand-2027 cc-courage-club min-h-screen">
      <PublicPageSeo
        title="The Courage Club | Caiden's Courage"
        description="Free creative resources for extraordinary minds, including coloring pages, wallpapers, worksheets, and play experiences."
        path={COURAGE_CLUB_PATH}
      />
      <CourageHeader />
      <main>
        <EditorialSectionNav
          items={[...COURAGE_CLUB_NAV]}
          ariaLabel="Courage Club collections"
          activeId={navActiveId}
          trailing={showLibrary || showPractice ? (
            <div className="cc-editorial-nav__density" role="group" aria-label="Grid density">
              <button
                type="button"
                className={density === 'editorial' ? 'is-active' : undefined}
                aria-pressed={density === 'editorial'}
                onClick={() => setDensity('editorial')}
              >
                3
              </button>
              <button
                type="button"
                className={density === 'compact' ? 'is-active' : undefined}
                aria-pressed={density === 'compact'}
                onClick={() => setDensity('compact')}
              >
                4
              </button>
            </div>
          ) : undefined}
        />

        <CourageClubBanner />
        <span id="create" className="cc-academy-hash-alias" />
        <span id="practice" className="cc-academy-hash-alias" />
        <span id="wallpapers" className="cc-academy-hash-alias" />

        {showLibrary ? (
          <section id="downloads" className="cc-club-library" aria-labelledby="courage-club-library-heading">
            <div className="cc-club-library__bar">
              <h2 id="courage-club-library-heading">
                {selectedType === 'wallpaper' ? 'Wallpapers' : selectedType === 'worksheet' ? 'SEL Worksheets' : selectedType === 'teacher-pack' ? 'Sample materials' : 'Coloring Pages'}
              </h2>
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
              <div className={`cc-club-grid cc-club-grid--${collectionKind}${density === 'compact' ? ' cc-club-grid--compact' : ''}`}>
                {filteredResources.map((resource) => (
                  <article key={resource.id} className={`cc-club-card cc-club-card--${resource.type}`}>
                    <Link to={courageClubResourcePath(resource.id)} className="cc-club-card__media">
                      <img src={getThumbnailUrl(resource.fileUrl)} alt={resource.title} width={800} height={800} />
                    </Link>
                    <h3>{resource.title}</h3>
                    <a className="cc-club-download" href={resource.fileUrl} download={resource.title}>Download</a>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : showPractice ? (
          <section id="downloads" className="cc-club-library" aria-labelledby="courage-club-practice-heading">
            <h2 id="courage-club-practice-heading" className="sr-only">Practice</h2>
            <section className="cc-club-practice-section" aria-labelledby="courage-club-library-heading">
              <div className="cc-club-library__bar">
                <h2 id="courage-club-library-heading">SEL Worksheets</h2>
                {worksheetResources.length > 0 ? (
                  <button type="button" className="cc-brand-btn cc-club-btn" onClick={() => void handleDownloadAll()} disabled={isDownloadingAll}>
                    {isDownloadingAll ? 'Creating zip…' : 'Download Worksheet'}
                  </button>
                ) : null}
              </div>
              <div className={`cc-club-grid cc-club-grid--resource${density === 'compact' ? ' cc-club-grid--compact' : ''}`}>
                {worksheetResources.map((resource) => (
                  <article key={resource.id} className={`cc-club-card cc-club-card--${resource.type}`}>
                    <Link to={courageClubResourcePath(resource.id)} className="cc-club-card__media">
                      <img src={getThumbnailUrl(resource.fileUrl)} alt={resource.title} width={800} height={800} />
                    </Link>
                    <h3>{resource.title}</h3>
                    <a className="cc-club-download" href={resource.fileUrl} download={resource.title}>Download</a>
                  </article>
                ))}
              </div>
            </section>
            <section className="cc-club-practice-section cc-club-practice-tools" aria-labelledby="courage-club-focus-tools-heading">
              <div className="cc-club-library__bar">
                <h2 id="courage-club-focus-tools-heading">Focus Tools</h2>
              </div>
              <div className={`cc-club-grid cc-club-grid--resource${density === 'compact' ? ' cc-club-grid--compact' : ''}`}>
                <article className="cc-club-card">
                  <Link to={BMC_RESET_TOOLS_PATH} className="cc-club-card__media">
                    <img
                      src="/images/caidenscourage/store thumbnails/b_4_complimentary.webp"
                      alt="B-4 Focus Tools"
                      width={800}
                      height={800}
                    />
                  </Link>
                  <h3>B-4 Focus Tools</h3>
                  <p>B-4 Reset Tools help kids pause, name what they feel, and take one small step back toward calm.</p>
                  <Link className="cc-club-download" to={BMC_RESET_TOOLS_PATH}>Open Focus Tools</Link>
                </article>
              </div>
            </section>
          </section>
        ) : collection === 'play' ? (
          <section id="play" className="cc-club-play" aria-labelledby="courage-club-play-heading">
            <h2 id="courage-club-play-heading" className="sr-only">Play</h2>
            <div className="cc-club-play__grid">
              <article className="cc-club-play__card">
                <div className="cc-club-play__media">
                  <img
                    src="/images/characters/B4_Robot_Hero.webp"
                    alt="Blue B-4 guide character"
                    width={771}
                    height={1494}
                  />
                </div>
                <h3>B-4 Flight</h3>
                <p>Take flight with B-4 in an interactive adventure that encourages attention, timing and persistence.</p>
              </article>
              <article className="cc-club-play__card">
                <div className="cc-club-play__media cc-club-play__media--landscape">
                  <img
                    src="/images/caidenscourage/Game-Hub/courage-in-the-dark.webp"
                    alt="Illustrated forest adventure from Focus Flame Adventures"
                    width={1672}
                    height={941}
                  />
                </div>
                <h3>Focus Flame Adventures</h3>
                <p>Explore extraordinary worlds, discover new challenges and practice courage along the way.</p>
              </article>
            </div>
            <div className="cc-club-play__invite">
              <p className="cc-brand-kicker cc-brand-kicker--ink">Focus Flame Academy</p>
              <h2>The adventure continues.</h2>
              <p>Discover interactive adventures, games and activities designed for extraordinary minds.</p>
              <Link to={ACADEMY_PATH} className="cc-brand-btn cc-club-btn">
                Discover the Academy
              </Link>
            </div>
          </section>
        ) : null}

        <section id="faq" className="cc-club-editorial" aria-labelledby="courage-club-faq-heading">
          <div className="cc-club-editorial__media">
            <img
              src={COURAGE_CLUB_FAQ_IMAGE.src}
              srcSet={COURAGE_CLUB_FAQ_IMAGE.srcSet}
              sizes="(min-width: 768px) 48vw, 100vw"
              alt={COURAGE_CLUB_FAQ_IMAGE.alt}
              width={COURAGE_CLUB_FAQ_IMAGE.width}
              height={COURAGE_CLUB_FAQ_IMAGE.height}
              loading="lazy"
              decoding="async"
            />
          </div>
          <div className="cc-club-editorial__copy">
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

            <div className="cc-club-notify" aria-labelledby="courage-club-notify-heading">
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
            </div>
          </div>
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
