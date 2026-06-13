const { createLruCache } = require('../src/main/winnability-service');

describe('createLruCache', () => {
  it('returns undefined for missing keys', () => {
    const cache = createLruCache(5);
    expect(cache.get('x')).toBeUndefined();
  });

  it('stores and retrieves a value', () => {
    const cache = createLruCache(5);
    cache.set('a', 42);
    expect(cache.get('a')).toBe(42);
  });

  it('evicts the oldest entry when capacity is exceeded', () => {
    const cache = createLruCache(3);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    // 'a' is oldest; adding 'd' should evict 'a'
    cache.set('d', 4);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
    expect(cache.get('c')).toBe(3);
    expect(cache.get('d')).toBe(4);
  });

  it('updates recency on get, so accessed entries are not evicted first', () => {
    const cache = createLruCache(3);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    // Access 'a' to make it most-recently-used
    cache.get('a');
    // Now 'b' is the oldest; adding 'd' should evict 'b'
    cache.set('d', 4);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
    expect(cache.get('d')).toBe(4);
  });

  it('overwrites an existing key without growing size unnecessarily', () => {
    const cache = createLruCache(3);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('a', 99);
    expect(cache.get('a')).toBe(99);
    expect(cache.size).toBe(2);
  });

  it('reports correct size', () => {
    const cache = createLruCache(5);
    expect(cache.size).toBe(0);
    cache.set('x', 1);
    expect(cache.size).toBe(1);
    cache.set('y', 2);
    expect(cache.size).toBe(2);
  });
});
