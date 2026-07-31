# InterviewAce — 需求整理与代码现状审计（2026-07 首次建档）

> 本文档是本项目的**需求单一权威来源（SSOT）**首个版本。此前项目没有任何 `CLAUDE.md`、`docs/`
> 或需求文档，也没有初始化 Git 仓库——本文档由代码逆向整理而成（读取 `backend/prisma/schema.prisma`、
> 全部路由/服务/前端页面），并非转录自产品负责人笔记，如有偏差以产品负责人当面澄清为准。

## 0. 项目定位（从代码反推）

`package.json` 中 `name: "interviewace"`。产品定位：面向求职者的 **AI 求职面试教练**平台——
上传简历/关联社交档案 → 设定目标职位 → AI 分析匹配度与差距 → 题库刷题（AI 评分）→
多角色多轮次虚拟面试模拟 → 结构化反馈报告。Web 优先，同时有 Expo 移动端骨架。
三语支持：英语（默认）、德语、中文（`User.language` 字段 + 各 AI 服务的 langMap 分支）。

## 1. 功能清单（现状 = 已实现，非规划）

| 模块 | 后端实现 | 前端实现 | 说明 |
|---|---|---|---|
| 注册/登录 | `routes/auth.ts`，bcrypt(cost 12) + JWT(30d) + Zod 校验 | `(auth)/login`、`(auth)/register` | 真实实现，无占位符 |
| 用户档案 | `routes/profile.ts`：简历文本解析（LLM 抽取 skills/experience/education/languages）、社交链接导入（LinkedIn/Xing/Facebook/个人网站，爬取+LLM 结构化） | `app/profile` | 真实实现；**但简历只接受粘贴文本，无文件上传端点**（见 §3） |
| 目标职位（Job Target） | `routes/jobs.ts`：职位描述+公司信息（可从 URL 爬取）、AI 生成匹配度评估（`CandidateAssessment`）、AI 生成题库（`InterviewQuestion`） | `app/jobs`、`jobs/new`、`jobs/[id]` | 真实实现 |
| 题库刷题（Quiz） | `routes/quiz.ts`：随机/顺序模式、AI 单题评分（0-10）+反馈、免费额度 100 题 | `app/quiz` | 真实实现；评分是每次单独 LLM 调用，无缓存/去重成本控制 |
| 虚拟面试 | `routes/interview.ts` + `services/interview-engine.ts`：多角色人格 Prompt（HR/用人经理/技术负责人/领域专家/CEO）、多轮次、Transcript 记录、结束后 LLM 生成综合反馈（STAR 使用度/语言/时间管理/推荐结论） | `app/interview`、`interview/[id]` | 真实实现，是产品核心差异化功能 |
| 付费/免费墙 | `middleware/auth.ts` 的 `checkFreeInterviewLimit`/`incrementInterviewCount`；`FREE_QUIZ_QUESTIONS_LIMIT`/`FREE_VIRTUAL_INTERVIEWS_PER_WEEK` 环境变量 | `app/upgrade` | 真实实现，Stripe SDK 已接入依赖（`stripe` in backend package.json），未读到实际 webhook/checkout 路由代码，需核实是否已接线 |
| AI Provider 抽象 | `services/ai/{provider,claude,ollama,index}.ts`：Claude API 或本地 Ollama（`qwen3.6:27b`，中文用 `OLLAMA_ZH_MODEL`，德/英用 `OLLAMA_DEFAULT_MODEL`），`AI_PROVIDER` 环境变量切换 | — | 真实实现，无 mock；`embed()` 接口已定义在 `AIProvider` 类型中，但**当前没有任何业务代码调用它**（见 §3） |
| 移动端 | `apps/mobile`：Expo 51 + React Navigation + `expo-speech`/`expo-av`（语音能力依赖已装） | 仅 `HomeScreen.tsx` 一个屏幕 | **严重缺口**，见 §3 第一条 |
| E2E 测试 | Playwright，`e2e/01-auth.spec.ts` ~ `07-mobile-a11y.spec.ts`，共 7 个 spec 覆盖 auth/profile/jobs/quiz/interview/freemium/移动端无障碍 | — | 已有的测试纪律值得保留，见 §3 |

## 2. 数据模型要点（`schema.prisma`）

