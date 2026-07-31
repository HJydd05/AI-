# 后端交付报告 — Track C：5 项问题 + 多语种扩展

> 日期：2026-07-31 ｜ 角色：后端（10 年全栈） ｜ 状态：后端代码完成，回归 30/30 通过
> 配套回归脚本：`apps/api/regression_test.py`（对线上 localhost:8000 跑，30 PASSED / 0 FAILED）

## 一、总览（5 个问题结论）

| # | 问题 | 根因 | 后端修复 | 状态 |
|---|------|------|---------|------|
| 1 | 翻译历史「加载历史记录失败」 | 后端无 `/api/history` 接口 + 前端直连 Supabase + 表不存在 + 后端从未写历史 | 新增 history 服务与路由，每次翻译落库 | ✅ 代码完成；⚠️ 持久化依赖 DB 迁移（见第三节） |
| 2 | 导出 TXT/Markdown 报 `INTERNAL_ERROR` | 中文文件名写进 `Content-Disposition` 头触发 `UnicodeEncodeError` → 500 | 改用 RFC 5987 `filename*=UTF-8''` 编码 + ASCII 兜底名 | ✅ 已验证 txt/md 均返回 200 |
| 3 | 术语库（API→应用程序接口、DTV→数字信号电视）不生效 | 旧文档翻译只按 `glossary_id` 取单条，且前端从未传该字段；术语存储与翻译路径是两套内存 | 抽出统一 `glossary_service`，翻译时自动注入用户全部术语（命中文本的才注入） | ✅ 已验证文档中 API/DTV 被正确替换 |
| 4 | 英文专业缩略词不翻译 | 非缺陷，是模型默认行为（未知缩写会保留原样） | 已在 prompt 增加缩略词规则：术语优先、已知缩写首现补全称、未知缩写原样保留、保留大小写 | ✅ 规则已加，建议后续做「缩略词表」能力 |
| 5 | 多语种互译（日/韩/俄/印/墨西哥西/法…） | 后端仅支持 en/zh，无语言检测与多语 prompt | 重写 `lang.py`（18 语种注册表 + 无依赖检测）、放开 DB 约束、新增 `GET /api/languages` | ✅ 后端完成；🔧 需前端适配（见第四节） |

---

## 二、逐项详解

### 问题 1 — 翻译历史

**根因（三层叠加）**
1. 后端根本没有 `/api/history` 接口——前端 `use-user-profile.ts` 的 `useTranslationHistory` 直接查 Supabase 的 `translation_history` 表。
2. 远程 Supabase 里这些表从未创建成功（初始化迁移未跑、CLI 不可用、DB 密码不在 `.env`）。
3. 即便表在，后端翻译时也从未把结果写进历史。

**修复**
- 新增 `app/services/history_service.py`（`record` / `list_entries` / `clear`，Supabase + 进程内存兜底，**永不抛异常**）。
- 新增 `app/api/routes/history.py`：`GET /api/history`（列出最近 50 条，游客返回空而非报错）、`DELETE /api/history`（清空）。
- 文本翻译与文档翻译完成时都调用 `history_service.record(...)`，保证每次翻译都有记录。
- `app/main.py` 已注册 history 路由。

**验证**：回归第 6 组——`/api/history` 返回 200，条目格式完整（含 `source_text`/`translated_text`/`source_lang`/`target_lang`/`type`），游客返回空列表不报错。
**遗留**：当前数据走进程内存兜底（因为 DB 表还没建，见第三节）。**重启后端进程历史会清空**，这是预期内的临时态，跑完迁移即恢复持久化。

### 问题 2 — 导出报错

**根因**：中文文件名（如 `季度技术报告.txt`）被拼进 HTTP 响应头 `Content-Disposition: attachment; filename="季度技术报告.txt"`，Starlette 按 `latin-1` 编码该头时抛 `UnicodeEncodeError` → 500，前端看到的就是 `{code: INTERNAL_ERROR, ...}`。

