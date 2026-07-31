# Supabase 密钥与连接配置说明

> 适用范围：AI 英文翻译项目（前端 `apps/web` + 后端 `apps/api`）
> 目的：讲清 Supabase 的「两把钥匙」分工、各自填到哪里、以及最常见的配置坑。

---

## 1. 核心概念：两把钥匙，绝不能混用

Supabase 每个项目有两类密钥，权限和安全边界完全不同：

| 钥匙 | 名称 | 使用方 | 权限 | 能否暴露给浏览器 |
|------|------|--------|------|------------------|
| **anon / public key** | 发布密钥（Publishable） | 前端（浏览器） | 受 RLS 行级安全限制，只能访问被允许的数据 | ✅ 可以（本来就设计为公开） |
| **service_role key** | 服务密钥（Secret） | 后端（服务器） | **绕过 RLS**，拥有完整数据库权限 | ❌ **绝对不能**进前端 / 进 git |

本项目里：
- **登录 / 注册 / 前端读用户资料** → 走前端 `supabase-js`，用 **anon key**
- **术语库 / 历史 / 文档落库等服务端写操作** → 走后端 `supabase-py`，用 **service_role key**

两把钥匙都来自**同一个 Supabase 项目**，但填在**不同文件、不同变量**里。

---

## 2. 密钥 → 文件 → 变量 对照表

| 用途 | 变量名 | 配置文件 | 取值格式 |
|------|--------|----------|----------|
| 前端项目地址 | `NEXT_PUBLIC_SUPABASE_URL` | `apps/web/.env.local` | `https://<项目ref>.supabase.co` |
| 前端 anon 密钥 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `apps/web/.env.local` | `sb_publishable_<ref>_<JWT>` 或旧版 `eyJ...` |
| 后端项目地址 | `SUPABASE_URL` | `apps/api/.env` | `https://<项目ref>.supabase.co` |
| 后端服务密钥 | `SUPABASE_SERVICE_ROLE_KEY` | `apps/api/.env` | `sb_secret_<ref>_<JWT>` 或旧版 `eyJ...` |

> URL 前后端**必须一致**（同一个项目），否则会出现「钥匙与地址不匹配」类错误。

---

## 3. 去哪里拿这两把钥匙

1. 打开 Supabase 控制台 → 选中本项目（`imhstqyhbbmgauseejhu`）→ **Project Settings → API**。
2. 页面上能看到两组：
   - **Project URL** → 填到上面的 `*_SUPABASE_URL`
   - **anon / public** 那一栏（标注 Publishable）→ 这是前端 anon key
   - **service_role** 那一栏（标注 Secret）→ 这是后端 service_role key

> 复制时**整段复制**，包括 `sb_publishable_` / `sb_secret_` 前缀和后面那一长串 JWT。新版密钥前缀后还有一段项目 ref，再后面才是真正的 JWT 主体，缺一不可。

---

## 4. 正确填写示例

`apps/web/.env.local`（前端，只用 anon）：
```env
NEXT_PUBLIC_SUPABASE_URL=https://imhstqyhbbmgauseejhu.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_<ref>_<这里是一长串JWT>
```

`apps/api/.env`（后端，只用 service_role）：
```env
SUPABASE_URL=https://imhstqyhbbmgauseejhu.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sb_secret_<ref>_<这里是一长串JWT>
```

> 后端 `.env` 当前已有这两个字段且已填好 service_role key，一般无需改动。

---

## 5. 常见故障与排查

### 5.1 前端登录/注册报 `Invalid API key`
- **现象**：`{message:"Invalid API key", hint:"Double check your API key."}`
- **根因**：几乎总是 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 填错——最典型是**被截断**（只粘了 `sb_publishable_<ref>` 前缀，丢了后面的 JWT 主体；合法 key 几百字符，若只有几十字符就是截断）。
- **排查**：把 `.env.local` 里的值长度看一眼，< 100 字符即为截断。重新从 Dashboard 整段复制。
- **注意**：这不是后端 API 报错。本项目后端没有 auth 路由，登录是前端直连 Supabase Auth。

