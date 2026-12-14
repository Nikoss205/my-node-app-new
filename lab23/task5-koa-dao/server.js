import 'dotenv/config';
import Koa from 'koa';
import bodyParser from 'koa-bodyparser';
import { WebSocketServer } from 'ws';
import { connectDatabase, client } from './config/database.js';
import { StudentDAO } from './dao/student-dao.js';
import { StudentService } from './services/student-service.js';
import { StudentController } from './controllers/student-controller.js';
import { createStudentRouter } from './routes/student-routes.js';
import { errorHandler } from './middleware/error-handler.js';
import { getMetrics, monitoring } from './middleware/monitoring.js';
import { startChangeStream } from './streams/change-stream.js';

const PORT = Number(process.env.PORT || 3000);
const WS_PORT = Number(process.env.WS_PORT || 3001);

const app = new Koa();
const sockets = new Set();
let stopChangeStream;

function broadcast(event) {
  const message = JSON.stringify(event);
  for (const socket of sockets) {
    if (socket.readyState === 1) socket.send(message);
  }
}

async function main() {
  const db = await connectDatabase();
  const dao = new StudentDAO(db);
  const service = new StudentService(dao);
  const controller = new StudentController(service, dao);
  const router = createStudentRouter(controller);

  app.use(errorHandler);
  app.use(monitoring);
  app.use(bodyParser({ jsonLimit: '2mb' }));

  app.use(async (ctx, next) => {
    if (ctx.path === '/api/metrics' && ctx.method === 'GET') {
      ctx.body = getMetrics();
      return;
    }
    await next();
  });

  app.use(router.routes());
  app.use(router.allowedMethods());

  app.on('error', (error) => console.error('[SERVER ERROR]', error.message));

  const httpServer = app.listen(PORT, () => {
    console.log(`[INFO] MongoDB подключена: ${process.env.MONGODB_DB || 'bbmo_01_23'}`);
    console.log('[INFO] Индексы созданы: group_name_1, name_text, email_unique');
    console.log('[INFO] JSON Schema validation включена (если сервер поддерживает collMod)');
    console.log(`[INFO] Koa-сервер на порту ${PORT}`);
  });

  const wss = new WebSocketServer({ port: WS_PORT });
  wss.on('connection', (socket) => {
    sockets.add(socket);
    console.log('[WS] Клиент подключён');
    socket.send(JSON.stringify({ type: 'connected', message: 'Change Stream notifications enabled' }));
    socket.on('close', () => sockets.delete(socket));
  });
  console.log(`[INFO] WebSocket на порту ${WS_PORT}`);

  stopChangeStream = startChangeStream(db, broadcast);
  console.log('[INFO] Change Stream запущен');

  const shutdown = async () => {
    console.log('[INFO] Завершение работы...');
    if (stopChangeStream) await stopChangeStream().catch(() => {});
    for (const socket of sockets) socket.close();
    wss.close();
    httpServer.close();
    await client.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(async (error) => {
  console.error('[FATAL]', error.message);
  await client.close().catch(() => {});
  process.exitCode = 1;
});
