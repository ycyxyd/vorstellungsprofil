# InterviewAce — 项目指南（2026-07 首次建档）

> **本文档是本项目的第一份 `CLAUDE.md`**。此前项目没有任何工程纪律文档、没有 Git 版本控制。
> 开始任何工作前请先读：
> 1. 需求 SSOT + 代码现状审计：[`docs/01-REQUIREMENTS-AND-AUDIT.md`](docs/01-REQUIREMENTS-AND-AUDIT.md)
> 2. 竞品与核心算法调研：[`docs/02-COMPETITOR-ALGORITHM-RESEARCH.md`](docs/02-COMPETITOR-ALGORITHM-RESEARCH.md)
> 3. 架构与多端扩展方案：[`docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md`](docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md)

## 项目定位

面向求职者的 AI 面试教练平台：上传简历/关联社交档案 → 设定目标职位 → AI 分析匹配度与差距 →
题库刷题（AI 评分）→ 多角色多轮次虚拟面试模拟 → 结构化反馈报告。三语（DE/EN/ZH），
Web 优先，移动端（Expo）功能目前落后于 Web，详见 01 号文档。

## 诚实的现状（2026-07 首次审计结论）

- 后端/Web 相对成熟：认证、档案、职位分析、题库、虚拟面试链路均为真实实现（真实 Claude/Ollama
  AI 调用、真实爬虫、真实 bcrypt+JWT），**没有发现 mock/dummy 数据接入用户链路**。
- 🔴 移动端事实上是空的：`apps/mobile/src` 只有一个欢迎页，核心五大模块尚未实现（Phase 1 待办）。
- 🟢 Git 版本控制：已 `git init` + 首次提交（2026-07 Phase 0）。
- 🟡 单元测试：Vitest 已接入 `backend`/`apps/web`（2026-07 Phase 0），13 个真实用例，覆盖尚不全面；Playwright E2E（7 个 spec）未在本轮重新验证。
- 🟡 i18n 是手写字典，覆盖不全，移动端完全未接入（英文硬编码）（Phase 1/3 待办）。
- 🟢 `embed()` 已接入：简历-职位匹配度改为 embedding 相似度 + 关键词覆盖率的确定性计算，LLM 只写叙述（2026-07 Phase 0）。
- 🟢 简历 PDF 上传端点已补全（`POST /api/profile/resume/upload`，2026-07 Phase 0）。
- 完整清单见 [`docs/01-REQUIREMENTS-AND-AUDIT.md`](docs/01-REQUIREMENTS-AND-AUDIT.md) §3。

## 核心技术栈

- **Web**: Next.js 15 + React 19 + TypeScript + Tailwind + Zustand + react-hook-form + Framer Motion
- **移动端**: Expo 51 + React Native 0.74 + React Navigation + Zustand（功能落后于 Web，见上）
- **后端**: Fastify 4 + Prisma（当前 SQLite，`.env.example` 示例值是 Postgres——生产库选型待拍板）
- **AI**: 双 Provider 抽象（`AI_PROVIDER=claude|ollama`），Claude API 或本地 Ollama
  `qwen3.6:27b`（中文走 `OLLAMA_ZH_MODEL`，德/英走 `OLLAMA_DEFAULT_MODEL`），
  embedding 走 `nomic-embed-text`（已声明未接线，见 01 号文档）
- **支付**: Stripe（依赖已装，webhook/checkout 路由是否已接线需核实）
- **共享类型**: `packages/shared`，Web/移动端/后端共用 TypeScript 类型定义——这是好的架构基础，
  后续 i18n 文案也建议放到这里统一共享（见 03 号文档 §3）

## 开发环境

```bash
npm install              # 根目录 workspace 安装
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
- Phase 0 剩余：暂无（Vitest + embed() 接入 + PDF 上传已覆盖 03 号文档 §2 列出的 Phase 0 范围）
- 下一步排期见 [`docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md`](docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md) §2
  （Phase 1 移动端功能对齐 → Phase 2 推送+算法加固 → Phase 3 多端分发+Banner+测试收尾），
  需要用户确认后再进入 Phase 1。

## 文档地图

| 文档 | 用途 |
|---|---|
| `docs/01-REQUIREMENTS-AND-AUDIT.md` | 需求 SSOT + 代码现状审计 |
| `docs/02-COMPETITOR-ALGORITHM-RESEARCH.md` | 竞品与核心算法调研（含理论依据） |
| `docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md` | 架构、多端扩展（含鸿蒙/微信小程序结论）、推送、i18n、Banner/Slider、测试策略 |

---
**Maintained by**: AI Development Team · Last updated: 2026-07
