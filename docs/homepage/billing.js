(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  if (!$('ai-studio')) return;
  var service = {}, user = null, state = { orders: [], generations: [] }, buying = false, generating = false;
  var selection = [], selectionManifest = [], selectionContext = '', selectionKey = '', selectionImages = [], preparingSelection = false, selectionVersion = 0, pendingOrder = null, paymentUrl = '', timer = null, polls = 0, refreshing = false;
  var planNames = { single: '单次生成', month: '月卡', quarter: '季卡', year: '年卡' };
  var authForm = $('cloudAuth'), tryonForm = $('tryonForm');
  function message(id, text) { $(id).textContent = text; }
  function date(time) { return new Date(time * 1000).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }); }
  async function api(path, options) {
    var response = await fetch(path, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, options || {}));
    var data;
    try { data = await response.json(); } catch (_) { throw new Error('云端 AI 服务尚未部署，请稍后再试。'); }
    if (!response.ok) { var error = new Error(data.error || '操作失败，请稍后重试'); error.status = response.status; throw error; }
    return data;
  }
  function post(path, data) { return api(path, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, user ? { 'X-Weave-Account': encodeURIComponent(user.username) } : {}), body: JSON.stringify(data || {}) }); }
  function savePending() {
    try { sessionStorage.setItem('weave-ai-order', JSON.stringify({ username: user.username, id: pendingOrder })); } catch (_) {}
  }
  function clearPending() {
    pendingOrder = null; paymentUrl = ''; $('paymentPending').hidden = true;
    try { sessionStorage.removeItem('weave-ai-order'); } catch (_) {}
  }
  function enterCheckout(data, account) {
    if (!user || user.username !== account) throw new Error('账号已切换，请刷新订单记录后继续付款。');
    var order = data.order, expected = new URL('/api/orders/' + encodeURIComponent(order.id) + '/checkout', location.href);
    if (new URL(data.paymentUrl, location.href).href !== expected.href) throw new Error('付款地址异常，请从订单记录重试。');
    pendingOrder = order.id; paymentUrl = expected.href; polls = 0; savePending();
    message('paymentSummary', planNames[order.plan] + ' · ¥' + (order.amountFen / 100).toFixed(2) + ' · 订单 ' + pendingOrder);
    $('paymentLink').href = paymentUrl; $('paymentLink').hidden = false; $('paymentPending').hidden = false;
    message('paymentStatus', '正在前往支付宝官方收银台…若未跳转，可点击“前往支付宝付款”。');
    schedule();
    // 同页进入服务端结账页，由该页自动提交支付宝表单，手机端无需弹窗或二次点击。
    window.location.assign(paymentUrl);
  }
  function personSource() { return tryonForm.elements.personSource?.value || 'upload'; }
  function renderPersonSource() {
    if (!$('tryonSavedPerson')) return true;
    var saved = personSource() === 'profile', profile = user && state.tryonProfile || {}, identity = user && state.tryonIdentity || {};
    $('tryonSavedPerson').hidden = !saved; $('tryonPersonUpload').hidden = saved;
    tryonForm.elements.person.required = !saved;
    tryonForm.elements.person.disabled = saved || generating;
    $('tryonPersonSource').disabled = generating;
    if (saved && tryonForm.elements.useProfile) tryonForm.elements.useProfile.checked = true;
    var face = $('tryonSavedFace'), hasFace = !!user && !!state.tryonFaceAvailable;
    $('tryonSavedPerson').classList.toggle('is-fixed', saved && !!identity.ready);
    if ($('tryonSavedPersonTitle')) $('tryonSavedPersonTitle').textContent = identity.ready ? '已固定本人面貌与体型参考' : '使用已保存的本人面部照片';
    face.hidden = !saved || !hasFace;
    if (!face.hidden) {
      var url = identity.ready ? identity.imageUrl : '/api/wardrobe/profile/me/photo/face?v=' + (state.tryonFaceRevision || 0) + '&account=' + encodeURIComponent(user.id);
      if (face.getAttribute('src') !== url) face.src = url;
    } else face.removeAttribute('src');
    message('tryonSavedPersonStatus', !user ? '登录后读取个人档案，无需重复上传全身照。' : !hasFace ? '请先在个人档案保存一张清晰的本人面部照片。' : !profile.height || !profile.weight ? '面部照片已保存，请到个人档案补充并保存身高和体重。' : identity.ready ? '后续试穿使用同一张全身参考和原始面部照片，只修改衣服与角度，尽量保持同一人。' : (identity.stale ? '档案已更新。' : '') + '下一张正面图将保存为固定人物参考，之后可选侧面或背面，无需额外生成或额外扣次。');
    if ($('tryonFixedPersonLink')) {
      $('tryonFixedPersonLink').hidden = !saved || !identity.ready;
      if (identity.ready) $('tryonFixedPersonLink').href = identity.imageUrl; else $('tryonFixedPersonLink').removeAttribute('href');
    }
    if ($('tryonResetIdentity')) { $('tryonResetIdentity').hidden = !saved || !identity.ready; $('tryonResetIdentity').disabled = generating || state.generations.some(function(g){return g.status==='pending';}); }
    if (tryonForm.elements.view) Array.from(tryonForm.elements.view).forEach(function(input){input.disabled=saved&&!identity.ready&&input.value!=='front';if(saved&&!identity.ready)input.checked=input.value==='front';});
    return !saved || !user || (hasFace && !!profile.height && !!profile.weight);
  }
  function renderTryonProfile() {
    if (!$('tryonProfileSummary')) return;
    var p = user && state.tryonProfile || {}, parts = [];
    if (p.height) parts.push('身高 ' + p.height + ' cm');
    if (p.weight) parts.push('体重 ' + p.weight + ' kg');
    ['gender', 'shape', 'skin', 'hair'].forEach(function (key) { if (p[key]) parts.push(p[key]); });
    var enabled = tryonForm.elements.useProfile?.checked;
    message('tryonProfileSummary', !user ? '登录后读取当前账号已保存的档案。' : !enabled ? '已关闭档案参考，本次只参考你上传的本人照片。' : parts.length ? '本次参考：' + parts.join(' · ') + '。按已保存档案生成，外形比例仅供参考。' : '尚未填写可用的身高、体重或身型，仍可按本人照片生成；完善并保存档案后自动参考。');
    if (tryonForm.elements.useProfile) tryonForm.elements.useProfile.disabled = generating || personSource() === 'profile';
  }
  function render() {
    authForm.hidden = !!user; $('cloudLogout').hidden = !user; $('cloudHistory').hidden = !user;
    if ($('aiAccountCard')) $('aiAccountCard').classList.toggle('is-signed-in', !!user);
    if ($('membershipPanel') && user && !user.admin && !user.member && user.freeRemaining < 1 && user.credits < 1) $('membershipPanel').open = true;
    $('cloudLogout').disabled = generating || buying;
    $('cloudBalance').textContent = user?.admin ? user.username + ' · 管理员 · AI 试穿不限次数，无需购买套餐' : user ? user.username + ' · 免费剩余 ' + user.freeRemaining + ' 次 · 已购剩余 ' + user.credits + ' 次 · ' +
      (user.member ? '会员至 ' + date(user.subscriptionExpires) : '暂无有效会员') : '登录后查看免费次数和会员权益。';
    document.querySelectorAll('[data-buy]').forEach(function (button) { button.disabled = !service.paymentsReady || buying || !!user?.admin; });
    authForm.querySelectorAll('button[type=submit]').forEach(function (button) { button.disabled = !service.accountsReady; });
    var personReady = renderPersonSource();
    $('tryonGenerate').disabled = !service.imagesReady || generating || preparingSelection || !personReady || state.generations.some(function (g) { return g.status === 'pending'; });
    $('tryonGenerate').textContent = generating ? '正在生成，请耐心等待…' : '生成真人穿搭图';
    if ($('tryonAngles')) $('tryonAngles').disabled = generating;
    renderTryonProfile();
    renderHistory();
  }
  function button(text, fn) { var b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', fn); return b; }
  function renderHistory() {
    $('cloudOrders').replaceChildren(); $('cloudGenerations').replaceChildren();
    state.orders.forEach(function (order) {
      var li = document.createElement('li');
      li.textContent = date(order.createdAt) + ' · ' + planNames[order.plan] + ' · ¥' + (order.amountFen / 100).toFixed(2) + ' · ' +
        (order.refundedAt ? '已退款' : { pending: '待确认', paid: '已支付', closed: '已关闭' }[order.status]);
      if (order.status === 'pending') li.appendChild(button('查询支付结果', function () {
        pendingOrder = order.id; paymentUrl = ''; polls = 0; savePending(); checkPayment().catch(function (e) { message('paymentStatus', e.message); }); schedule();
      }));
      if (order.status === 'pending' && order.createdAt > Date.now() / 1000 - 30 * 60) li.appendChild(button('继续付款', async function () {
        if (buying) return;
        var account = user.username; buying = true; render();
        try {
          var data = await post('/api/orders/' + order.id + '/pay');
          enterCheckout(data, account);
        } catch (e) { message('paymentStatus', e.message); }
        finally { buying = false; render(); }
      }));
      if (order.status === 'pending') li.appendChild(button('取消未付款订单', async function () {
        try { var data = await post('/api/orders/' + order.id + '/close');
          if (pendingOrder === order.id) clearPending();
          message('paymentStatus', data.order.status === 'paid' ? '订单已付款，权益已开通。' : '未付款订单已取消。'); await refresh();
        } catch (e) { message('paymentStatus', e.message); }
      }));
      $('cloudOrders').appendChild(li);
    });
    state.generations.forEach(function (generation) {
      var li = document.createElement('li');
      li.textContent = date(generation.createdAt) + ' · ' + ({ pending: '生成中', succeeded: generation.imageUrl ? '已生成' : '图片已过期', failed: '生成失败，次数已退回' }[generation.status]);
      if (generation.imageUrl) li.appendChild(button('查看效果图', function () { showImage(generation); }));
      $('cloudGenerations').appendChild(li);
    });
    if (!state.orders.length) { var o = document.createElement('li'); o.textContent = '还没有订单'; $('cloudOrders').appendChild(o); }
    if (!state.generations.length) { var g = document.createElement('li'); g.textContent = '还没有生成记录'; $('cloudGenerations').appendChild(g); }
  }
  function showImage(generation) {
    if (!generation.imageUrl) return;
    $('tryonImage').src = generation.imageUrl;
    $('tryonDownload').href = generation.imageUrl;
    $('tryonResult').hidden = false; $('tryonPlaceholder').hidden = true;
  }
  async function refresh() {
    var data = await api('/api/me');
    if(user?.username!==data.user?.username){if(user)clearPending();else{pendingOrder=null;paymentUrl='';$('paymentPending').hidden=true;}$('tryonImage').removeAttribute('src');$('tryonResult').hidden=true;$('tryonPlaceholder').hidden=false;$('cloudRecovery').hidden=true;$('cloudRecoveryCode').textContent='';}
    if(user?.username!==data.user?.username){
      selection = []; selectionManifest = []; selectionContext = ''; selectionKey = ''; selectionImages = []; selectionVersion++;
      tryonForm.elements.garments.value=''; message('outfitSelection', '生成时自动使用当前账号的推荐搭配，也可以上传服装图替换。');
      tryonForm.elements.person.value='';tryonForm.elements.consent.checked=false;
      if(tryonForm.elements.personSource)Array.from(tryonForm.elements.personSource).forEach(function(input){input.checked=input.value==='profile';});
    }
    user = data.user; state = data;
    if (!user) { state.orders = []; state.generations = []; clearPending(); }
    render();
    if (!generating && state.generations[0]?.status === 'succeeded') showImage(state.generations[0]);
    schedule();
  }
  function needLogin() {
    if (user) return false;
    message('cloudAuthStatus', '请先登录或注册云端 AI 账号，再生成或购买。');
    authForm.elements.username.focus(); return true;
  }
  function schedule() {
    if (timer || !user || polls >= 180) return;
    if (!pendingOrder && !state.generations.some(function (g) { return g.status === 'pending'; })) return;
    timer = setTimeout(async function () {
      timer = null;
      if (document.hidden) { schedule(); return; }
      polls++;
      try { if (pendingOrder) await checkPayment(); else await refresh(); } catch (_) { /* 网络恢复后继续查单 */ }
      schedule();
    }, 10000);
  }
  authForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    var action = event.submitter?.value || ($('cloudRecoveryField').hidden ? 'login' : 'recover');
    message('cloudAuthStatus', '正在处理…');
    authForm.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    try {
      if (action !== 'login' && (authForm.elements.password.value.length < 6 || authForm.elements.password.value.length > 10)) throw Error('新密码需要 6–10 位');
      var data = await post('/api/auth/' + action, { username: authForm.elements.username.value, password: authForm.elements.password.value, recoveryCode: authForm.elements.recoveryCode.value });
      authForm.elements.password.value = ''; authForm.elements.recoveryCode.value = '';
      user = data.user;
      window.dispatchEvent(new Event('weave:account-changed'));
      if (data.recoveryCode) { $('cloudRecoveryCode').textContent = data.recoveryCode; $('cloudRecovery').hidden = false; }
      message('cloudAuthStatus', action === 'register' ? '注册成功，已领取 3 次免费 AI 试穿。请保存找回码。' : '已登录云端 AI 账号。');
      await refresh(); restorePending();
    } catch (e) { message('cloudAuthStatus', e.message); }
    finally { authForm.querySelectorAll('button').forEach(function (b) { b.disabled = false; }); render(); }
  });
  $('cloudRecoverToggle').addEventListener('click', function () {
    var recover = $('cloudRecoveryField').hidden;
    $('cloudRecoveryField').hidden = !recover; $('cloudRecoverSubmit').hidden = !recover;
    authForm.elements.recoveryCode.required = recover;
    authForm.querySelectorAll('[value=login],[value=register]').forEach(function (b) { b.hidden = recover; });
    authForm.elements.password.autocomplete = recover ? 'new-password' : 'current-password';
    authForm.elements.password.maxLength = recover ? 10 : 128;
    authForm.elements.password.placeholder = recover ? '新密码 6–10 位' : '新密码 6–10 位，已有账号用原密码';
    $('cloudRecoverToggle').textContent = recover ? '返回登录' : '忘记密码';
    message('cloudAuthStatus', recover ? '输入云端账号、注册时的云端找回码，以及你要设置的新密码。' : '');
  });
  $('cloudRecoveryDismiss').addEventListener('click', function () { $('cloudRecovery').hidden = true; $('cloudRecoveryCode').textContent = ''; });
  $('cloudLogout').addEventListener('click', async function () {
    try {
      await window.WeaveStore.logout(); user = null; state = { orders: [], generations: [] };
      clearPending(); clearTimeout(timer); timer = null;
      $('tryonImage').removeAttribute('src'); $('tryonDownload').removeAttribute('href'); $('tryonResult').hidden = true; $('tryonPlaceholder').hidden = false;
      $('cloudRecovery').hidden = true; $('cloudRecoveryCode').textContent = ''; render(); message('cloudAuthStatus', '已退出云端 AI 账号。');
    } catch (e) { message('cloudAuthStatus', e.message); }
  });
  async function compress(file) {
    if (!file || file.size > 16 * 1024 * 1024) throw new Error('请使用不超过 16 MB 的 JPG、PNG 或 WebP 图片。');
    var bitmap;
    try { bitmap = await createImageBitmap(file); } catch (_) { throw new Error('无法读取照片，请换一张 JPG、PNG 或 WebP。'); }
    if (bitmap.width * bitmap.height > 40000000) { bitmap.close(); throw new Error('照片像素过高，请先缩小后上传。'); }
    try {
      var scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height)), canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      var ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', 0.88); });
      if (!blob || blob.size > 4 * 1024 * 1024) throw new Error('照片压缩失败，请选择较小的图片。');
      return blob;
    } finally { bitmap.close(); }
  }
  function outfitKey(current) {
    return JSON.stringify([current.accountId, current.context, current.items.map(function (item) { return [item.id, item.revision, item.name, item.category, item.src]; })]);
  }
  async function prepareCurrentOutfit(current) {
    if (!current?.items?.length) throw new Error('请先在搭配工作台推荐一套衣服，或上传服装参考图。');
    if (!user || current.accountId !== user.id) throw new Error('当前搭配的账号已变化，请等待衣橱同步完成后再试。');
    // 固定本次点击的快照；在异步读图期间换套或切号时，不提交过期衣服。
    current = { accountId: current.accountId, context: current.context, items: current.items.map(function (item) { return Object.assign({}, item); }) };
    var key = outfitKey(current), images = current.items.map(function (item) { return item.image; });
    if (selection.length && key === selectionKey && images.every(function (image, i) { return image === selectionImages[i]; })) return;
    var b = $('useCurrentOutfit'), account = user.id, version = ++selectionVersion;
    selection = []; selectionManifest = []; selectionContext = ''; selectionKey = ''; selectionImages = [];
    tryonForm.elements.garments.value = '';
    preparingSelection = true; b.disabled = true; render(); message('outfitSelection', '正在准备当前搭配的服装参考图…');
    try {
      if (current.items.length > 5) throw new Error('一次最多选择 5 件服装。');
      var next = [], manifest = [];
      for (var item of current.items) {
        var blob = item.image;
        if (!blob && item.src) { var response = await fetch(item.src); if (response.ok) blob = await response.blob(); }
        if (!blob) throw new Error('“' + item.name + '”的照片未读取成功，请重新选择搭配或上传，避免漏穿。');
        next.push(await compress(blob)); manifest.push({ name: String(item.name || ''), category: String(item.category || '') });
      }
      if (!next.length) throw new Error('当前搭配没有可用的服装照片，请手动上传参考图。');
      if (version !== selectionVersion || account !== user?.id) throw new Error('账号已切换，请使用当前账号的搭配重新生成。');
      var latest = window.WeaveTryonSelection?.();
      if (!latest?.items?.length || key !== outfitKey(latest) || images.some(function (image, i) { return image !== latest.items[i].image; })) throw new Error('搭配已更新，请重新点击生成，使用最新推荐的衣服。');
      selection = next; selectionManifest = manifest; selectionContext = current.context; tryonForm.elements.garments.value = '';
      selectionKey = key; selectionImages = images;
      tryonForm.elements.outfit.value = current.items.map(function (i) { return i.category + '：' + i.name; }).join('；');
      message('outfitSelection', '本次试穿：' + manifest.map(function (item) { return item.name; }).join(' ＋ ') + '。按这 ' + next.length + ' 张原图换装。');
    } finally { preparingSelection = false; b.disabled = false; render(); }
  }
  $('useCurrentOutfit').addEventListener('click', async function () {
    if (needLogin() || generating || preparingSelection) return;
    try { await prepareCurrentOutfit(window.WeaveTryonSelection?.()); }
    catch (e) { message('outfitSelection', e.message); }
  });
  if ($('wTryon')) $('wTryon').addEventListener('click', async function () {
    if (needLogin() || generating || preparingSelection) return;
    try {
      // 从推荐结果点击时，明确改用这套搭配，而不是沿用之前手动上传的衣服。
      tryonForm.elements.garments.value = '';
      await prepareCurrentOutfit(window.WeaveTryonSelection?.());
      if (!service.imagesReady) throw new Error('AI 图像服务暂未就绪，请稍后再试。');
      if (!renderPersonSource()) { message('tryonStatus', '这套衣服已带入，请先在个人档案保存面部照片、身高和体重。'); return; }
      if (state.generations.some(function (g) { return g.status === 'pending'; })) { message('tryonStatus', '已有图片正在生成，请等待完成后再试。'); return; }
      if (!tryonForm.elements.consent.checked) { message('tryonStatus', '这套衣服已带入，请勾选照片使用授权后点击生成。'); return; }
      if (tryonForm.reportValidity()) tryonForm.requestSubmit();
    } catch (e) { message('tryonStatus', e.message); message('outfitSelection', e.message); }
  });
  tryonForm.elements.garments.addEventListener('change', function () {
    if (selectionManifest.length) tryonForm.elements.outfit.value = '';
    selection = []; selectionManifest = []; selectionContext = ''; selectionKey = ''; selectionImages = []; selectionVersion++;
    message('outfitSelection', this.files.length ? '已选择 ' + this.files.length + ' 张服装图；生成前请核对（最多 5 张）。' : '生成时自动使用当前推荐搭配，也可以上传服装图替换。');
  });
  tryonForm.addEventListener('submit', async function (event) {
    event.preventDefault(); if (needLogin() || generating || preparingSelection) return;
    if (!user.admin && !user.member && user.freeRemaining < 1 && user.credits < 1) { message('tryonStatus', '次数已用完，请在下方用支付宝购买。'); return; }
    if (!tryonForm.elements.consent.checked) { message('tryonStatus', '请先勾选照片使用授权。'); return; }
    var chosenView = tryonForm.elements.view?.value || 'front';
    var chosenPersonSource = personSource(), useProfile = chosenPersonSource === 'profile' || !!tryonForm.elements.useProfile?.checked;
    generating = true; polls = 0; render(); message('tryonStatus', '正在准备照片，随后开始生成，请保持页面打开…');
    var userAtStart = user.username, accountAtStart = user.id, submitted = false;
    try {
      var files = Array.from(tryonForm.elements.garments.files);
      if (!files.length) await prepareCurrentOutfit(window.WeaveTryonSelection?.());
      var versionAtStart = selectionVersion;
      var manifest = selectionManifest.slice(), context = selectionContext, outfit = tryonForm.elements.outfit.value;
      if (files.length > 5) throw new Error('一次最多上传 5 张服装参考图。');
      var garments = files.length ? await Promise.all(files.map(compress)) : selection;
      if (!garments.length) throw new Error('请先推荐一套搭配，或上传服装参考图。');
      var form = new FormData(); form.set('personSource', chosenPersonSource);
      if (chosenPersonSource === 'upload') form.append('person', await compress(tryonForm.elements.person.files[0]), 'person.jpg');
      garments.forEach(function (blob, i) { form.append('garment', blob, 'garment-' + i + '.jpg'); });
      if (!files.length) form.set('garmentManifest', JSON.stringify(manifest));
      form.set('outfit', outfit); form.set('context', context); form.set('consent', tryonForm.elements.consent.checked ? 'yes' : 'no');
      form.set('view', chosenView);
      form.set('useProfile', useProfile ? 'yes' : 'no');
      if (accountAtStart !== user?.id || versionAtStart !== selectionVersion) throw new Error('账号或衣服已变化，请重新点击生成。');
      message('tryonStatus', 'AI 正在生成你的' + ({ front: '正面', side: '侧面', back: '背面' }[chosenView] || '正面') + '全身穿搭图，通常需要几分钟，请勿重复点击。');
      submitted = true;
      var data = await api('/api/generate', { method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Weave-Account': encodeURIComponent(userAtStart) }, body: form });
      if (user?.username === userAtStart) {
        if (data.generation.status === 'succeeded') { showImage(data.generation); message('tryonStatus', '效果图已生成，请及时下载。AI 效果仅供参考。'); }
        else message('tryonStatus', '图片正在处理中，可在生成记录中查看状态。');
      }
    } catch (e) {
      if (user?.username === userAtStart) message('tryonStatus', e.status || !submitted ? e.message : '请求未完成：' + e.message + ' 如已提交生成，请先查看下方记录；中断的生成在提交满 10 分钟后刷新账号可退回次数。');
    } finally { generating = false; try { await refresh(); } catch (_) {} render(); }
  });
  document.querySelectorAll('[data-buy]').forEach(function (b) {
    b.addEventListener('click', async function () {
      if (needLogin() || buying) return;
      var current = state.orders.find(function (order) { return order.status === 'pending' && (!pendingOrder || order.id === pendingOrder); });
      if ((pendingOrder && !current) || (current && current.plan !== b.dataset.buy)) {
        message('paymentStatus', '还有其他待处理订单，请先查询或取消原订单，再购买新的套餐。');
        $('paymentPending').scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
      }
      var account = user.username, label = b.textContent;
      b.textContent = '正在前往支付宝…';
      buying = true; render(); message('paymentStatus', '正在创建支付宝订单…');
      try {
        var data = current ? await post('/api/orders/' + current.id + '/pay') : await post('/api/orders', { plan: b.dataset.buy });
        enterCheckout(data, account);
      } catch (e) { message('paymentStatus', e.message); }
      finally { buying = false; b.textContent = label; render(); }
    });
  });
  async function checkPayment() {
    if (!pendingOrder || !user || refreshing) return;
    refreshing = true;
    try {
      var data = await api('/api/orders/' + pendingOrder);
      if (data.order.status === 'paid') { clearPending(); message('paymentStatus', data.order.refundedAt ? '该订单已退款。' : '支付宝付款成功，权益已开通。'); }
      else if (data.order.status === 'closed') { clearPending(); message('paymentStatus', '订单已关闭，可以重新购买。'); }
      else {
        $('paymentPending').hidden = false; $('paymentLink').hidden = !paymentUrl;
        message('paymentSummary', '订单 ' + pendingOrder + ' · 正在等待支付宝确认。');
        message('paymentStatus', '尚未确认到账。已付款请稍候，系统会自动查询；请勿重复付款。');
        // 30 分钟后收银台订单失效；保留历史订单供之后查账，允许新建订单。
        if (data.order.createdAt < Date.now() / 1000 - 31 * 60) { clearPending(); message('paymentStatus', '当前付款时限已结束。已付款请在订单记录中查询，未付款可重新下单。'); }
      }
      await refresh();
    } finally { refreshing = false; }
  }
  $('paymentCheck').addEventListener('click', function () { checkPayment().catch(function (e) { message('paymentStatus', e.message); }); });
  $('paymentDismiss').addEventListener('click', function () { clearPending(); message('paymentStatus', '已收起订单，可在订单记录中查询支付结果。'); });
  function restorePending() {
    if (!user) return;
    var returned = new URL(location.href).searchParams.get('order');
    if (returned && /^WF[a-f0-9]{32}$/.test(returned) && state.orders.some(function (o) { return o.id === returned; })) pendingOrder = returned;
    if (!pendingOrder) {
      try { var saved = JSON.parse(sessionStorage.getItem('weave-ai-order')); if (saved?.username === user.username) pendingOrder = saved.id; } catch (_) {}
    }
    if (pendingOrder) { polls = 0; checkPayment().catch(function (e) { message('paymentStatus', e.message); }); schedule(); }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && user) refresh().then(restorePending).catch(function () {}); });
  window.addEventListener('pageshow', function (event) { if (event.persisted && user) refresh().then(restorePending).catch(function () {}); });
  (async function () {
    try {
      service = await api('/api/status');
      if ($('imageServiceName')) $('imageServiceName').textContent = service.imageProvider === 'bailian' ? '阿里云百炼 AI 图像服务' : 'AI 图像服务';
      message('cloudService', !service.accountsReady ? '云端 AI 服务尚未开通，暂不接受购买。' : !service.imagesReady ? 'AI 图像服务正在配置，暂不接受购买。' : !service.paymentsReady ? 'AI 试穿可体验，支付宝收款尚未开通，暂不接受购买。' : service.sandbox ? '当前为支付宝沙箱测试环境，不是真实收款。' : '新账号免费体验 3 次 · 仅支持支付宝 · 生成失败退回次数');
      $('cloudService').hidden = !!(service.accountsReady && service.imagesReady && service.paymentsReady && !service.sandbox);
      await refresh(); restorePending();
    } catch (e) { $('cloudService').hidden = false; message('cloudService', e.message); }
    render();
  })();
  window.addEventListener('weave:account-changed',function(){refresh().catch(function(error){message('cloudAuthStatus',error.message);});});
  window.addEventListener('weave:profile-changed',function(){refresh().catch(function(error){message('tryonStatus',error.message);});});
  if (tryonForm.elements.useProfile) tryonForm.elements.useProfile.addEventListener('change',renderTryonProfile);
  if (tryonForm.elements.personSource) Array.from(tryonForm.elements.personSource).forEach(function (input) { input.addEventListener('change',render); });
  if ($('tryonResetIdentity')) $('tryonResetIdentity').addEventListener('click',async function(){
    if(!user||generating)return;this.disabled=true;
    try{await post('/api/tryon/identity/reset');await refresh();message('tryonStatus','人物参考已更新，下次正面试穿会重新固定形象，使用正常生成次数。');}
    catch(error){message('tryonStatus',error.message);this.disabled=false;}
  });
})();
