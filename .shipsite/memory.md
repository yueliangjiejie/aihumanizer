# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-24 · Aihumanizer：域名在 Cloudflare 变 active 且无 DNS 冲突之前只做登记核验与准备，不部署、不重试、不建库、不改内容；收款、登录与付费模型保持关闭。 — owner's words: "在域名 active、无 DNS 冲突以前不要发起部署、不要重试旧封包、不要创建数据库或编辑产品内容。不要启用支付、登录或付费模型。" — examples, not rules: 不要重新消耗构建次数来碰运气 — why: 站主 12/24 的明确指示：域名生效前只做基础设施登记核验和准备，收款与付费能力继续关闭。 (from dijiang:turn_732ebabe78b645ccbc03)

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-23 · 设计阶段遗留的首页渲染缺口已关闭：首轮构建（run_7e771eff-42b）已在 1440 与 390 真实渲染并人工查看首页与定价页，工具 ready/working/success/again/over/error 全态截图核对过；后续运行无需再补这次渲染验证。 — why: 设计阶段 owner 浏览器渲染全程不可用（cloud_browser_held），首屏只做过源码级验证；构建运行补上了真实渲染，未发现溢出、遮挡，390 宽所有区块对齐页面 x=24 边缘。 (from run_7e771eff-42b)
- 2026-12-23 · Aihumanizer 设计阶段 render_draft/browse 全程不可用（站长 Cloudflare 浏览器成本停用），首屏仅经 self_check_draft 源码级验证、未经真实渲染；后续构建或评审运行应先补一次首页渲染（桌面+手机，ready/working/rewrite-ready 三态）。 — why: owner_browser_unavailable:cloud_browser_held 持续整个设计阶段；未渲染的草稿可能藏有 measured_broken 级问题（溢出、遮挡）。 (from run_23cfbffa-60f-design)

## Lessons
_(none yet)_
