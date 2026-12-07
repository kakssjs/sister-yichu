# 账号与衣橱云同步

网页版现在使用同一个云端账号保存衣橱、照片、收藏、个人档案和 AI 权益。账户信息和单品资料存于 D1；衣橱照片支持 D1 私密分块存储或独立私有 R2。登录、注册及找回密码继续使用 HttpOnly / Secure Cookie。已有 AI 账号可直接使用，不再另建衣橱账号。

当前上线方案使用 `WARDROBE_STORAGE=d1`，无需先开通 R2。照片每 512 KB 分块，不进入网页公开目录或 Service Worker 缓存。之后绑定 `WARDROBE` 私有 R2 桶时，新照片存入 R2，旧 D1 照片仍可登录读取。D1 的容量和请求限制仍适用；当前 Free 计划单库上限 500 MB，照片较多时应扩展到 R2，参见 [Cloudflare D1 官方限制](https://developers.cloudflare.com/d1/platform/limits/)。AI 生成结果仍需要独立的 `IMAGES` 存储和图像服务。

## 部署开关与顺序

必须登录拥有现有 `weave-fit-web` Pages 项目的 Cloudflare 账号。只有 GitHub 仓库协作者权限，不能配置 Cloudflare 的数据库和存储。先在正确账号检查现有资源；有同名业务数据库时直接复用。

1. 没有 D1 时创建 `weave-fit-billing`，绑定名称为 `DB`。在 `wrangler.jsonc` 中填写真实数据库 ID，不能使用本地测试的占位 ID。
2. 在数据库上应用 `migrations/` 中全部迁移，包括 `0003_private_photos.sql`。已有数据库使用迁移命令只执行尚未应用的文件，不能重新初始化或清空原表。
3. 使用 D1 照片方案时设置 `WARDROBE_STORAGE=d1`；使用 R2 时创建私有桶 `weave-fit-wardrobe`，绑定名称为 `WARDROBE`。不开启公开访问，不设置图片 7 天过期规则。AI 生成图的 `IMAGES` 桶继续单独使用。
4. 在现有 Pages 项目的 Production 环境设置 `APP_ORIGIN=https://weave-fit-web.pages.dev`，完成绑定与迁移后才设置 `WARDROBE_ENABLED=true`。
5. 构建并重新部署现有项目。Preview 环境应使用独立测试数据库和存储桶，不能连接生产用户资料。

```powershell
pnpm exec wrangler whoami
# 仅当尚无该资源时执行 create：
pnpm exec wrangler d1 create weave-fit-billing
pnpm exec wrangler r2 bucket create weave-fit-wardrobe
# 在配置正确的数据库 ID 后执行：
pnpm exec wrangler d1 migrations apply weave-fit-billing --remote
pnpm build
```

云同步启用条件是 `/api/status` 返回 `wardrobeReady: true`；照片后端由 `wardrobeStorage` 返回 `d1` 或 `r2`。单纯将新版网页上传，不会创建 D1 或 R2。未开通时页面会明确提示，保留旧账号的本机读写，不会把它显示为云端保存；新云端注册暂不可用。

Cloudflare 官方文档说明了 [D1 的迁移记录和按序执行机制](https://developers.cloudflare.com/d1/reference/migrations/)，以及 [Pages Functions 的资源绑定和重新部署](https://developers.cloudflare.com/pages/functions/bindings/)。

## 旧账号资料导入

在存有旧衣橱的原浏览器登录或注册云端账号，打开「我的 → 让旧衣橱跟随账号」，选择旧账号、输入旧密码，并勾选同意上传照片及资料。导入器仅在本机验证旧密码，不把旧密码或密码哈希发给服务器。

单品和收藏使用确定的导入编号，因此网络中断后可重试；已经导入的记录会跳过，不覆盖后来在云端修改的内容。收藏里的单品引用会同步转换。云端还没有档案时才导入旧档案。旧 IndexedDB 不删除。不同旧账号的资料不会自动混合；需要用户明确选择并验证。

其他旧设备可先导出 JSON 备份，再在目标云端账号里导入。备份可能包含照片及个人档案，应自行妥善保管。旧账号不会仅凭相同昵称或密码自动认领某个云端账号。

## 同步与私密照片

- 每条记录以服务端登录用户的 ID 归属，忽略浏览器传入的 owner。照片必须经受登录保护的 `/api/wardrobe/.../photo/...` 接口读取；不公开 R2 对象 key。
- 每条记录使用递增版本。过期版本写入或删除返回 409，用户需刷新后重新编辑。删除保留无内容的版本标记，旧设备不能重新写回已经删除的记录。
- 保存成功后才在界面显示成功。断网保存会明确失败，不建立隐式离线上传队列。切回应用时刷新衣橱；编辑衣物、档案或生成 AI 图时不自动刷新表单。
- Service Worker 仅缓存公开 App 资源，所有 `/api/`、衣橱照片、账号和 AI 结果均不缓存。客户端临时以 Blob 显示已授权照片；退出或换账号时清除显示和内存数据。
- 单张衣橱照片最多 6 MB、每类最多 2000 条记录。识别仍在浏览器运行；点击保存后才上传到当前账号。衣橱照片长期随记录保存，与保存 7 天的 AI 结果分开。
- 修改或找回密码会撤销其他设备的旧会话。账号注销会停用登录、删除私密衣橱和照片，并匿名化账号；交易账目保留内部编号。存储清理中断可用原注销会话再次提交完成清理。

## 验收

运行 `pnpm test`；`tests/wardrobe.test.mjs` 使用两个互相隔离的客户端，共享测试 D1 和私有 R2，验证登录、衣物照片、档案、收藏、旧数据导入、冲突、越权、密码更换和注销清理。

线上开通后再用测试账号验证：设备 A 添加一件带照片的衣服并修改档案；设备 B 登录同一账号，确认衣服、照片和档案一致；设备 B 修改，设备 A 的旧版本应收到冲突；另一个账号应为空且不能访问前一账号的照片。请勿把演示数据库的记录迁入生产。
