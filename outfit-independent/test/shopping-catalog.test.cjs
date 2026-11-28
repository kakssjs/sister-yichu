'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const read=name=>fs.readFileSync(path.join(__dirname,'../public',name),'utf8');
const wait=async fn=>{for(let i=0;i<60;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Catalog UI did not settle');};
function fixture(t,{clipboard=true}={}){
 const dom=new JSDOM('<div id="shoppingCatalogSection"><div class="catalog-chips"></div><input class="catalog-search"><div class="catalog-grid"></div></div>',{runScripts:'outside-only',url:'http://127.0.0.1/'}),w=dom.window,copied=[],added=[];
 t.after(()=>w.close());
 if(clipboard)Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{copied.push(text);}},configurable:true});
 w.OutfitAppAddCatalogItem=async item=>{added.push(item.id);};
 w.eval(read('look-reference.js'));w.eval(read('shopping.js'));w.eval(read('shopping-catalog.js'));
 const section=w.document.querySelector('#shoppingCatalogSection');w.OutfitCatalog.render(section);
 return {w,copied,added,section,doc:w.document};
}
test('every catalog item has a Taobao search link, and clicking a card opens a detail dialog where the link can be copied without any API',async t=>{
 const {w,copied,section,doc}=fixture(t);
 for(const item of w.OutfitCatalog.items){const u=new URL(item.taobaoUrl);assert.equal(u.protocol,'https:');assert.equal(u.hostname,'s.taobao.com');assert.equal(u.pathname,'/search');assert.ok(u.searchParams.get('q'),item.id+' has a search keyword');}
 assert.equal(doc.querySelectorAll('.catalog-card').length,w.OutfitCatalog.items.length);
 assert.equal(doc.getElementById('catalogDialog'),null,'no dialog until a card is clicked');
 const card=section.querySelector('.catalog-open');card.focus();card.click();
 const dlg=doc.getElementById('catalogDialog');assert.ok(dlg,'clicking the card opens the dialog');
 assert.equal(dlg.querySelector('[role=dialog]').getAttribute('aria-modal'),'true');
 const first=w.OutfitCatalog.items[0];
 assert.ok(dlg.textContent.includes(first.name));assert.ok(dlg.textContent.includes('不是某一件商品的购买链接'));
 assert.equal(dlg.querySelector('.catalog-dialog-link').value,first.taobaoUrl);assert.equal(dlg.querySelector('a[href]').getAttribute('href'),first.taobaoUrl);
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
test('the offline cache knows the catalog script',()=>{
 assert.match(read('sw.js'),/'\/shopping-catalog\.js': true/);
 assert.match(read('index.html'),/<script src="shopping-catalog\.js"><\/script>/);
});
