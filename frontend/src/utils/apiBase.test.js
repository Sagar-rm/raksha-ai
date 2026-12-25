import { describe, it, expect } from 'vitest';
import { normalizeApiBase } from './apiBase';

describe('normalizeApiBase', () => {
  it('turns the same-origin base "/" into an empty relative prefix', () => {
    expect(normalizeApiBase('/')).toBe('');
  });

  it('strips trailing slashes from a direct origin', () => {
    expect(normalizeApiBase('http://localhost:8000/')).toBe('http://localhost:8000');
  });

  it('falls back to the development origin when unset', () => {
    expect(normalizeApiBase(undefined)).toBe('http://localhost:8000');
  });
});
