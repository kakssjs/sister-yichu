/* 一个云端账号保管衣橱、收藏、档案和 AI 权益。旧 IndexedDB 只用于用户主动迁移，不自动上传。 */
(function(root){
'use strict';
const Local=root.WeaveLocalStore,SESSION_KEY='weave-cloud-account-change';
let service=null,servicePromise=null,person=null,identity=null,records={items:new Map(),looks:new Map(),profile:new Map()};
let running=0;const waiting=[];
async function limited(fn){if(running>=4)await new Promise(resolve=>waiting.push(resolve));running++;try{return await fn();}finally{running--;waiting.shift()?.();}}
function clear(){person=null;identity=null;records={items:new Map(),looks:new Map(),profile:new Map()};}
function signal(){try{localStorage.setItem(SESSION_KEY,String(Date.now())+Math.random());}catch{}root.dispatchEvent(new Event('weave:account-changed'));}
async function api(path,options={}){
  let response;
  try{response=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{...(identity?{'X-Weave-Account':encodeURIComponent(identity.username)}:{}),...options.headers}});}catch{throw Error('无法连接云端，未保存任何更改。请联网后重试');}
  let data;try{data=await response.json();}catch{throw Error('云端账号服务尚未部署，请稍后再试');}
  if(!response.ok){const error=Error(data.error||'云端操作失败，请重试');error.status=response.status;throw error;}return data;
}
async function ready(){
  if(!servicePromise)servicePromise=api('/api/status').then(data=>service=data).catch(error=>{servicePromise=null;throw error;});
  return servicePromise;
}
async function requireCloud(){const status=await ready();if(!status.wardrobeReady)throw Error('衣橱云同步尚未开通；旧数据仍留在原设备。请完成云端配置后登录');}
function own(id){if(!person||person.localOnly||id!==person.id)throw Error('账号已变化，请重新登录');}
async function hydrate(kind,row){
  const account=identity?.id,username=identity?.username;
  const old=records[kind].get(row.id);
  if(old&&old._revision===row._revision)return old;
  for(const [field,url] of Object.entries(row._photos||{})){
    if(!url.startsWith('/api/wardrobe/'+kind+'/'+row.id+'/photo/'))throw Error('照片地址不正确');
    row[field]=await limited(async()=>{if(identity?.id!==account)throw Error('账号已切换');const response=await fetch(url,{credentials:'same-origin',cache:'no-store',headers:{'X-Weave-Account':encodeURIComponent(username)}});if(!response.ok)throw Error('私密照片读取失败，请刷新后重试');return response.blob();});
  }
  if(identity?.id!==account)throw Error('账号已切换');
  records[kind].set(row.id,row);return row;
}
async function currentPerson(){
  const status=await ready();
  if(!status.wardrobeReady){const old=await Local.currentPerson();person=old?{...old,localOnly:true}:null;return person;}
  const data=await api('/api/me',{headers:{'X-Weave-Account':''}}),user=data.user;
  if(!user){clear();return null;}
  if(identity?.id!==user.id)clear();identity=user;
  let profile;
  try{profile=await hydrate('profile',(await api('/api/wardrobe/profile/me')).record);}catch(error){if(error.status!==404)throw error;}
  person={id:user.id,username:user.username,nickname:profile?.nickname||user.username,created:0,profile:profile?.profile||{},face:profile?.face||null};
  return person;
}
async function all(kind){
  const status=await ready();if(!status.wardrobeReady)return Local.all(kind);
  if(!person)return [];
  own(person.id);const account=person.id,data=await api('/api/wardrobe/'+kind);
  const rows=await Promise.all(data.records.map(row=>hydrate(kind,row)));
  if(person?.id!==account)throw Error('账号已切换，请刷新');
  const ids=new Set(rows.map(row=>row.id));for(const id of records[kind].keys())if(!ids.has(id))records[kind].delete(id);
  return rows;
}
async function get(kind,id){return (await all(kind)).find(row=>row.id===id)||null;}
async function put(kind,value){
  if(!(await ready()).wardrobeReady)return Local.put(kind,value);
  await requireCloud();own(value.owner||person?.id);
  const account=person.id,old=records[kind].get(value.id),revision=value._revision??old?._revision??0;
  const form=new FormData(),data={...value},images={};
  for(const field of ({items:['image','original'],looks:[],profile:['face']}[kind]||[])){
    const blob=value[field];delete data[field];
    if(blob instanceof Blob&&blob!==old?.[field]){images[field]='upload';form.set(field,blob,field+'.'+(blob.type.split('/')[1]||'jpg'));}
    else images[field]=blob===null?'remove':'keep';
  }
  delete data._photos;delete data._revision;delete data.owner;delete data.id;
  form.set('meta',JSON.stringify({revision,value:data,images}));
  return limited(async()=>{
    if(person?.id!==account)throw Error('账号已切换，未保存');
    const result=(await api('/api/wardrobe/'+kind+'/'+encodeURIComponent(value.id),{method:'PUT',body:form})).record;
    for(const field of Object.keys(images))if(images[field]==='upload')result[field]=value[field];else if(images[field]==='keep'&&old?.[field])result[field]=old[field];
    if(person?.id!==account)throw Error('数据已存入原账号，当前账号已切换');
    records[kind].set(value.id,result);return result;
  });
}
async function remove(kind,id){
  if(!(await ready()).wardrobeReady)return Local.remove(kind,id);
  await requireCloud();own(person?.id);const account=person.id,row=records[kind].get(id);if(!row)throw Error('记录状态未知，请刷新后重试');
  await api('/api/wardrobe/'+kind+'/'+encodeURIComponent(id),{method:'DELETE',headers:{'If-Match':String(row._revision)}});
  if(person?.id!==account)throw Error('原账号的记录已删除，当前账号已切换');records[kind].delete(id);
}
async function post(path,data){return api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});}
async function authenticate(action,data){
  await requireCloud();clear();const result=await post('/api/auth/'+action,data);await currentPerson();signal();return {person,recoveryCode:result.recoveryCode};
}
async function logout(){
  const status=await ready();if(status.accountsReady)await post('/api/auth/logout',{});clear();Local.logout();signal();
}
async function saveProfile(id,profile,face,nickname){
  if(!(await ready()).wardrobeReady)return Local.saveProfile(id,profile,face,nickname);
  own(id);const old=records.profile.get('me');
  const row=await put('profile',{id:'me',owner:id,_revision:old?._revision||0,nickname:nickname===undefined?person.nickname:nickname,profile,face});
  person={...person,nickname:row.nickname||identity.username,profile:row.profile,face:row.face||null};root.dispatchEvent(new Event('weave:profile-changed'));return person;
}
async function changePassword(id,password,next){if(!(await ready()).wardrobeReady)return Local.changePassword(id,password,next);own(id);await post('/api/account/password',{password,next});signal();}
async function renewRecoveryCode(id,password){if(!(await ready()).wardrobeReady)return Local.renewRecoveryCode(id,password);own(id);return (await post('/api/account/recovery',{password})).recoveryCode;}
async function deleteAccount(id,password){if(!(await ready()).wardrobeReady)return Local.deleteAccount(id,password);own(id);await post('/api/account/delete',{password,confirm:identity.username});clear();signal();}
async function digest(value){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,28);}
async function migrateLocal(id,password,progress){
  await requireCloud();own(person?.id);const cloudId=person.id;
  const old=await Local.login({id,password,remember:false});
  const [items,looks,cloudItems,cloudLooks]=await Promise.all([Local.all('items'),Local.all('looks'),all('items'),all('looks')]);
  const yours=items.filter(x=>x.owner===old.id),favorites=looks.filter(x=>x.owner===old.id),renamed={},existing={items:new Set(cloudItems.map(x=>x.id)),looks:new Set(cloudLooks.map(x=>x.id))};
  for(const item of yours)renamed[item.id]='m_'+await digest(old.id+':item:'+item.id);
  let count=0,total=yours.length+favorites.length;
  for(const [kind,list] of [['items',yours],['looks',favorites]])for(const source of list){
    if(person?.id!==cloudId)throw Error('账号已切换，迁移已停止；已上传的数据仍在原账号中');
    const key=kind==='items'?renamed[source.id]:'m_'+await digest(old.id+':look:'+source.id);
    if(!existing[kind].has(key))await put(kind,{...source,id:key,owner:cloudId,_revision:0,...(kind==='looks'?{ids:source.ids.map(x=>renamed[x]||x)}:{})});
    count++;progress?.(count,total);
  }
  if(!records.profile.has('me'))await saveProfile(cloudId,old.profile||{},old.face||null,old.nickname);
  return {items:yours.length,looks:favorites.length};
}
root.WeaveStore={SESSION_KEY,secure:!!crypto.subtle,INSECURE:'请通过 HTTPS 打开网站',ready,all,get,put,remove,
  newId:prefix=>prefix+crypto.randomUUID().replace(/-/g,'').slice(0,30),isVolatile:async()=>(await ready()).wardrobeReady?false:Local.isVolatile(),currentPerson,
  register:data=>authenticate('register',{username:data.username,password:data.password}),
  login:async data=>data.id&&!(await ready()).wardrobeReady?Local.login(data):authenticate('login',{username:data.username,password:data.password}),
  resetPassword:data=>authenticate('recover',{username:data.username,password:data.password,recoveryCode:data.code}),
  logout,saveProfile,changePassword,renewRecoveryCode,deleteAccount,migrateLocal,
  listLegacyPeople:()=>Local.listPeople(),legacy:Local,account:()=>person,refresh:currentPerson};
})(window);
