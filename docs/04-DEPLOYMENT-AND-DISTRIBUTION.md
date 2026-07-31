# 部署与多端分发指南（2026-07）

> 承接 [03-ARCHITECTURE-MULTIPLATFORM-PLAN.md](03-ARCHITECTURE-MULTIPLATFORM-PLAN.md)。
> **本文档严格区分"代码里已经就绪的"和"必须由人去开账号/做决策才能推进的"**——
> 后者工程侧无法代劳，也不应该用占位符伪装成已完成。

## 0. 当前真实就绪度

| 目标平台 | 代码就绪度 | 阻塞项 |
|---|---|---|
| **Web** | 🟢 可部署 | 需选定托管平台 + 生产 `API_URL`/`DATABASE_URL` |
| **Android** | 🟡 配置就绪，未构建过 | 需 Expo 账号 + Google Play 开发者账号（$25 一次性）+ 图标资产 |
| **iOS** | 🟡 配置就绪，未构建过 | 需 Expo 账号 + Apple Developer Program（$99/年）+ 图标资产 |
| **鸿蒙 NEXT** | 🔴 未开始 | 需先做 RNOH spike（见 §4） |
| **微信小程序** | 🔴 未开始 | 阻塞于 ICP 备案主体决策（见 §5） |

**⚠️ 全平台共同前置**：移动端代码从未在真机/模拟器上运行过（本开发环境无模拟器），
只做到 `tsc --noEmit` 清零。**上架前必须先在真机上把五大模块走一遍**，
这不是可以跳过的步骤。

## 1. 后端与数据库

### 生产数据库选型（待拍板）
当前 `schema.prisma` 是 `provider = "sqlite"`，而 `.env.example` 的示例值写的是 Postgres 连接串——
两者不一致（[01 号文档](01-REQUIREMENTS-AND-AUDIT.md) §2 已记录）。**建议生产用 PostgreSQL**：
SQLite 是单文件写锁，多端并发写入（Web + iOS + Android 同时用）会成为瓶颈，且大多数托管平台的
文件系统是临时的，重启即丢数据。

切换步骤：改 `schema.prisma` 的 `provider` 为 `postgresql` → 设置生产 `DATABASE_URL` →
`npx prisma migrate deploy`。**注意本项目至今没有生成过任何 migration**（一直用 `prisma db push`
直接同步），正式上生产前应该建立 migration 基线：`npx prisma migrate dev --name init`。

### 必须配置的环境变量
见 `.env.example`。上生产前**必须**替换掉的（否则是安全事故）：
- `JWT_SECRET`——默认值 `your-super-secret-jwt-key-change-in-production` 一旦上生产等于没有鉴权
- `DATABASE_URL`、`APP_URL`、`API_URL`——指向真实生产地址
- `ANTHROPIC_API_KEY` 或 `OLLAMA_BASE_URL`——取决于 `AI_PROVIDER`
- `VAPID_*` 三件套（Web 推送，见 §3）
- `NOTIFICATIONS_CRON_SECRET`（定时提醒端点的保护密钥）
- `STRIPE_*`（若启用付费）

## 2. 移动端构建（Expo EAS）

`apps/mobile/eas.json` 已就绪（development/preview/production 三档）。

```bash
npm install -g eas-cli
eas login                    # 需要真实 Expo 账号
eas build:configure          # 会写入 projectId 到 app.json
eas build --platform android --profile preview   # 先出内测 APK 验证
eas build --platform ios --profile production
eas submit --platform android
```

**必须由人完成、工程侧无法代劳的**：
1. **Expo 账号**（免费档即可开始）——`eas build:configure` 会生成 `extra.eas.projectId`，
   **推送通知必须靠它**（`src/lib/push.ts` 已经在读这个字段），没有它移动端推送拿不到 token
2. **Apple Developer Program**（$99/年）+ **Google Play 开发者账号**（$25 一次性）
3. **App 图标 / 启动图资产**——`apps/mobile/assets/` 目前是**空目录**。
   需要 1024×1024 图标源文件，Expo 会自动派生各分辨率。这是真实设计资产，不能用占位图上架
4. **应用商店合规材料**：隐私政策 URL（GDPR 必需，且本应用处理简历=个人数据，见 01 号文档缺口 #11）、
   应用截图、分级问卷、数据安全表单（Google Play Data Safety / Apple Privacy Nutrition Labels——
   要如实申报收集简历文本、推送 token）

**`EXPO_PUBLIC_API_URL` 的坑**：移动端默认连 `http://localhost:4000`，在真机上 `localhost`
指向手机自己而不是你的开发机。真机调试要设成开发机的局域网 IP（Android 模拟器则用 `10.0.2.2`），
生产构建必须设成真实 HTTPS 域名——`src/lib/api.ts` 里已有注释说明。

## 3. 推送通知上线清单

代码已完整（[03 号文档](03-ARCHITECTURE-MULTIPLATFORM-PLAN.md) §5），缺的全是真实凭据：

