# 图吧工具箱价格插件数据

本仓库是图吧工具箱「电脑配件价格走势」插件的**唯一价格数据源**，内容为 B站UP主 **芝士华莱士《显卡日报》** 视频价格表的 OCR 还原数据，仅用于个人研究，不再包含 ZOL、VRAMGlass、Frocloud 等来源。仓库公开，插件无需 Token 即可匿名每日同步。

## 文件

- `dataset.json`：全量每日数据集，按 `YYYY-MM-DD` 存储 GPU / CPU 价格表。
- `meta.json`：数据集元信息（生成时间、字节数、SHA-256、日期/型号/行数统计、来源署名），插件每日检查更新时先读取它。
- `scripts/update-meta.mjs`：根据 `dataset.json` 自动重算并写入 `meta.json`。
- `scripts/validate_dataset.mjs`：无依赖校验脚本，GitHub Actions 在推送时自动运行。

## 数据结构

```text
dataset.json
  generatedAt          生成时间（ISO 8601）
  attribution          来源署名
  note                 说明
  days.<YYYY-MM-DD>    某日日报
    source             bvid / title / pubdate / url / attribution
    gpu[]              modelId, model, histLow, dayLow, msrp, tse, value, shopBrand, channels
    cpu[]              modelId, model, histLow, dayLow, shop, r23, channels
    memory[]           自 2026-01-10 起：modelId, model, dayLow, refPrice, perGbPrice, shopBrand, channels
    storage[]          自 2026-01-10 起：PCIe 3.0/4.0 SSD，字段同 memory[]
    channels           gpu/cpu: jd / taobao / pdd / xianyu；memory/storage: taobao / pdd / xianyu -> { price, delta, oos }
```

价格单位均为人民币元；`price: null` 且 `oos: true` 表示该渠道当天下架，`null` 且 `oos: false` 或缺少该渠道表示当天未识别到有效报价。旧版日报只有三个渠道且没有 `msrp` / `tse` / `xianyu`。内存/固态表的 `refPrice` 为 24 年日常参考价，`perGbPrice` 为每 GB 单价。

## 插件读取方式

插件匿名调用 GitHub Contents API（`Accept: application/vnd.github.raw+json`）读取本仓库，无需用户配置（可选 Token 仅用于提升配额）：

1. 启动后及之后每小时检查，距上次检查满 24 小时才真正访问；
2. 读取 `meta.json`，与本机 `zhishi-dataset.meta` 的 SHA-256 / 生成时间对比；
3. 发现变化时下载 `dataset.json`，校验署名与 SHA-256 后原子写入插件数据目录并热更新页面。

## 更新

按 `zhishi-daily` 项目中的 `PROMPT_UPDATE_GITHUB.md` 提示词执行：增量提取新日报 → 运行 `reparse.mjs` / `extract.mjs --rebuild-only` → `report.mjs` → 用 `scripts/validate_dataset.mjs` 校验 → 更新 `dataset.json`、`meta.json` 并提交推送本仓库。

数据来源：B站UP主 芝士华莱士《显卡日报》（仅个人研究使用）。
