# 决策日志

记录迭代之外做出的决策。迭代过程中的决策记在该迭代目录的 `decisions.md` 里。

本文件只追加。要改变一条决策，把旧条目的 `status` 改为 `superseded`，再追加一条新的。`docs/governance/DECISION_INDEX.md` 由所有日志自动生成，不要手改。

登记门槛：换一种选法，会影响以后维护这个项目的人。达不到这个门槛的不用记。

条目格式（字段名保持英文，因为脚本要读）：

```markdown
### D-20261201-short-name 一句话说清这条决策
- tier: C                 # B | C | D
- decided_by: human       # human | agent
- reviewed: true          # agent 做的决策默认是 false，负责人看过之后改为 true
- status: active          # open | active | superseded
- why: 理由。C 档决策的理由由负责人用自己的话写
- rejected: 方案 X（为什么不选）；方案 Y（为什么不选）
- brief: docs/decisions/briefs/D-20261201-short-name.md
- paths: src/storage/**
```

冒号后面的全部内容都是值，包括 `#`（所以“见 issue #12”会完整保留）。内容长的话，可以在该字段下面用缩进的行接着写；段落之间可以空行，只要每一段都保持缩进。`tier`、`decided_by`、`reviewed`、`status` 这四个取值固定的字段，只读第一个词。

`status: open` 表示这个问题还在等答案。open 的条目就是以前所说的 TBD。

---

