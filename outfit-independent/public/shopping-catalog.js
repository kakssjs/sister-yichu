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

  /* 上装都配了真人穿搭参考照片（photo / page / by，见 scripts/build-catalog.cjs 的 PHOTOS 说明）；
     2026-11-28 起上装没有同款式、同颜色真实照片的单品不再收录，原来的 cat-1、cat-4、cat-5 因此删除，其余编号不变 */
  var ITEMS = [
    { id: 'cat-2', name: '优衣库 精纺美利奴圆领针织衫', category: '上装', color: '奶白', season: '春秋', tags: ['极简', '学院', '针织'], shop: 'UNIQLO 优衣库官方旗舰店', price: '199', note: '细腻羊毛针织，适合叠穿衬衫', taobaoUrl: tbSearch('优衣库 精纺美利奴圆领针织衫 女'), photo: '1578795024466-26f49b4d23f6', page: 'portrait-photography-of-woman-wearing-white-sweater-and-blue-denim-jeans-ahqRopIhefo', by: 'Juan Rojas' },
    { id: 'cat-3', name: 'UR 复古格纹长袖衬衫', category: '上装', color: '浅蓝', season: '春秋', tags: ['学院', '复古', '衬衫'], shop: 'URBAN REVIVO 官方旗舰店', price: '229', note: '宽松学院风版型，可作外搭', taobaoUrl: tbSearch('UR 复古格纹长袖衬衫 女'), photo: '1591108281197-5e45079ace0b', page: 'woman-in-white-and-blue-plaid-dress-shirt-and-blue-denim-jeans-standing-near-white-house-7bu_9HrnjwE', by: 'Manny Moreno' },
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

  /* 在手写的 20 件后面追加由 scripts/build-catalog.cjs 生成的款式（shopping-catalog-data.js）。
     生成的条目只有价位档、没有具体价格；每件的链接都是淘宝搜索页。 */
  var GENERATED = Array.isArray(root.OutfitCatalogData) ? root.OutfitCatalogData : [];
  GENERATED.forEach(function (g) {
    ITEMS.push({ id: g.id, name: g.name, category: g.category, color: g.color, season: g.season, tags: g.tags || [], shop: g.shop, tier: g.tier, note: g.note, taobaoUrl: tbSearch(g.keyword), photo: g.photo, page: g.page, by: g.by });
  });
  /* 有真人照片的单品排在前面（稳定排序，其余顺序不变）：「全部」第一页先看到照片，还没配照片的类别排在后面 */
  ITEMS.sort(function (a, b) { return (b.photo ? 1 : 0) - (a.photo ? 1 : 0); });

  /* 真人穿搭参考照片放在本文件同目录的 catalog-photos/ 里：App 里是 /catalog-photos/，网页版是 outfit-independent/public/catalog-photos/。
     照片只说明款式和颜色，不是该商品的实拍；没有照片的单品仍用 look-reference.js 画的款式轮廓。 */
  var PHOTO_BASE = (function () {
    try { var src = document.currentScript && document.currentScript.src; if (src) return src.replace(/[^/]*$/, '') + 'catalog-photos/'; } catch (e) {}
    return 'catalog-photos/';
  })();
  function visual(item, big) {
    if (item.photo) return '<img src="' + esc(PHOTO_BASE + encodeURIComponent(item.photo) + '.jpg') + '" alt="" width="400" height="500"' + (big ? '' : ' loading="lazy"') + ' decoding="async">' + (big ? '' : '<span class="catalog-photo-tag">参考照片</span>');
    return root.OutfitReference ? root.OutfitReference.illustration(item) : '';
  }
  function credit(item) {
    if (!item.photo) return '';
    return '<p class="catalog-dialog-credit">款式参考照片，非该商品实拍 · 摄影 <a href="https://unsplash.com/photos/' + esc(encodeURIComponent(item.page || '')) + '" target="_blank" rel="noopener noreferrer">' + esc(item.by) + '</a>（Unsplash）</p>';
  }

  /* 价格文案：有具体参考价的写「约 ¥xx」，只有价位档的写档位。 */
  function priceText(item) { return item.price ? '约 ¥' + item.price : (item.tier || '价格见淘宝'); }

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

  /* 优先用 shopping.js 里带兜底的复制（剪贴板接口 → 隐藏文本框 → 弹出链接）；它没加载时退回这里的简单版本 */
  function copyLink(btn, url) {
    if (root.OutfitShopping && typeof root.OutfitShopping.copy === 'function') return root.OutfitShopping.copy(btn, url);
    var old = btn.textContent;
    return copyText(url).then(function () { btn.textContent = '已复制 ✓'; }, function () { btn.textContent = '复制失败'; })
      .then(function () { setTimeout(function () { btn.textContent = old; }, 1600); });
  }

  function renderCatalog(container) {
    if (!container) return;
    var activeCat = '全部';
    var query = '';
    var categories = ['全部', '上装', '下装', '外套', '连衣裙', '鞋履', '包袋'];
    var opener = null;
    var PAGE = 24, limit = PAGE;

    function addItem(item, btn) {
      if (typeof root.OutfitAppAddCatalogItem !== 'function') return;
      btn.disabled = true;
      btn.textContent = '加入中…';
      Promise.resolve(root.OutfitAppAddCatalogItem(item)).finally(function () {
        btn.disabled = false;
        btn.textContent = '加入衣橱';
      });
    }

    /* 详情浮层：点衣服进入，里面复制淘宝链接。不需要任何接口，复制的是淘宝搜索结果页链接。 */
    function closeDialog() {
      var dlg = document.getElementById('catalogDialog');
      if (!dlg) return;
      document.removeEventListener('keydown', onKey, true);
      dlg.remove();
      document.body.classList.remove('catalog-dialog-open');
      if (opener && document.contains(opener) && opener.focus) opener.focus();
      opener = null;
    }
    function onKey(e) {
      var dlg = document.getElementById('catalogDialog');
      if (!dlg) return;
      if (e.key === 'Escape') { e.stopPropagation(); closeDialog(); return; }
      if (e.key !== 'Tab') return;
      var focusable = dlg.querySelectorAll('button, a[href], input');
      if (!focusable.length) return;
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (!dlg.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg.firstElementChild)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    function openDialog(item, trigger) {
      closeDialog();
      opener = trigger || null;
      var dlg = document.createElement('div');
      dlg.id = 'catalogDialog';
      dlg.className = 'catalog-dialog';
      dlg.innerHTML =
        '<div class="catalog-dialog-panel" role="dialog" aria-modal="true" aria-labelledby="catalogDialogTitle" tabindex="-1">' +
          '<button type="button" class="catalog-dialog-close" aria-label="关闭">×</button>' +
          '<div class="catalog-dialog-visual' + (item.photo ? ' has-photo' : '') + '" aria-hidden="true">' + visual(item, true) + '</div>' +
          credit(item) +
          '<h3 id="catalogDialogTitle">' + esc(item.name) + '</h3>' +
          '<p class="catalog-dialog-meta">' + esc(item.category) + ' · ' + esc(item.color) + ' · ' + esc(item.season) + ' · ' + esc(item.shop) + '</p>' +
          '<p class="catalog-dialog-price">' + (item.price ? '参考价约 ¥' + esc(item.price) : esc(item.tier || '价格见淘宝') + '，没有具体价格') + '，实际价格以淘宝页面为准</p>' +
          '<p class="catalog-dialog-note">' + esc(item.note) + '</p>' +
          '<div class="catalog-dialog-tags">' + (item.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
          '<label class="catalog-dialog-label" for="catalogDialogLink">淘宝搜索链接</label>' +
          '<input id="catalogDialogLink" class="inp catalog-dialog-link" readonly value="' + esc(item.taobaoUrl) + '">' +
          '<div class="catalog-dialog-actions">' +
            '<button type="button" class="btn-primary catalog-dialog-copy">复制淘宝链接</button>' +
            '<a class="btn-ghost" href="' + esc(item.taobaoUrl) + '" target="_blank" rel="noopener noreferrer">去淘宝 ↗</a>' +
            '<button type="button" class="btn-ghost catalog-dialog-add">加入衣橱</button>' +
          '</div>' +
          '<p class="catalog-dialog-hint">复制的是淘宝搜索结果页的链接，不是某一件商品的购买链接：粘贴到浏览器或淘宝 App 后，在淘宝里挑选具体商品。淘宝可能要求先登录或验证。</p>' +
        '</div>';
      dlg.addEventListener('click', function (e) { if (e.target === dlg) closeDialog(); });
      dlg.querySelector('.catalog-dialog-close').onclick = closeDialog;
      dlg.querySelector('.catalog-dialog-link').onfocus = function () { this.select(); };
      dlg.querySelector('.catalog-dialog-copy').onclick = function () { copyLink(this, item.taobaoUrl); };
      dlg.querySelector('.catalog-dialog-add').onclick = function () { addItem(item, this); };
      document.body.appendChild(dlg);
      document.body.classList.add('catalog-dialog-open');
      document.addEventListener('keydown', onKey, true);
      dlg.querySelector('.catalog-dialog-copy').focus();
    }

    function draw() {
      var filtered = ITEMS.filter(function (item) {
        if (activeCat !== '全部' && item.category !== activeCat) return false;
        if (query) {
          var hay = [item.name, item.color, item.shop, item.note, item.brand || '', item.tier || '', item.tags.join(' ')].join(' ').toLowerCase();
          if (hay.indexOf(query.toLowerCase()) === -1) return false;
        }
        return true;
      });
      var shown = filtered.slice(0, limit);

      var chipsHtml = categories.map(function (c) {
        return '<button type="button" class="chip' + (c === activeCat ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('');

      var cardsHtml = shown.length ? shown.map(function (item) {
        return '<article class="catalog-card" data-id="' + esc(item.id) + '">' +
          '<button type="button" class="catalog-open" data-id="' + esc(item.id) + '" aria-label="查看「' + esc(item.name) + '」详情并复制淘宝链接">' +
            '<span class="catalog-thumb' + (item.photo ? ' has-photo' : '') + '" aria-hidden="true">' + visual(item) + '</span>' +
            '<span class="catalog-body">' +
              '<span class="catalog-meta"><span class="catalog-cat">' + esc(item.category) + '</span><span class="catalog-price">' + esc(priceText(item)) + '</span></span>' +
              '<span class="catalog-title">' + esc(item.name) + '</span>' +
              '<span class="catalog-shop">' + esc(item.shop) + ' · ' + esc(item.color) + ' · ' + esc(item.season) + '</span>' +
            '</span>' +
          '</button>' +
          '<div class="catalog-actions">' +
            '<button type="button" class="btn-primary btn-mini catalog-add" data-id="' + esc(item.id) + '">加入衣橱</button>' +
            '<button type="button" class="btn-ghost btn-mini catalog-copy" data-url="' + esc(item.taobaoUrl) + '">复制淘宝链接</button>' +
            '<a class="btn-ghost btn-mini" href="' + esc(item.taobaoUrl) + '" target="_blank" rel="noopener noreferrer">去淘宝 ↗</a>' +
          '</div>' +
        '</article>';
      }).join('') : '<p class="hint">没有找到匹配的电商参考单品，换个关键词试试。</p>';

      container.querySelector('.catalog-chips').innerHTML = chipsHtml;
      container.querySelector('.catalog-grid').innerHTML = cardsHtml;
      var more = container.querySelector('.catalog-more');
      if (more) {
        more.hidden = !filtered.length;
        more.querySelector('.catalog-count').textContent = '共 ' + filtered.length + ' 件，已显示 ' + shown.length + ' 件';
        var btn = more.querySelector('.catalog-more-btn');
        btn.hidden = shown.length >= filtered.length;
        btn.onclick = function () { limit += PAGE; draw(); var cards = container.querySelectorAll('.catalog-open'); if (cards[shown.length]) cards[shown.length].focus(); };
      }

      container.querySelectorAll('.catalog-chips .chip').forEach(function (btn) {
        btn.onclick = function () { activeCat = btn.dataset.cat; limit = PAGE; draw(); };
      });

      container.querySelectorAll('.catalog-open').forEach(function (btn) {
        btn.onclick = function () {
          var item = ITEMS.find(function (x) { return x.id === btn.dataset.id; });
          if (item) openDialog(item, btn);
        };
      });

      container.querySelectorAll('.catalog-copy').forEach(function (btn) {
        btn.onclick = function () { copyLink(btn, btn.dataset.url); };
      });

      container.querySelectorAll('.catalog-add').forEach(function (btn) {
        btn.onclick = function () {
          var item = ITEMS.find(function (x) { return x.id === btn.dataset.id; });
          if (item) addItem(item, btn);
        };
      });
    }

    var searchInp = container.querySelector('.catalog-search');
    if (searchInp) {
      searchInp.oninput = function () { query = searchInp.value.trim(); limit = PAGE; draw(); };
    }
    draw();
  }

  root.OutfitCatalog = {
    items: ITEMS,
    copyText: copyText,
    render: renderCatalog
  };
})(typeof window !== 'undefined' ? window : globalThis);
