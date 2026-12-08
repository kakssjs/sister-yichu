# 穿搭魔镜 · Weave Fit

## 账号与衣橱云同步

网页版已接入统一云端账号：衣物与照片、收藏、个人档案、AI 次数和会员权益跟随账号。换设备登录同一账号后刷新衣橱即可继续。照片通过登录接口私密读取，不公开存储桶。旧版设备账号可在「我的 → 让旧衣橱跟随账号」验证旧密码并主动导入；重复导入会去重，原设备资料保留。

**启用方法见 [CLOUD_SYNC.md](CLOUD_SYNC.md)**：配置 D1 并应用全部迁移；照片可用 `WARDROBE_STORAGE=d1` 私密分块保存，也可绑定独立的 `WARDROBE` 私有 R2 桶，再启用 `WARDROBE_ENABLED=true`。未开通时明确显示提示，旧本机衣橱仍可使用，不会声称已云同步。云端衣橱保存需要联网；公开 App 页面可离线加载，账号、私密照片和 API 不加入 Service Worker 缓存。

## 真人 AI 试穿与支付宝收费

网页版新增云端 AI 效果图与支付宝购买入口：新云端账号免费 3 次；按次 0.5 元、月卡 10 元、季卡 25 元、年卡 88.88 元，会员有效期内不限次且不自动续费。图像服务支持阿里云百炼 `qwen-image-2.1-turbo`，使用本人照片与 1–5 件服装生成效果图。Cloudflare Pages Functions + D1 即可保存账号和私密图片，私有 R2 可选；收款还需支付宝商家应用。AI 与衣橱使用同一个云端账号，试穿会经用户同意发送本次所选照片。

管理员拥有站内无限次试穿权限，不扣免费或已购次数，不依赖会员有效期，无需购买套餐；该权限由服务端数据库授予，客户端或注册参数不能自行提权。图像服务商的额度、计费和短期请求频率限制仍然适用。支付宝直接收款到所配置的商家账户，必须先完成商家应用开通、产品签约和凭证配置；缺少真实商家配置时禁用购买。

试穿可选择正面、侧面或背面，默认生成正面全身图。人物面貌以本人上传的照片为参考，不使用服装图中模特的脸；背面模式不展示正脸。每次选择一个角度、生成一张图，AI 可能存在人物特征或服装细节偏差。

默认勾选「参考我的个人档案」：生成时由服务端读取当前账号最新保存的身高、体重、身型、肤色和发色等信息，辅助呈现自然身材比例；试穿页显示本次参考摘要，临时上传模式下可取消勾选，不向图像服务发送档案数据。本人脸部身份以本次选用的本人照片为准，未填写项以照片为参考，不自动估算三围或承诺真实尺码与合身度。旧客户端未提交参考开关时不会发送档案。

默认人物来源为「使用个人档案」：在个人档案保存一次本人面部照片、身高和体重后，即可直接选衣服与角度生成，无需每次上传全身照。照片由服务端按登录账号从私密存储读取，档案照片模式会同时参考身高体重。资料不完整时提示补全且不扣次数；更新档案后使用最新照片。也可选择「临时上传照片」，只用于本次，不自动替换档案。仅凭头像和身高体重生成的身体属于外观参考，无法精确还原真实体型。

档案模式会把第一张成功的正面全身图另存为固定人物参考，不额外调用模型或扣次数。后续始终使用这张全身图和原始面部照片，结合固定随机种子生成新衣服和角度，关闭百炼提示词自动改写，避免每次从头像重建身体或逐轮继承偏差。首次固定前只开放正面；固定后可选侧面、背面。固定参考跟随账号私密保存，不受普通结果图 7 天过期影响；更新照片或体型档案、点击「更新人物参考」或注销账号时删除旧固定参考。临时上传模式不替换固定人物。生成模型仍可能出现细节差异，不能保证像素级或生物测量意义上的一致。

**开通支付宝、配置部署及验收方法见 [PAYMENTS.md](PAYMENTS.md)。** 下文关于完全本机和静态托管的说明适用于原有衣橱功能，不适用于新增的云端 AI 与支付模块。

整理自己的衣橱，按季节、温度和场合寻找搭配灵感。支持上装、下装、鞋子三行独立滑动，自己组合并收藏。

