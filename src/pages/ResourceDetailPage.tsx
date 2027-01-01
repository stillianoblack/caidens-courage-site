import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import { getThumbnailUrl, RESOURCES } from '../data/resources';
import { COURAGE_CLUB_PATH, courageClubResourcePath } from '../config/courageRoutes';
import '../styles/store-2027.css';
import '../styles/resource-detail.css';

function usageLabel(useCase: string) {
  if (useCase === 'home') return 'Home';
  if (useCase === 'classroom') return 'Classroom';
  return 'Classroom and home';
}

export default function ResourceDetailPage() {
  const { resourceId } = useParams();
  const resource = RESOURCES.find((item) => item.id === resourceId);
  const related = RESOURCES.filter((item) => item.id !== resourceId && item.type === resource?.type).slice(0, 4);

  useEffect(() => {
    document.title = resource
      ? `${resource.title} | The Courage Club`
      : "Resource | The Courage Club";
  }, [resource]);

  if (!resource) {
    return (
      <div className="cc-brand-2027 cc-store min-h-screen">
        <CourageHeader />
        <main className="cc-store__inner cc-resource-detail">
          <h1 className="cc-store__title">This resource is not in the current library.</h1>
          <Link to={COURAGE_CLUB_PATH} className="cc-brand-btn cc-store-btn--navy">View All</Link>
        </main>
        <CourageFooter navy />
      </div>
    );
  }

  return (
    <div className="cc-brand-2027 cc-store min-h-screen">
      <CourageHeader />
      <main>
        <div className="cc-store__inner">
          <div className="cc-store-pdp cc-resource-detail">
            <div className="cc-store-pdp__photo cc-resource-detail__photo">
              <img src={getThumbnailUrl(resource.fileUrl)} alt={resource.title} />
            </div>
            <div className="cc-store-pdp__copy">
              <p className="cc-store__kicker">The Courage Club</p>
              <h1 className="cc-store__title">{resource.title}</h1>
              <p className="cc-store-pdp__price">Complimentary</p>
              {resource.description ? <p className="cc-store-pdp__intro">{resource.description}</p> : null}
              <p className="cc-store-pdp__intro">
                {resource.ageRange
                  ? `Ages ${resource.ageRange}. `
                  : 'Most Courage Club resources are designed for ages 6-12. '}
                {usageLabel(resource.useCase)} use.
              </p>
              <a
                className="cc-store-cta"
                href={resource.fileUrl}
                download={resource.title}
              >
                Download Free
              </a>
            </div>
          </div>

          {related.length > 0 ? (
            <section className="cc-store-related" aria-labelledby="related-resources-heading">
              <h2 id="related-resources-heading">Related resources</h2>
              <div className="cc-store__grid">
                {related.map((item) => (
                  <Link key={item.id} to={courageClubResourcePath(item.id)} className="cc-store-card">
                    <div className="cc-store-card__media cc-resource-detail__related-media">
                      <img className="cc-store-card__image" src={getThumbnailUrl(item.fileUrl)} alt={item.title} />
                    </div>
                    <h3>{item.title}</h3>
                    <p>Complimentary</p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <CourageFooter navy />
    </div>
  );
}
