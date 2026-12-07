(function(){
'use strict';
const $=id=>document.getElementById(id),Store=window.WeaveStore,page=document.body.dataset.page,form=$('authForm'),submit=$('submit');
let busy=false,enabled=false,legacy=false,people=[];
document.querySelectorAll('link[data-font]').forEach(link=>link.media='all');
function say(message,error=false,target=$('status')){target.textContent=message;target.classList.toggle('is-error',error);}
function done(){location.href='./index.html#closet';}
function showCode(code){
  const card=document.createElement('section');card.className='auth-card';card.setAttribute('aria-labelledby','codeTitle');
  card.innerHTML='<p class="index-cell">找回码 · RECOVERY</p><h1 id="codeTitle" tabindex="-1">保存你的找回码</h1><p class="auth-lead">此码可以重设账号密码，请保存在安全的地方。</p><p class="recovery-code" id="codeValue" style="overflow-wrap:anywhere;font-size:20px"></p><label class="auth-check"><input type="checkbox" id="codeSaved">我已经保存好了</label><button type="button" class="button primary auth-submit" id="codeDone" disabled>进入我的衣橱</button><p class="auth-note">找回码只显示这一次；密码重设后，旧码会失效。不要向他人提供密码或找回码。</p>';
  document.querySelectorAll('main form').forEach(node=>node.hidden=true);$('main').appendChild(card);$('codeValue').textContent=code;
  $('codeSaved').addEventListener('change',()=>{$('codeDone').disabled=!$('codeSaved').checked;});$('codeDone').addEventListener('click',done);$('codeTitle').focus();
}
submit.disabled=true;
Store.ready().then(async status=>{
  enabled=!!status.wardrobeReady;
  if(enabled){submit.disabled=false;return;}
  if(page==='register'){say('云端衣橱正在配置，暂不能注册新账号。旧衣橱仍保留在原设备，开通后可导入。',true);return;}
  legacy=true;people=await Store.listLegacyPeople();$('usernameField').hidden=true;$('forgotLink').hidden=true;$('password').maxLength=200;
  $('peopleField').hidden=!people.length;$('noPeople').hidden=!!people.length;submit.disabled=!people.length;
  if(people.length){
    const list=$('peopleList');for(const [i,person] of people.entries()){
      const label=document.createElement('label');label.className='auth-person';const input=document.createElement('input');input.type='radio';input.name='person';input.value=person.id;input.checked=i===0;
      const span=document.createElement('span');span.textContent=person.nickname;label.append(input,span);list.appendChild(label);
    }
    say('云同步尚未开通。这里只能登录这台设备上的旧账号，数据尚未上云。',true);
  }else say('云同步尚未开通。请完成云端配置后再登录。',true);
}).catch(error=>say(error.message,true));
form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||(!enabled&&!legacy))return;
  if(page==='register'&&$('password').value!==$('confirm').value){say('两次输入的密码不一样',true);return;}
  busy=true;submit.disabled=true;say('正在处理…');
  try{
    const data={username:$('username').value.trim(),password:$('password').value};
    if(legacy){data.id=form.querySelector('input[name=person]:checked')?.value;data.remember=true;}
    const result=await (page==='register'?Store.register(data):Store.login(data));
    $('password').value='';if($('confirm'))$('confirm').value='';
    if(result.recoveryCode)showCode(result.recoveryCode);else done();
  }catch(error){say(error.message,true);}finally{busy=false;submit.disabled=false;}
});
if(page==='login'){
  $('forgotLink').addEventListener('click',()=>{form.hidden=true;$('resetForm').hidden=false;$('resetUsername').value=$('username').value;});
  $('backToLogin').addEventListener('click',()=>{$('resetForm').hidden=true;form.hidden=false;});
  $('resetForm').addEventListener('submit',async event=>{
    event.preventDefault();if(busy||!enabled)return;
    if($('resetPassword').value!==$('resetConfirm').value){say('两次输入的新密码不一样',true,$('resetStatus'));return;}
    busy=true;$('resetSubmit').disabled=true;
    try{const result=await Store.resetPassword({username:$('resetUsername').value.trim(),code:$('resetCode').value,password:$('resetPassword').value});$('resetForm').reset();showCode(result.recoveryCode);}
    catch(error){say(error.message,true,$('resetStatus'));}finally{busy=false;$('resetSubmit').disabled=false;}
  });
}
})();