> **English summary** — Weave Fit includes a browser app with account-based cloud wardrobes, private photos, profiles, favorites and Alipay billing. Recognition still runs on the device. Cloud persistence uses Cloudflare D1 with optional private R2 storage. AI try-on supports Alibaba Cloud Bailian. Old device-only data is preserved and can be explicitly imported. The separate full App runs locally with Node.js 24 and SQLite.

仓库根目录的 [index.html](index.html) 是打开就能用的 App 风格网页版，手机和电脑都能用。手机底部有「今日、衣橱、灵感、AI 试穿、我的」五个入口，电脑使用侧栏，并提供独立搭配工作台。原有 5 张首页人物照保留为手动轮播，4 张风格照片保留为灵感卡片；每张风格图都能直接进入搭配。旧衣橱保留原样，云同步开通后可主动导入账号。

支持通过浏览器添加到桌面，以独立窗口打开。Service Worker 只缓存明确列出的公开页面资源及参考照片；云端账号、衣橱照片、订单、支付和私密生成图不缓存，需要联网。图片署名可在「我的 → 隐私与数据」查看。

网页版功能包括：

- **统一云端账号**：[register.html](register.html) / [login.html](login.html) 两个页面。衣橱、收藏、档案和 AI 权益归属于账号，注册给出一次性找回码。旧设备账号仅在本机验证旧密码后导入，不以相同昵称或密码自动认领。
- **拍照入橱**：在浏览器里运行与完整 App 相同的两个模型（SegFormer 衣物分割 + CLIP 款式识别，版本固定）和同一份识别规则，抠出白底单品图并填好名称、类别、季节和主色，可改回原图保存。第一次使用要征得访客同意后下载约 140 MB 模型，之后留在浏览器缓存里；点击保存时，照片私密存入当前账号。
- **看天穿衣、自己滑着搭**：与 App 同一套温度规则，10 种风格、9 种场合；登录后默认用个人档案里的常穿风格。
- **我的衣橱 / 示例衣橱 / 搭配收藏 / 个人档案**：档案字段与 App 一致（身高、体重、身形、肤色、发色、常穿风格、面部参考照片），在看天穿衣里显示成「我的参考」；收藏和当前搭配都能导出 1080×1350 的参考图；备份含照片、收藏和档案，导入到当前账号。
- **参考衣橱**：和完整 App 同一份电商参考目录（134 件，`shopping-catalog.js` 与 `shopping-catalog-data.js` 两边共用），按类别筛选、搜品牌 / 风格 / 价位，点开详情复制淘宝链接（是淘宝搜索页，不需要任何接口）；登录后可以加入自己的衣橱，同一件不会重复加入。每件都配了 Unsplash 免费图库里真人穿着同款式、同颜色的参考照片（`outfit-independent/public/catalog-photos/`，详情里注明摄影师，不是该商品实拍）；找不到这样照片的单品不收录。
- **账号与安全**：修改密码、换一个新的找回码、删除账号（连同数据）、退出。

旧版 IndexedDB 及本机密码哈希仍保留，不自动上传或删除。新云端账号使用 PBKDF2 加盐哈希与 HttpOnly Cookie。云端真人 AI 试穿与支付宝购买需按 [PAYMENTS.md](PAYMENTS.md) 配置服务后启用。文字 AI 与淘宝真实商品卡仍需独立后台；「待补」单品可直接去淘宝搜索。人物形象照和登录 / 注册页背景是 AI 生成的风格示意；示例衣橱照片来自 Unsplash，「隐私与数据」逐张注明摄影师和原图链接。

## 功能一览

| 能力 | 说明 | 是否需要外部服务 |
| --- | --- | --- |
| 拍照入橱 | 拍照或选图后自动建议名称、类别、主色和季节，并制作居中 1080×1080 白底单品图 | 否，本机 SegFormer + CLIP |
| 看天穿衣 | 6 档温度规则（≤5° 到 ≥29°）结合季节、天气和场合生成搭配，并提示缺少的单品 | 否 |
| 自己滑着搭 | 上装/下装/鞋子三行独立滑动，只提示不适温问题，不替换你的选择 | 否 |
| 收藏与海报 | 收藏整套搭配，导出含私有照片的参考图 | 否 |
| 备份与迁移 | 个人档案导出完整 JSON 备份（含照片），导入到新电脑的空账号 | 否 |
| 文字 AI 搭配 | 兼容 OpenAI 格式的对话接口，输出仍受本地温度规则约束 | 是，`LLM_*` |
| 本人全身穿搭图 | 网页版支持百炼 `qwen-image-2.1-turbo`；另支持 Images Edit 接口或独立版 FASHN VTON | 是，`IMAGE_*` / `FASHN_*` |
| 淘宝补购 | 缺少的单品可打开淘宝搜索；配置淘宝联盟应用后展示真实商品卡。每个入口都能复制链接、加入选购清单并一键复制全部，粘贴到浏览器或淘宝 App 选购 | 可选，`TAOBAO_*` |

