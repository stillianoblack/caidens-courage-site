import React from 'react';

/** Optional art-directed source used only at the mobile breakpoint. */
export type CourageMobileImage = {
  src: string;
  srcSet?: string;
  width: number;
  height: number;
};

type CourageCampaignImageProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  mobile?: CourageMobileImage;
};

export default function CourageCampaignImage({ mobile, ...image }: CourageCampaignImageProps) {
  const img = <img alt="" {...image} />;
  if (!mobile) return img;

  return (
    <picture
      className="cc-brand-picture"
      style={{ '--cc-mobile-ratio': `${mobile.width} / ${mobile.height}` } as React.CSSProperties}
    >
      <source
        media="(max-width: 767px)"
        srcSet={mobile.srcSet || mobile.src}
        sizes="100vw"
        {...{ width: mobile.width, height: mobile.height }}
      />
      {img}
    </picture>
  );
}
