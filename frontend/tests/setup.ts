import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

// The modules under test persist to localStorage / sessionStorage. jsdom keeps
// one storage area per environment, so without this a value written by one test
// would still be readable by the next and a broken read path could still pass.
beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});
