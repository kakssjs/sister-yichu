import {first,statement,now} from './common.mjs';
import { Buffer } from 'node:buffer';

// D1 stores private photos in bounded chunks below its per-row limit. No public URLs.
const CHUNK=512*1024;
function encode(bytes){return Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength).toString('base64');}
export function databasePhotos(db){
  return {
    async put(key,value,options={}){
      const bytes=value instanceof Uint8Array?value:new Uint8Array(await new Response(value).arrayBuffer());
      const commands=[statement(db,'INSERT INTO wardrobe_photos(object_key,content_type,byte_length,created_at) VALUES(?,?,?,?) ON CONFLICT(object_key) DO UPDATE SET content_type=excluded.content_type,byte_length=excluded.byte_length,created_at=excluded.created_at',key,options.httpMetadata?.contentType||'image/jpeg',bytes.length,now()),statement(db,'DELETE FROM wardrobe_photo_chunks WHERE object_key=?',key)];
      for(let offset=0,part=0;offset<bytes.length;offset+=CHUNK,part++)commands.push(statement(db,'INSERT INTO wardrobe_photo_chunks(object_key,part,data) VALUES(?,?,?)',key,part,encode(bytes.subarray(offset,offset+CHUNK))));
      await db.batch(commands);
    },
    async get(key){
      const meta=await first(db,'SELECT * FROM wardrobe_photos WHERE object_key=?',key);if(!meta)return null;
      const rows=await statement(db,'SELECT data FROM wardrobe_photo_chunks WHERE object_key=? ORDER BY part',key).all();
      const bytes=new Uint8Array(meta.byte_length);let offset=0;
      for(const row of rows.results){const part=Buffer.from(row.data,'base64');bytes.set(part,offset);offset+=part.length;}
      if(offset!==meta.byte_length)throw Error('Incomplete private photo');
      return {body:bytes,httpMetadata:{contentType:meta.content_type}};
    },
    async delete(key){await db.batch([statement(db,'DELETE FROM wardrobe_photo_chunks WHERE object_key=?',key),statement(db,'DELETE FROM wardrobe_photos WHERE object_key=?',key)]);},
    async deletePrefix(prefix){await db.batch([statement(db,'DELETE FROM wardrobe_photo_chunks WHERE object_key IN (SELECT object_key FROM wardrobe_photos WHERE object_key>=? AND object_key<?)',prefix,prefix+'\uffff'),statement(db,'DELETE FROM wardrobe_photos WHERE object_key>=? AND object_key<?',prefix,prefix+'\uffff')]);},
    async list({prefix='',cursor=''}){
      const rows=await statement(db,'SELECT object_key FROM wardrobe_photos WHERE object_key>=? AND object_key<? AND object_key>? ORDER BY object_key LIMIT 1001',prefix,prefix+'\uffff',cursor).all();
      return {objects:rows.results.slice(0,1000).map(row=>({key:row.object_key})),truncated:rows.results.length>1000,cursor:rows.results[999]?.object_key};
    }
  };
}
export function wardrobeStorage(env){
  const database=databasePhotos(env.DB),r2=env.WARDROBE;
  return {
    put:(...args)=>(r2||database).put(...args),
    async get(key){return (r2?await r2.get(key):null)||database.get(key);},
    async delete(key){await Promise.all([database.delete(key),...(r2?[r2.delete(key)]:[])]);}
  };
}

export const imageStorageReady = env => !!env.IMAGES || (!!env.DB && env.IMAGE_STORAGE === 'd1');
export function imageStorage(env) {
  const database = env.DB ? databasePhotos(env.DB) : null, r2 = env.IMAGES;
  return {
    put: (...args) => (r2 || database).put(...args),
    async get(key) { return (r2 ? await r2.get(key) : null) || (database ? database.get(key) : null); },
    async delete(key) { await Promise.all([...(database ? [database.delete(key)] : []), ...(r2 ? [r2.delete(key)] : [])]); }
  };
}
export async function expireDatabaseResults(db) {
  const cutoff = now() - 7 * 86400;
  // Only generated results expire. Wardrobe photos remain until the owner deletes them.
  await db.batch([
    statement(db, "DELETE FROM wardrobe_photo_chunks WHERE object_key IN (SELECT object_key FROM wardrobe_photos WHERE object_key>='results/' AND object_key<'results0' AND created_at<=?)", cutoff),
    statement(db, "DELETE FROM wardrobe_photos WHERE object_key>='results/' AND object_key<'results0' AND created_at<=?", cutoff)
  ]);
}
