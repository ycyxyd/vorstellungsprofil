# 集成测试脚本

对**真实运行的应用实例**做黑盒测试的 Python 脚本，与 `e2e/` 的 Playwright 套件互补：
Playwright 覆盖 UI 交互流程，这里覆盖 API 契约与新功能的端到端行为。

这两个脚本在 2026-07-31 的测试中发现了两个真实缺陷（详见
[`docs/05-TEST-REPORT-2026-07.md`](../../docs/05-TEST-REPORT-2026-07.md) §2），
因此值得纳入 CI 而不是留在临时目录。

## 前置条件

```bash
npm run dev            # 需要 backend:4000 + web:3000 都在运行
pip install playwright && playwright install chromium   # 仅 showcase_a11y.py 需要
```

## 运行

```bash
python tests/integration/api_smoke.py        # 46 项 API 契约测试（只需 backend）
python tests/integration/showcase_a11y.py    # 21 项无障碍测试（需要 web）
```

两个脚本都以 `PASS/FAIL` 逐项输出，末尾打印汇总。非零退出码尚未实现——
接入 CI 时需要加上（见下方待办）。

## 覆盖范围

**`api_smoke.py`**：注册/登录/JWT、受保护路由的鉴权守卫、推送订阅（含幂等性、
VAPID 未配置时的 503 行为、cron 端点的密钥保护）、档案读写、职位 CRUD、
题库免费额度、面试创建与每周配额拦截。

**`showcase_a11y.py`**：`FeatureShowcase` 的 WAI-ARIA tabs 语义、roving tabindex、
方向键导航与循环、aria-live 播报，以及**默认不自动轮播**这一核心设计约束
（依据见 [`docs/02-COMPETITOR-ALGORITHM-RESEARCH.md`](../../docs/02-COMPETITOR-ALGORITHM-RESEARCH.md) §5 的 NN/g 研究）。
这块之所以用浏览器测试而不是单元测试，是因为 monorepo 的 React 18/19 冲突导致
jsdom 无法渲染组件——详见 [`docs/01-REQUIREMENTS-AND-AUDIT.md`](../../docs/01-REQUIREMENTS-AND-AUDIT.md) §3 第 12 条。

## 已知限制

- **不覆盖 AI 输出质量**：脚本只验证链路通畅与降级行为。断言 LLM 生成内容的质量
  需要单独的评测集（见 03 号文档 §6 关于"算法准确度基线测试"的建议）。
- **失败时不返回非零退出码**——接入 CI 前需要补上，否则 CI 会把失败当成功。
- `api_smoke.py` 每次运行都会创建新用户和职位数据，不做清理；仅适用于开发/测试库。
