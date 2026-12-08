# 支付宝收费与真人 AI 试穿上线说明

代码实现已完成；正式收款需要你自己的支付宝商家应用、图像 API，以及 Cloudflare 资源。未配置时页面会提示服务未开通，并禁止购买。

## 当前收费规则

站点管理员由数据库 `users.is_admin` 显式指定，普通注册与客户端参数不能授予管理员权限。管理员无需购买，不消耗免费和已购次数，不依赖会员有效期；并发、频率与图像服务商额度限制仍适用。生成记录以 `admin_run=1` 标记，避免混入付费会员使用统计。先应用 `0005_admin.sql`，再按已核实的账号 ID 授权；不要设置“第一个注册的人自动当管理员”。

| 方案 | 人民币价格 | 权益 |
| --- | --- | --- |
| 新云端账号 | 免费 | 3 次真人穿搭效果图 |
| 按次购买 | 0.50 元 | 增加 1 次，长期有效 |
| 月卡 | 10.00 元 | 1 个自然月内不限次 |
| 季卡 | 25.00 元 | 3 个自然月内不限次 |
| 年卡 | 88.88 元 | 12 个自然月内不限次 |

会员不自动续费，续购从原到期时间延长；已过期的从支付确认时开始。使用中国时区，月末取目标月最后一天，例如 1 月 31 日买月卡到 2 月最后一天。会员优先使用，保留免费和已购次数；无会员时先用免费次数，再用已购次数。每账号同时生成一张，正常失败立即返还预扣次数；请求中断后最迟在下次刷新账号且距离提交超过 10 分钟时释放预扣。生成图片私密保存 7 天，可下载。

衣橱管理、浏览器识别、规则搭配、收藏和海报继续免费。云端 AI 账号独立于原本机账号，可以跨设备登录；原衣橱数据不会自动迁移或上传。注册时只显示一次云端找回码，用户应保存，重设密码时会轮换找回码并注销旧会话。

## 1. 先开通支付宝

