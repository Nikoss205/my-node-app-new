const request=require('supertest');
const Koa=require('koa');
const app=new Koa();
app.use(ctx=>{ctx.body={status:'ok'};});
describe('smoke test',()=>{it('returns ok',async()=>{const res=await request(app.callback()).get('/');expect(res.status).toBe(200);expect(res.body.status).toBe('ok');});});
