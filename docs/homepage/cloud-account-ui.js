(function(){
'use strict';
const Store=window.WeaveStore,workspace=document.querySelector('.app-workspace');if(!workspace)return;
let service={},busy=false,lastSync='',failure='';
const banner=document.createElement('div');banner.className='app-sync-banner';banner.setAttribute('role','status');
banner.innerHTML='<span>正在连接账号服务…</span><button type="button">刷新衣橱</button><a href="./login.html">登录账号 →</a>';
workspace.querySelector('.app-topbar').after(banner);
const tools=document.createElement('section');tools.className='app-cloud-account-tools';tools.hidden=true;
tools.innerHTML='<h2>让旧衣橱跟随账号</h2><p>选择这台设备上的旧账号并验证密码，将它的衣物、照片、收藏和个人档案导入当前云端账号。旧资料会继续保留；重复导入会跳过已经导入的记录。</p><form><label>旧设备账号<select name="legacyAccount" required></select></label><label>旧账号密码<input type="password" name="legacyPassword" autocomplete="off" required></label><label class="app-migration-consent"><input type="checkbox" name="consent" required>我同意把所选旧账号的照片和资料上传到当前云端账号。</label><button type="submit" class="app-primary-action">导入旧衣橱</button><p role="status"></p></form><p class="app-migration-empty" hidden>当前浏览器没有旧账号。其他设备上的旧衣橱，可以先导出备份，再登录这个账号导入。</p>';
document.querySelector('[data-app-route="closet"]').appendChild(tools);
const form=tools.querySelector('form'),status=form.querySelector('[role=status]');
function render(){
  const person=Store.account(),cloud=service.wardrobeReady;
  banner.classList.toggle('is-warning',!!failure||!cloud||!navigator.onLine);
  banner.querySelector('span').textContent=failure||(!navigator.onLine?'当前离线，云端衣橱暂不能读取或保存。请联网后刷新。':!cloud?'衣橱云同步尚未开通 · 原设备上的旧资料仍保留，尚未上传云端。':person?'账号 '+person.username+' · 衣橱、收藏和档案保存在云端'+(lastSync?' · '+lastSync:''):'登录同一个账号，让衣橱、收藏和档案随你换设备。');
  banner.querySelector('button').hidden=!cloud||!person;banner.querySelector('button').disabled=busy||!navigator.onLine;
  banner.querySelector('a').hidden=!!person||!cloud;
  tools.hidden=!cloud||!person||person.localOnly;
}
async function refresh(){
  if(busy)return;busy=true;failure='';render();
  try{await window.WeaveRefreshAccount();lastSync='刚刚同步';}
  catch(error){failure=error.message;}finally{busy=false;render();}
}
banner.querySelector('button').addEventListener('click',refresh);
form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!form.elements.consent.checked)return;
  busy=true;const button=form.querySelector('button');button.disabled=true;status.textContent='正在验证旧账号并导入，请保持页面打开…';
  try{
    const result=await Store.migrateLocal(form.elements.legacyAccount.value,form.elements.legacyPassword.value,(done,total)=>{status.textContent='已处理 '+done+' / '+total+' 条记录…';});
    form.elements.legacyPassword.value='';form.elements.consent.checked=false;
    await window.WeaveRefreshAccount();status.textContent='已导入 '+result.items+' 件衣物、'+result.looks+' 套收藏。换设备登录同一账号即可查看。';
  }catch(error){status.textContent=error.message+'。已成功上传的记录会保留，可再次导入继续。';}
  finally{busy=false;button.disabled=false;render();}
});
Store.ready().then(async value=>{
  service=value;const people=await Store.listLegacyPeople();
  for(const person of people){const option=document.createElement('option');option.value=person.id;option.textContent=person.nickname;form.elements.legacyAccount.appendChild(option);}
  form.hidden=!people.length;tools.querySelector('.app-migration-empty').hidden=!!people.length;render();
}).catch(error=>{failure=error.message;render();});
window.addEventListener('weave:updated',render);window.addEventListener('online',render);window.addEventListener('offline',render);
window.addEventListener('weave:sync-failed',event=>{failure=event.detail||'衣橱同步失败，请联网后重试';render();});
window.addEventListener('weave:synced',()=>{failure='';lastSync='刚刚同步';render();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&service.wardrobeReady&&!['profile','add','ai-studio'].includes(document.body.dataset.appPage))refresh();});
})();
