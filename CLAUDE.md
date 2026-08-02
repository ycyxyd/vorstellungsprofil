# InterviewAce — 项目指南（2026-07 首次建档）

> ## 🚨 本项目是真实要上线的商业产品（2026-08-02 产品负责人确认）
>
> **不是原型、不是演示、不是练习。** 所有代码按可直接上生产的标准写：
> 真实的服务集成、真实的错误处理、真实的安全与合规、真实的成本核算。
>
> 具体要求：
> - **安全不能"以后再补"**：认证/鉴权/输入校验/速率限制/密钥管理从第一版就要对
> - **错误语义要对**：客户端输入错误必须 4xx，不能报 500（本项目曾因此踩坑，见 05 号文档 §2）
> - **GDPR**：简历、面试录音、社交档案抓取结果都是个人数据，新功能先确认保留期限与删除路径
> - **成本先于代码**：接入按量计费服务（LLM/语音/**数字人**）前必须先算单用户成本并与定价对账。
>   **当前已发现一个此类冲突，见 [`docs/07`](docs/07-DIGITAL-HUMAN-INTERVIEWER-ARCHITECTURE.md) §4**
> - **诚实汇报**：`tsc` 通过 ≠ 能跑。声称可用前必须实际运行；做不到就写"未验证"并说明原因
>
> 开始任何工作前请先读：
> 1. 需求 SSOT + 代码现状审计：[`docs/01-REQUIREMENTS-AND-AUDIT.md`](docs/01-REQUIREMENTS-AND-AUDIT.md)
> 2. 竞品与核心算法调研：[`docs/02-COMPETITOR-ALGORITHM-RESEARCH.md`](docs/02-COMPETITOR-ALGORITHM-RESEARCH.md)
> 3. 架构与多端扩展方案：[`docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md`](docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md)
> 4. 部署与分发就绪度：[`docs/04-DEPLOYMENT-AND-DISTRIBUTION.md`](docs/04-DEPLOYMENT-AND-DISTRIBUTION.md)

## 项目定位

面向求职者的 AI 面试教练平台：上传简历/关联社交档案 → 设定目标职位 → AI 分析匹配度与差距 →
题库刷题（AI 评分）→ 多角色多轮次虚拟面试模拟 → 结构化反馈报告。三语（DE/EN/ZH），
Web 优先，移动端（Expo）功能目前落后于 Web，详见 01 号文档。

## 诚实的现状（2026-07 首次审计结论）

- 后端/Web 相对成熟：认证、档案、职位分析、题库、虚拟面试链路均为真实实现（真实 Claude/Ollama
  AI 调用、真实爬虫、真实 bcrypt+JWT），**没有发现 mock/dummy 数据接入用户链路**。
- 🟢 移动端（Expo/RN）核心五模块已实现（2026-07 Phase 1）：认证、Dashboard、Profile、Jobs、Quiz、Interview，`tsc --noEmit` 全量清零。**未在真机/模拟器实测**（本环境无 iOS/Android 模拟器），无 App 图标资产，无 PDF 上传（Web 有）。
- 🟢 Git 版本控制：已 `git init` + 首次提交（2026-07 Phase 0）。
- 🟡 单元测试：Vitest 已接入 `backend`/`apps/web`，49 个真实用例（`npm run verify` 跑 typecheck + 全部单测）；Playwright E2E（7 个 spec）未在本轮重新验证。
- 🟡 i18n 字典已去重到 `packages/shared`（2026-07 Phase 1），但移动端全部新页面仍是英文硬编码、未接入 `t()`——字典覆盖面也不够。这是明确的后续待办，不要误以为已解决。
- 🟢 `embed()` 已接入：简历-职位匹配度改为 embedding 相似度 + 关键词覆盖率的确定性计算，LLM 只写叙述（2026-07 Phase 0）。
- 🟢 简历 PDF 上传端点已补全（`POST /api/profile/resume/upload`，2026-07 Phase 0，仅 Web 已接线）。
- 🟢 算法加固（2026-07 Phase 2）：面试答题时长/填充词改为确定性计算（不再让 LLM"估计"）、
  STAR 拆成 8 项 rubric（分数由 rubric 推导）、题库接入 SM-2 间隔重复调度。
- 🟢 推送通知（2026-07 Phase 2）：Expo（移动）+ Web Push（VAPID）双通道，未配置真实凭据时
  返回 503 + 配置指引，**不伪造成功**。
- 🔴 **monorepo 内 React 18（移动端/RN）与 React 19（Web）并存**，导致 Web 组件测试无法渲染、
  `apps/web` 的 `tsc --noEmit` 稳定报一个 `Toast.tsx` 已知错误。**这不是新回归**，
  根因分析与已尝试过的修复见 01 号文档 §3 第 12 条。因此 `npm run verify` 的 typecheck
  只覆盖 `backend` 和 `apps/mobile`。
- 完整清单见 [`docs/01-REQUIREMENTS-AND-AUDIT.md`](docs/01-REQUIREMENTS-AND-AUDIT.md) §3。

## 核心技术栈

- **Web**: Next.js 15 + React 19 + TypeScript + Tailwind + Zustand + react-hook-form + Framer Motion
- **移动端**: Expo 51 + React Native 0.74 + `expo-router`（文件路由）+ Zustand（`expo-secure-store` 持久化）——
  2026-07 Phase 1 起核心功能与 Web 对齐，见上
- **后端**: Fastify 4 + Prisma（当前 SQLite，`.env.example` 示例值是 Postgres——生产库选型待拍板）
- **AI**: 双 Provider 抽象（`AI_PROVIDER=claude|ollama`），Claude API 或本地 Ollama
  `qwen3.6:27b`（中文走 `OLLAMA_ZH_MODEL`，德/英走 `OLLAMA_DEFAULT_MODEL`），
  embedding 走 `nomic-embed-text`（已声明未接线，见 01 号文档）
- **支付**: Stripe（依赖已装，webhook/checkout 路由是否已接线需核实）
- **共享类型**: `packages/shared`，Web/移动端/后端共用 TypeScript 类型定义；i18n 字典也已移到这里
  统一共享（`packages/shared/src/i18n.ts`，Web 端重新导出），移动端页面尚未接入实际调用（见上）

## 开发环境

```bash
npm install              # 根目录 workspace 安装
npm run verify            # 标准验证入口：typecheck(backend+mobile) → 全部单测。提交前必跑
npm run dev               # 并发启动 backend(:4000) + web(:3000)
npm run dev:mobile        # Expo
npm run db:push           # Prisma db push（当前 SQLite）
npx playwright test       # E2E（配置见 playwright.config.ts）
```

环境变量见 `.env.example`：`AI_PROVIDER`、`OLLAMA_*`、`ANTHROPIC_API_KEY`、`DATABASE_URL`、
`STRIPE_*`、免费额度（`FREE_VIRTUAL_INTERVIEWS_PER_WEEK`/`FREE_QUIZ_QUESTIONS_LIMIT`）。

## 工程铁律

1. 不允许向用户链路交付 mock/dummy 实现——功能依赖外部服务时用真实 SDK/API + 环境变量配置，
   配置缺失给出明确指引而非伪造成功流程（与全局规则一致）。
2. 禁止重复实现：装新依赖/新技术栈前先查 `packages/shared` 和现有 service 是否已有同类能力
   （例如 `AIProvider.embed()` 已存在，不要在别处再造一个 embedding 调用）。
3. 涉及 AI 打分/匹配度的改动，优先用确定性计算兜底关键指标，LLM 只做定性叙述——
   参照 [`docs/02-COMPETITOR-ALGORITHM-RESEARCH.md`](docs/02-COMPETITOR-ALGORITHM-RESEARCH.md) §3
   的具体改造方向，不要退回"让 LLM 自由发挥打一个数字"的模式。
4. 面试反馈类文案避免使用真实招聘黑话（如 `strong_hire`/`no_hire`）时不加"这是练习反馈"的
   免责声明，防止用户误认为是真实雇主判断。
5. GDPR：简历文本、社交档案抓取结果属于个人数据，新增功能前确认数据保留期限/删除路径，
   爬虫功能（`scraper.ts`）注意目标站点服务条款（LinkedIn 等明确禁止未授权抓取）。

## 当前工作状态（2026-07）

- Git 仓库已建立（`master` 分支，首次提交 `7af1d44`）。
- Phase 0（基础设施）进行中，已完成：
  - `git init` + 首次提交
  - Vitest 接入 `backend`/`apps/web`（`npm run test` 跑两个 workspace）
  - `services/analysis.ts` 接入 `embed()`：匹配分数改为 embedding 相似度 + 关键词覆盖率的确定性计算
  - 新增 `POST /api/profile/resume/upload`（PDF 上传，复用既有解析入库逻辑）
  - 顺带修复两处发现的既存 bug：`backend/tsconfig.json` 的 `include`/`rootDir` 冲突（阻塞 `tsc` 正常运行）、`analysis.ts` 里一个从未导出过的死 `UserProfile` 类型导入
- Phase 0：已完成（见上）。
- Phase 1（移动端功能对齐 Web）：核心已完成——
  - 从零搭建 Expo 启动配置（`app.json`/`babel.config.js`/`tsconfig.json`），`expo-router` 文件路由，
    删除了此前不完整/冲突的 `src/navigation`+`src/screens` 脚手架
  - `src/lib/api.ts`/`store.ts`：与 Web 完全一致的 API 契约，`expo-secure-store` 做 token 持久化
  - 五大模块全部落地：`app/login.tsx`/`register.tsx`、`(app)/dashboard.tsx`、`(app)/profile.tsx`、
    `(app)/jobs/{index,new,[id]}.tsx`、`(app)/quiz.tsx`、`(app)/interview/{index,[id]}.tsx`
  - i18n 字典去重到 `packages/shared/src/i18n.ts`（见上，移动端页面尚未接入）
  - `tsc --noEmit` 全量清零
  - **未做**：真机/模拟器运行验证（环境无模拟器）、简历 PDF 上传（需要新依赖 `expo-document-picker`）、
    App 图标/启动图资产、`onboarding` 引导页、移动端 i18n 实际接入
- Phase 2（推送 + 算法加固）：已完成——
  - `lib/interview-metrics.ts`：答题时长从真实 `ConversationTurn` 时间戳算（旧 prompt 让 LLM"估计"
    秒数，它根本没有这个信息）；填充词按语言规则统计（注意 JS 的 `\b` 只认 ASCII，德语 `ähm`
    需要显式 lookaround，中文用子串匹配）
  - STAR 拆成 8 项布尔 rubric，`starMethodUsage` 由 rubric 推导；Web/移动端结果页都已展示拆解
  - `lib/spaced-repetition.ts`：SM-2 调度；新增 `QuestionReviewState`（按 user+question 建模，
    因为公开题库多人共用，各自的复习进度必须独立）；随机模式改为"到期→未做过→未到期"排序
  - 推送：`PushSubscription` 模型 + `services/push.ts`（Expo/Web 双通道、自动清理失效端点）
    + `services/notifications.ts`（4 个触发点）+ `routes/notifications.ts`
    （订阅/退订/状态 + 受 `NOTIFICATIONS_CRON_SECRET` 保护的调度入口）
- Phase 3（分发就绪 + Banner/Slider + 收尾）：已完成——
  - `FeatureShowcase`：按 NN/g 研究做成**手动切换的 Tab 展示，默认不自动播放**
    （自动轮播第 2 页之后互动率 <0.5%，且会造成 banner blindness）；开启自动播放时
    遵循 prefers-reduced-motion、hover 暂停、每 3 词 1 秒节奏；完整 WAI-ARIA tabs 语义
  - `apps/mobile/eas.json` + `app.json` 补全（Android `POST_NOTIFICATIONS` 权限、iOS 加密声明、
    notifications/secure-store 插件）
  - 面试反馈补上"这是练习反馈，不代表真实雇主判断"免责说明（Web + 移动端）
  - 新增 `npm run verify` 统一验证入口
- **下一步建议**（按优先级）：
  1. **真机/模拟器实测移动端**——这是最大的未验证风险，五大模块从未真正运行过
  2. 解决 React 18/19 冲突（见"诚实的现状"最后一条），否则 Web 组件测试一直做不了
  3. 移动端 i18n 接入 + 扩充共享字典（三语是产品承诺，目前移动端只有英文）
  4. 上线前清单见 [`docs/04-DEPLOYMENT-AND-DISTRIBUTION.md`](docs/04-DEPLOYMENT-AND-DISTRIBUTION.md) §6

## 文档地图

| 文档 | 用途 |
|---|---|
| `docs/01-REQUIREMENTS-AND-AUDIT.md` | 需求 SSOT + 代码现状审计（含 12 项缺口的解决状态） |
| `docs/02-COMPETITOR-ALGORITHM-RESEARCH.md` | 竞品与核心算法调研（含理论依据：结构化面试效度、间隔重复、NN/g 轮播研究等） |
| `docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md` | 架构、多端扩展（含鸿蒙 RNOH/微信小程序结论）、推送、i18n、Banner/Slider、测试策略 |
| `docs/04-DEPLOYMENT-AND-DISTRIBUTION.md` | 部署与分发：各平台真实就绪度、必须由人完成的账号/资产/决策、上线检查清单 |
| `docs/05-TEST-REPORT-2026-07.md` | 全面测试报告：对真实运行实例的测试结果、发现的 2 个缺陷及根因、**明确的未验证清单** |
| `docs/06-LOCAL-TESTING-GUIDE.md` | **本地怎么跑起来**：Web/Android 模拟器/iOS(Mac)/真机 Expo Go 的分步操作；鸿蒙与小程序为何"现在没东西可测" |
| `docs/07-DIGITAL-HUMAN-INTERVIEWER-ARCHITECTURE.md` | **数字人面试官选型决策**：对话层(Gemini Live/OpenAI Realtime) vs 形象层(客户端3D/云端/自建GPU)三条路线、**成本测算与定价冲突（§4 必读）**、执行顺序 |
| `docs/08-OAUTH-AND-CLIENT-AVATAR-ARCHITECTURE.md` | **OAuth 选型**（为何必须放 Fastify 而非 Auth.js；Apple 强制、LinkedIn 战略级、不建议 Facebook）+ **客户端 3D 数字人**（一份 Web 实现 + WebView 复用；口型与对话层的关键矛盾）+ **4 个必做 Spike** |
| `docs/09-SPIKE-S1-S2-RESULTS.md` | **Spike S1+S2 操作说明与判定标准**：`/spike/avatar` 怎么跑、真机上记录什么、结论如何决定后续架构。**代码已就绪，结论待真机验证** |
| `docs/10-AVATAR-SOLUTION-LANDSCAPE.md` | **数字人方案全景调研**：按「素材/渲染/口型/服务端生成」四层拆解所有可选方案（VRM/Avaturn/Live2D/MuseTalk/Audio2Face/DUIX 等）、许可与成本对比。**含一条关键情报：Ready Player Me 已于 2026-01-31 关停，网上大量教程已失效** |

---
**Maintained by**: AI Development Team · Last updated: 2026-07
