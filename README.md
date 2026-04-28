# 国谈药双通道保障联动检测器

交叉比对医保支付目录（标注双通道）、药房库存台账、处方明细，发现「目录有/库房无/处方不拦截」的断裂链条，输出可流转盖章的《药品保障异常告知函》，直接递交给医保办启动申诉流程。

## 功能特性

- **三路数据交叉检测**：医保目录 × 药房库存 × 处方明细
- **断裂链条识别**：自动发现"目录有双通道 + 库存为零 + 近30天有处方"的异常
- **告知函自动生成**：输出符合医院实务的异常告知函模板
- **LLM 辅助增强**（可选）：使用 LLM 生成更正式的告知函正文

## 技术栈

- **前端**：React + Vite + TypeScript
- **后端 API**：Express + TypeScript
- **数据处理**：Python（检测引擎）+ Node.js
- **数据格式**：Excel/CSV/JSON

## 项目结构

```
drug-channel-detector/
├── src/
│   ├── api/           # Express API 服务
│   ├── web/           # React 前端
│   ├── engine/        # 检测引擎
│   └── shared/        # 共享类型定义
├── data/              # 示例数据
├── package.json
└── requirements.txt
```

## 快速开始

### 安装依赖

```bash
# Node.js 依赖
npm install

# Python 依赖
pip install -r requirements.txt
```

### 启动服务

```bash
# 启动 API 服务
npm run api

# 启动前端（另一个终端）
npm run web
```

### 使用示例

1. 上传医保目录 Excel 文件
2. 上传药房库存 CSV 文件
3. 上传处方明细 JSON 文件
4. 点击「开始检测」
5. 查看断裂清单，生成告知函

## API 文档

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /health | 健康检查 |
| GET | /api/drug-list | 获取医保目录 |
| GET | /api/stock | 获取药房库存 |
| GET | /api/prescriptions | 获取处方明细 |
| POST | /api/detect | 触发检测 |
| GET | /api/gaps | 获取异常清单 |
| POST | /api/notice | 生成告知函 |

## 数据格式

### 医保目录 (Excel/CSV)

| 列名 | 说明 |
|------|------|
| drug_code | 药品编码 |
| drug_name | 药品名称 |
| dual_channel | 是否双通道（是/否） |
| limit_condition | 限定使用条件 |

### 药房库存 (CSV)

| 列名 | 说明 |
|------|------|
| drug_code | 药品编码 |
| drug_name | 药品名称 |
| stock_quantity | 库存数量 |
| expiry_date | 有效期 |

### 处方明细 (JSON)

| 字段 | 说明 |
|------|------|
| prescription_id | 处方ID |
| drug_code | 药品编码 |
| dept | 科室 |
| doctor | 医生 |
| prescribed_date | 开方时间 |

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |