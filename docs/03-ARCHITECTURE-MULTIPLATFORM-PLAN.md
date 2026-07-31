# 架构与多端扩展方案（2026-07）

> 承接 [01-REQUIREMENTS-AND-AUDIT.md](01-REQUIREMENTS-AND-AUDIT.md)（现状审计）与
> [02-COMPETITOR-ALGORITHM-RESEARCH.md](02-COMPETITOR-ALGORITHM-RESEARCH.md)（算法依据）。
>
> **⚠️ 本文档写于代码实现之前，是规划稿。Phase 0-3 现已全部执行完毕**，
> 实际落地情况与本文档规划有出入的地方，**以 [01 号文档](01-REQUIREMENTS-AND-AUDIT.md) §3 的
> 缺口状态和 [04 号文档](04-DEPLOYMENT-AND-DISTRIBUTION.md) 的真实就绪度为准**。
> 本文档保留原样作为决策依据记录（为什么这么排期、为什么选这个技术方案）。
> 主要出入：§3 的 i18n 框架迁移（next-intl/i18next）**未执行**，只做了字典去重；
> §6 提到的 Web 组件测试**做不了**，原因见 01 号文档 §3 第 12 条。

## 1. Harness Engineering 基础架构

用户要求"以 harness engineering 为基础框架"。结论与 steueraiagent 项目的既有决策一致：
**这里的 harness 指开发协作纪律（Claude Code Agent Harness：CLAUDE.md + 文档地图 + 统一验证入口
+ hooks/skills），不是要在应用运行时引入一个新的 agent 编排框架**。本项目目前这套东西完全没有
（对比 steueraiagent 已有 `.claude/settings.json` hooks、`/verify` skill、`/e2e-bank` skill），
本轮已建立：
- 项目根目录 [CLAUDE.md](../CLAUDE.md)：定位说明 + 工程铁律 + 文档地图（见 04 号任务产出）
- `docs/` 文档体系（本三份文档）

**尚未建立、需要后续排期**（依赖 §2 Phase 0 的单测框架落地）：
- `npm run verify`（typecheck → lint → test）统一入口——当前 `backend`/`apps/web` 都没有配置
  单测框架，这一步要等 Vitest 接入后才有意义
- `.claude/settings.json` 的 BOM-guard 等 hooks——本项目目前没有观察到 steueraiagent 那样的
  Windows BOM 问题，暂不需要照搬，等实际遇到再加，避免"为了对齐另一个项目而引入不需要的复杂度"

## 2. 排期优先级——核心结论：移动端功能对齐先于多端打包

[01 号文档]的审计发现移动端事实上只有一个欢迎页。这是本方案最重要的一条结论：

> **"多端打包"打包的是"功能"，不是"壳"。在 Expo/React Native 代码里还没有认证、档案、职位、
> 题库、面试任何一个核心模块之前，去做 HarmonyOS/微信小程序适配没有意义——那是在给一个空壳
> 多套几层包装。**

建议排期（Phase 0 → 3，不建议打破顺序）：

```
Phase 0（基础设施，阻塞后续一切）：
  - git init + 首次提交（版本控制缺失是当前最高风险单点，建议第一时间做，本文档不代为执行）
  - 引入 Vitest：backend 算法类单测（评分/匹配度/间隔重复调度）+ web 组件测试
  - analysis.ts 接入 embed()（02 号文档 §3a）
  - 简历 PDF 上传端点补全（01 号文档缺口 #6，multipart 已注册，只差路由）

Phase 1（移动端功能对齐 Web，这是"多端"的真正前提）：
  - Expo 端补齐：登录/注册、档案编辑、职位列表/详情、题库刷题、虚拟面试五大模块
  - 复用 packages/shared 的类型定义（已经存在，是好的架构基础，继续用）
  - i18n 迁移到统一框架（见 §3），确保移动端不再硬编码英文

Phase 2（推送 + 算法加固）：
  - 推送通知（见 §5），建立在"功能完整的移动端"之上才有意义（现在推送了用户点开也没东西可用）
  - 02 号文档 §3b/3c/3d 的算法改造（STAR 拆分、语音确定性指标、间隔重复调度）

Phase 3（多端分发 + Banner/Slider + 全面测试收尾）：
  - Android/iOS 应用商店上架（Expo EAS Build）
  - 鸿蒙 NEXT（见 §2.1）
  - 微信小程序可行性推进（见 §2.2，结论与 steueraiagent 项目不同）
  - Landing page Banner/Slider 重做（见 §4）
  - 测试收尾（见 §6）
```

### 2.1 鸿蒙 NEXT：路径与 steueraiagent 项目不同，这里有更优选项

