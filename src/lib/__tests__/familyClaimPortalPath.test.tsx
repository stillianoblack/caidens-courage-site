import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import FamilyClaimByCodePage from '../../pages/FamilyClaimByCodePage';
import FamilyClaimRedirect from '../../pages/FamilyClaimRedirect';
import {
  buildFamilyClaimPortalPath,
  replaceLegacyFamilyClaimPath,
} from '../familyClaimPortalPath';

describe('family claim portal path', () => {
  test('keeps the parent audience, claim mode, code, and academy return', () => {
    expect(buildFamilyClaimPortalPath('')).toBe('/portal?audience=parents&claim=1');
    expect(buildFamilyClaimPortalPath('?code=CLAIM-AB12-CD34')).toBe(
      '/portal?code=CLAIM-AB12-CD34&audience=parents&claim=1',
    );
    expect(buildFamilyClaimPortalPath('?return=academy-claim')).toBe(
      '/portal?audience=parents&claim=1&return=academy-claim',
    );
    expect(buildFamilyClaimPortalPath('?code=CLAIM-AB12-CD34&return=academy-claim')).toBe(
      '/portal?code=CLAIM-AB12-CD34&audience=parents&claim=1&return=academy-claim',
    );
  });

  test('rewrites a document load of /claim before the router starts', () => {
    const history = {
      state: { idx: 0 },
      replaceState: jest.fn(),
    };
    expect(replaceLegacyFamilyClaimPath(
      { pathname: '/claim', search: '?code=CLAIM-AB12-CD34&return=academy-claim', hash: '#kept' },
      history,
    )).toBe(true);
    expect(history.replaceState).toHaveBeenCalledWith(
      { idx: 0 },
      '',
      '/portal?code=CLAIM-AB12-CD34&audience=parents&claim=1&return=academy-claim#kept',
    );
  });

  test('leaves purchase verification and other routes unchanged', () => {
    const history = { state: null, replaceState: jest.fn() };
    expect(replaceLegacyFamilyClaimPath(
      { pathname: '/story/books/claim', search: '?return=academy-claim', hash: '' },
      history,
    )).toBe(false);
    expect(replaceLegacyFamilyClaimPath(
      { pathname: '/portal', search: '?audience=parents&return=academy-claim', hash: '' },
      history,
    )).toBe(false);
    expect(history.replaceState).not.toHaveBeenCalled();
  });

  test('client navigation renders the parent guide', async () => {
    render(
      <MemoryRouter initialEntries={['/claim?return=academy-claim']}>
        <Routes>
          <Route path="/claim" element={<FamilyClaimByCodePage />} />
          <Route path="/portal/family/claim" element={<FamilyClaimRedirect />} />
          <Route path="/portal" element={<h1>Parent guide</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Parent guide' })).toBeInTheDocument();
    expect(buildFamilyClaimPortalPath('?return=academy-claim')).toContain('return=academy-claim');
  });
});
