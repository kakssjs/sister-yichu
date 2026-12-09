import test from 'node:test';
import assert from 'node:assert/strict';
import {database} from './helpers.mjs';
import {passwordHash} from '../server/common.mjs';
import {onRequest} from '../functions/api/[[path]].js';

const origin='https://weave-fit-web.pages.dev';
const environment=()=>({DB:database(),APP_ORIGIN:origin});
const call=(env,path,data,headers={})=>onRequest({env,request:new Request(origin+'/api/'+path,{method:'POST',headers:{origin,'Content-Type':'application/json',...headers},body:JSON.stringify(data)})});
const cookie=response=>response.headers.get('set-cookie').split(';')[0];

test('new passwords accept 6 and 10 characters and reject lengths outside that range',async()=>{
  for(const password of ['123456','Ab12345678']){
    const env=environment(),response=await call(env,'auth/register',{username:'梦',password});
    assert.equal(response.status,201);
    const data=await response.json();assert.equal(data.user.username,'梦');assert.equal(data.user.freeRemaining,3);
    assert.equal((await call(env,'auth/login',{username:'梦',password})).status,200);
  }
  for(const password of ['12345','12345678901'])assert.equal((await call(environment(),'auth/register',{username:'新用户',password})).status,400);
});

test('Chinese and Latin usernames normalize consistently and reject unsupported characters',async()=>{
  const env=environment();
  assert.equal((await call(env,'auth/register',{username:'  梦_Ab1  ',password:'123456'})).status,201);
  assert.equal((await call(env,'auth/register',{username:'梦_ab1',password:'123456'})).status,409);
  assert.equal((await call(env,'auth/login',{username:' 梦_AB1 ',password:'123456'})).status,200);
  for(const username of ['', '梦 的衣橱','梦🌸','<script>','梦'.repeat(33)])assert.equal((await call(environment(),'auth/register',{username,password:'123456'})).status,400);
});

test('existing long passwords still log in and can be changed to a new short password',async()=>{
  const env=environment(),password='existing-password-'.repeat(6),salt='existing-salt';
  env.DB.sqlite.prepare('INSERT INTO users(id,username,password_hash,salt,recovery_hash,created_at) VALUES(?,?,?,?,?,0)').run('existing','existing_user',await passwordHash(password,salt),salt,'recovery');
  const login=await call(env,'auth/login',{username:'existing_user',password});assert.equal(login.status,200);
  const headers={cookie:cookie(login),'X-Weave-Account':'existing_user'};
  for(const next of ['12345','12345678901'])assert.equal((await call(env,'account/password',{password,next},headers)).status,400);
  assert.equal((await call(env,'account/password',{password,next:'123456'},headers)).status,200);
  assert.equal((await call(env,'auth/login',{username:'existing_user',password})).status,401);
  assert.equal((await call(env,'auth/login',{username:'existing_user',password:'123456'})).status,200);
});

test('password recovery enforces the same limits without consuming the recovery code on invalid input',async()=>{
  const env=environment(),registered=await call(env,'auth/register',{username:'找回账号',password:'123456'}),session=cookie(registered),data=await registered.json();
  for(const password of ['12345','12345678901'])assert.equal((await call(env,'auth/recover',{username:'找回账号',password,recoveryCode:data.recoveryCode})).status,400);
  const reset=await call(env,'auth/recover',{username:'找回账号',password:'Ab12345678',recoveryCode:data.recoveryCode});assert.equal(reset.status,200);
  const me=await onRequest({env,request:new Request(origin+'/api/me',{headers:{cookie:session}})});assert.equal((await me.json()).user,null);
  assert.equal((await call(env,'auth/login',{username:'找回账号',password:'Ab12345678'})).status,200);
  assert.equal((await call(env,'auth/recover',{username:'找回账号',password:'654321',recoveryCode:data.recoveryCode})).status,401);
});