1. 按黑客松提供的[支付宝 AI 网页应用收款指南](https://aipay.alipay.com/docs/vibe-pay/ai-web-app-payment-qianyi/ai-web-app-payment-integration-guide.html)接入，该通道支持个人收款。可通过官方 `alipay-aipay` 技能完成沙箱和个人签约；不要求先申请传统电脑网站支付及手机网站支付两项产品。实名、经营资料、域名和审核条件以该通道实际申请页面及回执为准。
2. PC、手机浏览器和 H5 统一使用 `alipay.trade.page.pay`，产品码固定 `FAST_INSTANT_TRADE_PAY`。服务端使用官方 `alipay-sdk` 的 `pageExec(..., 'POST', ...)` 输出付款表单，浏览器从本站 `/api/orders/:id/checkout` 跳转至支付宝收银台。普通个人收款码不代替订单查验接口。
3. 在开放平台创建或关联应用，取得 `App ID`，使应用上线并具备对应支付权限。
4. 采用 **RSA2 普通公钥模式**，生成 2048 位 RSA 密钥。把应用公钥上传到支付宝；应用私钥保存在服务端。取得**支付宝公钥**（不同于应用公钥）用于验证通知与查询结果。
5. 记录商家 UID（`seller_id`），填写 `ALIPAY_SELLER_ID`。当前代码不支持支付宝证书模式；不要混用公钥与证书文件。
6. 异步通知地址为 `https://weave-fit-web.pages.dev/api/alipay/notify`。代码每次下单会自动传入；若更换域名，同时更新 `APP_ORIGIN`。

不要把应用私钥、图像 API Key 发到聊天、前端代码、GitHub 或截图里。无需授权用户支付宝登录；用户在支付宝官方收银台付款，资金进入你配置的支付宝商家账户。

## 2. Cloudflare 配置

现有网站继续使用 Cloudflare Pages，新增 Pages Functions 和 D1 数据库。衣橱和生成图片均可私密分块存入 D1，无需开通 R2；也可选择独立私有 R2 桶。Cloudflare 官方文档：[Functions](https://developers.cloudflare.com/pages/functions/get-started/)、[资源绑定](https://developers.cloudflare.com/pages/functions/bindings/)。

在本仓库根目录使用 Node.js 24+ 和 pnpm：

```sh
pnpm install --frozen-lockfile
pnpm exec wrangler login
pnpm exec wrangler d1 create weave-fit-billing
```

本网站的 `wrangler.jsonc` 已提交非敏感运行配置，包含 Node.js 兼容标记和生产 D1 绑定，确保 Git 构建能编译支付宝官方 SDK。预览环境不绑定生产数据库；密钥继续只保存在 Cloudflare Secret。复用仓库到其他账号时，按 `wrangler.jsonc.example` 更新项目名和 D1 绑定，不能把密钥放入配置文件。然后执行：

```sh
pnpm exec wrangler d1 migrations apply weave-fit-billing --remote
pnpm test
pnpm build
```

在 Cloudflare 的 `weave-fit-web` Pages 项目中设置：

| 项目 | 值 |
| --- | --- |
| 仓库根目录 | 仓库根目录，不能设置成 `docs` |
| 构建命令 | `pnpm build`（或 `node scripts/build-pages.cjs`） |
| 输出目录 | `docs` |
| D1 绑定 | `DB` → `weave-fit-billing` |
| 环境变量 | `IMAGE_STORAGE=d1`（或另行绑定私有 R2 `IMAGES`） |
| 环境变量 | `APP_ORIGIN=https://weave-fit-web.pages.dev` |
| 环境变量 | `ALIPAY_APP_ID=你的支付宝AppID` |
| 环境变量 | `ALIPAY_SELLER_ID=你的支付宝商家UID` |
| 环境变量 | `IMAGE_PROVIDER=bailian` |
| 环境变量 | `IMAGE_MODEL=qwen-image-2.1-turbo` |
| 可选环境变量 | `BAILIAN_WORKSPACE_ID=北京地域业务空间ID`，不填使用仍受支持的旧域名 |
| 环境变量 | `ALIPAY_KEY_TYPE=PKCS8`（沿用现有格式）；使用 PKCS#1 时显式设 `PKCS1` |
| Secret | `ALIPAY_PRIVATE_KEY=与应用公钥配套的应用私钥` |
| Secret | `ALIPAY_PUBLIC_KEY=支付宝公钥PEM` |
| Secret | `IMAGE_API_KEY=图像接口密钥` |

官方 SDK 支持 PKCS#1 / PKCS#8，通过 `ALIPAY_KEY_TYPE` 明确选择，原样提供同套应用的配置，不在接入过程中转换或改写密钥。沙箱沿用此项目原有 PKCS#8 适配，直接读取官方配置中的 `appPrivateKey`。

生成图只能通过登录后的 `/api/images/:id` 读取，其他账号无法访问，接口在 7 天后拒绝访问。D1 方案在后续生成成功时清理过期图的元数据和分块，暂无定时清理任务；衣橱原图不会随生成图过期删除。注销账号会清除该账号的私密图片。选择 R2 时，**保持桶私有，不启用 r2.dev 公开访问或公开自定义域名**，并为 `results/` 前缀添加 7 天删除生命周期规则。

本项目使用仓库内的 `wrangler.jsonc` 作为非敏感部署配置来源，CLI 和 Git 自动构建使用同样的兼容日期、标记及绑定。密钥通过 Pages 控制台 Secret 或 Wrangler Secret 单独管理。直接在控制台拖拽 `docs` 静态目录不会编译仓库根目录的 Functions；需要 Git 构建或 Wrangler CLI。

构建脚本会先同步公开资产，再使用仓库锁定的 Wrangler 将 Functions 编译至被 Git 忽略的 `docs/_worker.js/`。Cloudflare 使用这一标准高级模式 Worker，避免平台内置旧版打包器无法识别支付宝 SDK 间接依赖中的新 Node 模块。该目录是服务端部署产物，不含运行时 Secret，也不作为普通静态文件公开。

已有 Pages Git 集成可在推送生产分支后触发构建；手动部署命令如下：

```sh
pnpm exec wrangler pages deploy docs --project-name weave-fit-web
```

Production 和 Preview 必须使用不同的数据库、桶和支付宝配置。预览域名的 `APP_ORIGIN` 需精确配置，不要让预览访问生产订单与真实密钥。沙箱测试设置 `ALIPAY_SANDBOX=true` 并换成**全部沙箱凭证**；页面会显示沙箱标记。正式收款时移除该变量或设为 `false`。

本机支付沙箱：官方技能将完整沙箱配置保存到项目根 `.alipay-sandbox.json`，该文件已被 Git 忽略。运行 `pnpm build`、`pnpm dev:payment-sandbox`，打开 `http://localhost:8789/sandbox/start`。它使用独立本机 SQLite、测试账号及沙箱资金，仅监听回环地址，不连接生产数据库或真实 AI 接口。服务端从固定项目路径直接加载沙箱配置，不复制密钥到 `.env`；缺失或无效配置立即停止。`node scripts/check-payment-sandbox.mjs --gateway` 验证密钥映射与真实沙箱签名查单，不会付款。本机不配置公网通知，实际到账通过服务端签名查单确认；上线后需验证真实公网通知链路。

Cloudflare 本地运行时验证仍可使用 `.dev.vars` 和 `wrangler.jsonc`，把 `APP_ORIGIN` 临时设为本机实际地址，执行 `pnpm db:local`、`pnpm build`、`pnpm dev`。本机 HTTP 的 localhost 可使用 Secure Cookie；普通局域网 HTTP 不适合账号登录。

## 3. 图像服务与成本

### 阿里云百炼（网页版默认配置）

1. 在[北京地域 API Key 页面](https://bailian.console.aliyun.com/cn-beijing/model/settings/api-key)创建并保存密钥，放入 Cloudflare Production 的 `IMAGE_API_KEY` Secret，不能填入公开 JS 或提交到 GitHub。
2. 在[免费额度页面](https://bailian.console.aliyun.com/cn-beijing/costing-balance/free-quota)查询 `qwen-image-2.1-turbo` 的实际剩余额度，测试阶段开启该模型的「免费额度用完即停」。额度耗尽时网站生成失败并退回用户次数，不会自动切换到付费模型。密钥本身不附带独立额度，额度归属百炼账号和模型。
3. 设置 `IMAGE_PROVIDER=bailian`、`IMAGE_MODEL=qwen-image-2.1-turbo`、`IMAGE_STORAGE=d1`。无需修改前端上传方式。

服务端使用百炼 DashScope 同步多模态协议，第一张为本人照片，随后是 1–5 件服装图，设置 `n=1`、`size=1024*1536`、`response_format=b64_json`。北京旧域名 `dashscope.aliyuncs.com` 仍可用；也支持配置业务空间 ID 使用专属北京域名。只接受 Base64 图片结果，不跟随上游图片 URL。

新版试穿页默认勾选档案参考，并在生成同意项中说明数据用途。请求显式提交 `useProfile=yes` 时，服务端按会话账号读取最新保存的档案，仅发送经过范围校验的身高、体重及允许的性别、身型、肤色、发色；不发送昵称、档案照片存储键或其他账号数据。旧请求未提交此字段、取消勾选或未填写档案时，继续只参考本人照片。档案不是人体测量，不据此推断三围或保证合身度。

`personSource=profile` 模式使用当前账号已保存的面部照片，不必提交 `person` 文件；需同时提交 `useProfile=yes` 和生成同意，且已有有效身高体重。服务端校验私密照片归属、大小及格式，再预扣次数，缺少资料不扣次。默认界面使用此模式。`personSource=upload` 或旧请求未指定来源时，继续使用本次上传照片。档案面部照片可随账号跨设备使用；删除或更新后，下一次生成读取最新档案，不建立人脸识别模板。

应用 `0004_tryon_identity.sql` 后，档案模式将首张成功的正面图复制为 D1 私密固定参考。该复制不增加模型调用或用户扣次；后续输入依次为固定全身图、原始面部图、所选服装图，保持随机种子并关闭百炼提示词自动改写。首次无参考时侧面或背面请求在扣次前被拒绝。固定参考保存在 `identity/` 前缀，保留到用户更新档案、重建人物或注销账号；普通结果仍保存 7 天。固定参考和生成结果的成功状态原子提交；重建接口在生成期间拒绝操作。旧数据库需先应用该迁移再发布新版代码。

官方参考：[图像生成与编辑接口](https://help.aliyun.com/zh/model-studio/qwen-image-generation-and-editing-api-reference)、[密钥创建](https://help.aliyun.com/zh/model-studio/get-api-key)、[免费额度和用完即停](https://help.aliyun.com/zh/model-studio/new-free-quota)。示例支持 `qwen-image-2.1-turbo` 和 `qwen-image-2.1-pro`，切换时需分别核实免费额度和开关。

### 兼容原 Images Edit 服务

设置 `IMAGE_PROVIDER=openai`（或不填），配置 `IMAGE_API_URL` 和对应 `IMAGE_MODEL`。接口使用 HTTPS POST multipart，包含 `model`、`n=1`、`size=1024x1536`、`prompt`、多个 `image[]`，服务必须返回 `data[0].b64_json`。原默认模型名沿用项目的 `gpt-image-2`，不表示该模型已为你的账户开通。

输入是本人照片和 1–5 张服装参考图，上传前在浏览器压缩，服务器限制总请求 12 MB、单图 4 MB；图像 API 超时 180 秒。输入照片不写入 D1/R2 或日志，服务商的数据处理政策适用；页面同意项标明百炼服务商。输出图私密存入 D1（单张最多 6 MB）或私有 R2，生成记录存在 D1。运行环境使用 2026-12-01 的 Cloudflare 兼容日期，支持 `node:buffer` 的原生 Base64 编解码。不得把 API Key 放在浏览器。

按次 0.5 元和会员不限次是本次实现的产品定价，**不代表图像服务成本低于该金额**。请先查实际图像 API 账单，并在正式接受付款前确认能承担订阅使用量；当前只限制单账号并发与短期请求频率，没有擅自增加会员次数上限。免费次数按服务端云端账号记录，并限制同一 IP 注册频率；没有手机号实名认证，因此不能保证阻止同一人使用不同 IP 注册多个账号。

## 4. 验收

- 访问 `/api/status`，检查账号、图片、支付三项是否就绪；仅有静态页面时购买入口禁用。
- 注册云端账号，记录找回码，成功生成 3 次后第 4 次要求购买；生成失败不应扣次数。
- 在沙箱中验证电脑与手机下单；收银台金额必须分别为 `0.50`、`10.00`、`25.00`、`88.88`。
- 确认支付成功后到账一次：通知重复投递、通知与手动查询同时完成，也不能重复发放权益。关闭网页再登录仍可从订单记录查询。
- 直接伪造回跳 URL、改前端余额、改下单金额或冒充其他用户均不能开通权益。
- 验证会员续费叠加、到期后使用剩余次数，以及照片访问的账号隔离和过期限制。
- 本地 `pnpm test` 验证密码登录、找回码轮换、签名、幂等、计费和私有图片访问；测试使用临时内存数据库及合成响应，不会扣真实费用。仍需在你的实际 Cloudflare 与支付宝沙箱上联调，然后由你确认一次真实小额交易。

订单以支付宝验签通知或验签查询结果为准，浏览器跳回页面不会开通权益。D1 触发器在订单状态更新的同一事务中发放权益，在失败状态转换的同一事务中退回生成次数。金额使用整数分，交易号唯一。支付回调固定返回纯文本 `success` / `failure`。

应用 `0006_payment_operations.sql` 后，同一账号只允许一个待付款订单。订单记录提供继续付款、查询、取消未付款订单；取消前先查单，已付款的订单不能关闭。退款、关单等通知不会被当作付款成功事件。通知事件和交易账目均持久保存，验签失败不发放权益。

退款只允许管理员明确指定订单：`POST /api/admin/orders/:id/refund`，JSON 为 `{"confirmOrder":"完整订单号"}`；该接口同样校验登录和本站请求来源。当前仅支持尚未使用权益的整单退款，金额固定为原实付整数分，退款号持久保存并保持幂等，先原子撤回可退权益再申请退款。生成中、已消费的会员权益或无法安全撤回的订单拒绝自动处理。`GET` 同一路由查询退款，至少间隔 10 秒；仅验签后 `fund_change=Y` 或退款查询 `REFUND_SUCCESS` 才确认退款。超时、未知或未成功结果保留待核实状态及权益占用；不得在后台另建退款号重复操作，需人工查明后恢复或完成。没有自助退款按钮或自动退款任务，接入测试不会发起真实退款。

暂未实现运营后台和定时全量对账。已支付订单不因后续 `TRADE_CLOSED` 通知自动撤销权益。正式上线前请公开售后规则、商家名称及联系方式，备份生产数据，并验证公网回调和一笔经商家明确授权的小额真实付款。