**Web 推送**：
```bash
npx web-push generate-vapid-keys
```
把输出的公钥/私钥填进 `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`，`VAPID_SUBJECT` 填
`mailto:` 你能收信的邮箱。**没配置时后端返回 503 + 配置指引，不会伪造成功**——
这是刻意设计，避免注册一堆永远发不出去的订阅。

**移动端推送**：Expo 托管服务开箱即用，无需自己对接 FCM/APNs 凭据（这是选 Expo 而非
裸 React Native 的一个实际收益）。仅当在 Expo 项目里开启"enhanced security"后才需要
`EXPO_ACCESS_TOKEN`。

**定时提醒**：`POST /api/notifications/run-due-reviews` 需要外部调度器定时打（间隔重复的
"该复习了"提醒）。调度器形态取决于部署平台（Vercel Cron / GitHub Actions / 云厂商定时任务 /
自建 crontab），**这是部署形态决策，本文档不代为拍板**。调用时带
`Authorization: Bearer $NOTIFICATIONS_CRON_SECRET`。

## 4. 鸿蒙 NEXT：先做 spike，不要直接排开发

[03 号文档](03-ARCHITECTURE-MULTIPLATFORM-PLAN.md) §2.1 的结论仍然成立且是个**好消息**：
本项目移动端是原生 React Native（Expo），2026 年 Huawei × Software Mansion 官方合作的
**React Native OpenHarmony (RNOH)** 让现有 RN 代码可以直接跑鸿蒙，理论上不需要像纯 WebView
套壳方案那样另起一套 Vue/ArkTS 实现。

**但必须先验证再投入**，未解的技术不确定性：
1. Expo 托管工作流依赖 Expo Go，RNOH 需要裸工作流（`expo prebuild`）——两者衔接是否顺畅，
   官方文档/社区案例截至调研时不算成熟，**必须实测**
2. 本项目用到的 Expo 原生模块在 RNOH 下是否都有对应实现，需逐个核实：
   `expo-secure-store`（token 持久化，**核心依赖，没有它登录态就没了**）、
   `expo-notifications`（推送）、`expo-router`、`expo-device`、`expo-constants`
3. 建议 spike 范围：跑通一个页面 + 一次真实 API 调用 + 一次 SecureStore 读写，
   确认后再铺开——与其一次性重写完再发现走不通，不如先花 1-2 天验证

**账号侧**：需要华为开发者账号。德国/欧盟主体可在华为开发者联盟海外官网注册，
应用经爱尔兰数据中心分发（符合 GDPR）。

## 5. 微信小程序：市场信号强，但卡在 ICP 备案主体

[03 号文档](03-ARCHITECTURE-MULTIPLATFORM-PLAN.md) §2.2 的调研结论：与"德国报税"那类场景不同，
**面试陪练在中国市场有明确的既有需求和先例**——牛客网、智联校园（本身就是微信小程序）
已经在做同类 AI 模拟面试功能，不需要教育市场。

**硬阻塞**：微信小程序的"服务器域名"配置强制要求域名完成 ICP 备案，而 ICP 备案要求申请主体是
**在中国大陆完成工商注册的法律实体**。没有中国实体只有两条路：注册中国大陆实体（子公司/代表处），
或找愿意承担法律责任的中国合作方代为备案。**这是公司层面的决策，工程解决不了。**

技术侧补充：即使备案解决，小程序与现有 React Native 代码**零复用**（WXML/WXSS 是另一套范式），
`uni-app` 系列（Vue 语法）理论上能同时覆盖小程序和鸿蒙，可作为备选——
但**优先级应低于先验证 RNOH**（§4），因为 RNOH 路线能复用现有代码，价值更高。

## 6. 上线前必做检查清单

- [ ] 移动端在真机（iOS + Android 各至少一台）上跑通五大模块
- [ ] `JWT_SECRET` 等所有默认密钥已替换为真实随机值
- [ ] 生产数据库迁移到 PostgreSQL 并建立 migration 基线
- [ ] App 图标/启动图资产就位（`apps/mobile/assets/` 当前为空）
- [ ] 隐私政策上线（GDPR：简历文本、社交爬取结果、推送 token 都是个人数据）
- [ ] 明确简历数据的保留期限与删除路径（当前代码里没有删除账号/数据的接口，见 01 号文档缺口 #11）
- [ ] 爬虫（`scraper.ts`）的目标站点服务条款合规性复核（LinkedIn 明确禁止未授权抓取）
- [x] ~~面试反馈的免责说明~~——已在 Web/移动端结果页加上（2026-07 Phase 3，见 01 号文档缺口 #9）；
      措辞建议产品/法务侧再复核一遍，且目前是英文硬编码，待接入 i18n
- [ ] Playwright E2E 在接近生产的环境跑一遍（本轮未重新验证）

---
*作者：Claude · 2026-07*
