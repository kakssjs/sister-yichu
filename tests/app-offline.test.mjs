import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../app-sw.js',import.meta.url),'utf8');
function worker({offline=false}={}){
  const handlers={},stored=new Map(),added=[],deleted=[],pending=[];
  const response={ok:true,type:'basic',clone(){return this;}};
  const cache={async addAll(urls){added.push(...urls);},async put(req,res){stored.set(req.url,res);}};
  runInNewContext(source,{URL,Response,self:{location:{href:'https://weave.example/app-sw.js'},addEventListener(name,fn){handlers[name]=fn;},skipWaiting(){},clients:{claim(){}}},
    caches:{async open(){return cache;},async match(req){return stored.get(req.url);},async keys(){return ['weave-fit-app-old','unrelated-site-cache'];},async delete(key){deleted.push(key);}},
    async fetch(){if(offline)throw Error('offline');return response;}});
  function request(path,method='GET'){
    let result;
    const req={url:new URL(path,'https://weave.example/').href,method};
    handlers.fetch({request:req,respondWith(value){result=value;},waitUntil(value){pending.push(value);}});
    return {req,result};
  }
  return {handlers,request,stored,added,deleted,pending,response};
}

test('offline worker never intercepts accounts, orders, generation APIs or private output URLs',()=>{
  const w=worker();
  for(const path of ['/api/me','/api/orders','/api/generations/result?id=private','/private/images/result.png','https://image-provider.example/result.png','/login.html']){
    assert.equal(w.request(path).result,undefined,path);
  }
  assert.equal(w.request('/homepage/app-shell.js','POST').result,undefined);
});

test('public app assets use the network and have a cached offline fallback',async()=>{
  const w=worker(),online=w.request('/homepage/app-shell.css');
  assert.equal(await online.result,w.response);
  await Promise.all(w.pending);
  assert.equal(w.stored.get(online.req.url),w.response);
  const off=worker({offline:true});
  off.stored.set(online.req.url,w.response);
  assert.equal(await off.request('/homepage/app-shell.css').result,w.response);
  assert.equal((await off.request('/homepage/photos/not-loaded.webp').result).type,'error');
});

test('installation preloads public resources and activation preserves unrelated browser caches',async()=>{
  const w=worker();
  await new Promise((resolve,reject)=>w.handlers.install({waitUntil:p=>p.then(resolve,reject)}));
  assert.ok(w.added.some(url=>url.endsWith('/index.html')));
  assert.ok(w.added.every(url=>!url.includes('/api/')&&!url.includes('/private/')));
  await new Promise((resolve,reject)=>w.handlers.activate({waitUntil:p=>p.then(resolve,reject)}));
  assert.deepEqual(w.deleted,['weave-fit-app-old']);
});
