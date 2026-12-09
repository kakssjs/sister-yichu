/* App navigation and presentation. Existing wardrobe forms, photos and account data stay in place. */
(function(){
  'use strict';
  var doc=document,main=doc.getElementById('main'),bridge=window.WeaveAppBridge;
  if(!main||!bridge)return;
  var $=function(id){return doc.getElementById(id);};
  var paths={home:'M3 10.5 12 3l9 7.5M5.5 9v11h5v-6h3v6h5V9',closet:'M12 8V6a2.5 2.5 0 1 0-4-2M12 8l9 8.5H3L12 8Z',weather:'M3 6h18M7 3v6M3 18h18M17 15v6M3 12h18M12 9v6',styles:'m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z',ai:'M7 7h10v13H7zM10 3h4M12 3v4M10 12h.01M14 12h.01M10 16h4M3 11v5M21 11v5',profile:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 21v-2a7.5 7.5 0 0 1 15 0v2',plus:'M12 5v14M5 12h14',chevron:'m9 5 7 7-7 7',heart:'M12 20s-8-4.5-8-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 3c0 5.5-8 10-8 10Z',help:'M9 8a3 3 0 1 1 5 2.2c-1.5 1-2 1.3-2 3.8M12 18h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',sun:'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z',upload:'M12 16V3M7 8l5-5 5 5M4 15v6h16v-6',bag:'M5 7h14l1 14H4L5 7ZM9 7V5a3 3 0 0 1 6 0v2',download:'M12 3v13M7 11l5 5 5-5M4 17v4h16v-4',leaf:'M19 4C8 3 3 9 6 15c3 6 13 4 13-11ZM5 21 16 9'};
  function icon(name){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[name]||paths.styles)+'"/></svg>';}
  var navs=[['home','今日','home'],['closet','我的衣橱','closet'],['weather','搭配工作台','weather'],['styles','穿搭灵感','styles'],['ai-studio','AI 试穿','ai'],['profile','我的','profile']];
  function navMarkup(mobile){return navs.filter(function(n){return !mobile||n[0]!=='weather';}).map(function(n){return '<a href="#'+n[0]+'" data-app-nav="'+n[0]+'">'+icon(n[2])+'<span>'+(mobile?({'closet':'衣橱','styles':'灵感','ai-studio':'AI 试穿'}[n[0]]||n[1]):n[1])+'</span>'+(n[0]==='ai-studio'&&!mobile?'<small>3 次免费</small>':'')+'</a>';}).join('');}
  var shell=doc.createElement('div');shell.className='app-frame';
  shell.innerHTML='<aside class="app-sidebar"><a class="app-brand" href="#home">'+icon('closet')+'<span>穿搭魔镜<small>WEAVE FIT</small></span></a><p class="app-nav-label">我的穿搭空间</p><nav class="app-primary-nav" aria-label="应用导航">'+navMarkup(false)+'</nav><a class="app-side-note" href="#ai-studio"><span>'+icon('styles')+'<b>试试你的下一套穿搭</b></span><p>新账号免费生成 3 次<br>先看看穿在你身上的样子</p><span class="app-note-link">了解 AI 试穿 '+icon('chevron')+'</span></a><div class="app-side-bottom"><a href="#faq">'+icon('help')+'使用帮助</a><button type="button" data-app-install>'+icon('download')+'添加到桌面</button><span>把喜欢的日常，穿在身上。</span></div></aside><div class="app-workspace"><header class="app-topbar"><div><span class="app-mobile-brand">穿搭魔镜</span><span id="appBreadcrumb">我的穿搭空间</span><span class="app-top-date" id="appDate"></span></div><div class="app-top-actions"><a class="app-add-button" href="#add" aria-label="添加衣物">'+icon('plus')+'<span>添加衣物</span></a><a href="#profile" class="app-avatar" aria-label="打开我的档案" id="appAvatar">'+icon('profile')+'</a></div></header></div><nav class="app-bottom-nav" aria-label="手机应用导航">'+navMarkup(true)+'</nav>';
  doc.body.insertBefore(shell,main);shell.querySelector('.app-workspace').appendChild(main);
  main.classList.add('app-content');
  var home=doc.createElement('section');home.id='appHome';home.className='app-route app-home';home.dataset.appRoute='home';
  home.innerHTML='<div class="app-page-heading app-home-heading"><div><p class="app-eyebrow" id="appGreeting">你好，今天也要穿得开心</p><h1 tabindex="-1">今天想怎么穿？</h1><p>从已有的衣服里，发现一点新的可能。</p></div><a class="app-soft-link" href="#closet">查看我的衣橱 '+icon('chevron')+'</a></div><div class="app-home-grid"><div class="app-home-main"><section class="app-editorial" aria-label="今日穿搭灵感"><div class="app-hero-media" id="appHeroMedia"></div><div class="app-hero-shade"></div><div class="app-editorial-copy"><p class="app-hero-kicker">DAILY INSPIRATION <span>今日灵感</span></p><h2 id="appHeroTitle">把日常，<br>穿成你的风格。</h2><p id="appHeroDescription">一件简单的外套，也能开启今天的好心情。</p><button type="button" class="app-hero-cta" id="appHeroApply">试试这套风格 '+icon('styles')+'</button></div><div class="app-hero-controls"><div id="appHeroDots" class="app-hero-dots" role="group" aria-label="选择穿搭灵感照片"></div><div class="app-hero-arrows"><button type="button" id="appHeroPrevious" aria-label="上一张穿搭照片">‹</button><button type="button" id="appHeroNext" aria-label="下一张穿搭照片">›</button></div></div><span class="app-image-note">AI 风格示意</span></section><div class="app-quick-grid"><a href="#weather" class="app-quick-card"><span class="app-quick-icon">'+icon('sun')+'</span><span><b>看天穿衣</b><small>按温度，搭好今天这一套</small></span>'+icon('chevron')+'</a><a href="#add" class="app-quick-card"><span class="app-quick-icon">'+icon('upload')+'</span><span><b>拍照入橱</b><small>把喜欢的衣服整理进来</small></span>'+icon('chevron')+'</a><a href="#ai-studio" class="app-quick-card"><span class="app-quick-icon">'+icon('styles')+'</span><span><b>AI 真人试穿</b><small>看看穿在自己身上的样子</small></span>'+icon('chevron')+'</a></div><section class="app-home-styles"><div class="app-section-heading"><h2>找到你的风格</h2><a href="#styles">更多灵感 '+icon('chevron')+'</a></div><div class="app-style-preview">'+[
    ['学院','look-preppy.webp','轻松叠穿，自带少年感'],['街头','look-street.webp','自在一点，有态度一点'],['运动','look-sport.webp','轻快出门，舒适随行'],['复古','look-vintage.webp','让经典，成为日常']
  ].map(function(s){return '<button type="button" class="app-style-tile" data-app-style="'+s[0]+'"><img src="homepage/photos/'+s[1]+'" alt="'+s[0]+'风格穿搭示意" loading="lazy"><span><b>'+s[0]+'</b><small>'+s[2]+'</small></span></button>';}).join('')+'</div></section><section class="app-closet-preview"><div class="app-section-heading"><h2 id="appClosetPreviewTitle">先逛逛示例衣橱</h2><a href="#closet">打开衣橱 '+icon('chevron')+'</a></div><div id="appClosetPreview" class="app-mini-closet"></div></section></div><aside class="app-home-rail"><section class="app-wardrobe-stats"><span class="app-card-label">我的衣橱</span><div class="app-stats-pair"><a href="#closet"><strong id="appItemCount">0</strong><span>件衣物</span></a><a href="#closet" data-app-view="saved"><strong id="appSavedCount">0</strong><span>套收藏</span></a></div><a href="#add" class="app-outline-action">'+icon('plus')+'添加一件新衣服</a></section><section class="app-today-plan"><div class="app-section-heading"><h2>今天这一套</h2><span class="app-reference-label">规则搭配</span></div><p id="appPlanContext">18°C · 极简 · 日常通勤</p><small id="appPlanSource">来自示例衣橱</small><div class="app-plan-items" id="appPlanItems"></div><a href="#weather" class="app-primary-action">调整我的搭配</a><p class="app-small-note">温度是手动设定的参考值，可以按实际天气修改。</p></section><a class="app-ai-promo" href="#ai-studio"><span>'+icon('styles')+'AI TRY-ON</span><h3>喜欢这套，<br>就先试试看。</h3><p>上传本人照片，<br>生成你的真人穿搭参考图。</p><b>新账号免费体验 3 次 '+icon('chevron')+'</b></a></aside></div><p class="app-home-footnote">人物照片为 AI 风格示意 · 衣橱、收藏和档案，登录同一账号即可继续</p>';
  main.prepend(home);
  var originalHero=main.querySelector('.hero'),photos=Array.from(originalHero.querySelectorAll('.bg-frame'));
  photos.forEach(function(img,i){img.className='app-hero-photo';img.alt='AI 生成的'+['通勤','甜酷','极简','复古','学院'][i]+'穿搭风格参考';img.hidden=i!==0;$('appHeroMedia').appendChild(img);});
  var routeMeta={closet:['我的衣橱','每一件喜欢的衣服，都值得好好整理。'],weather:['搭配工作台','选好温度、风格与场合，从衣橱里搭一套。'],mix:['自己搭一套','上装、下装和鞋子，滑到你喜欢的那一件。'],styles:['穿搭灵感','保留一点好奇，试试不一样的自己。'],'ai-studio':['AI 真人试穿','先看看，这一套穿在你身上的样子。'],profile:['我的','你的档案、收藏与账号，都在这里。'],add:['拍照入橱','拍一张照片，整理一件喜欢的衣服。'],catalog:['参考衣橱','浏览服装参考，寻找缺少的那一件。'],faq:['使用帮助','关于衣橱、账号、试穿和购买。'],privacy:['隐私与数据','了解账号、照片和云端衣橱如何保存。']};
  var panels={home:home},closetBlock=$('closet');
  function createRoute(key,node){
    var panel=doc.createElement('section');panel.className='app-route app-panel-route';panel.dataset.appRoute=key;panel.hidden=true;
    panel.innerHTML='<div class="app-page-heading"><div><p class="app-eyebrow">WEAVE FIT / YOUR SPACE</p><h1 tabindex="-1">'+routeMeta[key][0]+'</h1><p>'+routeMeta[key][1]+'</p></div><div class="app-page-actions"></div></div>';
    if(node)panel.appendChild(node);main.appendChild(panel);panels[key]=panel;return panel;
  }
  createRoute('closet',closetBlock);
  createRoute('weather',$('weather'));createRoute('mix',$('mix'));createRoute('styles',$('looks'));
  createRoute('ai-studio',$('ai-studio'));createRoute('add',$('add'));createRoute('catalog',$('catalog'));createRoute('faq',$('faq'));createRoute('privacy',$('privacy'));
  panels.profile=panels.closet;
  panels.closet.querySelector('.app-page-actions').innerHTML='<a class="app-outline-action" href="#catalog">'+icon('bag')+'参考衣橱</a><a class="app-primary-action" href="#add">'+icon('plus')+'添加衣物</a>';
  ['weather','mix'].forEach(function(key){panels[key].querySelector('.app-page-actions').innerHTML='<nav class="app-mode-tabs" aria-label="切换搭配方式"><a href="#weather"'+(key==='weather'?' aria-current="page"':'')+'>看天穿衣</a><a href="#mix"'+(key==='mix'?' aria-current="page"':'')+'>自己搭</a></nav>';});
  var mixButtons=$('mix').querySelector('.mix-buttons');if(mixButtons)panels.mix.querySelector('.app-page-actions').appendChild(mixButtons);
  panels.styles.querySelector('.app-page-actions').innerHTML='<a class="app-outline-action" href="#catalog">'+icon('closet')+'浏览参考单品</a>';
  $('looks').querySelectorAll('.look-card').forEach(function(card){
    var button=doc.createElement('button');button.type='button';button.className='app-style-apply';button.dataset.appStyle=card.dataset.style;button.innerHTML='按这个风格搭一套 '+icon('styles');card.appendChild(button);
  });
  var accountCard=doc.createElement('div');accountCard.className='app-profile-summary';accountCard.hidden=true;accountCard.innerHTML='<div class="app-profile-icon">'+icon('profile')+'</div><div><h2 id="appProfileName">欢迎来到你的穿搭空间</h2><p id="appProfileHint">登录账号，让衣橱随你换设备。</p></div><div class="app-profile-links"><a href="./login.html" data-guest>登录</a><a href="./register.html" data-guest>注册</a><button type="button" data-member data-logout hidden>退出账号</button></div>';
  panels.closet.insertBefore(accountCard,closetBlock);
  var profileLinks=doc.createElement('div');profileLinks.className='app-profile-tools';profileLinks.hidden=true;profileLinks.innerHTML='<a href="#ai-studio">'+icon('styles')+'AI 账号与会员'+icon('chevron')+'</a><a href="#faq">'+icon('help')+'使用帮助'+icon('chevron')+'</a><a href="#privacy">'+icon('leaf')+'隐私与数据'+icon('chevron')+'</a><button type="button" data-app-install>'+icon('download')+'添加到桌面'+icon('chevron')+'</button>';panels.closet.appendChild(profileLinks);
  // 只整理展示层：移动现有节点，保留表单、字段 ID、事件与所有功能。
  function disclosure(parent,title,nodes,before,id){
    var details=doc.createElement('details');details.className='app-disclosure';if(id)details.id=id;
    var summary=doc.createElement('summary');summary.textContent=title;details.appendChild(summary);
    var body=doc.createElement('div');body.className='app-disclosure-body';details.appendChild(body);
    parent.insertBefore(details,before||null);nodes.filter(Boolean).forEach(function(node){body.appendChild(node);});return details;
  }
  function fieldGrid(ids){
    var grid=doc.createElement('div');grid.className='form-grid';
    ids.forEach(function(id){var field=$(id);if(field)grid.appendChild(field.closest('label'));});return grid;
  }
  shell.querySelector('.app-side-note').remove();
  home.querySelector('.app-ai-promo').remove();
  home.querySelector('.app-home-heading .app-soft-link').remove();
  home.querySelector('.app-home-heading>div>p:last-child').remove();
  var homeStyles=home.querySelector('.app-home-styles'),homeCloset=home.querySelector('.app-closet-preview');
  disclosure(home.querySelector('.app-home-main'),'更多灵感与最近衣物',[homeStyles,homeCloset],homeStyles,'appHomeMore');
  var homeMain=home.querySelector('.app-home-main'),todayCard=home.querySelector('.app-today-plan');
  homeMain.prepend(todayCard);todayCard.classList.add('atelier-today');
  todayCard.querySelector('h2').innerHTML=icon('sun')+'今日穿搭';
  todayCard.querySelector('.app-reference-label').textContent='从衣橱里挑一套';
  todayCard.querySelector('.app-primary-action').innerHTML='展开这套搭配 '+icon('chevron');
  home.querySelector('.app-home-heading h1').textContent='今天，穿点喜欢的。';
  var categories=doc.createElement('nav');categories.className='atelier-home-categories';categories.setAttribute('aria-label','按分类打开衣橱');
  categories.innerHTML=['上装','下装','鞋履','配饰','外套','全部'].map(function(category){return '<a href="#closet" data-app-category="'+category+'"><span>'+window.WardrobeCategories.symbol(category)+'</span><b>'+(category==='全部'?'全部衣物':category)+'</b></a>';}).join('');
  homeMain.insertBefore(categories,homeMain.querySelector('.app-editorial'));
  homeMain.insertBefore(homeMain.querySelector('.app-quick-grid'),homeMain.querySelector('.app-editorial'));
  var note=doc.createElement('div');note.className='atelier-photo-heading';note.innerHTML='<div><small>STYLE NOTES</small><h2>给日常一点灵感</h2></div><a href="#styles">更多风格 '+icon('chevron')+'</a>';
  homeMain.insertBefore(note,homeMain.querySelector('.app-editorial'));
  var profileForm=$('profileForm'),profileExtras=fieldGrid(['pfGender','pfShape','pfSkin','pfHair','pfBmi']);
  disclosure(profileForm,'外观与风格偏好（选填）',[profileExtras,$('pfStyles').closest('fieldset')],profileForm.querySelector('.form-actions'),'profileExtras');
  disclosure($('itemForm'),'主色与备注（选填）',[fieldGrid(['itemHex','itemNote'])],$('itemForm').querySelector('.form-actions'),'itemExtras');
  var season=$('wSeasons').closest('fieldset');disclosure(season.parentNode,'季节快捷设置',[season],null,'weatherExtras');
  var mixMore=disclosure($('mixShuffle').parentNode,'更多',[$('mixPoster'),$('mixReset')],null,'mixMore');mixMore.classList.add('app-inline-more');
  var tryon=$('tryonForm');
  disclosure(tryon,'更多试穿设置',[tryon.querySelector('.tryon-profile-card'),tryon.querySelector('textarea[name=outfit]').closest('label')],tryon.querySelector('input[name=consent]').closest('label'),'tryonExtras');
  var reference=$('tryonSavedPerson').querySelector('div');
  disclosure(reference,'人物参考设置',Array.from(reference.querySelectorAll('a,button')),null,'identitySettings');
  var dataTools=disclosure(panels.closet,'数据与备份',[closetBlock.querySelector('.side-tools')],null,'appDataTools');
  dataTools.querySelector('.app-disclosure-body').id='appDataToolsBody';
  profileLinks.querySelector('a[href="#ai-studio"]').textContent='会员与次数';
  profileLinks.querySelector('a[href="#ai-studio"]').dataset.appOpen='membershipPanel';
  var historyLink=doc.createElement('a');historyLink.href='#ai-studio';historyLink.dataset.appOpen='cloudHistory';historyLink.innerHTML=icon('heart')+'订单与效果图'+icon('chevron');profileLinks.insertBefore(historyLink,profileLinks.children[1]);
  // 旧展示区保留在文档里，所需的照片和功能面板已移动到 App 页面。
  Array.from(main.children).forEach(function(node){if(!node.classList.contains('app-route')){node.hidden=true;node.classList.add('app-legacy');}});
  var footer=doc.querySelector('body>footer');if(footer)footer.hidden=true;
  // 图片署名从原页脚移入隐私页，App 导航中仍可查阅。
  var imageCredits=doc.createElement('section');imageCredits.className='app-image-credits';
  imageCredits.innerHTML='<h2>图片来源与使用说明</h2>';
  if(footer){['.footer-note','.footer-credits'].forEach(function(selector){var node=footer.querySelector(selector);if(node)imageCredits.appendChild(node);});panels.privacy.appendChild(imageCredits);}
  panels.faq.querySelector('.app-page-actions').innerHTML='<a class="app-outline-action" href="https://github.com/kakssjs/sister-yichu/issues" target="_blank" rel="noopener noreferrer">问题反馈 '+icon('chevron')+'</a>';
  var active='home',scrolls={},renderQueued=false;
  var aliases={main:'home',features:'home',about:'home',looks:'styles',start:'home'};
  function keyForHash(){var key=location.hash.slice(1);return panels[key]?key:aliases[key]||'home';}
  function show(key,options){
    options=options||{};key=panels[key]?key:'home';
    if(active!==key)scrolls[active]=window.scrollY;
    active=key;doc.body.dataset.appPage=key;
    Object.keys(panels).forEach(function(name){panels[name].hidden=panels[name]!==panels[key];});
    var primary=['weather','mix','add'].includes(key)?'home':key==='catalog'?'closet':key==='faq'||key==='privacy'?'profile':key;
    var desktopPrimary=key==='mix'?'weather':key==='catalog'||key==='add'?'closet':key==='faq'||key==='privacy'?'profile':key;
    doc.querySelectorAll('[data-app-nav]').forEach(function(link){if(link.dataset.appNav===(link.closest('.app-bottom-nav')?primary:desktopPrimary))link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
    if(key==='closet'||key==='profile'){
      var title=panels.closet.querySelector('.app-page-heading h1'),sub=panels.closet.querySelector('.app-page-heading h1+p');title.textContent=routeMeta[key][0];sub.textContent=routeMeta[key][1];
      accountCard.hidden=key!=='profile';profileLinks.hidden=key!=='profile';
      panels.closet.querySelector('.app-page-actions').hidden=key==='profile';
      if(key==='profile')bridge.setView('profile');else if(options.view)bridge.setView(options.view);else if(options.resetView)bridge.setView(bridge.snapshot().person?'mine':'sample');
    }
    $('appBreadcrumb').textContent=key==='home'?'我的穿搭空间':routeMeta[key][0];
    window.scrollTo({top:options.restore?(scrolls[key]||0):0,behavior:'instant'});
    requestAnimationFrame(function(){bridge.layout();});
    if(options.focus){var heading=panels[key].querySelector('h1');if(heading)heading.focus({preventScroll:true});}
    updateSummary();
  }
  function navigate(key,options){var changed=location.hash!=='#'+key;if(changed)history.pushState({weaveApp:true},'', '#'+key);show(key,options||{});}
  function unfold(el){for(var node=el;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;}
  window.WeaveAppShell={navigate:navigate,reveal:function(el){var panel=el.closest('[data-app-route]');if(panel&&panel.hidden)navigate(panel.dataset.appRoute);unfold(el);},accountChanged:function(){if(active==='profile')bridge.setView('profile');updateSummary();}};
  doc.addEventListener('click',function(event){
    var categoryLink=event.target.closest('[data-app-category]');if(categoryLink){event.preventDefault();navigate('closet');bridge.filterCloset(categoryLink.dataset.appCategory);return;}
    var opener=event.target.closest('[data-app-open]');if(opener){
      var target=$(opener.dataset.appOpen);if(!target)return;event.preventDefault();
      var targetPanel=target.closest('[data-app-route]');if(targetPanel&&targetPanel.hidden)navigate(targetPanel.dataset.appRoute);
      if(target.hidden&&target.id==='cloudHistory')target=$('cloudAuth');unfold(target);
      requestAnimationFrame(function(){target.scrollIntoView({behavior:'smooth',block:'start'});var focus=target.querySelector('summary,input');if(focus)focus.focus({preventScroll:true});});return;
    }
    var style=event.target.closest('[data-app-style]');if(style){event.preventDefault();bridge.useStyle(style.dataset.appStyle);navigate('weather',{focus:true});return;}
    var viewButton=event.target.closest('.side-tab[data-view]');if(viewButton){navigate(viewButton.dataset.view==='profile'?'profile':'closet',{view:viewButton.dataset.view});return;}
    var link=event.target.closest('a[href^="#"]');if(!link)return;
    var key=link.getAttribute('href').slice(1),target=panels[key]?key:aliases[key];
    if(!target)return;
    event.preventDefault();navigate(target,{view:link.dataset.appView,resetView:target==='closet'&&!link.dataset.appView,focus:!link.closest('.app-bottom-nav')});
  });
  window.addEventListener('popstate',function(){show(keyForHash(),{restore:true});});
  window.addEventListener('hashchange',function(){if(keyForHash()!==active)show(keyForHash());});
  function tile(item){
    var element=doc.createElement('div');element.className='app-clothing-thumb';
    if(item.src){var img=doc.createElement('img');img.src=item.src;img.alt=item.name;img.loading='lazy';element.appendChild(img);}else{var swatch=doc.createElement('span');swatch.className='app-clothing-fallback';swatch.style.color=item.hex||'#8c897d';swatch.innerHTML=icon('closet');element.appendChild(swatch);}
    var text=doc.createElement('span');text.textContent=item.name;element.appendChild(text);return element;
  }
  function updateSummary(){
    var data=bridge.snapshot(),person=data.person;
    $('appGreeting').textContent=person?'你好，'+person.nickname+'，今天也要穿得开心':'你好，今天也要穿得开心';
    $('appItemCount').textContent=data.itemCount;$('appSavedCount').textContent=data.savedCount;
    $('appAvatar').innerHTML=person?'':icon('profile');if(person)$('appAvatar').textContent=person.nickname.slice(0,1);
    $('appProfileName').textContent=person?person.nickname:'欢迎来到你的穿搭空间';
    $('appProfileHint').textContent=person?'衣橱 '+data.itemCount+' 件 · 收藏 '+data.savedCount+' 套 · '+(person.styles.join(' / ')||'填写档案，让搭配更懂你'):'登录账号，让衣橱随你换设备。';
    accountCard.querySelectorAll('[data-guest]').forEach(function(n){n.hidden=!!person;});accountCard.querySelectorAll('[data-member]').forEach(function(n){n.hidden=!person;});
    $('appPlanContext').textContent=data.climate.temperature+'°C · '+data.climate.style+' · '+data.climate.occasion;
    $('appPlanSource').textContent='来自'+data.sourceName;
    var plan=$('appPlanItems');plan.replaceChildren();data.plan.slice(0,4).forEach(function(i){plan.appendChild(tile(i));});
    var preview=$('appClosetPreview');preview.replaceChildren();
    $('appClosetPreviewTitle').textContent=data.items.length?'最近加入衣橱':person?'衣橱还空着，先看看示例':'先逛逛示例衣橱';
    var previewItems=data.items.length?data.items.slice(0,4):data.plan.slice(0,4);
    previewItems.forEach(function(i){var a=doc.createElement('a');a.href='#closet';a.appendChild(tile(i));preview.appendChild(a);});
  }
  window.addEventListener('weave:updated',function(){if(renderQueued)return;renderQueued=true;requestAnimationFrame(function(){renderQueued=false;updateSummary();});});
  var heroIndex=0,heroTitles=[['把日常，<br>穿成你的风格。','一件简单的外套，也能开启今天的好心情。','通勤'],['风吹过，<br>也有你的态度。','轻松一点，试着把熟悉的衣服穿出新感觉。','甜酷'],['简单穿，<br>也可以很出彩。','用干净的颜色，搭出刚刚好的松弛感。','极简'],['经典的，<br>总会再喜欢。','温暖的材质和颜色，慢慢穿出自己的味道。','复古'],['叠一点，<br>让灵感多一点。','衬衫、针织和外套，找到舒服的层次。','学院']];
  photos.forEach(function(img,i){var b=doc.createElement('button');b.type='button';b.setAttribute('aria-label','查看第 '+(i+1)+' 张穿搭照片');b.addEventListener('click',function(){setHero(i);});$('appHeroDots').appendChild(b);});
  function setHero(index){heroIndex=(index+photos.length)%photos.length;photos.forEach(function(img,i){img.hidden=i!==heroIndex;});Array.from($('appHeroDots').children).forEach(function(b,i){b.setAttribute('aria-pressed',String(i===heroIndex));});$('appHeroTitle').innerHTML=heroTitles[heroIndex][0];$('appHeroDescription').textContent=heroTitles[heroIndex][1];}
  $('appHeroPrevious').addEventListener('click',function(){setHero(heroIndex-1);});$('appHeroNext').addEventListener('click',function(){setHero(heroIndex+1);});
  $('appHeroApply').addEventListener('click',function(){bridge.useStyle(heroTitles[heroIndex][2]);navigate('weather',{focus:true});});setHero(0);
  $('appDate').textContent=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date());
  var installPrompt=null,installDialog=doc.createElement('dialog');installDialog.className='app-install-dialog';
  installDialog.innerHTML='<h2>让穿搭魔镜，留在桌面</h2><p>iPhone / iPad：用 Safari 打开本站，点击分享，再选择「添加到主屏幕」。</p><p>Android：在 Chrome 菜单中选择「安装应用」或「添加到主屏幕」。电脑可使用浏览器地址栏的安装图标。</p><button type="button" class="app-primary-action">知道了</button>';doc.body.appendChild(installDialog);installDialog.querySelector('button').addEventListener('click',function(){installDialog.close();});
  window.addEventListener('beforeinstallprompt',function(event){event.preventDefault();installPrompt=event;});
  doc.querySelectorAll('[data-app-install]').forEach(function(button){button.addEventListener('click',async function(){if(installPrompt){await installPrompt.prompt();installPrompt=null;}else installDialog.showModal();});});
  var offline=doc.createElement('p');offline.className='app-offline';offline.setAttribute('role','status');offline.textContent='当前离线 · 云端衣橱保存、AI 与支付需要联网';doc.body.appendChild(offline);
  function connectivity(){offline.hidden=navigator.onLine;}window.addEventListener('online',connectivity);window.addEventListener('offline',connectivity);connectivity();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./app-sw.js').catch(function(){/* 不阻断衣橱功能 */});
  doc.body.classList.add('app-ready');show(keyForHash(),{resetView:keyForHash()==='closet'});
})();
