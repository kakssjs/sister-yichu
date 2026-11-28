/* Real Taobao product cards. Generated style illustrations are never product photos. */
(function(){
  'use strict';
  /* 每套搭配（plan）一份状态：缺少单品的查询记录、可复制的链接登记表、用户加入清单的条目。换一套搭配或切换账号都会得到新的 plan，清单随之清空。 */
  var cache=new WeakMap(),roots=new WeakMap();
  function fetchCurrent(url,options){return window.OutfitBackend?window.OutfitBackend.fetch(url,options):window.fetch(url,options);}
  var esc=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
  function searchUrl(keyword){return 'https://s.taobao.com/search?q='+encodeURIComponent(String(keyword||'').trim().slice(0,160));}
  function httpsUrl(value){try{var u=new URL(String(value));return u.protocol==='https:'?u.href:'';}catch(e){return '';}}
  function stateFor(plan){var s=cache.get(plan);if(!s){s={entries:[],items:{},picks:[],hasList:false};cache.set(plan,s);}return s;}
  function register(state,item){state.items[item.key]=item;return item;}
  /* 局域网 http 页面没有 navigator.clipboard，先试异步剪贴板，失败再用隐藏文本框 + execCommand */
  function copyText(text){
    function legacy(){
      var area;
      try{
        area=document.createElement('textarea');area.value=text;area.setAttribute('readonly','');area.style.cssText='position:fixed;top:0;left:0;opacity:0;';
        document.body.appendChild(area);area.select();area.setSelectionRange(0,text.length);
        return typeof document.execCommand==='function'&&!!document.execCommand('copy');
      }catch(e){return false;}finally{if(area&&area.parentNode)area.parentNode.removeChild(area);}
    }
    if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(text).then(function(){return true;},function(){return legacy();});
    return Promise.resolve(legacy());
  }
  function flash(btn,text){
    if(!btn.hasAttribute('data-label'))btn.setAttribute('data-label',btn.textContent);
    btn.textContent=text;clearTimeout(btn._flash);
    btn._flash=setTimeout(function(){btn.textContent=btn.getAttribute('data-label');btn.removeAttribute('data-label');},1800);
  }
  function copy(btn,text){
    return copyText(text).then(function(ok){
      if(ok){flash(btn,'已复制 ✓');return;}
      flash(btn,'复制失败');window.prompt('自动复制失败，请长按下面的链接手动复制：',text);
    });
  }
  function actions(state,item){
    return '<button type="button" class="btn-ghost shopping-copy" data-shop-action="copy" data-key="'+esc(item.key)+'" aria-live="polite">复制链接</button>'+
      (state.hasList?'<button type="button" class="btn-ghost shopping-pick" data-shop-action="pick" data-key="'+esc(item.key)+'" aria-pressed="false">加入清单</button>':'');
  }
  function webSearch(entry,state){
    var item=register(state,{key:'s:'+entry.keyword,kind:'search',title:'淘宝搜索：'+entry.keyword,url:searchUrl(entry.keyword)});
    return '<div class="shopping-web"><div class="shopping-actions"><a class="btn-primary shopping-search" href="'+esc(item.url)+'" target="_blank" rel="noopener noreferrer">去淘宝搜索这款 ↗</a>'+actions(state,item)+'</div><p class="product-caption">打开淘宝搜索结果，在淘宝查看实拍、价格和详情。该入口不是某一件商品的购买链接，淘宝可能要求登录或验证。</p></div>';
  }
  function cards(data,state){
    if(!data.products.length)return '<p class="shopping-message">暂未找到带图片和购买链接的匹配商品，可以换一组款式关键词后重试。</p>';
    return '<div class="product-grid">'+data.products.map(function(p){
      var url=httpsUrl(p.url);if(!url)return '';
      var item=register(state,{key:'p:'+(p.id||url),kind:'product',title:String(p.title||''),url:url,price:p.price||'',shop:p.shop||'',platform:p.platform||'淘宝'});
      return '<div class="product-item"><a class="product-card" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer sponsored">'+
        '<div class="product-photo"><img src="'+esc(p.image)+'" alt="'+esc(p.title)+'" loading="lazy" referrerpolicy="no-referrer"></div>'+
        '<div class="product-body"><span class="product-platform">'+esc(p.platform)+' · 待购</span><b>'+esc(p.title)+'</b><span class="product-shop">'+esc(p.shop)+'</span>'+
        '<span class="product-price">'+(p.price?'¥'+esc(p.price):'价格见商品页')+'</span><span class="product-go">查看商品 ↗</span></div></a>'+
        '<div class="product-actions">'+actions(state,item)+'</div></div>';
    }).join('')+'</div><p class="product-caption">淘宝联盟商品推广链接 · 查询于 '+esc(new Date(data.checkedAt).toLocaleString('zh-CN'))+'。价格、颜色尺码和库存以商品页为准；与人像效果图可能存在差异。</p>';
  }
  function listText(state){
    return state.picks.map(function(k){return state.items[k];}).filter(Boolean).map(function(it){return it.title+(it.price?'  ¥'+it.price:'')+'\n'+it.url;}).join('\n\n');
  }
  function renderList(root,state){
    var box=root.querySelector('[data-shopping-list]');if(!box)return;
    var picks=state.picks.filter(function(k){return state.items[k];});
    if(!picks.length){box.hidden=true;box.innerHTML='';return;}
    var hasProduct=picks.some(function(k){return state.items[k].kind==='product';}),hasSearch=picks.some(function(k){return state.items[k].kind==='search';});
    box.hidden=false;
    box.innerHTML='<div class="shopping-list-head"><b>我的选购清单 · '+picks.length+' 项</b><button type="button" class="btn-primary shopping-copy-all" data-shop-action="copy-all" aria-live="polite">复制全部链接</button></div><ul>'+
      picks.map(function(k){var it=state.items[k];
        return '<li><div class="shopping-list-main"><a href="'+esc(it.url)+'" target="_blank" rel="noopener noreferrer">'+esc(it.title)+'</a><small>'+(it.kind==='product'?esc(it.platform)+(it.shop?' · '+esc(it.shop):'')+' · '+(it.price?'¥'+esc(it.price):'价格见商品页'):'淘宝搜索结果页')+'</small></div>'+
          '<div class="shopping-list-btns"><button type="button" class="btn-ghost shopping-copy" data-shop-action="copy" data-key="'+esc(k)+'" aria-live="polite">复制链接</button><button type="button" class="btn-ghost" data-shop-action="unpick" data-key="'+esc(k)+'">移除</button></div></li>';
      }).join('')+'</ul><p class="product-caption">复制后在浏览器或淘宝 App 里打开即可选购。'+(hasProduct?'商品链接是淘宝联盟推广链接，价格、颜色尺码和库存以商品页为准。':'')+(hasSearch?'搜索链接不是某一件商品的购买链接，淘宝可能要求登录或验证。':'')+'</p>';
  }
  function refresh(root,state){
    root.querySelectorAll('.shopping-pick').forEach(function(b){
      var on=state.picks.indexOf(b.getAttribute('data-key'))>=0;
      b.setAttribute('aria-pressed',String(on));b.textContent=on?'已加入清单 ✓':'加入清单';
    });
    renderList(root,state);
  }
  function onClick(e){
    var btn=e.target&&e.target.closest?e.target.closest('[data-shop-action]'):null,root=e.currentTarget,ctx=roots.get(root);
    if(!btn||!ctx||!root.contains(btn))return;
    var state=stateFor(ctx.plan),action=btn.getAttribute('data-shop-action'),key=btn.getAttribute('data-key'),item=key?state.items[key]:null;
    if(action==='copy'&&item)copy(btn,item.url);
    else if(action==='copy-all'){var text=listText(state);if(text)copy(btn,text);}
    else if(action==='pick'&&item){var at=state.picks.indexOf(key);if(at>=0)state.picks.splice(at,1);else state.picks.push(key);refresh(root,state);}
    else if(action==='unpick'){var i=state.picks.indexOf(key);if(i>=0)state.picks.splice(i,1);refresh(root,state);}
  }
  async function load(root,slot,entry,state){
    slot.innerHTML=webSearch(entry,state)+'<p class="shopping-message" role="status">正在检查应用内商品卡…</p>';refresh(root,state);
    try{
      if(!entry.promise)entry.promise=(async function(){
        var status=await fetchCurrent('/api/shopping/status');if(!status.ok)throw new Error('商品服务状态读取失败，请重新登录或稍后重试');
        var cfg=await status.json();if(!cfg.configured)return {configured:false};
        var response=await fetchCurrent('/api/shopping/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({keyword:entry.keyword})});
        var result=await response.json();if(!response.ok)throw new Error(result.error&&result.error.message||'商品查询失败');return result.data;
      })();
      var data=await entry.promise;if(slot.isConnected){
        if(data.configured===false){slot.innerHTML=webSearch(entry,state)+'<p class="shopping-message" role="status">应用内真实商品卡尚未配置，可直接用上方淘宝网页搜索选购。</p><details><summary>可选：自动获取商品卡</summary><a class="shopping-connect-link" href="taobao-connect.html" target="_blank" rel="noopener">查看官方接口接入说明</a><button type="button" class="btn-ghost shopping-retry">重新检查商品卡</button></details>';slot.querySelector('.shopping-retry').onclick=function(){entry.promise=null;load(root,slot,entry,state);};}
        else{slot.innerHTML=webSearch(entry,state)+cards(data,state);bindImages(slot);}
        refresh(root,state);
        var details=slot.closest('details');if(details)details.open=true;
      }
    }catch(e){
      if(!slot.isConnected)return;
      slot.innerHTML=webSearch(entry,state)+'<p class="shopping-message" role="status">应用内商品卡暂不可用：'+esc(e.message)+'</p><button type="button" class="btn-ghost shopping-retry">重试商品卡查询</button>';
      slot.querySelector('.shopping-retry').onclick=function(){entry.promise=null;load(root,slot,entry,state);};
      refresh(root,state);
    }
  }
  function bindImages(slot){slot.querySelectorAll('img').forEach(function(img){img.onerror=function(){var text=document.createElement('span');text.textContent='商品图片暂不可用';img.replaceWith(text);};});}
  window.OutfitShopping={searchUrl:searchUrl,copy:copy,mount:function(root,plan){
    var state=stateFor(plan),entries=state.entries;
    state.hasList=!!root.querySelector('[data-shopping-list]');
    if(!roots.has(root))root.addEventListener('click',onClick);
    roots.set(root,{plan:plan});
    root.querySelectorAll('[data-shopping-gap]').forEach(function(slot){
      var i=Number(slot.dataset.shoppingGap),gap=plan.gaps[i];if(!gap)return;
      var name=String(gap.name||'').trim(),given=String(gap.keyword||'').replace(/参考图风格/g,'').trim();
      var keyword=(given.includes(name)?given:[name,given].filter(Boolean).join(' ')).trim().slice(0,100);
      if(!entries[i]||entries[i].keyword!==keyword)entries[i]={keyword:keyword,promise:null};
      load(root,slot,entries[i],state);
    });
    refresh(root,state);
  }};
})();
