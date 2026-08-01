# OAuth 选型 + 客户端数字人架构（2026-08-02）

> 起因：产品负责人转来一份与 Google AI 的对话，要求"对这几个重要的点做出最好的架构"。
> 本文档**先纠正那份建议里对本项目不成立的部分**（§0），再给出架构（§1 OAuth、§2 数字人）。
>
> 前置阅读：[`07-DIGITAL-HUMAN-INTERVIEWER-ARCHITECTURE.md`](07-DIGITAL-HUMAN-INTERVIEWER-ARCHITECTURE.md)
> （对话层选型与成本冲突）。本文档是它的补充，不重复其结论。

## 0. 对收到的建议的核实结果（4 处需要纠正）

那份建议整体方向是对的（"大脑在云端、客户端只渲染"这个核心判断正确），但有 4 处
**对本项目不成立或有风险**，逐条核实如下：

### ❌ 0.1「Oculus Lipsync：Meta 官方开源、效果最好、完全免费」——**已停止维护**

[Meta 官方文档](https://developers.meta.com/horizon/documentation/unity/audio-ovrlipsync-unity/)
明确：**Oculus Lipsync Plugin 处于 end-of-life 阶段，不再有任何更新与支持**。
其迁移路径 Movement SDK 走 `XR_META_face_tracking_visemes` OpenXR 扩展——
**绑定 Meta 头显生态，与 Web/手机 App 无关**。

（另：它是 **15 个** viseme（`sil/PP/FF/TH/DD/kk/CH/SS/nn/RR/aa/E/ih/oh/ou`），
不是建议里说的 21 个。这个小出入说明那份建议未经核实。）

**在商业产品上依赖一个 EOL 组件是明确的风险**，不建议采用。

### ❌ 0.2「Unity 是唯一的选择」——**对本项目是错的，且违反工程铁律**

本项目已有两套 UI 运行时：React DOM（Next.js Web）+ React Native（Expo）。
引入 Unity 会变成**第三套**，意味着：
- 面试界面要么在 Unity 里重写一遍，要么做复杂的 Unity-as-a-Library 嵌入
- Web 端要出 Unity WebGL 构建（首屏体积和启动时间显著劣于 Three.js）
- 直接违反项目铁律 2「禁止重复实现」

**Unity 的适用场景是"整个 App 就是 3D 应用"**（游戏、虚拟社交）。
本项目的 3D 只是面试页面里的一个"会说话的头像"组件——**为一个组件引入一个引擎不划算**。

### ⚠️ 0.3「移动端跑 3D」——**有真实的版本地雷，不是想当然能通**

React Three Fiber 在 React Native 上的现状：**Expo SDK 53 用 `expo-gl@15`，
而 R3F 依赖 `expo-gl@11`，版本不匹配会让 App 在真机上崩溃**。
本项目当前是 Expo SDK 51，需实测确认——**这条路必须先做 spike，不能直接排期**。

### 🔴 0.4「白嫖 Groq / 硅基流动 / HuggingFace 免费额度」——**对商业产品是致命建议**

这是那份建议里**最危险的一条**。免费额度用于原型验证没问题，
**但把商业产品的核心链路建在别人的免费层上，等于把公司命脉交给对方的产品经理**：

| 风险 | 后果 |
|---|---|
| 免费层通常**禁止商业用途**（ToS） | 随时可能被封号，且是违约方 |
| 有严格速率限制 | 用户量一起来就集体失败，且**你无法扩容** |
| 无 SLA、无支持 | 挂了只能等 |
| 随时可能取消或改价 | 商业模式一夜蒸发 |

**本项目 CLAUDE.md 已明文规定"接入按量计费服务前必须先算单用户成本并与定价对账"。**
正确做法是**算清成本、选付费方案、把成本做进定价**，而不是找免费的钻空子。

---

## 1. OAuth 架构

### 1.1 最关键的一点：OAuth 必须放在 Fastify 后端，不能用 Auth.js

那份建议（以及网上绝大多数 Next.js 教程）默认用 **Auth.js / NextAuth v5**。
**对本项目不适用**，因为本项目的认证现状是：

```
backend/src/routes/auth.ts  →  app.jwt.sign({ userId }, { expiresIn: '30d' })
                                        ↓ 同一个 JWT
        apps/web (axios Bearer)  ←──────┴──────→  apps/mobile (axios Bearer)
```

**Web 和移动端共用同一套后端签发的 JWT。** 如果把 OAuth 放进 Next.js 的 Auth.js：
- 移动端（Expo）拿不到 Next.js 的 session cookie，需要另做一套
- 结果是**两套认证系统并存**——违反铁律 2，且是安全事故高发区

**结论：用 [`@fastify/oauth2`](https://www.npmjs.com/package/@fastify/oauth2)（v8.2.0）
在现有后端实现，OAuth 登录成功后签发与现在完全相同的 JWT。**
Web 和移动端的客户端代码几乎不用改——它们只认 JWT。

```
用户点击 "Sign in with Google"
   ↓
Web: 重定向到 /api/auth/oauth/google
Mobile: expo-auth-session 打开系统浏览器（不能用 WebView，见 §1.3）
   ↓
Google 授权 → 回调 backend
   ↓
backend: 查/建 User（按 email 关联已有账号）→ 签发同一个 JWT
   ↓
Web: 重定向回前端带 token ｜ Mobile: deep link 回 App 带 token
```

### 1.2 选哪几家：按**本产品**定位选，不是抄通用榜单

那份建议给的是通用榜单。**本产品是求职面试准备工具，三语（DE/EN/ZH），
数据模型里已经有 `linkedinUrl` 和 `xingUrl`**——这决定了优先级与通用榜单不同：

| 优先级 | 提供商 | 为什么是这个顺序 |
|---|---|---|
| **P0 必做** | **Apple** | **不是可选项**：App Store 审核指南 4.8 规定——iOS App 只要提供了任何第三方社交登录，**就必须同时提供 Apple 登录**，否则拒审。本项目要上 iOS，一旦做了 Google 登录，Apple 就是强制的 |
| **P0** | **Google** | 全球覆盖率最高，德国市场同样适用 |
| **P1 战略级** | **LinkedIn** | **对本产品不是"垂直渠道"，是核心功能入口**——本 App 的核心链路就是"导入职业档案→分析匹配度"，现在还在靠爬 URL（`scraper.ts`，且 LinkedIn 明确禁止未授权抓取，见 01 号文档合规风险）。**用官方 OAuth 拿授权数据，既解决合规问题又提升体验**，一举两得 |
| **P2** | **GitHub** | 目标用户里技术岗占比高；技术类产品上 GitHub 登录使用率常超过 Google |
| **P2** | **XING** | **德国市场的 LinkedIn**。本项目定位德国市场（三语含德语、schema 已有 `xingUrl`），德语区求职者用 XING 的比例很高，通用榜单不会提但**对本产品比 Facebook 重要得多** |
| **P3** | Microsoft | 企业/B2B 候选人 |
| **不建议** | **Facebook** | **对求职产品是错配**：求职者不希望职业身份和私人社交账号绑定；且 Facebook 登录整体在下滑。建议**不做**——每多一个登录方式都是持续的维护与合规成本 |
| **不建议** | X (Twitter) | 同上，且 API 政策与收费不稳定 |
| **阻塞** | 微信/QQ/支付宝 | **卡在 ICP 备案需中国大陆法律实体**（见 [`03`](03-ARCHITECTURE-MULTIPLATFORM-PLAN.md) §2.2），公司层面决策未定前无法推进 |

**建议第一批只做 4 个：Apple + Google + LinkedIn + GitHub。**
理由：Apple 是合规强制，Google 是覆盖率，LinkedIn 是**产品核心价值**，GitHub 是目标人群。
XING 视德国市场投入决定，可放第二批。

### 1.3 移动端 OAuth 的安全红线

**绝对不能在 WebView 里跑 OAuth 授权页。** Google 明确禁止（会直接拒绝授权），
Apple 也不允许。必须用系统浏览器：
- Expo：`expo-auth-session` + `expo-web-browser`（走 ASWebAuthenticationSession / Custom Tabs）
- 必须用 **PKCE**（公开客户端没有安全的地方存 client secret）

### 1.4 邮件验证（问题二的另一半）

OAuth 登录的邮箱视提供商而定**不一定已验证**（尤其 Apple 的隐藏邮箱是中继地址）。
密码注册路径必须有邮件验证：
- Prisma 加 `emailVerified DateTime?` + `VerificationToken` 表
- 未验证用户可登录但**功能受限**（这是原始需求文档里就写明的规则）
- 发信服务需要真实凭据（Resend/Postmark/自建 SMTP），**未配置时返回 503 + 配置指引，
  不伪造成功**——与现有推送通知的处理方式一致

---

## 2. 客户端数字人架构（PC + 手机、3D、流畅、体积小）

### 2.1 先解决"一套还是三套"的问题

需求是 PC + 手机都要。**不要为每个平台各写一套 3D 实现**，否则口型映射表、
表情、动作要维护三份。

**建议：Web 技术栈实现一次，移动端用 WebView 复用。**

```
        ┌──────────────────────────────────────────┐
        │  avatar-web（一份实现，Three.js）           │
        │  · TalkingHead.js / 自研 viseme 驱动        │
        │  · Ready Player Me GLB（10-20MB，按需下载）  │
        └──────────────────────────────────────────┘
              ↑ 直接使用            ↑ WebView 内嵌
        ┌─────────────┐      ┌──────────────────────┐
        │ Next.js Web │      │ Expo（react-native-  │
        │             │      │ webview）             │
        └─────────────┘      └──────────────────────┘
```

**为什么不是 Unity / react-three-fiber**：
- Unity → 见 §0.2，第三套运行时，不划算
- R3F on RN → 见 §0.3，`expo-gl` 版本地雷，**且仍要维护两套渲染代码**
- WebView → **一份代码全平台**，模型按需下载（不进安装包，App 体积几乎不增），
  未来鸿蒙/小程序也能复用同一份

**代价（必须实测）**：WebView 的 3D 性能弱于原生。但本场景只有
**一个角色 + 简单场景 + 口型动画**，负载很轻，大概率可接受——
**这正是 §3 spike 要验证的第一件事。**

### 2.2 体积：模型不要打进安装包

- Ready Player Me 的 GLB 约 **10–20MB**，自带 **ARKit 52 blendshapes**（口型精度的基础）
- **按需从 CDN 下载 + 本地缓存**，不进 App 安装包
- 这样安装包体积几乎不受影响，也符合"体积不大、不占内存"的要求

### 2.3 ⚠️ 口型同步：这里有一个**没人提过的关键矛盾**

Oculus Lipsync 停更后（§0.1），viseme 从哪来？有两条路，**而这条选择会反过来
决定对话层的方案**——这是那份建议完全没有触及、但会决定成败的地方：

| | 路线甲：TTS 提供 viseme 时间戳 | 路线乙：客户端音频分析 |
|---|---|---|
| 怎么做 | Azure Speech SDK 直接输出**带时间戳的 viseme 事件**（支持德/英/中） | 浏览器 AudioWorklet 实时分析音频振幅/频谱推断口型 |
| 口型精度 | **高**（音素级对齐） | 中等（近似） |
| 多语言 | **德/英/中都覆盖** | 与语言无关（但也更粗糙） |
| **对对话层的约束** | **必须用级联管线 ASR→LLM→TTS**（要能控制 TTS） | **可配原生语音到语音**（Gemini Live / OpenAI Realtime） |

**这就是核心矛盾**：

- **原生语音到语音**（07 号文档推荐，~380ms、barge-in 好）**只吐音频，不给音素时间戳**
  → 口型只能走路线乙（近似）
- **级联管线**能拿到完美 viseme（路线甲）→ **但延迟更高、打断更难做**

**建议：优先保对话质量，口型用路线乙。**

理由回到 07 号文档 §0 的判断——**面试产品的核心是"对话像不像真人"，不是"口型准到帧"**。
用户能容忍口型稍微近似，不能容忍面试官反应迟钝、打断不了。
而且 Speak / Hi Echo 那类产品给人的"流畅感"，主要来自低延迟和自然打断，不是口型精度。

**但这个判断需要用 spike 实测验证**——如果实测发现音频分析出的口型明显"对不上嘴"、
产生恐怖谷效果，则回退到级联管线（牺牲一些延迟换口型精度）。**两条路都要在 spike 里试。**

### 2.4 关于"Speak / Hi Echo 是怎么做的"

那份建议说它们用级联管线（ASR→LLM→TTS）+ 客户端 viseme 驱动，**这个描述与公开信息一致**
（[Speak 工程博客](https://speak.com/) 提到其语音 agent 平台跑在自建 Kubernetes 集群上）。

但要注意两点：
1. **它们是英语口语教育产品，不是面试产品**——口语教学需要精确的发音口型反馈，
   所以更依赖 TTS 音素时间戳；面试场景对口型精度的要求低于对话真实感
2. **它们自建了 Kubernetes 集群**——这是有规模后的选择，早期直接抄它们的架构是过度设计

---

## 3. 必须先做的 Spike（1-3 天，不做完不要排正式开发）

按风险从高到低，**任何一条不通都会推翻上面的架构**：

| # | 验证什么 | 不通的后果 |
|---|---|---|
| **S1** | **WebView 里跑 Three.js 3D 头像，在中低端真机上的帧率与发热** | §2.1 的"一份实现全平台"不成立，被迫做原生渲染或降级 2D |
| **S2** | **音频分析驱动的口型（路线乙）看起来能不能接受**（德/英/中各测） | 被迫改用级联管线，对话层方案（07 号文档）要重选 |
| **S3** | Gemini Live 实际延迟与打断体验（真实网络，非 demo） | 对话层换 OpenAI Realtime，成本上升 32 倍，定价要重算 |
| **S4** | `@fastify/oauth2` + `expo-auth-session` 打通一家（建议先 Google） | OAuth 架构要重新设计 |

**S1 和 S2 建议合并成一个 spike**：做一个最小页面，加载 RPM 模型 + 播一段德语/中文 TTS 音频，
在真机 WebView 里看效果。这一个 spike 能同时回答"性能行不行"和"口型像不像"。

## 4. 需要产品侧拍板（工程无法代决）

1. **数字人成本 vs 定价冲突**——见 [`07`](07-DIGITAL-HUMAN-INTERVIEWER-ARCHITECTURE.md) §4，**这条最紧急**
2. **OAuth 第一批做哪几家**——建议 Apple + Google + LinkedIn + GitHub；XING 视德国市场投入
3. **是否放弃 Facebook/X**——建议放弃，理由见 §1.2
4. **发信服务选型**（Resend / Postmark / 自建 SMTP）——影响邮件验证落地

---
*作者：Claude · 2026-08-02 · 对收到的第三方建议逐条核实后写成，核实来源见文中链接*
