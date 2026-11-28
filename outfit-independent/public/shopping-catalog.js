/* Curated real-world shopping catalog items with Taobao links. */
(function (root) {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function tbSearch(q) {
    return 'https://s.taobao.com/search?q=' + encodeURIComponent(String(q || '').trim());
  }

  var ITEMS = [
    { id: 'cat-1', name: '优衣库 罗纹船领短袖T恤', category: '上装', color: '米白', season: '春夏', tags: ['极简', '通勤', '纯色'], shop: 'UNIQLO 优衣库官方旗舰店', price: '79', note: '领口挺括不垮，单穿内搭皆宜', taobaoUrl: tbSearch('优衣库 罗纹船领短袖T恤 女') },
    { id: 'cat-2', name: '优衣库 精纺美利奴圆领针织衫', category: '上装', color: '奶白', season: '春秋', tags: ['极简', '学院', '针织'], shop: 'UNIQLO 优衣库官方旗舰店', price: '199', note: '细腻羊毛针织，适合叠穿衬衫', taobaoUrl: tbSearch('优衣库 精纺美利奴圆领针织衫 女') },
    { id: 'cat-3', name: 'UR 复古格纹长袖衬衫', category: '上装', color: '浅蓝', season: '春秋', tags: ['学院', '复古', '衬衫'], shop: 'URBAN REVIVO 官方旗舰店', price: '229', note: '宽松学院风版型，可作外搭', taobaoUrl: tbSearch('UR 复古格纹长袖衬衫 女') },
    { id: 'cat-4', name: 'Brandy Melville 短款针织开衫', category: '上装', color: '酒红', season: '春秋', tags: ['甜酷', '学院', '针织'], shop: 'Brandy Melville 旗舰店', price: '185', note: '显高短款比例，配高腰下装', taobaoUrl: tbSearch('Brandy Melville 短款针织开衫 酒红') },
    { id: 'cat-5', name: 'Mo&Co 垂感缎面长袖衬衫', category: '上装', color: '米白', season: '四季', tags: ['轻熟', '通勤', '约会'], shop: 'Mo&Co 官方旗舰店', price: '499', note: '柔滑垂坠感，适合职场与约会', taobaoUrl: tbSearch('Mo&Co 缎面长袖衬衫 米白') },
    { id: 'cat-6', name: '优衣库 高腰直筒牛仔裤', category: '下装', color: '浅蓝', season: '四季', tags: ['极简', '街头', '牛仔'], shop: 'UNIQLO 优衣库官方旗舰店', price: '249', note: '修饰腿型，四季百搭基础款', taobaoUrl: tbSearch('优衣库 高腰直筒牛仔裤 浅蓝 女') },
    { id: 'cat-7', name: 'UR 垂感高腰西装直筒裤', category: '下装', color: '藏蓝', season: '四季', tags: ['通勤', '极简', '西裤'], shop: 'URBAN REVIVO 官方旗舰店', price: '259', note: '垂坠显瘦，通勤面试首选', taobaoUrl: tbSearch('UR 高腰西装直筒裤 藏蓝 女') },
    { id: 'cat-8', name: '学院风高腰百褶半身短裙', category: '下装', color: '深灰', season: '春夏', tags: ['学院', '甜酷', '百褶'], shop: '淘宝热门学院风女装店', price: '89', note: '自带安全裤，A字显瘦版型', taobaoUrl: tbSearch('学院风 高腰百褶半身短裙 深灰') },
    { id: 'cat-9', name: '法式田园小碎花中长半身裙', category: '下装', color: '绿', season: '春夏', tags: ['田园复古', '度假', '碎花'], shop: '淘宝法式复古女装店', price: '128', note: '鼠尾草绿碎花，轻盈飘逸', taobaoUrl: tbSearch('法式 鼠尾草绿 小碎花 中长半身裙') },
    { id: 'cat-10', name: '优衣库 轻型防风短款夹克', category: '外套', color: '卡其', season: '春秋', tags: ['极简', '通勤', '旅行'], shop: 'UNIQLO 优衣库官方旗舰店', price: '299', note: '轻便防风，早晚温差外搭', taobaoUrl: tbSearch('优衣库 轻型防风短款夹克 卡其 女') },
    { id: 'cat-11', name: 'ZARA 修身单排扣西装外套', category: '外套', color: '藏蓝', season: '春秋', tags: ['通勤', '轻熟', '面试'], shop: 'ZARA 官方旗舰店', price: '459', note: '挺括垫肩剪裁，干练利落', taobaoUrl: tbSearch('ZARA 修身西装外套 藏蓝 女') },
    { id: 'cat-12', name: '优衣库 高级轻型保暖羽绒服', category: '外套', color: '奶白', season: '冬季', tags: ['极简', '保暖', '通勤'], shop: 'UNIQLO 优衣库官方旗舰店', price: '499', note: '轻盈保暖不臃肿，冬季必备', taobaoUrl: tbSearch('优衣库 高级轻型羽绒服 奶白 女') },
    { id: 'cat-13', name: '法式泡泡袖碎花中长连衣裙', category: '连衣裙', color: '奶白', season: '春夏', tags: ['田园复古', '度假', '约会'], shop: '淘宝法式连衣裙店', price: '169', note: '收腰A字版型，度假拍照出片', taobaoUrl: tbSearch('法式泡泡袖碎花中长连衣裙 奶白') },
    { id: 'cat-14', name: '棉麻无袖度假长裙', category: '连衣裙', color: '浅蓝', season: '夏季', tags: ['度假', '棉麻', '清凉'], shop: '淘宝棉麻女装店', price: '158', note: '透气棉麻材质，海边旅行适用', taobaoUrl: tbSearch('棉麻无袖度假连衣裙 浅蓝') },
    { id: 'cat-15', name: 'Converse 经典低帮帆布小白鞋', category: '鞋履', color: '白', season: '四季', tags: ['街头', '学院', '运动'], shop: 'Converse 官方旗舰店', price: '369', note: '百搭经典款，日常步行舒适', taobaoUrl: tbSearch('Converse 经典低帮小白鞋') },
    { id: 'cat-16', name: 'Charles&Keith 厚底乐福鞋', category: '鞋履', color: '黑', season: '四季', tags: ['学院', '通勤', '乐福'], shop: 'CharlesKeith 官方旗舰店', price: '399', note: '微厚底增高，配长袜或西裤', taobaoUrl: tbSearch('Charles Keith 黑色乐福鞋 女') },
    { id: 'cat-17', name: '复古低跟玛丽珍单鞋', category: '鞋履', color: '黑', season: '春秋', tags: ['甜酷', '复古', '约会'], shop: '淘宝女鞋定制店', price: '168', note: '方头搭扣设计，显脚瘦', taobaoUrl: tbSearch('复古低跟玛丽珍鞋 黑色 女') },
    { id: 'cat-18', name: '极简腋下月牙单肩包', category: '包袋', color: '浅灰', season: '四季', tags: ['极简', '通勤', '日常'], shop: '淘宝设计师女包店', price: '139', note: '轻便能装，日常通勤百搭', taobaoUrl: tbSearch('极简 浅灰 腋下包 月牙包') },
    { id: 'cat-19', name: '大容量通勤托特包', category: '包袋', color: '黑', season: '四季', tags: ['通勤', '面试', '极简'], shop: '淘宝质感女包店', price: '179', note: '可放14寸笔记本，面试通勤', taobaoUrl: tbSearch('大容量通勤托特包 黑色 女') },
    { id: 'cat-20', name: '法式编织草编单肩包', category: '包袋', color: '卡其', season: '夏季', tags: ['度假', '田园复古', '草编'], shop: '淘宝度假风配饰店', price: '88', note: '轻便草编材质，夏季出游搭配', taobaoUrl: tbSearch('法式编织草编包 单肩 度假') }
  ];

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  }

  function renderCatalog(container) {
    if (!container) return;
    var activeCat = '全部';
    var query = '';
    var categories = ['全部', '上装', '下装', '外套', '连衣裙', '鞋履', '包袋'];

    function draw() {
      var filtered = ITEMS.filter(function (item) {
        if (activeCat !== '全部' && item.category !== activeCat) return false;
        if (query) {
          var hay = [item.name, item.color, item.shop, item.note, item.tags.join(' ')].join(' ').toLowerCase();
          if (hay.indexOf(query.toLowerCase()) === -1) return false;
        }
        return true;
      });

      var chipsHtml = categories.map(function (c) {
        return '<button type="button" class="chip' + (c === activeCat ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('');

      var cardsHtml = filtered.length ? filtered.map(function (item) {
        var svg = root.OutfitReference ? root.OutfitReference.illustration(item) : '';
        return '<article class="catalog-card" data-id="' + esc(item.id) + '">' +
          '<div class="catalog-thumb">' + svg + '</div>' +
          '<div class="catalog-body">' +
            '<div class="catalog-meta"><span class="catalog-cat">' + esc(item.category) + '</span><span class="catalog-price">约 ¥' + esc(item.price) + '</span></div>' +
            '<h4 class="catalog-title">' + esc(item.name) + '</h4>' +
            '<p class="catalog-shop">' + esc(item.shop) + ' · ' + esc(item.color) + ' · ' + esc(item.season) + '</p>' +
            '<div class="catalog-actions">' +
              '<button type="button" class="btn-primary btn-mini catalog-add" data-id="' + esc(item.id) + '">加入衣橱</button>' +
              '<button type="button" class="btn-ghost btn-mini catalog-copy" data-url="' + esc(item.taobaoUrl) + '">复制淘宝链接</button>' +
              '<a class="btn-ghost btn-mini" href="' + esc(item.taobaoUrl) + '" target="_blank" rel="noopener noreferrer">去淘宝 ↗</a>' +
            '</div>' +
          '</div>' +
        '</article>';
      }).join('') : '<p class="hint">没有找到匹配的电商参考单品，换个关键词试试。</p>';

      container.querySelector('.catalog-chips').innerHTML = chipsHtml;
      container.querySelector('.catalog-grid').innerHTML = cardsHtml;

      container.querySelectorAll('.catalog-chips .chip').forEach(function (btn) {
        btn.onclick = function () { activeCat = btn.dataset.cat; draw(); };
      });

      container.querySelectorAll('.catalog-copy').forEach(function (btn) {
        btn.onclick = function () {
          copyText(btn.dataset.url).then(function () {
            var old = btn.textContent;
            btn.textContent = '已复制 ✓';
            setTimeout(function () { btn.textContent = old; }, 1600);
          }).catch(function () {
            btn.textContent = '复制失败';
          });
        };
      });

      container.querySelectorAll('.catalog-add').forEach(function (btn) {
        btn.onclick = function () {
          var item = ITEMS.find(function (x) { return x.id === btn.dataset.id; });
          if (!item) return;
          if (typeof root.OutfitAppAddCatalogItem === 'function') {
            btn.disabled = true;
            btn.textContent = '加入中…';
            Promise.resolve(root.OutfitAppAddCatalogItem(item)).finally(function () {
              btn.disabled = false;
              btn.textContent = '加入衣橱';
            });
          }
        };
      });
    }

    var searchInp = container.querySelector('.catalog-search');
    if (searchInp) {
      searchInp.oninput = function () { query = searchInp.value.trim(); draw(); };
    }
    draw();
  }

  root.OutfitCatalog = {
    items: ITEMS,
    copyText: copyText,
    render: renderCatalog
  };
})(typeof window !== 'undefined' ? window : globalThis);
