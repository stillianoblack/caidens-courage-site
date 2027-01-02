import fs from 'fs';
import path from 'path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('marketing and Enter the World reconciliation', () => {
  const header = read('src/components/courage/CourageHeader.tsx');
  const nav = read('src/config/courageNav.ts');
  const home = read('src/pages/Home.tsx');
  const app = read('src/App.tsx');
  const lazyPages = read('src/routes/lazyPages.tsx');
  const portal = read('src/pages/Portal.tsx');
  const portalForm = read('src/components/courage/PortalAccessForm.tsx');
  const portalHero = read('src/components/courage/PortalHero.tsx');
  const styles = read('src/index.css');

  it('keeps the approved shared marketing navigation', () => {
    expect(header).toContain("label: 'Home'");
    expect(header).toContain("label: 'Store'");
    expect(header).toContain("label: 'Academy'");
    expect(header).toContain("label: 'Story'");
    expect(header).toContain('Membership');
    expect(header).not.toContain('Account');
    expect(nav).toContain("label: 'Characters'");
    expect(nav).toContain("label: 'The World'");
    expect(nav).not.toContain('Read the First Chapter');
    expect(header).toContain('courage-mobile-nav');
  });

  it('keeps the 2027 campaign hero and collection homepage', () => {
    expect(home).toContain('caiden-me-pose_stool.webp');
    expect(home).toContain('td_caiden_bike.webp');
    expect(home).toContain('Courage Begins Within.');
    expect(home).toContain('Every Courage Has a Story.');
    expect(home.indexOf('cc-brand-origin')).toBeGreaterThan(home.indexOf('cc-brand-world'));
    expect(home.indexOf('cc-brand-origin')).toBeLessThan(home.indexOf('cc-brand-characters'));
    expect(home).toContain('Discover Our Story');
    expect(home).toContain('to="/mission"');
    expect(home).toContain('The Courage Collection');
    expect(home).toContain('wearyourcourage_sweaterupdate.webp');
    expect(home).toContain('inside-ffa-caiden-miranda.webp');
    expect(home).not.toContain('caiden_hertiage_livingroom.webp');
    expect(read('src/components/courage/PortalHero.tsx')).toContain('caiden_hertiage_livingroom.webp');
    expect(read('src/config/storeCampaigns.ts')).toContain('caiden_hertiage_livingroom');
    expect(read('src/config/storeCatalog.ts')).toContain('caiden_hertiage_livingroom.webp');
    expect(home).toContain('Inspired by a real kid learning to find his focus.');
    expect(home).toContain('caiden-basketball-heritage.webp');
    expect(home).toContain('Behind the Imagination');
    expect(home).toContain('Where imagination meets the real world.');
    expect(home).not.toContain('caiden_clippers.webp');
    expect(home).not.toContain('heroimage_new_brand_caiden_1.webp');
    expect(home).not.toContain('wearyourcourage.webp');
    expect(home).not.toContain('Caiden_brandsystem_cards-web.webp');
    expect(home).not.toContain('tshirt_grid_image_3.webp');
    expect(home).not.toContain('beyond_the_pages_.webp');
    expect(home).toContain('Shop All');
    expect(home).toContain('See All Characters');
    expect(home).toContain('STORE_PATH');
    expect(home).toContain('STORY_CHARACTERS_PATH');
    expect(home).toContain('CourageCharacterGrid');
    expect(home).toContain('CourageCampaignCaption');
    expect(read('src/components/courage/CourageCharacterGrid.tsx')).toContain('caiden-hotspot.webp');
    expect(read('src/components/courage/CourageCharacterGrid.tsx')).toContain('b4-hotspot.webp');
    expect(read('src/components/courage/CourageCharacterGrid.tsx')).toContain('caiden_hover_sketch.webp');
    expect(read('src/components/courage/CourageCharacterGrid.tsx')).toContain('b_4_hover_sketch.webp');
    expect(read('src/components/courage/CourageFooter.tsx')).toContain('bluecourage_gold.svg');
    expect(read('src/components/courage/CourageFooter.tsx')).toContain('footer.webp');
    expect(read('src/components/courage/CourageFooter.tsx')).not.toContain('footer_background.webp');
    expect(read('src/styles/brand-2027.css')).not.toContain('linear-gradient(180deg, rgba(12, 29, 50, 0) 38%');
    expect(read('src/styles/brand-2027.css')).toContain('#f0eee6');
    expect(read('src/styles/brand-2027.css')).toContain('cc-brand-footer--navy');
    expect(read('src/components/courage/CourageHeader.tsx')).toContain('COURAGE_WORDMARK_WHITE_SRC');
    expect(read('src/components/courage/CourageHeader.tsx')).toContain('COURAGE_CC_ICON_SRC');
    expect(read('src/design-system/brand/brandLogos.ts')).toContain('couragelogo_singleline_white.svg');
    expect(read('src/design-system/brand/brandLogos.ts')).toContain('cc_icon_navy_gold.svg');
    expect(read('src/design-system/brand/brandLogos.ts')).toContain('marketing_page_logo.svg');
    expect(home).toContain('Different minds have');
    expect(home).toContain('extraordinary powers.');
    expect(home).toContain('cc-brand-caption__desktop-break');
    expect(home).toContain('cc-brand-btn--solid');
    expect(home).not.toContain('cc-brand-btn--navy');
    expect(home).not.toContain('Ollie Buck');
    expect(home).toContain('<CourageEmailSignup />');
    expect(styles).toContain('backgroundFocusFlame.webp');
  });

  it('routes the approved Story page and homepage through the active route tree', () => {
    expect(app).toContain('path={THE_STORY_PATH}');
    expect(lazyPages).toContain("import('../pages/TheStoryPage')");
    expect(lazyPages).toMatch(/from '\.\.\/pages\/Home'|import\('\.\.\/pages\/Home'\)/);
  });

  it('uses the same approved shared header on the homepage and portal', () => {
    expect(home).toContain("import CourageHeader from '../components/courage/CourageHeader'");
    expect(portal).toContain("import CourageHeader from '../components/courage/CourageHeader'");
    expect(home).toContain('<CourageHeader />');
    expect(portal).toContain('<CourageHeader />');
  });

  it('keeps the character gateway mapped onto the existing access form', () => {
    expect(portalHero).toContain('Choose your guide.');
    expect(portalForm).toContain("name: 'Caiden'");
    expect(portalForm).toContain("name: 'Dr. Victoria'");
    expect(portalForm).toContain("name: 'Uncle T'");
    expect(portalForm).toContain("title: 'Continue Students'");
    expect(portalForm).toContain("title: 'Continue as Parent / Guardian'");
    expect(portalForm).toContain("title: 'Continue as Facilitator'");
    expect(portalForm).toContain('onSubmit={onSubmit}');
    expect(portalForm).toContain('aria-pressed={pendingIntent === item.id}');
    expect(styles).toContain(".cc-portal-characterOption[aria-pressed='true']");
  });

  it('keeps ambient B-4 decorative and reduced-motion safe', () => {
    expect(portalHero).toContain('cc-portal-b4Pass pointer-events-none');
    expect(portalHero).toContain('aria-hidden="true"');
    expect(portalHero).toContain('/images/B-4FlightGame/Idle/Idle@2x-transparent.png');
    expect(styles).toContain('@media (prefers-reduced-motion: reduce)');
    expect(styles).toContain('.cc-portal-b4Pass');
    expect(styles).toContain('animation: none');
  });
});
