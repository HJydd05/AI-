# Supabase 配置指南

## 1. 创建 Supabase 项目

### 方式 A：Supabase Cloud（推荐，快速开始）

1. 访问 [supabase.com](https://supabase.com) 注册/登录
2. 点击 **New Project**，填写项目名称（如 `ai-translation`）
3. 设置数据库密码（妥善保存）
4. 选择区域（推荐 Southeast Asia / Singapore）
5. 等待项目创建完成（约 2 分钟）

### 方式 B：本地 Supabase（离线开发）

```bash
# 安装 Supabase CLI
npm install -g supabase

# 在项目根目录启动本地 Supabase
cd AI-Translation
supabase start
```

本地服务地址：
- Studio: http://localhost:54323
- API: http://localhost:54321
- DB: localhost:54322

## 2. 应用数据库迁移

### Cloud 方式

1. 进入 Supabase Studio → **SQL Editor**
2. 复制 `supabase/migrations/20260730120000_init_user_table.sql` 内容
3. 粘贴并执行

### 本地方式

```bash
supabase db reset   # 重置并应用所有迁移
# 或
supabase migration up  # 仅应用新迁移
```

## 3. 获取 API 密钥

### Cloud 方式

进入 **Project Settings → API**，获取：
- `Project URL`：如 `https://xxxxx.supabase.co`
- `anon public` key：前端使用
- `service_role` key：仅后端使用（保密！）

### 本地方式

```bash
supabase status  # 查看本地服务地址和密钥
```

## 4. 配置环境变量

将获取的值填入 `.env` 文件：

```bash
# 项目根目录 .env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...your-anon-key
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...your-service-role-key
```

## 5. 数据模型概览

| 表名 | 用途 | RLS |
| --- | --- | --- |
| `user_profile` | 用户额度、配额重置日期 | 用户只能读写自己的 |
| `translation_history` | 最近 50 条翻译历史 | 用户只能读写自己的 |
| `glossary` | 术语库 | 用户只能管理自己的 |
| `document_task` | 文档翻译异步任务 | 用户只能读取自己的 |

### 关键设计

- **自动创建 profile**：用户注册（auth.users 插入）时，触发器自动在 `user_profile` 表创建记录
- **惰性配额重置**：不使用定时任务，而是在每次请求时检查 `quota_reset_date`，过期则重置 `used_quota`
- **RLS 策略**：所有表都启用了行级安全，用户只能访问自己的数据
- **service_role 绕过 RLS**：后端使用 service_role key 时可以访问所有数据（用于文档任务写入等）

## 6. MVP-P0 阶段说明

MVP-P0 默认免登录（共用后端 Key + 限流），Supabase 主要用于：
- P0.5：用户注册/登录
- Phase 2：翻译历史、术语库、文档任务管理

如果暂时不需要用户系统，可以跳过 Supabase 配置，后端会使用内存限流和配额。
