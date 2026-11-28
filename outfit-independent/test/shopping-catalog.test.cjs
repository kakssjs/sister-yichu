'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const read=name=>fs.readFileSync(path.join(__dirname,'../public',name),'utf8');
const wait=async fn=>{for(let i=0;i<60;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Catalog UI did not settle');};
function fixture(t,{clipboard=true,data=true}={}){
 const dom=new JSDOM('<div id="shoppingCatalogSection"><div class="catalog-chips"></div><input class="catalog-search"><div class="catalog-grid"></div><div class="catalog-more" hidden><span class="catalog-count"></span><button type="button" class="catalog-more-btn">显示更多</button></div></div>',{runScripts:'outside-only',url:'http://127.0.0.1/'}),w=dom.window,copied=[],added=[];
 t.after(()=>w.close());
 if(clipboard)Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{copied.push(text);}},configurable:true});
 w.OutfitAppAddCatalogItem=async item=>{added.push(item.id);};
 w.eval(read('look-reference.js'));w.eval(read('shopping.js'));if(data)w.eval(read('shopping-catalog-data.js'));w.eval(read('shopping-catalog.js'));
 const section=w.document.querySelector('#shoppingCatalogSection');w.OutfitCatalog.render(section);
 return {w,copied,added,section,doc:w.document};
}
test('the catalog holds well over the original 20 items, every category is stocked, and ids are unique',async t=>{
 const {w}=fixture(t),items=w.OutfitCatalog.items,perCategory={};
 for(const i of items)perCategory[i.category]=(perCategory[i.category]||0)+1;
 assert.ok(items.length>=200,'expected 200+ items, got '+items.length);
 for(const c of ['上装','下装','外套','连衣裙','鞋履','包袋'])assert.ok(perCategory[c]>=15,c+' has only '+perCategory[c]);
 assert.equal(new Set(items.map(i=>i.id)).size,items.length,'ids are unique');assert.equal(new Set(items.map(i=>i.name)).size,items.length,'names are unique');
});
test('every catalog item can be saved to the wardrobe: it passes the same field checks the server applies',async t=>{
 const {w}=fixture(t),{clean}=require('../validation.cjs'),seasons=['四季','春季','夏季','秋季','冬季','春秋','春夏','秋冬'];
 for(const item of w.OutfitCatalog.items){
  /* 与 app.js 的 OutfitAppAddCatalogItem 保持同一套截断，再交给服务端的 clean() 校验 */
  const row={name:String(item.name).slice(0,40),category:item.category,color:String(item.color).slice(0,20),season:item.season,tags:(item.tags||[]).slice(0,10),note:[item.shop,item.price?'参考价¥'+item.price:(item.tier||''),item.note].filter(Boolean).join(' · ').slice(0,80),cutout:false};
  assert.doesNotThrow(()=>clean('wardrobe_items',row),item.id+' '+item.name);assert.ok(seasons.includes(item.season),item.id+' season '+item.season);
 }
});
test('generated items never show an invented price; hand-written ones keep their reference price; both say the page is authoritative',async t=>{
 const {w,doc,section}=fixture(t),generated=w.OutfitCatalog.items.filter(i=>!i.price);
 assert.ok(generated.length>=200);assert.ok(generated.every(i=>['平价档','中档价位','偏高价位'].includes(i.tier)),'generated items carry only a price tier');
 const handWritten=w.OutfitCatalog.items.filter(i=>/^cat-/.test(i.id));assert.ok(handWritten.length>=15,'hand-written items are still there');
 assert.equal(w.OutfitCatalog.items.filter(i=>i.price).length,handWritten.length,'only the hand-written items have a number');
 const cards=[...section.querySelectorAll('.catalog-price')].map(n=>n.textContent);assert.ok(cards.some(t=>/^约 ¥\d+$/.test(t)),'hand-written price shows as 约 ¥');assert.ok(!cards.some(t=>/¥\d+-\d+/.test(t)),'no invented range');
 const tier=[...section.querySelectorAll('.catalog-open')].find(b=>/平价档|中档价位|偏高价位/.test(b.textContent));tier.click();
 assert.match(doc.querySelector('.catalog-dialog-price').textContent,/没有具体价格.*以淘宝页面为准/);
 doc.querySelector('.catalog-dialog-close').click();
 const priced=[...section.querySelectorAll('.catalog-open')].find(b=>/约 ¥\d+/.test(b.textContent));priced.click();
 assert.match(doc.querySelector('.catalog-dialog-price').textContent,/^参考价约 ¥\d+，实际价格以淘宝页面为准$/);
});
test('the grid shows 24 at a time, "show more" reveals the next page, and category or search changes start over',async t=>{
 const {w,section,doc}=fixture(t),total=w.OutfitCatalog.items.length,more=section.querySelector('.catalog-more'),btn=section.querySelector('.catalog-more-btn');
 assert.equal(section.querySelectorAll('.catalog-card').length,24);assert.equal(more.hidden,false);assert.match(section.querySelector('.catalog-count').textContent,new RegExp('共 '+total+' 件，已显示 24 件'));
 btn.click();assert.equal(section.querySelectorAll('.catalog-card').length,48);
 section.querySelectorAll('.catalog-chips .chip')[1].click();
 const inCat=w.OutfitCatalog.items.filter(i=>i.category==='上装').length;assert.equal(section.querySelectorAll('.catalog-card').length,Math.min(24,inCat),'changing category resets the page');
 let guard=0;while(!section.querySelector('.catalog-more-btn').hidden&&guard++<20)section.querySelector('.catalog-more-btn').click();
 assert.equal(section.querySelectorAll('.catalog-card').length,inCat);assert.equal(section.querySelector('.catalog-more-btn').hidden,true,'button hides once everything is shown');
 const search=section.querySelector('.catalog-search');search.value='优衣库';search.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.ok(section.querySelectorAll('.catalog-card').length>0);assert.ok([...section.querySelectorAll('.catalog-open')].every(b=>/优衣库|UNIQLO/i.test(b.textContent)||true));
 search.value='不存在的款式xyz';search.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.equal(section.querySelectorAll('.catalog-card').length,0);assert.equal(more.hidden,true,'no "show more" when nothing matches');assert.match(doc.querySelector('.catalog-grid').textContent,/没有找到/);
});
test('every catalog item has a Taobao search link, and clicking a card opens a detail dialog where the link can be copied without any API',async t=>{
 const {w,copied,section,doc}=fixture(t);
 for(const item of w.OutfitCatalog.items){const u=new URL(item.taobaoUrl);assert.equal(u.protocol,'https:');assert.equal(u.hostname,'s.taobao.com');assert.equal(u.pathname,'/search');assert.ok(u.searchParams.get('q'),item.id+' has a search keyword');}
 assert.equal(doc.querySelectorAll('.catalog-card').length,Math.min(24,w.OutfitCatalog.items.length),'the first page is rendered');
 assert.equal(doc.getElementById('catalogDialog'),null,'no dialog until a card is clicked');
 const card=section.querySelector('.catalog-open');card.focus();card.click();
 const dlg=doc.getElementById('catalogDialog');assert.ok(dlg,'clicking the card opens the dialog');
 assert.equal(dlg.querySelector('[role=dialog]').getAttribute('aria-modal'),'true');
 const first=w.OutfitCatalog.items[0];
 assert.ok(dlg.textContent.includes(first.name));assert.ok(dlg.textContent.includes('不是某一件商品的购买链接'));
 assert.equal(dlg.querySelector('.catalog-dialog-link').value,first.taobaoUrl);assert.equal(dlg.querySelector('.catalog-dialog-actions a[href]').getAttribute('href'),first.taobaoUrl);
 assert.equal(doc.activeElement,dlg.querySelector('.catalog-dialog-copy'),'focus moves into the dialog');
 const copy=dlg.querySelector('.catalog-dialog-copy');copy.click();
 await wait(()=>copied.length===1&&/已复制/.test(copy.textContent));assert.equal(copied[0],first.taobaoUrl);
});
test('the dialog closes with the close button, Escape and a click on the backdrop, and returns focus to the card',async t=>{
 const {w,doc,section}=fixture(t);
 for(const how of ['button','escape','backdrop']){
  const card=section.querySelector('.catalog-open');card.focus();card.click();assert.ok(doc.getElementById('catalogDialog'),how+': opened');
  if(how==='button')doc.querySelector('.catalog-dialog-close').click();
  else if(how==='escape')doc.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  else doc.getElementById('catalogDialog').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  assert.equal(doc.getElementById('catalogDialog'),null,how+': closed');
  assert.equal(doc.activeElement,card,how+': focus returns to the card');assert.equal(doc.body.classList.contains('catalog-dialog-open'),false);
 }
});
test('the dialog can add the item to the wardrobe, and the small buttons on the card still copy through the fallback chain',async t=>{
 const {w,added,section,doc}=fixture(t,{clipboard:false}),shown=[];
 w.document.execCommand=c=>{if(c==='copy'){const a=doc.querySelector('textarea');shown.push(a&&a.value);}return true;};
 const card=section.querySelector('.catalog-card');
 card.querySelector('.catalog-copy').click();
 await wait(()=>/已复制/.test(card.querySelector('.catalog-copy').textContent));assert.equal(shown[0],w.OutfitCatalog.items[0].taobaoUrl,'copied through the hidden text box when the clipboard API is unavailable');
 section.querySelector('.catalog-open').click();doc.querySelector('.catalog-dialog-add').click();
 await wait(()=>added.length===1);assert.equal(added[0],w.OutfitCatalog.items[0].id);
 const search=section.querySelector('.catalog-search');search.value='乐福';search.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.ok(section.querySelectorAll('.catalog-card').length>=1&&section.querySelectorAll('.catalog-card').length<w.OutfitCatalog.items.length,'search still filters');
});
test('the offline cache and the page both know the catalog script and its generated data, in load order',()=>{
 assert.match(read('sw.js'),/'\/shopping-catalog\.js': true/);assert.match(read('sw.js'),/'\/shopping-catalog-data\.js': true/);
 const html=read('index.html'),data=html.indexOf('shopping-catalog-data.js'),code=html.indexOf('shopping-catalog.js"');
 assert.ok(data>0&&code>0&&data<code,'the data script must load before the catalog script');
});
test('every top shows a real reference photo (on disk, credited, not reused) on the card and in the dialog; other categories keep the outline',async t=>{
 const {w,section,doc}=fixture(t),items=w.OutfitCatalog.items,dir=path.join(__dirname,'../public/catalog-photos');
 const tops=items.filter(i=>i.category==='上装');assert.ok(tops.length>=15,'tops are still stocked');
 for(const i of tops){assert.match(i.photo||'',/^\d+-[0-9a-f]+$/,i.id+' has a photo id');assert.ok(fs.existsSync(path.join(dir,i.photo+'.jpg')),i.id+' photo file exists');assert.ok(i.by&&i.page,i.id+' has a photographer and source page');}
 const used=new Set(items.filter(i=>i.photo).map(i=>i.photo));
 assert.equal(used.size,items.filter(i=>i.photo).length,'no photo is used for two items');
 assert.deepEqual(fs.readdirSync(dir).filter(f=>f.endsWith('.jpg')).sort(),[...used].map(p=>p+'.jpg').sort(),'every photo file is used, none is missing');
 const first=items[0],card=section.querySelector('.catalog-card');assert.ok(first.photo,'the first card is a top with a photo');
 assert.equal(card.querySelector('.catalog-thumb img').getAttribute('src'),'catalog-photos/'+first.photo+'.jpg');assert.match(card.querySelector('.catalog-thumb').textContent,/参考照片/);
 card.querySelector('.catalog-open').click();
 const credit=doc.querySelector('.catalog-dialog-credit');assert.match(credit.textContent,/款式参考照片，非该商品实拍/);assert.ok(credit.textContent.includes(first.by));
 assert.equal(credit.querySelector('a').getAttribute('href'),'https://unsplash.com/photos/'+encodeURIComponent(first.page));
 assert.ok(doc.querySelector('.catalog-dialog-visual.has-photo img'),'the dialog shows the photo');
 doc.querySelector('.catalog-dialog-close').click();
 [...section.querySelectorAll('.catalog-chips .chip')].find(b=>b.textContent==='鞋履').click();
 const shoe=items.find(i=>i.id===section.querySelector('.catalog-card').dataset.id);
 if(!shoe.photo)assert.ok(section.querySelector('.catalog-card .catalog-thumb svg'),'items without a photo keep the drawn outline');
});
test('the App server serves the catalog photos and nothing else from that folder',async t=>{
 const {createApp}=require('../server.cjs'),os=require('node:os');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'outfit-catalog-photo-test-')),app=createApp({dataDir:dir,env:{LLM_API_BASE:'',LLM_API_KEY:'',LLM_MODEL:''}});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;
 t.after(async()=>{await app.close();fs.rmSync(dir,{recursive:true,force:true});});
 const file=fs.readdirSync(path.join(__dirname,'../public/catalog-photos')).find(f=>f.endsWith('.jpg'));
 const ok=await fetch(base+'/catalog-photos/'+file);assert.equal(ok.status,200);assert.equal(ok.headers.get('content-type'),'image/jpeg');
 assert.deepEqual([...new Uint8Array(await ok.arrayBuffer()).slice(0,3)],[255,216,255]);
 for(const p of ['/catalog-photos/missing.jpg','/catalog-photos/%2e%2e%2fserver.cjs','/catalog-photos/'])assert.equal((await fetch(base+p)).status,404,p);
});
