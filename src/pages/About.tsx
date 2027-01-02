import React from 'react';
import { Link } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import { HERITAGE_SOCIAL_DESCRIPTION } from '../lib/courageSocialMeta';
import { STORY_PATH, STORE_PATH } from '../config/courageRoutes';
import '../styles/academy-2027.css';
import '../styles/academy-discovery.css';

const CREATOR_IMAGE = {
  src: '/images/Profile%20Picture/meetthecreator_tarus.jpg',
  alt: "Meet the Creator - Tarus D. Stills",
  width: 976,
  height: 1026,
};

export default function About() {
  return (
    <div className="cc-brand-2027 cc-academy cc-academy-discovery min-h-screen">
      <PublicPageSeo
        title="About | Caiden's Courage"
        description={HERITAGE_SOCIAL_DESCRIPTION}
        path="/about"
      />
      <CourageHeader />
      <main>
        <section className="cc-academy-split" aria-labelledby="about-heading">
          <div className="cc-academy-split__copy">
            <p className="cc-brand-kicker cc-brand-kicker--ink">About Caiden&apos;s Courage</p>
            <h1 id="about-heading">The story behind Caiden&apos;s Courage.</h1>
            <p>
              Inspired by my nephew&apos;s journey learning to overcome reading and focus challenges, Caiden&apos;s Courage
              was created to help kids build confidence, understand their feelings, and discover the power already inside
              them.
            </p>
            <p>
              “I wanted my nephew to see that the very things that made him different could also become his greatest
              strengths. Caiden&apos;s Courage grew from that belief.”
            </p>
            <p>
              <strong>Tarus D. Stills</strong>
              <br />
              Creator of Caiden&apos;s Courage
            </p>
            <p>
              Tarus D. Stills is an illustrator, filmmaker, writer, and creative entrepreneur whose work is rooted in
              creativity, imagination, and the power of neurodivergent thinking. With a background in visual design and
              years of experience spanning illustration, storytelling, and digital media, he creates worlds that invite
              children to see themselves with confidence and possibility.
            </p>
            <p>
              Inspired by his own creative journey and a deep belief in art as a tool for focus, expression, and emotional
              growth, Tarus created <em>Caiden&apos;s Courage</em> to celebrate kids who think differently and imagine
              boldly. His work blends expressive illustration with heartfelt storytelling, encouraging young readers to
              recognize their minds as strengths rather than limitations.
            </p>
            <p>
              Beyond the page, Tarus is a passionate advocate for creative education and representation. Through his
              stories, he hopes to remind every child that what makes them different may also be what makes them
              extraordinary.
            </p>
            <div className="cc-academy-resource-links">
              <Link to={STORY_PATH} className="cc-brand-btn cc-academy-btn">
                Explore the Story
              </Link>
              <Link to={STORE_PATH} className="cc-brand-btn cc-academy-btn">
                Visit the Store
              </Link>
            </div>
          </div>
          <div className="cc-academy-split__media">
            <img
              src={CREATOR_IMAGE.src}
              alt={CREATOR_IMAGE.alt}
              width={CREATOR_IMAGE.width}
              height={CREATOR_IMAGE.height}
              decoding="async"
            />
          </div>
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
