import React from 'react';

type CourageCampaignCaptionProps = {
  eyebrow?: string;
  heading: React.ReactNode;
  headingId?: string;
  headingAs?: 'h1' | 'h2';
  support?: React.ReactNode;
  actions?: React.ReactNode;
  tone?: 'light' | 'dark';
  overlay?: boolean;
};

export default function CourageCampaignCaption({
  eyebrow,
  heading,
  headingId,
  headingAs = 'h2',
  support,
  actions,
  tone = 'light',
  overlay = false,
}: CourageCampaignCaptionProps) {
  const Heading = headingAs;

  return (
    <div
      className={[
        'cc-brand-caption',
        `cc-brand-caption--${tone}`,
        overlay ? 'cc-brand-caption--overlay' : 'cc-brand-caption--flow',
      ].join(' ')}
    >
      <div className="cc-brand-caption__text">
        {eyebrow ? <p className="cc-brand-kicker">{eyebrow}</p> : null}
        <Heading id={headingId}>{heading}</Heading>
        {support ? <div className="cc-brand-caption__support">{support}</div> : null}
      </div>
      {actions ? <div className="cc-brand-caption__actions">{actions}</div> : null}
    </div>
  );
}