- `User` → `UserProfile`(1:1) / `JobTarget`(1:n) / `QuizSession` / `InterviewSession` / `WeeklyInterviewCount`
- `JobTarget` → `CandidateAssessment`(1:1，AI 匹配分析结果) / `InterviewQuestion`(1:n，AI 生成题库)
- `InterviewQuestion` 已经有 `timesAnswered`/`timesCorrect` 字段——为间隔重复算法预留了统计基础，但当前完全没用上（见 §3）
- `ConversationTurn`（`packages/shared/src/types/interview.ts`）已经有 `audioUrl`/`durationSeconds` 字段——为语音节奏/时长分析预留了数据结构，同样没用上
- 数据库当前是 **SQLite**（`backend/prisma/dev.db`），`.env.example` 里的 `DATABASE_URL` 却写的是 Postgres 连接串——`schema.prisma` 的 `provider = "sqlite"` 与 `.env.example` 的示例值不一致，需要在正式排期前拍板生产数据库选型（建议 Postgres，SQLite 不适合多端并发写入）

## 3. 诚实的现状缺口（按影响排序）

1. ~~**移动端事实上是空的**~~ **基本解决（2026-07 Phase 1）**：`apps/mobile` 此前甚至无法启动——`package.json` 声明 `main: "expo-router/entry"` 但没有 `app/` 目录、`app.json`、`babel.config.js`，是个不完整的脚手架。本轮已：
   - 补全 Expo 启动配置（`app.json`/`babel.config.js`/`tsconfig.json`），改用 `expo-router` 文件路由（原有的空 `src/navigation` + 单文件 `src/screens/HomeScreen.tsx` 已删除，避免两套导航范式并存）
   - 实现认证（登录/注册）、Dashboard、Profile（简历粘贴+社交链接导入）、Jobs（列表/新建/详情）、Quiz（刷题+测验模式）、Interview（创建向导+多轮对话+结果报告）——五大核心模块与 Web 的 API 契约逐一核对，字段名/端点完全一致
   - 新增 `src/lib/store.ts`：zustand + `expo-secure-store` 持久化适配器（SecureStore 读取是异步的，Web 版直接用 `localStorage` 同步读取的 `AuthGuard` 模式在这里不能直接照搬，改用 `persist.hasHydrated()`/`onFinishHydration` 官方 API）
   - `tsc --noEmit` 全量清零
   - **2026-07-31 补充：打包验证已通过**（`npm run bundle:check --workspace=apps/mobile`），
     产出 2.61 MB bundle + 10 个资源文件。这一步**揪出了 3 个类型检查完全查不到的致命缺失依赖**
     （`expo-notifications`/`expo-device` 声明了但没装、`expo-status-bar` 和 `expo-linking`
     是 `expo-router` 的必需 peer 依赖但没人声明）——**任何一个都会让 App 一启动就崩**。
     这坐实了一件事：**`tsc` 通过 ≠ 能跑**，它只验证类型，不验证包是否真的在磁盘上。
     已把 `bundle:check` 固化为 npm script，改依赖后应当跑一次。
   - **仍未做**（记录为后续待办）：真机/模拟器实际运行（本环境无模拟器，
     **打包能过只证明"构建期没问题"，不证明运行期 UI 正常**——渲染崩溃、布局错位、
     交互失效这类问题只有真跑起来才会暴露）、简历 PDF 文件上传（需要 `expo-document-picker`）、
     App 图标/启动图资源（`assets/` 为空，上架前必须补齐）、`onboarding` 引导页
   - 本机环境实测结论与上手步骤见 [`06-LOCAL-TESTING-GUIDE.md`](06-LOCAL-TESTING-GUIDE.md)
2. ~~**没有 Git 版本控制**~~ **已解决（2026-07 Phase 0）**：已 `git init` 并完成首次提交（`master` 分支）。
3. ~~**无单元测试**~~ **部分解决（2026-07 Phase 0）**：`backend`/`apps/web` 均已接入 Vitest。当前覆盖面：`lib/similarity.ts`（纯函数，10 个用例）+ `services/analysis.ts`（契约测试，mock AI provider，3 个用例）+ `lib/i18n.ts`（4 个用例）。仍然缺：题库/面试引擎的算法测试（因为对应算法本身还没做，见第 7/8 条）、Web 组件测试、Playwright E2E 未在本轮重新运行验证。
   **意外收获**：`apps/web` 此前从未跑过 `tsc --noEmit`（同样是"没有 verify 脚本"的后果），Phase 1 顺手跑了一次，
   揪出两个真实的既存 bug：(1) `onboarding/page.tsx` 从 `lucide-react` 导入了一个不存在的图标 `Skip`——
   已删除，该图标从未被实际渲染，是死代码，修复零风险。(2) `components/ui/Toast.tsx` 的
   `ToastContext.Provider` 报 `ReactNode` 类型自相矛盾。**Phase 2 已定位到真正根因（见下方第 12 条）**：
   这是 monorepo 里 React 18 / React 19 并存导致的类型解析冲突，不是 Toast.tsx 自身的问题。
   不影响运行时（Next.js 的 SWC 构建不做这层类型检查），纯粹是 `tsc --noEmit` 会报错。
