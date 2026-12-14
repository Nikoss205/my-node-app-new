export function startChangeStream(db, broadcast) {
  const stream = db.collection('students').watch([], { fullDocument: 'updateLookup' });

  (async () => {
    try {
      for await (const change of stream) {
        const event = {
          type: change.operationType,
          documentKey: change.documentKey,
          fullDocument: change.fullDocument || null,
          updateDescription: change.updateDescription || null,
          occurredAt: new Date().toISOString()
        };
        console.log('[CHANGE STREAM]', JSON.stringify(event));
        broadcast(event);
      }
    } catch (error) {
      if (!stream.closed) console.error('[CHANGE STREAM] Ошибка:', error.message);
    }
  })();

  return () => stream.close();
}
