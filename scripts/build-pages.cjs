'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),destination=path.join(root,'docs');
// 主页照片随主页一起发布，页面不依赖外部图床：示例衣橱 item-*.jpg，人物形象照 look-*.webp，拼贴单品 piece-*.webp，登录 / 注册页背景 auth-*.webp。
const photos=fs.readdirSync(path.join(root,'homepage/photos')).filter(n=>/\.(jpg|webp)$/i.test(n)).sort().map(n=>'homepage/photos/'+n);
// 参考衣橱的真人穿搭参考照片（Unsplash License），App 与网页版共用同一份：outfit-independent/public/catalog-photos/
const catalogPhotos=fs.readdirSync(path.join(root,'outfit-independent/public/catalog-photos')).filter(n=>/\.jpg$/i.test(n)).sort().map(n=>'outfit-independent/public/catalog-photos/'+n);
// 网页版：主页、登录 / 注册页、本机账号与数据（store.js）、自动识别（recognize.js + 预先算好的款式向量），以及和完整 App 共用的搭配规则、识别规则
// 和参考衣橱（目录数据 shopping-catalog-data.js、渲染 shopping-catalog.js、单品主色 look-reference.js、复制淘宝链接 shopping.js）。
const files=['index.html','login.html','register.html','download.html','manifest.webmanifest','app-sw.js',
  ...['home.css','home.js','app-shell.css','app-shell.js','atelier.css','cloud-account-ui.js','billing.css','billing.js','download.css','download.js','local-store.js','store.js','account.js','recognize.js','clip-type-vectors.json'].map(n=>'homepage/'+n),
  ...photos,
  ...['icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png','wardrobe-categories.js','style-guide.js','outfit-plan.js','garment-rules.js','shopping.js','look-reference.js','shopping-catalog-data.js','shopping-catalog.js'].map(n=>'outfit-independent/public/'+n),
  ...catalogPhotos];
for(const file of files)if(!fs.statSync(path.join(root,file),{throwIfNoEntry:false})?.isFile())throw Error('Missing homepage asset: '+file);
// docs/homepage 与 docs/outfit-independent 只由本脚本生成：先清空再复制，主页不再使用的旧文件不会留在发布目录；docs/ 下的其他文件保持不变。
for(const dir of ['homepage','outfit-independent'])fs.rmSync(path.join(destination,dir),{recursive:true,force:true});
for(const file of files){const to=path.join(destination,file);fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(path.join(root,file),to);}
fs.writeFileSync(path.join(destination,'.nojekyll'),'');
// Functions 位于仓库根目录 functions/，由 Cloudflare Pages 编译；发布目录只放公开资产。
for(const name of ['_routes.json','_headers'])fs.copyFileSync(path.join(root,'public-config',name),path.join(destination,name));
console.log('Prepared GitHub Pages in docs/: '+files.length+' public homepage files, no private data.');
// Pages 的 Git 集成仍使用旧版 Wrangler；用仓库锁定的版本提前编译 Worker，
// 让官方支付宝 SDK 的 Node 兼容适配与本机验证一致。产物不进入 Git。
// wrangler.jsonc 的 no_bundle 必须保持为 true：上传时再次打包会被旧版
// Pages 发布工具注入不支持 createSign 的 crypto 垫片。
const deploymentConfig=JSON.parse(fs.readFileSync(path.join(root,'wrangler.jsonc'),'utf8'));
if(deploymentConfig.no_bundle!==true)throw Error('Pages must upload the precompiled Worker without rebundling.');
require('node:child_process').execFileSync(process.execPath,[
  path.join(root,'node_modules/wrangler/bin/wrangler.js'),'pages','functions','build',path.join(root,'functions'),
  '--outdir',path.join(destination,'_worker.js'),
  '--compatibility-date',deploymentConfig.compatibility_date,
  '--compatibility-flags',...deploymentConfig.compatibility_flags
],{cwd:root,stdio:'inherit'});
// Git 构建平台的旧版上传器会忽略 no_bundle 并再次处理入口。
// 把已编译代码保留为独立模块：旧上传器会将它原样收集为附加模块，
// 只处理这个无需 Node 适配的转发入口，避免改写原生 crypto 导入。
const workerDirectory=path.join(destination,'_worker.js');
const workerEntry=path.join(workerDirectory,'index.js');
fs.writeFileSync(path.join(workerDirectory,'runtime.mjs'),fs.readFileSync(workerEntry));
fs.writeFileSync(workerEntry,"export { default } from './runtime.mjs';\n");