4. **i18n 是硬编码字典，三端不一致** —— **部分解决，诚实说明**：字典本身已去重（2026-07 Phase 1），从 `apps/web/src/lib/i18n.ts` 移到 `packages/shared/src/i18n.ts`，Web 端改为从共享包重新导出。**但本轮新建的全部移动端页面（登录/注册/Dashboard/Profile/Jobs/Quiz/Interview 共 14 个文件）依旧是英文硬编码，没有接入这个字典**——覆盖面也不够（共享字典约 45 个 key，移动端新增的 Domain/面试官角色/优先级等文案完全没有对应 key）。也就是说本文档最初发现的"移动端完全不调用字典"这个根问题，在功能面扩大之后**仍然原样存在，规模更大了**。没有使用任何成熟 i18n 框架（next-intl/i18next）。**这是一项明确的后续工作，不建议在下一次会话里顺手补，需要专门排期**（先扩充共享字典覆盖面，再逐屏接入 `t()`），见 03 号文档 §3。
5. ~~**`embed()` 已定义未使用**~~ **已解决（2026-07 Phase 0）**：`services/analysis.ts` 的 `analyzeProfileForJob()` 已改为 embedding cosine similarity（60%）+ 规则化关键词覆盖率（40%）计算 `overallScore`，LLM 只负责叙述性文案（strengthSummary/gapSummary 等），不再自由发挥打分。新增 `lib/similarity.ts`（`cosineSimilarity`/`keywordCoverage`，均有单测）。具体设计见 [02-COMPETITOR-ALGORITHM-RESEARCH.md](02-COMPETITOR-ALGORITHM-RESEARCH.md) §3a。
6. ~~**简历上传链路不完整**~~ **已解决（2026-07 Phase 0）**：新增 `POST /api/profile/resume/upload`（`multipart` + `pdf-parse`），与既有的文本粘贴端点共享同一套 AI 解析+入库逻辑（`parseAndSaveResume`，避免重复实现）。范围仅覆盖 PDF——DOCX 支持需要新依赖（如 `mammoth`），本轮未做，记录为后续候选。
7. **题库无间隔重复，纯随机/顺序**：`quiz.ts` 的 session 生成逻辑是 `questionIds.sort(() => Math.random() - 0.5)` 或按 `sequenceNumber` 顺序，没有利用 `timesAnswered`/`timesCorrect` 做任何调度优化——学习效率上明显偏离已验证的间隔重复研究结论（见 02 号文档 §3d）。
8. **STAR 方法评分是黑箱单一数字**：`interview-engine.ts` 让 LLM 直接吐出 `"starMethodUsage": <0-100>`，没有拆解 S/T/A/R 四个分量、没有具体性/量化程度等可解释的子指标——分数不可复现、用户拿到反馈无法定位具体哪部分没做好。
9. ~~**面试反馈的措辞有轻微法律/伦理风险**~~ **已处理（2026-07 Phase 3）**：`recommendation: 'strong_hire' | 'hire' | 'borderline' | 'no_hire'` 直接照搬了真实招聘评级黑话，容易让用户误以为这是"专业面试官真实判断"而非"AI 教练估计"——对求职者可能造成不必要的打击或错误的自信。Web 与移动端的面试结果页现已在评级下方明确标注"这是 AI 练习反馈，不是真实雇主的评价，也不预测任何录用结果"。**注意**：该免责声明目前是英文硬编码，与移动端其它文案一样待接入 i18n（见第 4 条）；措辞本身建议产品/法务侧再过一遍。
10. ~~**无引擎/Harness 工程纪律**~~ **部分解决**：已建立 [CLAUDE.md](../CLAUDE.md) + 本 `docs/` 体系；Vitest 已在 Phase 0 接入两个 workspace（第 3 条）。仍缺：统一的 `npm run verify`（typecheck → lint → test）脚本，以及 `apps/web` 目前没有配置 `eslint`（`next lint` 已存在但未核实规则集是否完整）——建议下一步补上。
11. **GDPR/隐私面缺失说明**：简历文本、LinkedIn/Xing 爬取结果都是个人数据（Art.4 GDPR），代码里没有看到数据保留期限、删除接口或隐私政策相关逻辑；爬虫功能（`scraper.ts`）抓取第三方社交页面也存在服务条款合规问题（LinkedIn 明确禁止未授权抓取），需要产品/法务侧决策爬虫的合法数据来源边界。
12. **🔴 monorepo 内 React 18 与 React 19 并存（Phase 2 定位到的结构性问题，尚未解决）**：
    `apps/mobile` 依赖 React Native 0.74（Expo SDK 51），锁定 **React 18.2.0**；`apps/web` 用
    Next.js 15 + **React 19**。npm workspace 提升（hoisting）的结果是：仓库根 `node_modules/react`
    = 18.2.0、`node_modules/@types/react` = 18.2.79（被移动端拉上去的），而 `react-dom` = 19、
    `@types/react-dom` = 19 也在根目录，`apps/web/node_modules` 里嵌套了 react 19 / @types/react 19。
    **两个可观测的后果**：
    - **Web 组件测试跑不起来**：Vitest 从 `apps/web` 解析时拿到嵌套的 react@19，但根目录的
      react-dom@19 内部 `require('react')` 会向上解析到根目录的 react@18，运行时报
      `TypeError: Cannot read properties of undefined (reading 'S')`（React 19 的 react-dom
      读不到 React 18 的 internals）。因此本轮**只能写不依赖 DOM 渲染的纯逻辑测试**
      （`lib/carousel-timing.ts` 的排期算法已覆盖），`FeatureShowcase` 组件的
      无障碍契约（tab 语义/方向键/不自动播放）**暂时无法用自动化测试钉住**，只能靠人工验证。
    - **`tsc --noEmit` 在 `Toast.tsx` 报错**（第 3 条提到的那个）：根目录 `@types/react-dom@19`
      内部 `import 'react'` 向上解析到根目录 `@types/react@18`，于是全局 `React.ReactNode`（v18，
      不含 `bigint`）与 web 自己 import 的 `ReactNode`（v19，含 `bigint`）不是同一个类型。
      **排查记录**：升级 `@types/react` 到 19.2.18、改用显式 `import type { ReactNode }`、
      改用 React 19 的 `<Context>` 简写语法、在 `apps/web/tsconfig.json` 里设 `typeRoots` 限制
      自动引入、给 `react` 加 `paths` 映射——逐一试过，最接近的一次让报错从"ReactPortal 缺 children"
      变成"bigint 不可赋值给 ReactNode"（进一步证实是 18/19 版本差异），但都没能彻底消除。
      这些临时配置**已全部回退**，避免留下看起来有用实则无效的配置噪音。
    **建议的根治方向**（都需要产品/技术侧拍板，工程上不宜擅自决定）：(a) 把移动端升级到
    Expo SDK 52+/React Native 0.76+，让两端 React 大版本对齐；(b) 或改用 pnpm（其
    `node_modules` 布局天然隔离各 workspace 的依赖版本，不存在这种提升冲突）；
    (c) 或把 web 与 mobile 拆成两个独立仓库。在此之前，**web 侧的 `tsc --noEmit` 会稳定报这一个
    已知错误，不要误判为新引入的回归**。运行时不受影响（Next.js 用 SWC 编译，不做这层类型检查）。

