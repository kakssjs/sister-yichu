import {fail,first,run,statement,json,limitedBody,now,rate} from './common.mjs';
import {imageType} from './images.mjs';
import {invalidateChangedIdentity} from './tryon-identity.mjs';

const kinds=['items','looks','profile'],fields={items:['image','original'],looks:[],profile:['face']};
const text=(v,max)=>typeof v==='string'?v.slice(0,max):'';
function validate(kind,id){if(!kinds.includes(kind)||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||(kind==='profile'&&id!=='me'))fail(400,'衣橱记录标识不正确');}
function metadata(kind,value){
  if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'衣橱内容格式不正确');
  if(kind==='items'){
    const name=text(value.name,40).trim();if(!name)fail(400,'请填写衣物名称');
    return {name,category:text(value.category,16),color:text(value.color,16),hex:/^#[\da-f]{6}$/i.test(value.hex)?value.hex:'#d8d1c6',season:text(value.season,16),note:text(value.note,60),tags:Array.isArray(value.tags)?value.tags.slice(0,8).map(x=>text(x,12)):[],created:Number(value.created)||Date.now()};
  }
  if(kind==='looks'){
    if(!Array.isArray(value.ids)||value.ids.length>8)fail(400,'收藏格式不正确');
    return {ids:value.ids.map(x=>text(x,80)),names:Array.isArray(value.names)?value.names.slice(0,8).map(x=>text(x,40)):[],context:text(value.context,80),source:value.source==='mine'?'mine':'sample',created:Number(value.created)||Date.now()};
  }
  const p=value.profile||{},number=(v,min,max)=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
  return {nickname:text(value.nickname,24).trim(),profile:{gender:text(p.gender,16),height:number(p.height,120,220),weight:number(p.weight,30,180),shape:text(p.shape,16),skin:text(p.skin,16),hair:text(p.hair,16),styles:Array.isArray(p.styles)?[...new Set(p.styles.slice(0,10).map(x=>text(x,16)))]:[]}};
}
const rowFor=(env,user,kind,id)=>first(env.DB,'SELECT * FROM wardrobe_records WHERE user_id=? AND kind=? AND id=?',user.id,kind,id);
export function publicRecord(row){
  const value=JSON.parse(row.value),blobs=value._blobs||{};delete value._blobs;
  const photos=Object.fromEntries(Object.keys(blobs).map(field=>[field,`/api/wardrobe/${row.kind}/${row.id}/photo/${field}?v=${row.revision}`]));
  return {...value,id:row.id,owner:row.user_id,_revision:row.revision,_photos:photos};
}
export async function listWardrobe(env,user,kind){
  validate(kind,kind==='profile'?'me':'list');
  const rows=await statement(env.DB,'SELECT * FROM wardrobe_records WHERE user_id=? AND kind=? AND deleted=0 ORDER BY id',user.id,kind).all();
  return json({records:rows.results.map(publicRecord)});
}
export async function getWardrobe(env,user,kind,id){
  validate(kind,id);const row=await rowFor(env,user,kind,id);
  if(!row||row.deleted)fail(404,'这条衣橱记录不存在');
  return json({record:publicRecord(row)});
}
async function erase(bucket,keys){await Promise.all(keys.map(key=>bucket.delete(key).catch(()=>{})));}
export async function putWardrobe(request,env,user,kind,id){
  validate(kind,id);await rate(env.DB,'wardrobe:'+user.id,6000,3600);
  const raw=await limitedBody(request,14*1024*1024);
  let form,data;
  try{form=await new Response(raw,{headers:{'Content-Type':request.headers.get('content-type')||''}}).formData();data=JSON.parse(form.get('meta'));}catch{fail(400,'衣橱上传格式不正确');}
  if(!Number.isSafeInteger(data?.revision)||data.revision<0)fail(400,'缺少衣橱版本，请刷新后重试');
  const old=await rowFor(env,user,kind,id);
  if((old?.revision||0)!==data.revision||old?.deleted)fail(409,'这条记录已在其他设备修改或删除，请刷新后再编辑');
  if(!old){const count=await first(env.DB,'SELECT count(*) AS n FROM wardrobe_records WHERE user_id=? AND kind=? AND deleted=0',user.id,kind);if(count.n>=2000)fail(400,'单类记录已达 2000 条，请先整理后再添加');}
  const value=metadata(kind,data.value),oldBlobs=old?JSON.parse(old.value)._blobs||{}:{},blobs={},uploads=[];
  for(const field of fields[kind]){
    const mode=data.images?.[field]||'keep',file=form.get(field);
    if(mode==='keep'){if(oldBlobs[field])blobs[field]=oldBlobs[field];continue;}
    if(mode==='remove')continue;
    if(mode!=='upload'||!(file instanceof File)||file.size<32||file.size>6*1024*1024)fail(400,'照片请使用不超过 6 MB 的 JPG、PNG 或 WebP');
    const bytes=new Uint8Array(await file.arrayBuffer()),type=imageType(bytes);if(!type)fail(400,'照片格式不支持');
    const key=`wardrobe/${user.id}/${crypto.randomUUID()}/${field}`;blobs[field]=key;uploads.push({key,bytes,type});
  }
  value._blobs=blobs;
  try{
    for(const file of uploads)await env.WARDROBE.put(file.key,file.bytes,{httpMetadata:{contentType:file.type}});
    let result;
    if(old)result=await run(env.DB,'UPDATE wardrobe_records SET value=?,revision=revision+1,updated_at=? WHERE user_id=? AND kind=? AND id=? AND revision=? AND deleted=0 AND EXISTS(SELECT 1 FROM users WHERE id=? AND disabled=0)',JSON.stringify(value),now(),user.id,kind,id,data.revision,user.id);
    else result=await run(env.DB,'INSERT INTO wardrobe_records(user_id,kind,id,value,updated_at) SELECT ?,?,?,?,? FROM users WHERE id=? AND disabled=0 ON CONFLICT DO NOTHING',user.id,kind,id,JSON.stringify(value),now(),user.id);
    if(!result.meta.changes)fail(409,'这条记录已在其他设备修改，请刷新后再编辑');
  }catch(error){await erase(env.WARDROBE,uploads.map(x=>x.key));throw error;}
  if(kind==='profile')await invalidateChangedIdentity(env,user.id);
  await erase(env.WARDROBE,Object.values(oldBlobs).filter(key=>!Object.values(blobs).includes(key)));
  return json({record:publicRecord({user_id:user.id,kind,id,value:JSON.stringify(value),revision:data.revision+1})});
}
export async function deleteWardrobe(request,env,user,kind,id){
  validate(kind,id);const revision=Number(request.headers.get('if-match'));
  if(!Number.isSafeInteger(revision)||revision<1)fail(400,'缺少衣橱版本，请刷新后重试');
  const old=await rowFor(env,user,kind,id);if(!old||old.deleted)fail(404,'这条衣橱记录不存在');
  const result=await run(env.DB,"UPDATE wardrobe_records SET value='{}',revision=revision+1,deleted=1,updated_at=? WHERE user_id=? AND kind=? AND id=? AND revision=? AND deleted=0",now(),user.id,kind,id,revision);
  if(!result.meta.changes)fail(409,'这条记录已在其他设备修改，请刷新后再删除');
  if(kind==='profile')await invalidateChangedIdentity(env,user.id);
  await erase(env.WARDROBE,Object.values(JSON.parse(old.value)._blobs||{}));return json({ok:true});
}
export async function wardrobePhoto(env,user,kind,id,field){
  validate(kind,id);if(!fields[kind].includes(field))fail(404,'照片不存在');
  const row=await rowFor(env,user,kind,id),key=row&&!row.deleted?JSON.parse(row.value)._blobs?.[field]:null;
  if(!key)fail(404,'照片不存在');const object=await env.WARDROBE.get(key);if(!object)fail(404,'照片不存在');
  return new Response(object.body,{headers:{'Content-Type':object.httpMetadata?.contentType||'image/jpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});
}