### 5.2 把 service_role key 填进了前端
- **后果**：service_role 绕过 RLS，一旦进浏览器就等于把数据库管理员权限暴露给用户，**严重安全风险**。
- **修法**：前端只用 anon key；service_role 只留在后端 `.env`。

### 5.3 两把钥匙不属于同一项目
- **现象**：URL 的 ref 与 key 里的 ref 不一致 → 各种鉴权/RLS 错误。
- **修法**：确认 `NEXT_PUBLIC_SUPABASE_URL` 与两把 key 都来自同一个 Supabase 项目。

### 5.4 改了 `.env.local` 没生效
- **原因**：Next.js 在**启动时**读取环境变量，运行期修改不会热更新。
- **修法**：改完重启前端开发服务器：
  ```bash
  pnpm --filter @ai-translation/web dev
  ```

### 5.5 后端写 Supabase 失败 / 数据重启即丢
- **可能原因 A（GFW 网络）**：Supabase 在海外，部分网络环境直连被挡（`*.supabase.co` 连接/SSL 失败）。本项目已做**内存兜底**，连不上时术语/历史/文档走进程内存，重启即清空——对「免登录 + 轻限流」的 MVP 阶段可暂接受。
- **可能原因 B（需要代理）**：若你所在网络需代理才能出网到 Supabase，注意 `supabase-py` 的 `create_client` **不会自动读取** `.env` 的 `HTTP_PROXY`，需要改 `apps/api/app/utils/supabase_client.py` 把代理显式传入（该 client 支持 `proxy=` 参数）。
- **验证端到端持久化**：做一次翻译并建一条术语 → **彻底重启后端** → 再看历史/术语是否还在。还在 = 已落库；没了 = 仍是内存兜底（网络问题）。

### 5.6 后端报 `Invalid API key`（启动/初始化时）
- **旧坑**：`supabase-py` 旧版（2.10.0）会用 JWT 正则拒收 `sb_secret_...` 格式 key，导致整个后端静默跑内存。本项目已升级到 `supabase 2.31.0` 解决。若重装依赖后复现，先确认版本。

---

## 6. 安全红线（务必遵守）

1. `SUPABASE_SERVICE_ROLE_KEY` **永不**出现在前端代码、`apps/web` 任何文件、或 git 提交中。
2. anon key 虽可公开，但仍应受 **RLS** 约束；不要因为用了 anon 就放松表级权限设计。
3. `.env` / `.env.local` 已加入 `.gitignore`；若未忽略，先确认再加，避免密钥入库。
4. 真要轮换密钥，前后端的 key 要**成对**从同一项目重新生成并更新。

---

## 7. 本项目相关文件索引

| 文件 | 作用 |
|------|------|
| `apps/web/lib/supabase/client.ts` | 浏览器端 Supabase 客户端（用 anon key） |
| `apps/web/lib/supabase/server.ts` | 服务端（SSR）Supabase 客户端（用 anon key） |
| `apps/web/middleware.ts` | 刷新 Supabase session（用 anon key） |
| `apps/web/app/auth/login/page.tsx` | 登录页（调 `signInWithPassword`） |
| `apps/web/app/auth/register/page.tsx` | 注册页（调 `signUp`） |
| `apps/api/app/utils/supabase_client.py` | 后端 Supabase 客户端单例（用 service_role key） |
| `apps/api/app/config.py` | 后端配置加载（读 `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`） |
| `supabase/migrations/*.sql` | 数据库表结构（建表 + 多语种约束，需在 Dashboard SQL Editor 执行） |

---

_关联文档：`后端交付-TrackC-多语种与缺陷修复.md`（5 项缺陷修复 + 前端适配合同）、`数据库迁移执行指南.md`（建表步骤）。_
