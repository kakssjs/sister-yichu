'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(path.join(__dirname,'../public/shopping.js'),'utf8');
const wait=async fn=>{for(let i=0;i<60;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Shopping UI did not settle');};
test('unconfigured shopping provides a precise web search without claiming a real product listing',async t=>{
 const dom=new JSDOM('<details><summary>商品</summary><div id="root"><div data-shopping-gap="0"></div></div></details>',{runScripts:'outside-only',url:'http://127.0.0.1/'}),w=dom.window,calls=[];t.after(()=>w.close());
 w.fetch=async url=>{calls.push(url);return {ok:true,json:async()=>({configured:false})};};w.eval(source);
 w.OutfitShopping.mount(w.document.querySelector('#root'),{gaps:[{name:'藏蓝高腰 A 字短裙',keyword:'参考图风格 夏季 半身裙'}]});
 await wait(()=>w.document.querySelector('.shopping-message')?.textContent.includes('尚未配置'));
 const link=w.document.querySelector('.shopping-search'),url=new URL(link.href);
 assert.equal(url.hostname,'s.taobao.com');assert.equal(url.pathname,'/search');assert.ok(url.searchParams.get('q').includes('藏蓝高腰 A 字短裙'));assert.equal(url.searchParams.get('q').includes('参考图风格'),false);
 assert.match(link.textContent,/搜索/);assert.match(w.document.body.textContent,/不是某一件商品的购买链接/);assert.equal(w.document.querySelector('.product-card'),null);assert.equal(w.document.querySelector('details').open,true);
 assert.deepEqual(calls,['/api/shopping/status']);
});
function shopFixture(t,{clipboard=true}={}){
 const dom=new JSDOM('<div id="root"><div data-shopping-list hidden></div><div data-shopping-gap="0"></div></div>',{runScripts:'outside-only',url:'http://127.0.0.1/'}),w=dom.window,copied=[];
 t.after(()=>w.close());
 if(clipboard)Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{copied.push(text);}},configurable:true});
 w.fetch=async url=>url.endsWith('/status')?{ok:true,json:async()=>({configured:true})}:{ok:true,json:async()=>({data:{checkedAt:'2026-11-28T00:00:00.000Z',products:[{id:'1',title:'浅蓝短袖衬衫',url:'https://item.taobao.com/item.htm?id=123',image:'https://img.alicdn.com/a.jpg',price:'59.00',shop:'示例店铺',platform:'淘宝'}]}})};
 w.eval(source);
 return {w,copied,root:w.document.querySelector('#root')};
}
test('each search entry and product card can be copied, collected into a list and copied together; a new plan starts with an empty list',async t=>{
 const {w,copied,root}=shopFixture(t);
 w.OutfitShopping.mount(root,{gaps:[{name:'浅蓝短袖衬衫'}]});
 await wait(()=>root.querySelector('.product-card'));
 const list=root.querySelector('[data-shopping-list]');assert.equal(list.hidden,true,'the list stays hidden until something is added');
 const productCopy=root.querySelector('.product-item .shopping-copy');productCopy.click();
 await wait(()=>copied.length===1&&/已复制/.test(productCopy.textContent));assert.equal(copied[0],'https://item.taobao.com/item.htm?id=123');
 root.querySelector('.shopping-web .shopping-copy').click();
 await wait(()=>copied.length===2);assert.equal(new URL(copied[1]).hostname,'s.taobao.com');assert.ok(new URL(copied[1]).searchParams.get('q').includes('浅蓝短袖衬衫'));
 root.querySelector('.product-item .shopping-pick').click();
 assert.equal(list.hidden,false);assert.equal(list.querySelectorAll('li').length,1);assert.equal(root.querySelector('.product-item .shopping-pick').getAttribute('aria-pressed'),'true');
 root.querySelector('.shopping-web .shopping-pick').click();assert.equal(list.querySelectorAll('li').length,2);
 list.querySelector('.shopping-copy-all').click();
 await wait(()=>copied.length===3);
 assert.ok(copied[2].includes('浅蓝短袖衬衫  ¥59.00\nhttps://item.taobao.com/item.htm?id=123'),'product title, price and link are copied together');assert.ok(copied[2].includes('https://s.taobao.com/search?q='));
 list.querySelector('[data-shop-action=unpick]').click();assert.equal(list.querySelectorAll('li').length,1);
 root.querySelector('.shopping-web .shopping-pick').click();assert.equal(list.hidden,true,'removing the last item hides the list again');
 root.innerHTML='<div data-shopping-list hidden></div><div data-shopping-gap="0"></div>';
 w.OutfitShopping.mount(root,{gaps:[{name:'米白上衣'}]});await wait(()=>root.querySelector('.product-card'));
 const fresh=root.querySelector('[data-shopping-list]');assert.equal(fresh.hidden,true);assert.equal(fresh.children.length,0);assert.equal(root.querySelector('.shopping-pick').getAttribute('aria-pressed'),'false');
});
test('copy falls back to a hidden text box without the clipboard API and shows the link when copying is refused',async t=>{
 const {w,root}=shopFixture(t,{clipboard:false}),viaBox=[],prompts=[];let allow=true;
 w.document.execCommand=command=>{if(command!=='copy')return false;const area=w.document.querySelector('textarea');viaBox.push(area&&area.value);return allow;};
 w.prompt=(message,text)=>{prompts.push(text);};
 w.OutfitShopping.mount(root,{gaps:[{name:'浅蓝短袖衬衫'}]});await wait(()=>root.querySelector('.product-card'));
 const first=root.querySelector('.product-item .shopping-copy');first.click();
 await wait(()=>/已复制/.test(first.textContent));assert.deepEqual(viaBox,['https://item.taobao.com/item.htm?id=123']);assert.equal(prompts.length,0);assert.equal(w.document.querySelector('textarea'),null,'the temporary text box is removed');
 allow=false;const second=root.querySelector('.shopping-web .shopping-copy');second.click();
 await wait(()=>/复制失败/.test(second.textContent));assert.equal(new URL(prompts[0]).hostname,'s.taobao.com','the link is shown so it can be copied by hand');
});
test('search stays available on upstream failure and late results cannot fill a replaced account view',async t=>{
 const dom=new JSDOM('<div id="root"><div data-shopping-gap="0"></div></div>',{runScripts:'outside-only',url:'http://127.0.0.1/'}),w=dom.window;let release;
 t.after(()=>w.close());w.fetch=async url=>url.endsWith('/status')?{ok:true,json:async()=>({configured:true})}:await new Promise(r=>{release=r;});w.eval(source);
 const root=w.document.querySelector('#root');w.OutfitShopping.mount(root,{gaps:[{name:'浅蓝短袖衬衫'}]});
 await wait(()=>release);assert.ok(root.querySelector('.shopping-search'));
 root.innerHTML='<p>另一个账号的新页面</p>';release({ok:true,json:async()=>({data:{products:[{title:'旧账号结果',url:'https://item.taobao.com/item.htm?id=123',image:'https://img.alicdn.com/a.jpg'}]}})});
 await new Promise(r=>setTimeout(r,10));assert.equal(root.textContent,'另一个账号的新页面');
 root.innerHTML='<div data-shopping-gap="0"></div>';w.fetch=async()=>{throw Error('synthetic connection error');};w.OutfitShopping.mount(root,{gaps:[{name:'米白上衣'}]});
 await wait(()=>root.querySelector('.shopping-retry'));assert.ok(root.querySelector('.shopping-search'));assert.equal(root.querySelector('.product-card'),null);
});
