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

  /* 每件都配了真人穿搭参考照片（photo / page / by，见 scripts/build-catalog.cjs 的 PHOTOS 说明）；
     2026-11-28 起没有同款式、同颜色真实照片的单品不再收录：cat-1、cat-4、cat-5、cat-7、cat-9、cat-11、cat-15、cat-18、cat-19 因此删除，其余编号不变 */
  var ITEMS = [
    { id: 'cat-2', name: '优衣库 精纺美利奴圆领针织衫', category: '上装', color: '奶白', season: '春秋', tags: ['极简', '学院', '针织'], shop: 'UNIQLO 优衣库官方旗舰店', price: '199', note: '细腻羊毛针织，适合叠穿衬衫', taobaoUrl: tbSearch('优衣库 精纺美利奴圆领针织衫 女'), photo: '1578795024466-26f49b4d23f6', page: 'portrait-photography-of-woman-wearing-white-sweater-and-blue-denim-jeans-ahqRopIhefo', by: 'Juan Rojas' },
    { id: 'cat-3', name: 'UR 复古格纹长袖衬衫', category: '上装', color: '浅蓝', season: '春秋', tags: ['学院', '复古', '衬衫'], shop: 'URBAN REVIVO 官方旗舰店', price: '229', note: '宽松学院风版型，可作外搭', taobaoUrl: tbSearch('UR 复古格纹长袖衬衫 女'), photo: '1591108281197-5e45079ace0b', page: 'woman-in-white-and-blue-plaid-dress-shirt-and-blue-denim-jeans-standing-near-white-house-7bu_9HrnjwE', by: 'Manny Moreno' },
    { id: 'cat-6', name: '优衣库 高腰直筒牛仔裤', category: '下装', color: '浅蓝', season: '四季', tags: ['极简', '街头', '牛仔'], shop: 'UNIQLO 优衣库官方旗舰店', price: '249', note: '修饰腿型，四季百搭基础款', taobaoUrl: tbSearch('优衣库 高腰直筒牛仔裤 浅蓝 女'), photo: '1603559101512-e5da59f5575f', page: 'woman-in-white-long-sleeve-shirt-and-blue-denim-jeans-standing-on-ladder-wZXvB38nI1s', by: 'Olena Bohovyk' },
    { id: 'cat-8', name: '学院风高腰百褶半身短裙', category: '下装', color: '深灰', season: '春夏', tags: ['学院', '甜酷', '百褶'], shop: '淘宝热门学院风女装店', price: '89', note: '自带安全裤，A字显瘦版型', taobaoUrl: tbSearch('学院风 高腰百褶半身短裙 深灰'), photo: '1714205901142-fb9be5d548b4', page: 'a-woman-in-a-white-top-and-a-gray-skirt-AY3RCM6Caf0', by: 'Murat' },
    { id: 'cat-10', name: '优衣库 轻型防风短款夹克', category: '外套', color: '卡其', season: '春秋', tags: ['极简', '通勤', '旅行'], shop: 'UNIQLO 优衣库官方旗舰店', price: '299', note: '轻便防风，早晚温差外搭', taobaoUrl: tbSearch('优衣库 轻型防风短款夹克 卡其 女'), photo: '1791393852615-1032ea40dc96', page: 'woman-in-beige-jacket-with-clips-XDTo-EO0SHw', by: 'Eugenia Pan\'kiv' },
    { id: 'cat-12', name: '优衣库 高级轻型保暖羽绒服', category: '外套', color: '奶白', season: '冬季', tags: ['极简', '保暖', '通勤'], shop: 'UNIQLO 优衣库官方旗舰店', price: '499', note: '轻盈保暖不臃肿，冬季必备', taobaoUrl: tbSearch('优衣库 高级轻型羽绒服 奶白 女'), photo: '1653679087755-1617aa121325', page: 'a-woman-with-red-hair-wearing-a-white-jacket-iEVk7WA736c', by: 'Maxim Potyomkin' },
    { id: 'cat-13', name: '法式泡泡袖碎花中长连衣裙', category: '连衣裙', color: '奶白', season: '春夏', tags: ['田园复古', '度假', '约会'], shop: '淘宝法式连衣裙店', price: '169', note: '收腰A字版型，度假拍照出片', taobaoUrl: tbSearch('法式泡泡袖碎花中长连衣裙 奶白'), photo: '1617340052177-02dccf02abcc', page: 'woman-in-white-and-brown-floral-dress-reading-book-paR90lzEy8g', by: 'Priscilla Du Preez 🇨🇦' },
    { id: 'cat-14', name: '棉麻无袖度假长裙', category: '连衣裙', color: '浅蓝', season: '夏季', tags: ['度假', '棉麻', '清凉'], shop: '淘宝棉麻女装店', price: '158', note: '透气棉麻材质，海边旅行适用', taobaoUrl: tbSearch('棉麻无袖度假连衣裙 浅蓝'), photo: '1576503898993-4abc2bb3795d', page: 'womens-blue-sleeveless-dress-yAEeKYVOKys', by: 'Sixteen Miles Out' },
    { id: 'cat-16', name: 'Charles&Keith 厚底乐福鞋', category: '鞋履', color: '黑', season: '四季', tags: ['学院', '通勤', '乐福'], shop: 'CharlesKeith 官方旗舰店', price: '399', note: '微厚底增高，配长袜或西裤', taobaoUrl: tbSearch('Charles Keith 黑色乐福鞋 女'), photo: '1760616172899-0681b97a2de3', page: 'black-loafers-with-white-background-NySU2CFS9Eo', by: 'taha siddiqui' },
    { id: 'cat-17', name: '复古低跟玛丽珍单鞋', category: '鞋履', color: '黑', season: '春秋', tags: ['甜酷', '复古', '约会'], shop: '淘宝女鞋定制店', price: '168', note: '方头搭扣设计，显脚瘦', taobaoUrl: tbSearch('复古低跟玛丽珍鞋 黑色 女'), photo: '1781886189810-31ed1d64bc47', page: 'legs-with-black-shoes-frilly-socks-and-a-yellow-camera-Lx6dTzjyBSc', by: 'Sou Jest' },
    { id: 'cat-20', name: '法式编织草编单肩包', category: '包袋', color: '卡其', season: '夏季', tags: ['度假', '田园复古', '草编'], shop: '淘宝度假风配饰店', price: '88', note: '轻便草编材质，夏季出游搭配', taobaoUrl: tbSearch('法式编织草编包 单肩 度假'), photo: '1758532758701-49b79820ba3e', page: 'a-woman-in-a-white-dress-holds-a-straw-bag-NWh9ABas4C4', by: 'Ryan H.' }
  ];

  /* 在手写条目后面追加由 scripts/build-catalog.cjs 生成的款式（shopping-catalog-data.js）。
     生成的条目只有价位档、没有具体价格；每件的链接都是淘宝搜索页。 */
  var GENERATED = Array.isArray(root.OutfitCatalogData) ? root.OutfitCatalogData : [];
  GENERATED.forEach(function (g) {
    ITEMS.push({ id: g.id, name: g.name, category: g.category, color: g.color, season: g.season, tags: g.tags || [], shop: g.shop, tier: g.tier, note: g.note, taobaoUrl: tbSearch(g.keyword), photo: g.photo, page: g.page, by: g.by });
  });

  /* 真人穿搭参考照片放在本文件同目录的 catalog-photos/ 里：App 里是 /catalog-photos/，网页版是 outfit-independent/public/catalog-photos/。
     照片只说明款式和颜色，不是该商品的实拍。 */
  var PHOTO_BASE = (function () {
    try { var src = document.currentScript && document.currentScript.src; if (src) return src.replace(/[^/]*$/, '') + 'catalog-photos/'; } catch (e) {}
    return 'catalog-photos/';
  })();
  function visual(item, big) {
    return '<img src="' + esc(PHOTO_BASE + encodeURIComponent(item.photo) + '.jpg') + '" alt="" width="400" height="500"' + (big ? '' : ' loading="lazy"') + ' decoding="async">' + (big ? '' : '<span class="catalog-photo-tag">参考照片</span>');
  }
  function credit(item) {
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
          '<div class="catalog-dialog-visual" aria-hidden="true">' + visual(item, true) + '</div>' +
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
            '<span class="catalog-thumb" aria-hidden="true">' + visual(item) + '</span>' +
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