steueraiagent 项目的移动端是 Capacitor（WebView 套壳），鸿蒙适配只能走 `uni-app x`
（Vue 语法重写，零代码复用）。**本项目移动端是原生 React Native（Expo），情况完全不同**：
2026 年 Huawei 与 Software Mansion（React Native 生态知名团队，React Native New Architecture
的核心贡献者之一）官方合作推出了 **React Native OpenHarmony (RNOH)**——让现有 React Native
代码可以直接跑在 HarmonyOS NEXT / OpenHarmony 设备上，无需换语法重写。截至 2026 年初，
OpenHarmony 生态已有超过 1000 万注册开发者、35 万+ 应用。

**含义**：本项目的鸿蒙适配大概率**不需要**像 steueraiagent 那样另起一套 uni-app x/Vue 实现，
应该优先评估 RNOH 直接复用现有 Expo/RN 代码库。**需要先做的验证 spike**（技术不确定性，
不适合直接排入正式开发）：
1. Expo 的托管工作流（managed workflow）依赖 Expo Go，而 RNOH 需要"裸工作流"（bare workflow，
   即 `expo prebuild`）才能接入自定义原生平台——需要先验证 `expo prebuild` 产出的原生工程
   接入 RNOH 工具链是否顺畅，这一步官方文档/社区案例截至调研时还不算成熟，需要实测
2. `expo-speech`/`expo-av`（本项目移动端语音能力的基础）在 RNOH 运行时下是否有对应实现或
   替代方案，需要逐个依赖核实
3. 建议先起一个最小 spike（跑通一个页面 + 一次真实 API 调用），确认后再铺开，
   与 steueraiagent 项目"先 spike 再铺开"的方法论一致

### 2.2 微信小程序：合规门槛一样，但市场信号明显更强，不建议直接归为"暂缓"

ICP 备案要求（服务器域名必须由中国大陆法律实体备案）是微信平台规则，**与产品品类无关**，
这一点和 steueraiagent 项目调研的结论一致，是硬约束。但市场调研结果不同：

- steueraiagent（德国报税）：目标用户是在德华人，绝对规模约 16-21 万人，且"用微信报税"
  没有既有心智
- 本项目（面试陪练）：中国求职市场对 AI 陪练工具的需求在校招季**明确验证**——牛客网、
  智联校园等平台已经在做同类功能，**智联校园本身就是一个微信小程序**，证明"在微信小程序里
  做模拟面试"这件事本身有成熟先例和用户心智，不是要教育市场

**建议结论**：与 steueraiagent 的"暂缓，仅存档"不同，本项目应该**积极评估 ICP 备案路径**
（在中国大陆注册实体 / 找可信合作方代为备案），因为如果备案问题能解决，微信小程序在这个赛道
是一个已验证、值得投入的渠道，而不是聊胜于无的长尾场景。此结论仍然需要产品/公司层面对
"是否值得为此注册中国实体或寻找合作方"做决策——工程侧无法替你决定，但**不建议现在就把它归档
为不排期**，与另一个项目做区别对待。
技术选型：若走小程序原生路线，与现有 React Native 代码零复用；`uni-app` 系列（Vue 语法）
理论上可以同时覆盖微信小程序和鸿蒙（如果 §2.1 的 RNOH 路线验证不顺利的话），可以作为备选，
但优先级低于先验证 RNOH。

## 3. i18n 重做方案

现状（[01 号文档]缺口 #4）：Web 端是手写字典（约 45 个 key，覆盖不全），移动端完全没接入，
中文/德语用户在移动端等于用不了。

建议：
- **Web**：迁移到 `next-intl`（与 steueraiagent 项目技术选型一致，成熟度高，Next.js 官方生态
  第一梯队），文案抽到 `messages/{en,de,zh}.json`，覆盖率要求 100%（不能有硬编码字符串漏网）
- **移动端**：`expo-localization` 检测系统语言 + `i18next`/`react-i18next`（Expo 生态最常见组合），
  文案来源与 Web 的 `messages/*.json` **共享同一份翻译内容**（可以是 `packages/shared` 下新增
  一个 `packages/shared/locales/` 目录，Web 和移动端都从这里读取，避免同一句话在两处分别翻译、
  后续必然出现不一致）
- 三语覆盖范围：DE/EN/ZH 三语一等公民（与用户本轮指令一致，不像 steueraiagent 那样保留 14
  语言基础设施——本项目目前只需要三语，不建议现在就为未扩展语言过度设计）

## 4. Banner/Slider 设计方案（基于 02 号文档 §5 的 UX 研究）

**不做**传统无脑自动轮播首屏（NN/g 数据：轮播 2+ 的内容互动率不到 0.5%，且存在 banner
blindness）。具体设计：

1. **首屏 Hero 保持现有静态设计**（`apps/web/src/app/page.tsx` 现状已经是静态大字号 Hero +
   CTA，这个决策本身是对的，不需要为了"加 Banner"而倒退成自动轮播）
