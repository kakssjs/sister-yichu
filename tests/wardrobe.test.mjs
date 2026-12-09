import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {database} from './helpers.mjs';
import {onRequest} from '../functions/api/[[path]].js';

const origin='https://weave-fit-web.pages.dev';
const png=new Blob([new Uint8Array([137,80,78,71,13,10,26,10,...Array(40).fill(1)])],{type:'image/png'});
export function bucket(){
  const objects=new Map();
  return {objects,async put(key,body,options){objects.set(key,{body:new Uint8Array(body),httpMetadata:options?.httpMetadata});},async get(key){return objects.get(key)||null;},async delete(key){objects.delete(key);},async list({prefix}){return {objects:[...objects.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key})),truncated:false};}};
}
export function client(env,legacy={}){
  let cookie='';const storage=new Map(),events=new EventTarget();
  const local={currentPerson:async()=>null,listPeople:async()=>[],all:async()=>[],logout(){},...legacy};
  const target={WeaveLocalStore:local,crypto,dispatchEvent:events.dispatchEvent.bind(events),localStorage:{setItem(key,value){storage.set(key,value);}}};
  const transport=async(path,options={})=>{
    const headers=new Headers(options.headers);if(cookie)headers.set('cookie',cookie);
    if(options.method&&options.method!=='GET')headers.set('origin',origin);
    const response=await onRequest({request:new Request(new URL(path,origin),{...options,headers}),env});
    if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return response;
  };
  runInNewContext(readFileSync(new URL('../homepage/store.js',import.meta.url),'utf8'),{window:target,fetch:transport,crypto,Blob,FormData,Headers,Event,TextEncoder,localStorage:target.localStorage});
  return {store:target.WeaveStore,transport};
}
const environment=()=>({DB:database(),WARDROBE:bucket(),IMAGES:bucket(),WARDROBE_ENABLED:'true',APP_ORIGIN:origin});
const item=(id,owner,name='白色衬衫')=>({id,owner,name,category:'上装',season:'四季',hex:'#ffffff',image:png,original:png,created:1});

test('Chinese usernames sync private photos and profiles across devices with account-switch protection',async()=>{
  const env=environment(),a=client(env),b=client(env);
  const {person}=await a.store.register({username:' 梦的衣橱_A ',password:'123456'});
  assert.equal(person.username,'梦的衣橱_a');
  await a.store.put('items',item('shirt',person.id));
  await a.store.saveProfile(person.id,{height:168},png,'梦');
  await b.store.login({username:'梦的衣橱_A',password:'123456'});
  const me=await b.store.currentPerson();assert.equal(me.id,person.id);assert.equal(me.profile.height,168);
  assert.deepEqual(new Uint8Array(await me.face.arrayBuffer()),new Uint8Array(await png.arrayBuffer()));
  const [shirt]=await b.store.all('items');assert.equal(shirt.name,'白色衬衫');
  assert.deepEqual(new Uint8Array(await shirt.image.arrayBuffer()),new Uint8Array(await png.arrayBuffer()));
  for(const marker of [encodeURIComponent('另一个账号'),'%invalid'])assert.equal((await b.transport('/api/wardrobe/items',{headers:{'X-Weave-Account':marker}})).status,409);
  await a.store.changePassword(person.id,'123456','1234567890');
  assert.equal(await b.store.currentPerson(),null);
  await b.store.login({username:'梦的衣橱_a',password:'1234567890'});
  assert.equal((await b.store.all('items')).length,1);
});

test('accessory categories and photos survive cloud sync, editing and another device without changing legacy accessories',async()=>{
  const env=environment(),a=client(env),b=client(env);
  const {person}=await a.store.register({username:'accessory_owner',password:'Test12345'});
  const categories=['帽子','围巾','腰带','首饰','眼镜','袜子','手套','配饰'];
  for(const [i,category] of categories.entries())await a.store.put('items',{...item('acc-'+i,person.id,category),category});
  await b.store.login({username:'accessory_owner',password:'Test12345'});
  const rows=await b.store.all('items');
  assert.deepEqual(Array.from(rows,i=>i.category).sort(),categories.slice().sort());
  for(const row of rows)assert.deepEqual(new Uint8Array(await row.image.arrayBuffer()),new Uint8Array(await png.arrayBuffer()));
  const edited=rows.find(i=>i.category==='配饰');await b.store.put('items',{...edited,category:'首饰',name:'银色项链'});
  const updated=(await a.store.all('items')).find(i=>i.id===edited.id);
  assert.equal(updated.category,'首饰');assert.equal(updated.name,'银色项链');
});

