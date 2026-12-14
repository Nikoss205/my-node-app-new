export const metrics = {
  requests: 0,
  errors: 0,
  totalDurationMs: 0,
  byMethod: {},
  startedAt: new Date().toISOString()
};

export async function monitoring(ctx, next) {
  const started = performance.now();
  metrics.requests += 1;
  metrics.byMethod[ctx.method] = (metrics.byMethod[ctx.method] || 0) + 1;

  try {
    await next();
  } catch (error) {
    metrics.errors += 1;
    throw error;
  } finally {
    const duration = performance.now() - started;
    metrics.totalDurationMs += duration;
    console.log(`[${new Date().toISOString()}] [${ctx.method}] ${ctx.url} ${ctx.status} (${duration.toFixed(2)} ms)`);
  }
}

export function getMetrics() {
  return {
    requests: metrics.requests,
    errors: metrics.errors,
    averageDurationMs: metrics.requests
      ? Number((metrics.totalDurationMs / metrics.requests).toFixed(2)) : 0,
    byMethod: metrics.byMethod,
    startedAt: metrics.startedAt
  };
}