## 4. 与本次用户指令的映射

用户要求"全面重新分析需求、多端打包（微信小程序/Android/iOS/鸿蒙/Web）、推送、竞品算法调研、
harness 架构、三语、全面测试、Banner/Slider、完成后全面文档"。基于以上审计，映射关系是：

| 用户指令 | 现状结论 |
|---|---|
| 多端打包 | Web/后端成熟；移动端（Expo/RN）核心五模块已在 Phase 1 补齐（第 1 条），但未在真机/模拟器验证、无图标资产、鸿蒙(RNOH)/微信小程序均未启动——距离"打包上架"还有距离，见 03 号文档 §2 |
| 竞品/算法调研 | 已完成，见 [02-COMPETITOR-ALGORITHM-RESEARCH.md](02-COMPETITOR-ALGORITHM-RESEARCH.md)，直接对应本文档 §3 的第 5/7/8 条缺口 |
| harness 工程架构 | 沿用 Claude Code Agent Harness 思路（CLAUDE.md + docs 地图 + 后续 verify 脚本），不引入新运行时框架，见 03 号文档 §1 |
| 三语 | 字典已去重到 `packages/shared`（第 4 条），但移动端新页面尚未接入、覆盖面不够——完整框架迁移仍是待办，见 03 号文档 §3 |
| 推送 | 当前完全没有，需求纯新增，见 03 号文档 §5 |
| Banner/Slider | Landing page 已有静态 Hero，无轮播；需结合 UX 研究（NN/g 数据）设计，见 02 号文档 §5 + 03 号文档 §4 |
| 全面测试 | E2E 基础不错；单测已在 Phase 0 起步（Vitest + 13 个真实用例，见第 3 条），完整覆盖仍是 Phase 2-3 工作，见 03 号文档 §6 |
| 完成后文档 | 本三份文档 + 项目 CLAUDE.md 即为本轮产出 |

---
*作者：Claude · 2026-07 首次建档，基于代码现状逆向整理*