test('two isolated clients share one account, including clothing photos, favorites and profile',async()=>{
  const env=environment(),a=client(env),b=client(env);
  const {person,recoveryCode}=await a.store.register({username:'wardrobe_user',password:'Test12345'});
  assert.equal(recoveryCode.length,64);
  await a.store.put('items',item('shirt',person.id));
  await a.store.put('looks',{id:'favorite',owner:person.id,ids:['shirt'],names:['白色衬衫'],source:'mine'});
  await a.store.saveProfile(person.id,{height:168,styles:['极简']},png,'小衣橱');
  await b.store.login({username:'wardrobe_user',password:'Test12345'});
  const me=await b.store.currentPerson();assert.equal(me.id,person.id);assert.equal(me.nickname,'小衣橱');assert.equal(me.profile.height,168);
  assert.deepEqual(new Uint8Array(await me.face.arrayBuffer()),new Uint8Array(await png.arrayBuffer()));
  const rows=await b.store.all('items');assert.equal(rows.length,1);assert.equal(rows[0].name,'白色衬衫');assert.equal(rows[0].owner,person.id);
  assert.deepEqual(new Uint8Array(await rows[0].image.arrayBuffer()),new Uint8Array(await png.arrayBuffer()));
  assert.equal((await b.store.all('looks'))[0].ids[0],'shirt');
  await a.store.logout();assert.equal(await a.store.currentPerson(),null);
  assert.equal((await b.store.all('items')).length,1,'logging out one device does not delete the cloud wardrobe');
});

test('other accounts cannot list or read photos, and ownership sent by a browser is ignored',async()=>{
  const env=environment(),a=client(env),b=client(env),guest=client(env);
  const {person}=await a.store.register({username:'owner_one',password:'Test12345'});
  await a.store.put('items',item('secret-shirt',person.id));
  await b.store.register({username:'owner_two',password:'Test12345'});
  assert.equal((await b.store.all('items')).length,0);
  assert.equal((await b.transport('/api/wardrobe/items/secret-shirt/photo/image')).status,404);
  assert.equal((await guest.transport('/api/wardrobe/items')).status,401);
  const form=new FormData();form.set('meta',JSON.stringify({revision:0,value:{name:'我的衣服',owner:person.id},images:{}}));
  const created=await b.transport('/api/wardrobe/items/forged-owner',{method:'PUT',body:form});
  assert.equal(created.status,200);assert.notEqual((await created.json()).record.owner,person.id);
  assert.equal((await a.store.all('items')).length,1);
  const crossSite=await onRequest({request:new Request(origin+'/api/wardrobe/items/secret-shirt',{method:'DELETE',headers:{origin:'https://attacker.example','if-match':'1'}}),env});
  assert.equal(crossSite.status,403);
});

test('stale devices cannot overwrite or resurrect edits and deletes made elsewhere',async()=>{
  const env=environment(),a=client(env),b=client(env),{person}=await a.store.register({username:'conflict_user',password:'Test12345'});
  const first=await a.store.put('items',item('shirt',person.id));
  await b.store.login({username:'conflict_user',password:'Test12345'});
  const remote=(await b.store.all('items'))[0];
  const updated=await b.store.put('items',{...remote,name:'另一台设备改过的衬衫'});
  await assert.rejects(a.store.put('items',{...first,name:'过期修改'}),{status:409});
  assert.equal((await a.store.all('items'))[0].name,updated.name);
  await a.store.remove('items','shirt');
  await assert.rejects(b.store.put('items',{...updated,name:'不能复活'}),{status:409});
  assert.equal(env.WARDROBE.objects.size,0,'deleted photos are removed from the private bucket');
});

