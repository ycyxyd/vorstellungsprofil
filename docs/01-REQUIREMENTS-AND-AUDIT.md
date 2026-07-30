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

1. **移动端事实上是空的**：`apps/mobile/src` 递归搜索只有一个 `HomeScreen.tsx`（欢迎页+两个跳转按钮），`navigation/` 目录为空。认证、档案、职位、题库、面试——五大核心模块在原生移动端**一个都没有**。`expo-speech`/`expo-av` 依赖已装但未见任何调用。**这意味着在移动端功能对齐 Web 之前，任何"多端打包/上架"都是在打包一个空壳。**（仍未解决，是 Phase 1 的核心任务）
2. ~~**没有 Git 版本控制**~~ **已解决（2026-07 Phase 0）**：已 `git init` 并完成首次提交（`master` 分支）。
3. ~~**无单元测试**~~ **部分解决（2026-07 Phase 0）**：`backend`/`apps/web` 均已接入 Vitest。当前覆盖面：`lib/similarity.ts`（纯函数，10 个用例）+ `services/analysis.ts`（契约测试，mock AI provider，3 个用例）+ `lib/i18n.ts`（4 个用例）。仍然缺：题库/面试引擎的算法测试（因为对应算法本身还没做，见第 7/8 条）、Web 组件测试、Playwright E2E 未在本轮重新运行验证。
4. **i18n 是硬编码字典，三端不一致**：`apps/web/src/lib/i18n.ts` 是一个手写的 `Record<Lang, Record<string,string>>`，覆盖约 45 个 key，远不够覆盖全部 UI 文案；`apps/mobile/src/screens/HomeScreen.tsx` 甚至**完全没有调用这个字典**，全部字符串硬编码英文——移动端目前对中文/德语用户不可用。没有使用任何成熟 i18n 框架（next-intl/i18next），文案维护会随功能增长迅速失控。（仍未解决，见 03 号文档 §3）
5. ~~**`embed()` 已定义未使用**~~ **已解决（2026-07 Phase 0）**：`services/analysis.ts` 的 `analyzeProfileForJob()` 已改为 embedding cosine similarity（60%）+ 规则化关键词覆盖率（40%）计算 `overallScore`，LLM 只负责叙述性文案（strengthSummary/gapSummary 等），不再自由发挥打分。新增 `lib/similarity.ts`（`cosineSimilarity`/`keywordCoverage`，均有单测）。具体设计见 [02-COMPETITOR-ALGORITHM-RESEARCH.md](02-COMPETITOR-ALGORITHM-RESEARCH.md) §3a。
6. ~~**简历上传链路不完整**~~ **已解决（2026-07 Phase 0）**：新增 `POST /api/profile/resume/upload`（`multipart` + `pdf-parse`），与既有的文本粘贴端点共享同一套 AI 解析+入库逻辑（`parseAndSaveResume`，避免重复实现）。范围仅覆盖 PDF——DOCX 支持需要新依赖（如 `mammoth`），本轮未做，记录为后续候选。
7. **题库无间隔重复，纯随机/顺序**：`quiz.ts` 的 session 生成逻辑是 `questionIds.sort(() => Math.random() - 0.5)` 或按 `sequenceNumber` 顺序，没有利用 `timesAnswered`/`timesCorrect` 做任何调度优化——学习效率上明显偏离已验证的间隔重复研究结论（见 02 号文档 §3d）。
8. **STAR 方法评分是黑箱单一数字**：`interview-engine.ts` 让 LLM 直接吐出 `"starMethodUsage": <0-100>`，没有拆解 S/T/A/R 四个分量、没有具体性/量化程度等可解释的子指标——分数不可复现、用户拿到反馈无法定位具体哪部分没做好。
9. **面试反馈的措辞有轻微法律/伦理风险**：`recommendation: 'strong_hire' | 'hire' | 'borderline' | 'no_hire'` 这套表述直接照搬了真实招聘评级黑话，容易让用户误以为这是"专业面试官真实判断"而非"AI 教练估计"。建议前端展示时明确标注"这是练习反馈，不代表真实雇主评价"，避免给用户错误的自信或打击（法律风险虽不如税务应用的 StBerG 那么直接，但涉及消费者保护/虚假宣传边界，建议产品侧过一遍措辞）。
10. ~~**无引擎/Harness 工程纪律**~~ **部分解决**：已建立 [CLAUDE.md](../CLAUDE.md) + 本 `docs/` 体系；Vitest 已在 Phase 0 接入两个 workspace（第 3 条）。仍缺：统一的 `npm run verify`（typecheck → lint → test）脚本，以及 `apps/web` 目前没有配置 `eslint`（`next lint` 已存在但未核实规则集是否完整）——建议下一步补上。
11. **GDPR/隐私面缺失说明**：简历文本、LinkedIn/Xing 爬取结果都是个人数据（Art.4 GDPR），代码里没有看到数据保留期限、删除接口或隐私政策相关逻辑；爬虫功能（`scraper.ts`）抓取第三方社交页面也存在服务条款合规问题（LinkedIn 明确禁止未授权抓取），需要产品/法务侧决策爬虫的合法数据来源边界。

## 4. 与本次用户指令的映射

用户要求"全面重新分析需求、多端打包（微信小程序/Android/iOS/鸿蒙/Web）、推送、竞品算法调研、
harness 架构、三语、全面测试、Banner/Slider、完成后全面文档"。基于以上审计，映射关系是：

| 用户指令 | 现状结论 |
|---|---|
| 多端打包 | Web 和后端相对成熟，**移动端几乎空白**——多端打包的前提（移动端功能对齐）尚未满足，见 [03-ARCHITECTURE-MULTIPLATFORM-PLAN.md](03-ARCHITECTURE-MULTIPLATFORM-PLAN.md) §2 的排期建议 |
| 竞品/算法调研 | 已完成，见 [02-COMPETITOR-ALGORITHM-RESEARCH.md](02-COMPETITOR-ALGORITHM-RESEARCH.md)，直接对应本文档 §3 的第 5/7/8 条缺口 |
| harness 工程架构 | 沿用 Claude Code Agent Harness 思路（CLAUDE.md + docs 地图 + 后续 verify 脚本），不引入新运行时框架，见 03 号文档 §1 |
| 三语 | 基础设施需要重做（见 §3 第 4 条），见 03 号文档 §3 |
| 推送 | 当前完全没有，需求纯新增，见 03 号文档 §5 |
| Banner/Slider | Landing page 已有静态 Hero，无轮播；需结合 UX 研究（NN/g 数据）设计，见 02 号文档 §5 + 03 号文档 §4 |
| 全面测试 | E2E 基础不错；单测已在 Phase 0 起步（Vitest + 13 个真实用例，见第 3 条），完整覆盖仍是 Phase 2-3 工作，见 03 号文档 §6 |
| 完成后文档 | 本三份文档 + 项目 CLAUDE.md 即为本轮产出 |

---
*作者：Claude · 2026-07 首次建档，基于代码现状逆向整理*