2. 如果要展示"应用特色"（多语言、AI 面试官、900+ 题库等卖点），做成**用户手动控制、默认不自动播放
   的横向卡片/Tab 切换组件**，而不是定时自动轮播——参照现有 `feature cards` 区块的静态网格布局
   思路扩展，保留 SEO/无障碍友好性
3. 如果产品侧坚持要自动播放的效果（比如展示用户评价/成功案例的社会认同区块），必须满足：
   - 遵循 NN/g 的"每 3 词 1 秒"节奏，不能是常见的无脑 3-5 秒轮播
   - 支持 `prefers-reduced-motion`，用户系统设置了减少动效时默认关闭自动播放
   - hover/touch 时暂停，键盘可达（`role="region" aria-roledescription="carousel"`，
     可通过左右方向键手动切换）
   - 首屏主 CTA（"Start Free"）不能被塞进轮播的某一页里——CTA 必须始终可见，
     不依赖用户等到轮播转到对应那一页
4. 移动端（Expo）如果做同类展示，`react-native-reanimated` carousel 组件需要遵循同样的
   节奏/可关闭原则，不要因为移动端屏幕小就更激进地自动轮播

## 5. 推送通知架构

现状：完全没有（[01 号文档]缺口）。技术选型上，本项目移动端是 **Expo**，这比 steueraiagent
项目（Capacitor，需要自己手撸 FCM/APNs 集成）简单得多——Expo 自带
`expo-notifications`，统一管理 iOS/Android 的推送凭据注册，不需要分别对接 FCM Admin SDK 和
APNs。Web 端仍需要独立的 `web-push`（VAPID）路径（Expo 的推送服务只覆盖它自己打包的 App）。

**触发点设计**（依据 02 号文档 §4 的行为经济学研究——提醒要贴着"用户当下能行动"的时刻，
而不是固定时间群发）：
| 触发事件 | 后端现有信号 | 提醒内容方向 |
|---|---|---|
| 免费用户每周面试额度重置 | `WeeklyInterviewCount` 已有模型 | "本周免费面试次数已重置，现在就练一次？" |
| 题库连续打卡（streak）临近中断 | 需要新增 streak 统计（`QuizAnswer.answeredAt` 已有时间戳，可推导） | "再不练就要断掉连续记录了" |
| 职位匹配分析生成完毕 | `CandidateAssessment.generatedAt` 已有 | 分析是异步生成还是同步？需要先核实 `jobs.ts` 的实现方式，若异步才需要这条推送 |
| 面试反馈生成完毕 | `InterviewSession.completedAt`/`finalFeedback` 已有 | 同上，需核实是否异步生成 |

**实现前提**：Prisma 需要新增 `PushSubscription`/`ExpoPushToken` 模型存储设备推送凭据，
调度需要 cron（Vercel Cron 或自建，具体形态取决于部署选型，本文档不代为决定）。

## 6. 测试策略

现状：Playwright E2E 覆盖交互流程（7 个 spec，不错的基础），**完全没有单元测试**。

建议分层：
- **单元测试（Vitest，新增）**：所有"确定性算法"必须有单测钉住边界情况——
  02 号文档提出的 WPM 计算、填充词计数、cosine similarity 匹配度、SM-2/FSRS 间隔重复调度，
  这些都是纯函数，适合用固定 fixture 写单测，不依赖真实 LLM 调用
- **契约测试**：涉及 LLM 调用的部分（resume 解析、面试提问生成、反馈生成），用 mock 的
  AI provider 验证"给定输入格式，输出是否符合约定的 JSON schema"，不测 LLM 生成内容质量本身
- **算法准确度基线测试**（类比 steueraiagent 项目的 `/e2e-bank` 精确率门禁）：
  建议为简历-职位匹配度建一个小规模人工标注的 fixture 集（比如 10-20 组"简历+职位"人工打分），
  跑新的匹配算法（02 号文档 §3a）看排序是否与人工判断大致一致——这是防止"改了算法但没人知道
  有没有变得更准"的关键护栏
- **保留并扩展现有 Playwright E2E**：新增移动端功能对齐（Phase 1）后，`07-mobile-a11y.spec.ts`
  这类无障碍测试需要覆盖新增的移动端页面

## 7. 文档地图（本项目起点）

| 文档 | 用途 |
|---|---|
| [../CLAUDE.md](../CLAUDE.md) | 项目指南：定位、工程铁律、文档地图入口 |
| `docs/01-REQUIREMENTS-AND-AUDIT.md` | 需求 SSOT + 代码现状审计 |
| `docs/02-COMPETITOR-ALGORITHM-RESEARCH.md` | 竞品与核心算法调研 |
| `docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md` | 本文档：架构与多端扩展方案 |

---
*作者：Claude · 2026-07*