test('migration verifies the old password, preserves local originals, resumes and never overwrites imported edits',async()=>{
  const env=environment(),oldPerson={id:'old-person',nickname:'以前的衣橱',profile:{height:170},face:png};
  const localItem=item('old-shirt',oldPerson.id),localLook={id:'old-look',owner:oldPerson.id,ids:['old-shirt'],source:'mine'};
  const c=client(env,{async login({id,password}){assert.equal(id,oldPerson.id);if(password!=='old-password')throw Error('旧密码不正确');return oldPerson;},async all(kind){return kind==='items'?[localItem]:[localLook];}});
  const {person}=await c.store.register({username:'migrate_user',password:'New12345'});
  await assert.rejects(c.store.migrateLocal(oldPerson.id,'wrong'),/旧密码/);assert.equal((await c.store.all('items')).length,0);
  await c.store.migrateLocal(oldPerson.id,'old-password');
  const imported=(await c.store.all('items'))[0],favorite=(await c.store.all('looks'))[0];assert.equal(favorite.ids[0],imported.id);assert.equal(imported.owner,person.id);
  await c.store.put('items',{...imported,name:'云端的新修改'});
  await c.store.migrateLocal(oldPerson.id,'old-password');
  assert.equal((await c.store.all('items')).length,1);assert.equal((await c.store.all('items'))[0].name,'云端的新修改');
  assert.equal((await c.store.currentPerson()).nickname,oldPerson.nickname);
  assert.equal(localItem.owner,oldPerson.id);assert.equal(localItem.image,png);assert.equal(localItem.name,'白色衬衫');
});

test('password changes revoke other sessions, and old credentials never unlock another account',async()=>{
  const env=environment(),a=client(env),b=client(env),c=client(env),{person}=await a.store.register({username:'security_user',password:'Old12345'});
  await b.store.login({username:'security_user',password:'Old12345'});
  await a.store.changePassword(person.id,'Old12345','New45678');
  assert.equal(await b.store.currentPerson(),null);
  await assert.rejects(c.store.login({username:'security_user',password:'Old12345'}),{status:401});
  await c.store.login({username:'security_user',password:'New45678'});assert.equal((await c.store.currentPerson()).id,person.id);
});

test('unconfigured cloud storage is reported and never pretends that a local wardrobe has synced',async()=>{
  const c=client({DB:database()},{currentPerson:async()=>({id:'legacy',nickname:'旧衣橱'})});
  assert.equal((await c.store.ready()).wardrobeReady,false);
  assert.equal((await c.store.currentPerson()).localOnly,true);
  await assert.rejects(c.store.register({username:'no_fake_signup',password:'Test12345'}),/尚未开通/);
});

test('account deletion removes private data across devices and a failed cleanup can be retried',async()=>{
  const env=environment(),a=client(env),b=client(env),{person}=await a.store.register({username:'delete_user',password:'Test12345'});
  await a.store.put('items',item('shirt',person.id));await b.store.login({username:'delete_user',password:'Test12345'});
  await assert.rejects(a.store.deleteAccount(person.id,'wrong'),{status:401});assert.equal(env.WARDROBE.objects.size,2);
  const remove=env.WARDROBE.delete;let failed=false;
  env.WARDROBE.delete=async key=>{if(!failed){failed=true;throw Error('temporary R2 failure');}return remove(key);};
  await assert.rejects(a.store.deleteAccount(person.id,'Test12345'),{status:500});
  assert.equal((await b.transport('/api/wardrobe/items')).status,401,'a disabled account cannot access data while cleanup is pending');
  await a.store.deleteAccount(person.id,'Test12345');
  assert.equal(env.WARDROBE.objects.size,0);assert.equal((await b.store.currentPerson()),null);
  assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS n FROM wardrobe_records WHERE user_id=?').get(person.id).n,0);
});

test('D1-only private photos sync without R2, cross-account access is blocked and deletion clears chunks',async()=>{
  const env={DB:database(),WARDROBE_STORAGE:'d1',WARDROBE_ENABLED:'true',APP_ORIGIN:origin},a=client(env),b=client(env),other=client(env);
  const {person}=await a.store.register({username:'database_photos',password:'Test12345'});
  const large=new Uint8Array(1100000);large.set(new Uint8Array(await png.arrayBuffer()));large.fill(75,100);
  const original=new Blob([large],{type:'image/png'});
  await a.store.put('items',{...item('chunked-shirt',person.id),image:original,original:null});
  await b.store.login({username:'database_photos',password:'Test12345'});
  const row=(await b.store.all('items'))[0];assert.equal(row.image.size,original.size);
  assert.deepEqual(new Uint8Array(await row.image.arrayBuffer()),large);
  assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS n FROM wardrobe_photo_chunks').get().n,3);
  await other.store.register({username:'other_database_user',password:'Test12345'});
  assert.equal((await other.transport('/api/wardrobe/items/chunked-shirt/photo/image')).status,404);
  await a.store.remove('items','chunked-shirt');
  assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS n FROM wardrobe_photo_chunks').get().n,0);
  assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS n FROM wardrobe_photos').get().n,0);
});