**修复**：`documents.py` 新增 `_content_disposition(filename)` 工具函数，按 RFC 5987 输出：
```
attachment; filename="translation"; filename*=UTF-8''%E5%AD%A3%E5%BA%A6%E6%8A%80%E6%9C%AF%E6%8A%A5%E5%91%8A.txt
```
（ASCII 兜底名 `translation` + `filename*=UTF-8''` 承载真实中文名，所有现代浏览器都认）。

**验证**：回归第 5 组——`季度技术报告.txt` 上传→翻译→导出 txt/md 均返回 200，响应头含 `filename*=UTF-8''`，正文确实被翻译。

### 问题 3 — 术语库不生效

**根因**：旧 `documents.py` 的翻译流程只用 `glossary_id` 取单条术语，而前端根本没传这个字段；同时 `glossary.py` 自己维护一套内存字典，和真正走翻译的路径是两套存储，互不相通。

**修复**
- 新增 `app/services/glossary_service.py` 作为**唯一真相源**：`list/create/update/delete` + `load_pairs_for_translation(user_id, text)`（自动注入该用户全部术语，但只保留「出现在待译文本里」的，最多 100 条）。
- `glossary.py` 路由改为委托 `glossary_service`，不再自己存。
- 文本翻译与文档翻译在调用模型前都通过 `glossary_service.load_pairs_for_translation(...)` 拉术语，合并到 prompt 的强制术语块。

**验证**：回归第 1 组——建 `API→应用程序接口`、`DTV→数字信号电视`，翻译 "The API and DTV standards are widely adopted." 输出包含「应用程序接口」与「数字信号电视」；文档翻译同样命中。

### 问题 4 — 专业缩略词

**结论**：这**不算功能缺陷**，是 LLM 的默认行为——遇到不确定的专业缩写，模型倾向于保留原词而非瞎翻。但产品体验上确实别扭，已在 prompt 里加了明确规则（规则 8–11）：
- 术语库命中的缩写**永远优先**用术语表的译法；
- 已知通用缩写（如 RTOS）→ 保留原词，首现处括号补全称（如「RTOS（实时操作系统）」）；
- 未知缩写 → **原样输出，绝不编造**；
- 保留原有大小写。

**设计建议（可后续排期）**：在术语库之外增加一层「缩写/首字母缩略词表」能力，用户可录入 `RTOS=实时操作系统` 这类条目，翻译时同术语一起注入。本期已留好 `load_pairs_for_translation` 的扩展位，加表即可，无需改翻译主链路。

### 问题 5 — 多语种扩展

**后端已完成**
- `app/utils/lang.py` 重写为 18 语种注册表（zh / zh-Hant / en / ja / ko / ru / hi / es / es-MX / pt / pt-BR / fr / de / it / ar / th / vi / id）+ 无第三方依赖的语言检测（按 Unicode 脚本区间统计 + 拉丁文停用词/变音符号打分）。
- `resolve_direction()`：`source=auto` 时自动检测；**源=目标时自动翻转**（如输入中文且目标 zh → 自动转 en），保证任何组合都输出翻译而非回显。
- 模型 prompt 改为用 `language_name()` 动态描述目标语言，不再硬编码中英。
- 新增 `GET /api/languages`，返回完整语种表（含 `code` / `name_en` / `name_native` / `name_zh`）。
- 请求模型 `translate.py` 增加 `field_validator`，拒绝不支持的语种码（源可 `auto`，目标必须是注册码），非法返回 422。
- 数据库约束放宽为正则格式校验（新增语种无需再改库）。

**验证**：回归第 4 组——`Good morning, my friend.` → ja/ko/ru/fr/es-MX 分别得到日文/韩文/俄文/法文/墨西哥西班牙文；中文→日文也正确；非法语种 `klingon` 返回 422。

---

## 三、⚠️ 必须由你（或 DBA）处理的一件事：数据库迁移

**现状**：之前发现 `supabase-py` 旧版（2.10.0）拒收 key 导致整个后端 silently 跑在内存兜底上；已升级到 `supabase 2.31.0` 修复了客户端。但**远程 Supabase 的表实际还没建**（初始化迁移从未成功执行，CLI 拉不起来，DB 密码也不在 `.env`）。

**后果**：术语库 / 历史 / 文档任务目前都落在**进程内存**，后端重启即丢；多用户也无法隔离。

