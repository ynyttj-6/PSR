# PSR 产品选品审核系统

PSR（Product Selection Review System）是一套面向跨境电商团队的产品选品、审核、开发和上架跟踪系统。系统将选品资料、审核结论、异议复审、Amazon FBA 成本测算、采购开发进度、附件、通知和审计记录集中在一个内网应用中，适合在 Windows 11 服务器上以单实例方式自托管运行。

当前版本使用 Next.js 16、React 19、Ant Design 6、Prisma 7 和 SQLite 构建。业务数据与附件均保存在服务器本机，不依赖 Supabase、云数据库或第三方身份认证；飞书仅作为可选通知渠道。

## 目录

- [系统目标](#系统目标)
- [核心功能](#核心功能)
- [角色与权限](#角色与权限)
- [业务流程](#业务流程)
- [开发跟踪](#开发跟踪)
- [FBA 与利润测算](#fba-与利润测算)
- [技术架构](#技术架构)
- [快速开始](#快速开始)
- [生产部署](#生产部署)
- [环境变量](#环境变量)
- [常用命令](#常用命令)
- [数据、附件与备份](#数据附件与备份)
- [数据迁移](#数据迁移)
- [API 概览](#api-概览)
- [安全设计](#安全设计)
- [项目结构](#项目结构)
- [限制与注意事项](#限制与注意事项)

## 系统目标

PSR 主要解决以下问题：

- 将分散在表格、聊天记录和个人电脑中的选品资料统一归档。
- 对产品提交、分配、审核、驳回、异议和复审形成可追踪的标准流程。
- 用可解释的负载算法分配审核任务，减少人工协调和任务集中。
- 在选品阶段统一计算 FBA 配送费、产品成本、佣金和淡旺季利润。
- 审核通过后继续跟踪询价、设计、打样、采购、收货、发运、上架和销量复核。
- 保留每次审核、阶段变化、附件上传和关键操作的审计记录。
- 在断开互联网或未配置飞书时，仍可在公司内网完成核心业务。

## 核心功能

### 1. 选品资料管理

- 六步选品表单：基本信息、产品分析、成本供应商、规格利润、附件、预览提交。
- 支持草稿、继续编辑和停止输入 1 秒后的自动保存。
- 产品名称唯一校验，避免重复开品。
- 支持竞品链接、ASIN、关键词、目标用户、季节性、认证、专利、商标、包装和供应链信息。
- 支持 JPG、PNG、PDF 附件，并按产品主图、竞品数据、支撑数据和供应商资料分类。
- 开发人员可查看团队选品，也可切换到自己提交的记录。

### 2. 审核与复审

- 管理员可逐项分配或批量智能分配审核任务。
- 可在系统设置中开启“提交后自动分配”。
- 运营人员可给出通过、不通过、退回补充或重新开发结论。
- 审核结论包含市场分析、竞争力分析、替代建议和改进建议等结构化字段。
- 审核不通过后，前两轮优先自动转交未参与过该产品的其他在岗运营复核。
- 第三轮不通过，或没有其他运营可转交时，形成最终不通过结论。
- 开发人员可针对审核结论发起异议，异议和后续复审保留完整时间线。
- 审核结果修改、重新提交和版本变化均写入审计日志。

### 3. 智能任务分配

自动分配只考虑在岗运营人员，并按以下顺序选择审核人：

1. 当前待审任务数量较少者优先。
2. 待审数量相同时，近 7 日平均每日审核量较少者优先。
3. 两项都相同时，按姓名和用户 ID 稳定排序，保证结果可复现、可审计。
4. 批量分配每完成一项就更新内存中的待审负载，避免任务集中到同一人。

自动分配开启后，新提交、重新提交和未指定审核人的导入记录会立即进入运营审核队列；开启设置时，系统也会处理已有待分配记录。管理员仍可人工调整审核人。

### 4. 真实数据仪表盘

- 根据当前用户的数据权限展示选品总数、待办、已通过数量和审核通过率。
- 展示近 7 日或近 30 日提交量与完成量趋势。
- 展示通过、处理中、草稿/待补充和未通过的状态分布。
- 管理员、开发和运营看到的待办口径分别对应待分配、待跟进异议和本人待审核任务。
- 快捷待办可直接进入分配、审核或异议处理页面。

### 5. 通知与审计

- 站内通知始终启用，记录分配、审核、异议、复审、开发阶段和超时提醒。
- 配置飞书应用后，可额外发送飞书卡片；飞书不可用不会阻断核心事务。
- 审计日志保存操作人、产品、动作、时间和结构化详情。
- 通知日志记录渠道、事件、发送状态和错误信息，便于排查。

### 6. 导入与历史数据接入

- 管理员可在页面导入 `.xlsx` 或 `.csv` 选品记录。
- 自动识别常见中文字段，按产品名称去重，并返回导入、重复和自动分配数量。
- 提供 PostgreSQL/Supabase 业务导出和浏览器演示数据的离线迁移脚本。

## 角色与权限

| 能力 | 管理员 | 开发人员 | 运营人员 |
| --- | --- | --- | --- |
| 查看仪表盘 | 全部数据 | 团队选品 | 当前及历史参与审核的选品 |
| 创建选品 | 可以 | 可以 | 不可以 |
| 编辑选品 | 可以 | 仅自己提交的产品 | 仅当前分配给自己的产品 |
| 提交草稿 | 可以 | 仅自己的草稿 | 不可以 |
| 分配/更换审核人 | 可以 | 不可以 | 不可以 |
| 提交审核结论 | 可以 | 不可以 | 当前审核人可以 |
| 发起异议 | 可以 | 自己提交的产品 | 不可以 |
| 查看开发跟踪 | 全部 | 自己提交或负责的产品 | 当前或历史参与审核的产品 |
| 重指派开发执行人 | 可以 | 不可以 | 不可以 |
| 下达上新指令 | 可以 | 不可以 | 参与审核的运营可以 |
| 更新开发进度 | 可以 | 提交人或当前执行人 | 参与审核的运营可以 |
| 搁置/放弃开发 | 可以 | 不可以 | 参与审核的运营可以 |
| 用户与系统设置 | 可以 | 不可以 | 不可以 |

所有权限同时在页面和 API 服务端校验。隐藏按钮不是安全边界，服务端会再次验证登录状态、角色、产品关系和记录状态。

## 业务流程

```mermaid
flowchart LR
    A[新建选品] --> B[草稿 draft]
    B --> C[提交 pending_assign]
    C --> D[人工或智能分配]
    D --> E[待审核 pending_review]
    E -->|通过| F[approved]
    E -->|不通过| G{是否可跨人复核}
    G -->|是| E
    G -->|否| H[rejected]
    E -->|退回补充| I[returned]
    E -->|重新开发| J[redevelop]
    I --> B
    J --> K[异议或重新提交]
    K -->|异议| L[objection_pending]
    L --> E
    K --> B
    F --> M[创建开发跟踪档案]
```

主要状态说明：

| 状态 | 含义 |
| --- | --- |
| `draft` | 尚未正式提交，可继续编辑并自动保存 |
| `pending_assign` | 已提交，等待管理员或系统分配审核人 |
| `pending_review` | 已分配，等待当前审核人处理 |
| `approved` | 审核通过，并自动创建当前版本的开发跟踪档案 |
| `rejected` | 最终不通过 |
| `returned` | 资料不足，退回开发人员补充 |
| `redevelop` | 需要调整方案后重新开发 |
| `objection_pending` | 开发人员已提出异议，等待复审 |

产品重新进入选品流程时修订版本递增。旧版本的开发档案会被冻结，只用于历史查看；新版本审核通过后创建或恢复对应版本的开发档案。

## 开发跟踪

审核通过的产品会进入开发看板。主流程如下：

```mermaid
flowchart LR
    A[待启动] --> B[询价中]
    B --> C[设计中]
    C --> D[打样中]
    D --> E[采购生产中]
    E --> F[收货质检]
    F --> G[待发运]
    G --> H[发运中]
    H --> I[已上架/销量复核]
    A -.-> J[搁置观望]
    B -.-> J
    C -.-> J
    D -.-> J
    E -.-> J
    F -.-> J
    G -.-> J
    H -.-> J
    J -.-> K[恢复原阶段]
    J -.-> L[放弃终止]
```

开发档案可记录：

- 运营上新指令、参考 ASIN、目标价格、款式要求和目标数量。
- 样品结论、合规结论、订单号、采购日、预计交期和生产备注。
- 到货数量、质检结果、运输方式、货代、运单号和预计入仓日。
- ASIN、Listing 链接、实际上架日、首批实发数和月销量目标。
- 最新销量、KPI 是否达标、复核日期、搁置原因和放弃原因。
- 设计稿、样品照片、采购订单、物流凭证和上架截图。

阶段变更必须填写备注；进入已上架、搁置或放弃等关键阶段需要二次确认。非管理员不能将主流程阶段回退，已放弃记录只能由管理员纠错。

系统会计算各阶段停留天数和 SLA 状态。默认阈值为：待启动 2 天、询价 5 天、设计 5 天、打样 5 天、采购生产 30 天、收货质检 3 天、待发运 3 天、发运 30 天。采购阶段设置预计交期后，以“预计交期 + 3 天”为超时判断；搁置和冻结状态暂停 SLA。每日首次加载系统时会对超时记录生成去重提醒。

## FBA 与利润测算

系统内置 Amazon.com US 2026 年非服装、非危险品标准件估算规则：

- 按包装长、宽、高自动排序并判断小号或大号标准件。
- 小号标准件按实重计费；大号标准件取实重和体积重的较大值。
- 体积重使用英寸尺寸和除数 139。
- 按售价 `< $10`、`$10–$50`、`> $50` 选择费率档位。
- 计算淡季基础配送费、旺季加收和 3.5% 燃油附加费。
- 2026-10-15 至 2027-01-14 自动使用旺季费率，其余日期使用淡季费率。
- 同时展示淡季/旺季 FBA 费用、销售佣金、产品成本折算、头程费用、单件利润和利润率。
- 超出标准件范围时不虚构配送费，而是明确提示使用 Seller Central Revenue Calculator 复核。

> FBA 结果是选品阶段估算值，不应替代 Amazon Seller Central 的正式报价。Amazon 费率、附加费和尺寸政策发生变化后，需要同步更新计算表与测试用例。

## 技术架构

```mermaid
flowchart TB
    U[内网浏览器] --> N[Next.js 16 standalone]
    N --> R[React 19 + Ant Design 6]
    N --> A[Route Handlers / RBAC]
    A --> P[Prisma 7]
    P --> S[(SQLite WAL)]
    A --> F[服务器私有附件目录]
    A --> L[站内通知与审计日志]
    L -. 可选 .-> FS[飞书开放平台]
    S --> B[SQLite Online Backup]
    F --> B
```

| 层级 | 实现 |
| --- | --- |
| 前端 | Next.js App Router、React 19、Ant Design 6、Day.js |
| 服务端 | Next.js Route Handlers、Zod 输入校验、服务端 RBAC |
| 数据访问 | Prisma 7、`@prisma/adapter-better-sqlite3` |
| 数据库 | SQLite，WAL、外键、5 秒忙等待、NORMAL 同步 |
| 文件存储 | `PSR_DATA_DIR/uploads`，不暴露为静态目录 |
| 身份认证 | 本地账号、scrypt 密码哈希、数据库会话 |
| 通知 | 站内日志；可选飞书卡片 |
| 部署 | Next.js standalone、Windows 计划任务、单实例 |
| CI | GitHub Actions：Node.js 22、依赖安装、审计、类型检查、生产构建 |

### 核心数据实体

- `User`：账号、角色、启用状态、飞书用户 ID 和首次改密状态。
- `Product`：选品资料、成本规格、FBA 结果、当前审核人与流程状态。
- `ReviewRound`：每轮审核结论、分析、建议和修改次数。
- `Objection`：开发人员的异议及其关联审核轮次。
- `DevelopmentTrack`：按产品修订版本保存开发阶段和业务字段。
- `DevelopmentTrackEvent`：开发阶段变化时间线。
- `Attachment`：附件元数据、SHA-256、上传人及业务分类。
- `AuditLog`：关键操作的结构化审计记录。
- `NotificationLog`：站内/飞书通知状态。
- `Session`、`LoginRateLimit`：登录会话和限流状态。
- `SystemSetting`：自动分配等运行时设置。

## 快速开始

### 环境要求

- Windows 11 或兼容的 Windows Server 环境。
- Node.js 22 LTS。
- npm 10 或 Node.js 随附的兼容 npm。
- 本机 NTFS 数据磁盘。

### 本地初始化

```powershell
git clone https://github.com/ynyttj-6/PSR.git
Set-Location PSR
Copy-Item .env.example .env.local
npm ci
npm run db:deploy
npm run db:seed
npm run dev
```

浏览器访问 `http://127.0.0.1:3000`。管理员账号和临时密码来自 `.env.local`；首次登录必须修改密码。

`db:seed` 使用 upsert 初始化管理员，不会在代码中写入默认生产密码。请在运行前将 `BOOTSTRAP_ADMIN_PASSWORD` 设置为独立、至少 12 位的临时密码，并在首次登录后完成修改。

## 生产部署

推荐目录：

```text
D:\PSR\app\       应用代码和 standalone 构建
D:\PSR\data\      psr.db、uploads、tmp
D:\PSR\backups\   数据库、附件和校验清单备份
```

数据目录必须位于服务器本机磁盘，不能放在 NAS、Windows 共享目录、OneDrive 或其他同步盘中。

### 构建与验收

```powershell
Set-Location D:\PSR\app
npm ci
npm run db:deploy
npm run db:seed
npm run build
npm run selfhost:check
```

### 手动启动

```powershell
$env:HOSTNAME='0.0.0.0'
$env:PORT='3000'
npm run start
```

### 注册开机任务

在管理员 PowerShell 中运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\windows\install-task.ps1 -AppRoot D:\PSR\app -Port 3000
```

脚本会创建名为 `PSR Self Hosted` 的计划任务，以 SYSTEM 身份在开机时通过隐藏窗口启动单个 PSR 实例。

详细步骤参见 [Windows 11 自托管部署](docs/PRODUCTION_SETUP.md)。

## 环境变量

将 `.env.example` 复制为 `.env.local`，至少检查以下配置：

| 变量 | 必需 | 说明 |
| --- | --- | --- |
| `PSR_DATA_DIR` | 建议显式设置 | SQLite、附件和临时文件目录；留空时使用项目下 `data` |
| `PSR_BACKUP_DIR` | 建议显式设置 | 备份目录；留空时使用项目下 `backups` |
| `DATABASE_URL` | Prisma CLI 必需 | 指向同一个 `psr.db`，Windows 路径建议使用正斜杠 |
| `NEXT_PUBLIC_APP_URL` | 必需 | 用户实际访问地址，也用于飞书卡片跳转 |
| `PSR_COOKIE_SECURE` | 必需 | 纯 HTTP 内网为 `false`；启用 HTTPS 后改为 `true` |
| `BOOTSTRAP_ADMIN_ACCOUNT` | 首次初始化必需 | 初始管理员登录名 |
| `BOOTSTRAP_ADMIN_PASSWORD` | 首次初始化必需 | 至少 12 位的临时密码 |
| `BOOTSTRAP_ADMIN_NAME` | 可选 | 初始管理员显示名 |
| `FEISHU_APP_ID` | 可选 | 飞书应用 ID |
| `FEISHU_APP_SECRET` | 可选 | 飞书应用密钥，只保存在服务端 |
| `MIGRATION_TEMP_PASSWORD` | 数据迁移时必需 | 迁移用户统一临时密码，至少 12 位 |
| `LEGACY_UPLOADS_DIR` | 旧系统迁移时可选 | 从旧 Storage 下载的附件根目录 |

不要提交 `.env.local`。仓库已忽略 `.env*`（保留 `.env.example`）、`data`、`backups`、构建目录和运行产物。

## 常用命令

### 开发与构建

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run lint` | 执行 TypeScript `tsc --noEmit` 检查 |
| `npm run build` | 创建 Next.js production standalone 构建 |
| `npm run start` | 使用 `.env.local` 启动 standalone 服务 |

### 数据库

| 命令 | 用途 |
| --- | --- |
| `npm run db:generate` | 重新生成 Prisma Client |
| `npm run db:migrate` | 开发环境创建/应用迁移 |
| `npm run db:deploy` | 生产环境应用已有迁移 |
| `npm run db:seed` | 初始化或更新管理员账号 |

### 验证与测试

| 命令 | 用途 |
| --- | --- |
| `npm run development:check` | 验证开发阶段顺序和 SLA 规则 |
| `npm run assignment:check` | 验证智能分配排序与批量均衡 |
| `npm run fba:check` | 验证 2026 FBA 费用与利润计算边界 |
| `npm run review:check -- <产品编号>` | 核对指定产品的审核、状态和审计记录 |
| `npm run timezone:check` | 验证中国时区显示与业务日期 |
| `npm run selfhost:check` | 检查 SQLite 完整性、PRAGMA、磁盘和单实例约束 |
| `npm run security:check` | 运行生产依赖安全审计 |
| `npm run security:flow:check` | 针对运行中服务检查安全响应头、CSRF 和登录限流 |

### 飞书

| 命令 | 用途 |
| --- | --- |
| `npm run feishu:bind:developer` | 绑定开发人员飞书用户 ID |
| `npm run feishu:bind:operator` | 绑定运营人员飞书用户 ID |
| `npm run feishu:check` | 检查飞书配置与绑定 |
| `npm run feishu:test` | 发送测试通知 |
| `npm run feishu:log:check` | 检查最近飞书通知日志 |

### 运维与迁移

| 命令 | 用途 |
| --- | --- |
| `npm run backup:create` | 创建 SQLite 与附件一致性备份 |
| `npm run backup:verify -- <备份目录>` | 校验清单、SHA-256 和 SQLite 完整性 |
| `npm run backup:restore -- <备份目录>` | 恢复到已确认的空数据目录 |
| `npm run storage:cleanup` | 重试清理上传回滚时残留的文件 |
| `npm run migrate:legacy -- <JSON>` | 导入 PostgreSQL/Supabase 业务导出 |
| `npm run migrate:demo -- <JSON...>` | 合并导入一个或多个浏览器演示数据文件 |
| `npm run fba:recalculate` | 备份后重算现有产品 FBA 与利润字段 |

`fba:recalculate` 会修改现有数据，脚本要求显式 `--apply`，npm 命令已包含该参数，并会先创建数据库备份。生产执行前仍应人工复核费率版本。

## 数据、附件与备份

### 运行数据布局

```text
PSR_DATA_DIR\
├── psr.db
├── uploads\
└── tmp\

PSR_BACKUP_DIR\
└── psr-<UTC 时间戳>\
    ├── psr.db
    ├── uploads\
    └── manifest.json
```

SQLite 使用 WAL 模式、外键约束、至少 5 秒 busy timeout 和 NORMAL 同步。附件写入私有目录，数据库保存相对路径、大小、MIME 和 SHA-256。

### 备份策略

```powershell
npm run storage:cleanup
npm run backup:create
npm run backup:verify -- D:\PSR\backups\psr-2026-...
```

备份脚本使用 SQLite Online Backup API 创建一致性快照，再复制附件并生成文件大小和 SHA-256 清单。自动保留最近 7 个日备份、4 个周备份和 12 个按月备份的并集。

建议：

- 每天由 Windows 计划任务创建备份。
- 每次升级和数据重算前额外创建一次手工备份。
- 至少保留一份完整备份在另一台受控设备或离线介质。
- 每季度执行一次恢复演练。

恢复脚本只允许写入空数据目录，并要求设置 `PSR_SERVICE_STOPPED=true` 和 `PSR_RESTORE_CONFIRM=RESTORE_TO_EMPTY_DATA_DIR`，防止覆盖在线数据。完整步骤见 [备份与恢复手册](docs/BACKUP_RUNBOOK.md)。

## 数据迁移

### PostgreSQL / Supabase

旧系统应导出 `users`、`products`、`review_rounds`、`objections`、`attachments`、`audit_log`、`notification_log` 七张业务表，并提前从 Storage 下载附件。

```powershell
$env:MIGRATION_TEMP_PASSWORD='至少12位的迁移临时密码'
$env:LEGACY_UPLOADS_DIR='D:\PSR\migration\uploads'
npm run migrate:legacy -- D:\PSR\migration\business-export.json
```

脚本会保留 UUID 和关联关系、复制附件、重新计算 SHA-256 并核对记录数。旧密码哈希不会迁移，所有迁移用户首次登录必须修改临时密码。

### 浏览器演示数据

在原演示系统相同浏览器和域名访问 `/tools/export-demo` 导出 JSON。每台电脑分别导出后执行：

```powershell
$env:MIGRATION_TEMP_PASSWORD='至少12位的迁移临时密码'
npm run migrate:demo -- D:\PSR\migration\pc1.json D:\PSR\migration\pc2.json
```

脚本按账号合并用户，并为不同来源的重复产品编号添加后缀。浏览器演示附件只有元数据，没有可恢复的文件内容，因此不会导入附件。

## API 概览

API 使用同源 Cookie 会话，响应为 JSON。除登录和健康检查外，业务接口均要求已登录并完成首次密码修改。

| 路径 | 方法 | 用途 |
| --- | --- | --- |
| `/api/auth/login` | `POST` | 登录并创建 12 小时会话 |
| `/api/auth/logout` | `POST` | 撤销当前会话 |
| `/api/auth/password` | `POST` | 修改密码并撤销旧会话 |
| `/api/bootstrap` | `GET` | 获取当前用户可见的产品、用户、通知和统计数据 |
| `/api/products` | `GET`, `POST` | 查询或创建选品 |
| `/api/products/:id` | `PATCH`, `DELETE` | 更新选品资料或删除规则允许的记录 |
| `/api/products/:id/submit` | `POST` | 提交草稿进入分配流程 |
| `/api/products/:id/assign` | `POST` | 管理员分配或更换审核人 |
| `/api/products/batch-assign` | `POST` | 管理员执行批量智能分配 |
| `/api/products/:id/review` | `POST` | 提交新一轮审核结论 |
| `/api/products/:id/review/:roundId` | `PATCH` | 在规则允许时修改审核结论 |
| `/api/products/:id/objection` | `POST` | 提交异议进入复审 |
| `/api/products/:id/reopen` | `POST` | 撤回并创建新修订版本 |
| `/api/development/:id` | `PATCH` | 更新开发字段或推进开发阶段 |
| `/api/settings/assignment` | `GET`, `PATCH` | 管理员查看/修改自动分配规则 |
| `/api/import` | `POST` | 管理员导入表格记录 |
| `/api/upload` | `POST` | 上传选品、审核或开发附件 |
| `/api/files/:id` | `GET` | 权限校验后下载附件 |
| `/api/users` | `GET`, `POST` | 管理员查询/创建用户 |
| `/api/users/:id` | `PATCH`, `DELETE` | 管理员更新、停用或删除规则允许的用户 |
| `/api/notifications` | `GET` | 获取通知日志 |
| `/api/system/status` | `GET` | 管理员读取自托管运行状态 |
| `/api/health` | `GET` | 服务和数据库健康检查 |

接口字段和校验规则以 `app/api`、`lib/api/schemas.ts` 和 `prisma/schema.prisma` 为准。

## 安全设计

- 密码使用随机盐 scrypt（N=32768、r=8、p=1）哈希，不保存明文或可逆密码。
- 会话原始令牌只存在 `HttpOnly`、`SameSite=Lax` Cookie 中，SQLite 只保存 SHA-256。
- 会话有效期 12 小时；停用账号、改密和登出会撤销相关会话。
- 管理员发放临时密码，用户首次登录必须改密后才能访问业务接口。
- 写请求校验 Origin/Host 和 `Sec-Fetch-Site`，降低跨站请求风险。
- 登录接口包含持久化限流状态。
- API 输入统一使用 Zod 校验，并在服务端执行角色和资源关系检查。
- 附件校验扩展名、MIME、文件签名、10 MB 大小上限和产品权限。
- 附件不位于 `public`；下载路径执行 `path.resolve` 边界校验，并返回 `nosniff`、`no-store`。
- 应用设置 CSP、`X-Frame-Options: DENY`、Referrer Policy 和 Permissions Policy 等安全响应头。
- 飞书凭据只存在服务端环境变量，不通过管理页面回显或写入数据库。

当前默认部署面向受控 HTTP 内网。HTTP 无法抵抗同一网络中的被动监听，应配合可信终端、受控交换机/VLAN 和严格的 Windows 防火墙规则。若通过反向代理启用 HTTPS，必须设置 `PSR_COOKIE_SECURE=true`。更多说明见 [安全基线](docs/SECURITY_HARDENING.md)。

## 项目结构

```text
PSR\
├── app\
│   ├── api\                 Next.js API Route Handlers
│   ├── globals.css          全局界面样式
│   └── [[...slug]]\         应用页面入口
├── components\
│   └── ReviewSystem.tsx     工作台、选品、审核、开发和管理界面
├── lib\
│   ├── api\                 鉴权、校验、序列化和业务数据处理
│   ├── generated\prisma\   生成的 Prisma Client
│   ├── security\            密码、会话和登录限流
│   ├── self-hosted\         SQLite 路径、文件存储与部署支持
│   ├── assignment.ts        智能审核分配
│   ├── development.ts       开发档案和序列化
│   ├── development-rules.ts 开发阶段 SLA 规则
│   └── product-calculations.ts FBA 与利润计算
├── prisma\
│   ├── migrations\          SQLite 迁移
│   ├── schema.prisma        数据模型
│   └── seed.ts              管理员初始化
├── scripts\                 检查、迁移、备份和维护脚本
├── docs\                    部署、备份和安全专项文档
├── proxy.ts                 路由保护和同源写请求校验
├── next.config.mjs          standalone 与安全响应头配置
└── package.json
```

## 限制与注意事项

- SQLite 部署只允许一个 PSR 应用实例。不要使用 PM2 cluster、多容器副本或多台服务器共享同一个数据库文件。
- 数据目录必须位于本机磁盘，不支持 NAS、SMB 共享、OneDrive 或同步盘。
- 系统是公司内网业务应用，不应在没有 HTTPS、反向代理和额外边界防护的情况下直接暴露到公网。
- 飞书是可选增强功能；核心流程不应依赖外网通知是否成功。
- 2026 FBA 费率属于估算规则，采购前必须在 Seller Central 复核，并在 Amazon 调价后更新实现与测试。
- CI 中生产依赖安全审计目前会显示告警但不阻断构建；发布负责人仍需审阅审计结果。
- 上传上限为单文件 10 MB、每个产品最多 40 个附件。支持 JPG、PNG 和 PDF。
- 生产升级顺序应为：创建备份 → 安装依赖 → 应用迁移 → 构建 → 自检 → 单实例启动 → 业务抽查。

## 进一步阅读

- [Windows 11 自托管部署](docs/PRODUCTION_SETUP.md)
- [备份与恢复手册](docs/BACKUP_RUNBOOK.md)
- [自托管安全基线](docs/SECURITY_HARDENING.md)
