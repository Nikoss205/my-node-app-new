const UserService = require('../services/userService');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/user');

const accessSecret = () => process.env.JWT_ACCESS_SECRET || 'dev_access_secret';
const refreshSecret = () => process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret';
const signTokens = user => ({
  accessToken: jwt.sign({ userId: user._id.toString(), email: user.email, role: user.role || 'user' }, accessSecret(), { algorithm: 'HS256', expiresIn: process.env.ACCESS_TOKEN_TTL || '15m' }),
  refreshToken: jwt.sign({ userId: user._id.toString(), email: user.email, role: user.role || 'user' }, refreshSecret(), { algorithm: 'HS256', expiresIn: process.env.REFRESH_TOKEN_TTL || '7d' })
});
const safe = u => { if (!u) return u; const { password, ...rest } = u; return rest; };

async function list(ctx) { ctx.body = { data: await UserService.list(ctx.query) }; }
async function get(ctx) { const user = await User.findById(ctx.params.id); if (!user) ctx.throw(404,'User not found'); ctx.body={data:safe(user)}; }
async function create(ctx) { ctx.status=201; ctx.body={data:safe(await UserService.create(ctx.request.body))}; }
async function update(ctx) { const user=await UserService.update(ctx.params.id,ctx.request.body); if(!user)ctx.throw(404,'User not found'); ctx.body={data:safe(user)}; }
async function remove(ctx) { if(!ctx.user || (ctx.user.role!=='admin' && ctx.user.userId!==ctx.params.id))ctx.throw(403,'Forbidden'); const ok=await UserService.remove(ctx.params.id); if(!ok)ctx.throw(404,'User not found'); ctx.body={data:{deleted:true}}; }
async function search(ctx) { ctx.body={found:(await UserService.search(ctx.query.q)).length,data:await UserService.search(ctx.query.q)}; }
async function stats(ctx) { ctx.body={data:await UserService.stats()}; }
async function exportCSV(ctx) { ctx.type='text/csv'; ctx.set('Content-Disposition','attachment; filename=users.csv'); ctx.body=await UserService.exportCSV(); }
async function register(ctx) {
  const body=ctx.request.body;
  const user=await UserService.create({ ...body, group_name: body.group_name || 'ББМО-01-23', age: body.age || 18 });
  ctx.status=201; ctx.body={data:{userId:user._id,email:user.email},...signTokens(user)};
}
async function login(ctx) {
  const {email,password}=ctx.request.body || {};
  const user=await User.findByEmail(email);
  if(!user || !user.password || !(await bcrypt.compare(password || '',user.password)))ctx.throw(401,'Invalid credentials');
  ctx.body={...signTokens(user),expiresIn:900};
}
async function refresh(ctx) {
  try {
    const payload=jwt.verify(ctx.request.body.refreshToken,refreshSecret());
    const user=await User.findById(payload.userId); if(!user)ctx.throw(401,'Invalid refresh token');
    ctx.body=signTokens(user);
  } catch { ctx.throw(401,'Invalid refresh token'); }
}
async function logout(ctx) { ctx.body={data:{message:'Logout completed; delete tokens on client'}}; }
async function adminUsers(ctx) { ctx.body={data:await User.findAll({}, {limit:1000})}; }
module.exports={list,get,create,update,remove,search,stats,exportCSV,register,login,refresh,logout,adminUsers};
