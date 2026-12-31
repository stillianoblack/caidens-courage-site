import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { STORY_CHARACTERS_PATH } from '../../config/courageRoutes';

const CHARACTERS = [
  {
    name: 'Caiden',
    src: '/images/caidenscourage/Game-Hub/characters/caiden-hotspot.webp',
    hoverSrc: '/images/caidenscourage/hover%20states/caiden_hover_sketch.webp',
    alt: "Caiden, illustrated character from Caiden's Courage",
  },
  {
    name: 'Miranda',
    src: '/images/caidenscourage/Game-Hub/characters/miranda-hotspot.webp',
    hoverSrc: '/images/caidenscourage/hover%20states/miranda_hover_sketch.webp',
    alt: 'Miranda character artwork',
  },
  {
    name: 'Ezekiel',
    src: '/images/caidenscourage/Game-Hub/characters/zeke-hotspot.webp',
    hoverSrc: '/images/caidenscourage/hover%20states/zeke_hover_sketch.webp',
    alt: 'Ezekiel character artwork',
  },
  {
    name: 'Charlie',
    src: '/images/caidenscourage/Game-Hub/characters/charlie-hotspot.webp',
    hoverSrc: '/images/caidenscourage/hover%20states/charlie_hover_sketch.webp?v=20261231',
    alt: 'Charlie character artwork',
  },
  {
    name: 'B-4',
    src: '/images/caidenscourage/Game-Hub/characters/b4-hotspot.webp',
    hoverSrc: '/images/caidenscourage/hover%20states/b_4_hover_sketch.webp',
    alt: 'B-4 character artwork',
  },
] as const;

function useHoverCapable() {
  const [hoverCapable, setHoverCapable] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setHoverCapable(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return hoverCapable;
}

function CharacterMedia({
  src,
  alt,
  hoverSrc,
  hoverCapable,
}: {
  src: string;
  alt: string;
  hoverSrc: string;
  hoverCapable: boolean;
}) {
  const [hoverReady, setHoverReady] = useState(false);

  const prepareHover = () => {
    if (hoverCapable) setHoverReady(true);
  };

  return (
    <span
      className="cc-brand-character__media"
      onMouseEnter={prepareHover}
      onFocus={prepareHover}
    >
      <img
        className="cc-brand-character__image"
        src={src}
        alt={alt}
        width={500}
        height={500}
        loading="lazy"
        decoding="async"
      />
      {hoverCapable && hoverReady ? (
        <img
          className="cc-brand-character__image cc-brand-character__image--hover"
          src={hoverSrc}
          alt=""
          aria-hidden="true"
          width={800}
          height={1000}
          decoding="async"
        />
      ) : null}
    </span>
  );
}

export default function CourageCharacterGrid() {
  const hoverCapable = useHoverCapable();

  return (
    <div className="cc-brand-grid cc-brand-characters__grid">
      {CHARACTERS.map((character) => (
        <Link key={character.name} to={STORY_CHARACTERS_PATH} className="cc-brand-character">
          <CharacterMedia
            src={character.src}
            alt={character.alt}
            hoverSrc={character.hoverSrc}
            hoverCapable={hoverCapable}
          />
          <h3>{character.name}</h3>
        </Link>
      ))}
    </div>
  );
}
