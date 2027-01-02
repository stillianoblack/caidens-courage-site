import '@testing-library/jest-dom';

const { webcrypto } = require('crypto');
if (!global.crypto || typeof global.crypto.getRandomValues !== 'function') {
  global.crypto = webcrypto;
}

Object.defineProperty(window, 'scrollTo', {
  value: jest.fn(),
  writable: true,
});

// CRA resets Jest mock implementations before each test. Keep matchMedia as a
// plain function so homepage media queries still receive a MediaQueryList.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  configurable: true,
  value: (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  }),
});

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  value: MockIntersectionObserver,
});
Object.defineProperty(global, 'IntersectionObserver', {
  writable: true,
  value: MockIntersectionObserver,
});
