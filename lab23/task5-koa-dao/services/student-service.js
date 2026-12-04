export class StudentService {
  constructor(dao) {
    this.dao = dao;
    this.cache = new Map();
    this.ttl = Number(process.env.CACHE_TTL_MS || 60000);
  }

  getCached(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value;
  }

  setCached(key, value) {
    this.cache.set(key, { value, expiresAt: Date.now() + this.ttl });
  }

  invalidate() {
    this.cache.clear();
  }

  async list(options) {
    const key = `list:${JSON.stringify(options)}`;
    const cached = this.getCached(key);
    if (cached) return { ...cached, cached: true };
    const result = await this.dao.findAll(options);
    this.setCached(key, result);
    return { ...result, cached: false };
  }

  async stats() {
    const key = 'stats';
    const cached = this.getCached(key);
    if (cached) return { ...cached, cached: true };
    const result = await this.dao.getStats();
    this.setCached(key, result);
    return { ...result, cached: false };
  }
}