**要做的事**：在 Supabase 控制台（SQL Editor）按顺序执行两个迁移文件：
1. `supabase/migrations/20260730120000_init_user_table.sql`（建表，若已跑过可跳过）
2. `supabase/migrations/20260731100000_multilang_and_fixes.sql`（放宽语种约束、补字段、术语大小写唯一、游客历史 RLS）

第二个文件是**幂等**的，可安全重跑。执行后历史/术语即持久化。

> 这一步我无法代劳：需要 Supabase 项目密码 / 控制台权限。你把密码补进 `apps/api/.env` 的 `SUPABASE_DB_PASSWORD`（或直接在控制台跑 SQL）即可。

---

## 四、🔧 前端适配详细合同（给前端同学）

**结论先说**：后端已先做完并验证。**建议前端现在直接基于 `GET /api/languages` 适配**，无需等后端再动——接口契约已稳定。

### 4.1 后端已提供的接口
- `GET /api/languages` → `{ "items": [ { "code": "ja", "name_en": "Japanese", "name_native": "日本語", "name_zh": "日语" }, ... ] }`（共 18 个，顺序即推荐展示顺序）。
- `GET /api/history`（头 `X-User-ID` 可选）→ `{ "items": [...], "total": N }`，游客返回空。
- `DELETE /api/history`（头 `X-User-ID` 可选）→ `{ "removed": N }`。

### 4.2 前端必改清单
1. **语言类型放开** — `packages/shared-types/src/index.ts`：
   - `export type Lang = "en" | "zh";` → 改为包含全部 18 码，或直接放宽为 `string`（推荐先放宽成 `string`，避免每次加语种改类型）。
   - `TranslateDirection` 当前是 `"en2zh" | "zh2en" | "auto"`，可整体废除，统一用 `source_lang`(含 `auto`) + `target_lang`(具体码)。
2. **替换 `translate-client.tsx` 的「英↔中」双按钮切换**为两个下拉框（源语言 + 目标语言），源语言默认 `auto`，目标语言默认 `zh`；下拉选项由 `GET /api/languages` 动态渲染（标签用 `name_zh` 或 `name_native`）。`useTranslate` 已支持任意 `targetLang`，无需改 hook 逻辑，只需把下拉值传进去。
3. **历史接口改走后端** — `apps/web/lib/hooks/use-user-profile.ts` 的 `useTranslationHistory`：删掉对 Supabase `translation_history` 的直接查询，改调 `GET /api/history`；清空按钮改调 `DELETE /api/history`。请求带登录用户的 `X-User-ID`（与后端一致）。这样「加载历史记录失败」会从根上消失。
4. **文档/术语页**（`document-*.tsx`、`glossary-manager.tsx`）已调后端接口，无需为多语种改逻辑，但术语/文档的目标语言选择也应接 `GET /api/languages`。

### 4.3 前端无需改的
- 翻译/文档上传/术语 CRUD 的请求体结构未变；`glossary` 字段、`stream` 字段照旧。
- 导出接口路径与参数未变（仍 `GET /api/documents/{id}/export?format=txt|md`），只是现在中文名不再 500。

---

## 五、回归测试

`apps/api/regression_test.py` 覆盖全部 5 类问题，**30 PASSED / 0 FAILED**（含术语注入、核心缺陷、缩略词、多语种矩阵、中文名导出、历史）。运行方式：后端在 `localhost:8000` 起好后执行 `.venv/Scripts/python.exe regression_test.py`。

---

## 六、下一步建议（流转给前端 / 产品）

1. **你**：执行第三节两个 SQL 迁移（或给我 Supabase 密码由我代跑）。
2. **前端**：按第四节 4.2 改 `shared-types` + `translate-client.tsx` + `use-user-profile.ts`，接入 `GET /api/languages` 与 `GET/DELETE /api/history`。
3. **产品**：问题 4 的「缩略词表」能力视优先级排期（后端已留扩展位）。
4. 交付物（本报告、迁移 SQL、回归脚本）建议上传项目资料库，并将「前端多语种适配」建为事项分配给前端同学，关注人加你和我。
