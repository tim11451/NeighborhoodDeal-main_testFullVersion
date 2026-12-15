const { LRUCache } = require('lru-cache');

const defaultTtl = Number(process.env.CACHE_TTL_MS) || 60 * 1000;

const cache = new LRUCache({
  max: Number(process.env.CACHE_MAX_ITEMS) || 500,
  ttl: defaultTtl,
});

async function getOrSet(key, loader, ttl = defaultTtl) {
  const cached = cache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const value = await loader();
  if (value !== undefined) {
    cache.set(key, value, { ttl });
  }
  return value;
}

function del(key) {
  cache.delete(key);
}

function delByPrefix(prefix) {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
}

module.exports = { getOrSet, del, delByPrefix };