import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PilotAccessProvider } from '../../components/courage/PilotAccessProvider';
import StoryHub from '../../pages/StoryHub';
import { STORE_CATALOG_ITEMS } from '../../config/storeCatalog';
import { CAIDEN_VALE_SITE_ORIGIN } from '../../config/valeLinks';

function renderStory(route = '/story') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <PilotAccessProvider>
        <Routes>
          <Route path="/story" element={<StoryHub />} />
          <Route path="/story/caiden-vale" element={<StoryHub />} />
          <Route path="/story/cast" element={<StoryHub />} />
          <Route path="/story/collection" element={<StoryHub />} />
        </Routes>
      </PilotAccessProvider>
    </MemoryRouter>,
  );
}

describe('story discovery', () => {
  test('presents the editorial Discover hero, secondary navigation, and campaign cards', () => {
    renderStory('/story');

    expect(screen.getByRole('heading', { level: 1, name: 'Every adventure begins within.' })).toBeInTheDocument();
    expect(screen.getByText('The World of Courage')).toBeInTheDocument();
    expect(screen.getByText('Discover a world of courage, friendship and extraordinary minds.')).toBeInTheDocument();
    const storyNav = screen.getByRole('navigation', { name: 'Story sections' });
    expect(within(storyNav).getByRole('link', { name: 'Discover' })).toHaveAttribute('href', '/story');
    expect(within(storyNav).getByRole('link', { name: 'Caiden Vale' })).toHaveAttribute('href', '/story/caiden-vale');
    expect(within(storyNav).getByRole('link', { name: 'Characters' })).toHaveAttribute('href', '/story/cast');
    expect(within(storyNav).getByRole('link', { name: 'Books' })).toHaveAttribute('href', '/story/collection');
    expect(screen.getByRole('link', { name: /Explore the World/ })).toHaveAttribute('href', '/story/caiden-vale');
    expect(screen.getByRole('link', { name: /Discover Their Stories/ })).toHaveAttribute('href', '/story/cast');
    expect(screen.getByRole('link', { name: /Explore the Books/ })).toHaveAttribute('href', '/story/collection');
    expect(document.querySelector('.cc-academy-editorial-hero--caption-overlay')).toBeTruthy();
    expect(screen.queryByText('Story World')).not.toBeInTheDocument();
  });

  test('introduces Caiden Vale before the external story-world destination', () => {
    renderStory('/story/caiden-vale');
    expect(screen.getByRole('heading', { level: 1, name: 'Discover Caiden Vale.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore Caiden Vale' })).toHaveAttribute('href', CAIDEN_VALE_SITE_ORIGIN);
  });

  test('introduces the approved characters and preserves the listing destination', () => {
    renderStory('/story/cast');
    expect(screen.getByRole('heading', { level: 1, name: 'Meet the characters.' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Caiden' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Miranda' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ezekiel' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Charlie' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'B-4' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Discover Their Stories' })).toHaveAttribute('href', '/story/characters');
  });

  test('introduces the graphic novel and routes shopping to the storefront', () => {
    renderStory('/story/collection?ref=story');
    expect(screen.getByRole('heading', { level: 1, name: 'Every courage has a story.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shop the Collection' })).toHaveAttribute('href', '/store?ref=story');
    STORE_CATALOG_ITEMS.filter((item) => item.kind === 'edition').forEach((item) => {
      expect(screen.getByRole('link', { name: item.title })).toHaveAttribute('href', `${item.href}&ref=story`);
    });
  });
});