## 项目结构

```text
index.html              网页版主页（打开就能用：首屏、风格卡与全部衣橱功能）
login.html register.html 网页版的登录 / 注册页（含忘记密码、找回码）
download.html           下载页：想在自己电脑上运行完整 App 的人看这里（步骤、GitHub / ZIP 链接、启动命令）；样式和脚本是 homepage/download.css、download.js
homepage/               网页版代码与照片：
  home.css                样式（主页与登录 / 注册页共用）
  home.js                 主页交互：滚动画面、拍照入橱、看天穿衣、自己滑着搭、衣橱、个人档案、参考图、备份
  app-shell.css/js        App 页面导航、照片轮播、首页概览、桌面与手机布局
  store.js                统一云端账号与衣橱 API、照片读取、版本控制和旧资料导入
  local-store.js          旧 IndexedDB 兼容层；保留旧数据与本机密码校验
  cloud-account-ui.js     同步状态、刷新、旧衣橱导入界面
  account.js              登录 / 注册页的交互
  recognize.js            浏览器内自动识别（按需加载 transformers.js 与模型）
  clip-type-vectors.json  预先算好的 44 个款式文字向量（由 export-type-vectors.cjs 生成）
  photos/                 示例单品、人物形象照、拼贴单品图、登录 / 注册页背景
docs/                   GitHub Pages 发布目录（由 scripts/build-pages.cjs 生成）
manifest.webmanifest     浏览器安装名称、图标和快捷入口
app-sw.js                公开资源缓存；不缓存 API 或私密生成图
scripts/build-pages.cjs 把网页版及其依赖同步到 docs/
outfit-independent/     完整 App：前端 public/、Node.js 后台、脚本 scripts/、测试 test/
WORKFLOW.md             用户流程、业务流程与开发/发布流程
TECHNICAL_OUTLINE.md    架构、模块、数据模型、接口、安全与路线图
WORK.md                 竞品调研、差距分析、迭代记录与待办
启动独立版.cmd           Windows 启动入口
```

网页版直接复用完整 App 的 `style-guide.js` 和 `outfit-plan.js`（温度规则），搭配结果与 App 的本地规则一致；规则提示缺少的单品时，用衣架图标占位并给出淘宝搜索链接。识别规则（款式表、大类、颜色命名、款式选择与整套识别流程）放在 `outfit-independent/public/garment-rules.js`，App 后台（`garment.cjs`、`item-recognizer.cjs`）和网页版共用这一份，两边的识别结果一致。

## 运行完整 App

安装 Node.js 24 或更新版本，在下载的项目中执行：

```sh
cd outfit-independent
npm install
node launch.cjs
```

已经装过依赖的，更新代码后请在 `outfit-independent/` 里重新执行一次 `npm install`（或 `pnpm install`）：图片库 sharp 已升级到 0.35.5，修复了 0.34.x 依赖的 libvips、libheif、librsvg 的高危安全公告。

启动器会显示电脑地址（默认 `http://127.0.0.1:8090/`）及同一 Wi-Fi 的手机地址。安装依赖后，Windows 也可双击根目录的「启动独立版.cmd」。这是本地 HTTP 服务：请在可信 Wi-Fi 下使用，不要把端口直接暴露到互联网。

首次使用需注册本地账号（密码至少 10 位）。已有独立版用户要迁移到另一台电脑时，应从旧版个人档案导出自己的备份，再导入新电脑的空账号；本仓库不包含任何真实账号、衣橱数据库或个人照片。

上传单品照片后，完整 App 会自动建议名称、类别、主色和季节；可修改后保存，手动填写过的内容不会被自动结果覆盖。识别在本机进行，季节仅按可见款式估计。

如需本机衣物分割和自动填写，在 `outfit-independent/` 中另行下载两个模型：

