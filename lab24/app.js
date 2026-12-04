require('dotenv').config();
const Koa=require('koa');
const bodyParser=require('koa-bodyparser');
const cors=require('@koa/cors');
const helmet=require('koa-helmet');
const ratelimit=require('koa-ratelimit');
const Router=require('@koa/router');
const swaggerJSDoc=require('swagger-jsdoc');
const { koaSwagger }=require('koa2-swagger-ui');
const client=require('prom-client');
const {connectDB,closeDB}=require('./db');
const routes=require('./routes/users');
const {errorMiddleware,loggerMiddleware,groupHeader}=require('./middleware');

const app=new Koa();
const register=new client.Registry();
client.collectDefaultMetrics({register});
const requestCounter=new client.Counter({name:'http_requests_total',help:'Total HTTP requests',labelNames:['method','path','status']});
register.registerMetric(requestCounter);
app.use(errorMiddleware);
app.use(loggerMiddleware);
app.use(groupHeader);
app.use(helmet());
app.use(cors({origin:process.env.CORS_ORIGIN || '*'}));
app.use(ratelimit({driver:'memory',db:new Map(),duration:60000,errorMessage:'Too many requests',id:ctx=>ctx.ip,max:100}));
app.use(bodyParser());
app.use(async(ctx,next)=>{const start=Date.now();await next();requestCounter.inc({method:ctx.method,path:ctx.path,status:String(ctx.status)});ctx.set('X-Response-Time',`${Date.now()-start}ms`);});
const root=new Router();
root.get('/health',ctx=>{ctx.body={status:'ok',uptime:process.uptime(),db:'connected'};});
root.get('/ready',ctx=>{ctx.body={status:'ready'};});
root.get('/metrics',async ctx=>{ctx.type=register.contentType;ctx.body=await register.metrics();});
const swaggerSpec=swaggerJSDoc({definition:{openapi:'3.0.0',info:{title:'Lab 24 Users API',version:'1.0.0'},servers:[{url:'http://localhost:3000'}]},apis:[]});
root.get('/openapi.json',ctx=>{ctx.body=swaggerSpec;});
app.use(koaSwagger({ routePrefix: '/api-docs', swaggerOptions: { spec: swaggerSpec } }));
app.use(root.routes()).use(root.allowedMethods());
app.use(routes.routes()).use(routes.allowedMethods());
app.use(async(ctx)=>{if(ctx.status===404)ctx.body={error:'Not found',status:404};});

let server;
async function start(){
  await connectDB();
  const port=Number(process.env.PORT||3000);
  server=app.listen(port,()=>console.log(`[INFO] Koa-СЃРµСЂРІРµСЂ РЅР° РїРѕСЂС‚Сѓ ${port}\n[INFO] Р“СЂСѓРїРїР°: Р‘Р‘РњРћ-01-23\n[INFO] Swagger: http://localhost:${port}/api-docs`));
}
if(require.main===module) start().catch(err=>{console.error(err);process.exit(1);});
module.exports={app,start,closeDB};