```sh
node scripts/setup-garment-model.cjs
node scripts/setup-item-recognizer.cjs
```

按温度生成规则搭配、手动组合、衣橱管理与收藏不需要外部 AI。自动本人全身穿搭图、文字 AI 和淘宝真实商品卡需要分别配置服务，见 [完整说明](outfit-independent/README.txt) 与 [环境配置示例](outfit-independent/.env.example)。复制 `.env.example` 为 `.env` 后填写，密钥仅在本机配置，不要提交。

常用命令（均在 `outfit-independent/` 中执行）：

| 命令 | 作用 |
| --- | --- |
| `npm start` | 读取 `.env`（如有）并启动服务 |
| `npm test` | 运行 `test/*.test.cjs` 单元与接口测试 |
| `npm run test:all` | 完整检查（测试 + 界面检查 + 账号切换检查） |
| `npm run diagnose` | 检查 Node 版本、依赖和本机模型是否就绪 |
| `npm run backup` | 备份本地数据库 |
| `npm run recover-account` | 在本机终端重设忘记的本地密码（先自动备份） |

## GitHub Pages 项目主页

Pages 发布来源为 `main` 分支的 `/docs`。修改主页后运行：

```sh
node scripts/build-pages.cjs
```

将更新后的根目录页面和 `docs/` 一起提交即可。发布目录只包含网页版的四个页面（主页、登录、注册、下载）、代码、款式向量、照片和图标，不含任何账号或个人数据。本地预览可在仓库根目录启动任意静态服务器，例如 `python -m http.server 8765`，再打开 `http://127.0.0.1:8765/`。账号（浏览器的 WebCrypto）、自动识别和复制找回码都需要安全来源：HTTPS，或本机的 `127.0.0.1` / `localhost`；用局域网 IP 的 http 地址在手机上预览时，页面会提示账号功能不可用，也不能直接双击打开 HTML 文件。

网页版的照片保存在 `homepage/photos/`（18 张示例单品照片、9 张人物形象照、7 张拼贴单品图、2 张登录 / 注册页背景，另有下载页用的 4 张抠图 `cutout-*.jpg` 和 5 张拍照入橱图 `scan-*.jpg`，约 3.2 MB），由 `build-pages.cjs` 一并发布，不依赖外部图床；替换或新增照片的做法见 [WORKFLOW.md 3.5](WORKFLOW.md#35-项目主页开发)。识别模型不随网页发布：访客同意后由浏览器从 Hugging Face（或国内镜像 hf-mirror.com）按固定版本下载，推理库 transformers.js 从 jsDelivr 按固定版本加载；页面用内容安全策略只允许这些来源的脚本。

GitHub Pages 是静态托管：网页版的账号、衣橱、自动识别、规则搭配、三行滑动、收藏、参考图与备份都在访客的浏览器里运行，不需要后台。完整 App 的 SQLite 账号、跨设备访问、文字 AI、本人穿搭图和淘宝商品卡仍需要上述本地后台，或另行部署到支持持久存储的服务器。[GitHub Pages 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

## 验证与数据保护

完整检查在 `outfit-independent/` 中执行 `node scripts/run-checks.cjs`，测试使用独立临时数据。

`data/`、`.env`、数据库、模型、依赖和本机工具已排除；上传或推送时不要强制添加这些文件。当前保留本地独立版，公网测试启动入口默认停用。

## 文档

- [WORKFLOW.md](WORKFLOW.md)：用户使用流程、核心业务流程、开发与发布流程
- [TECHNICAL_OUTLINE.md](TECHNICAL_OUTLINE.md)：技术架构、模块职责、数据模型、接口清单、安全设计与路线图
- [WORK.md](WORK.md)：竞品调研、与同类产品的差距、每轮迭代的改动与验证、待办清单
- [outfit-independent/README.txt](outfit-independent/README.txt)：完整 App 的详细功能说明与迁移、部署注意事项

## 下一步

完整待办与优先级见 [WORK.md 第 5 节](WORK.md#5-待办)，近期重点：

- 白色板鞋示例照片带有品牌标识，换成无标识的照片
- 完整 App 界面沿用主页的视觉语言，统一两端风格
- 规则引擎补充更细的场合（通勤、约会、运动）
- 公网部署：HTTPS 反向代理、`APP_HOSTS` 白名单与 `COOKIE_SECURE=1` 的验收方案
