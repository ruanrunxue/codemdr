# 技术选型与工程目录（讨论稿）

已确认的交付形式是一条命令启动的本地应用。浏览器使用 React 和 draw.io 查看器，本地服务使用 Node.js、TypeScript 和 Pi，通过本地 MCP 查询 CodeGraph，学习记录保存在 SQLite 中。以下是待确认的工程组织建议。[本地应用架构](adr/0001-local-execution-browser.md)

## 包和目录（待确认）

建议保留一个 npm 发布包，以根目录下的 `server/` 和 `web/` 分别存放 Node 端入口和浏览器界面，`packages/` 存放一层平铺的 TypeScript 深模块。整个应用都在本地使用，`server` 更能说明去哪里找 HTTP 路由、启动逻辑和资源管理。两端随同一个包交付，直接放在根目录即可。

```text
package.json
server/                  CLI、Fastify 启动、HTTP 路由、静态资源与生命周期
web/                     React、源码阅读、draw.io 查看器与节点交互
packages/
  workspace/             工作区导入与复用、读取源码、索引状态和 MCP 接入
    index.ts             对外入口
    lib/                 Git、文件系统和 CodeGraph 实现
    tests/               本模块的测试和样例
  teaching/              Pi 会话、课程与问答、引用查证和图文生成
  learning-records/      课程、进度和对话的保存与恢复，内部使用 SQLite
docs/                    学习路线和架构决定
```

三个模块采用相同的目录约定。每个模块可以有多个公开的根文件；其他模块及应用代码只从这些入口导入。`lib/` 和其他子目录为私有。模块内部可自由组织；测试经过公开入口，可以共用本模块的测试样例。依赖方向保持无环。实现阶段用 dependency-cruiser 检查覆盖 `server/`、`web/` 和 `packages/` 的依赖图，防止应用代码绕过入口。命名的入口仅暴露调用方实际使用的能力。

按此目录提案，Fastify 的路由注册和资源管理集中在 `server/`。它将学习者选择的工作区交给教学模块，将生成结果交给学习记录模块。教学模块通过工作区的公开入口核对源码；学习记录负责 SQLite 中的组织方式和续学规则。浏览器使用适合浏览器的公开课程数据及事件，Node 专用依赖留在本机进程内。

命名参考：Memos 在根目录使用 `server/` 与 `web/`，Dockge 使用 `backend/` 与 `frontend/`。对于多个应用共存的工程，Turborepo 的 kitchen-sink 示例在 `apps/` 下按应用命名，包含 `admin/`、`api/`、`blog/` 和 `storefront/`。[Memos 目录](https://github.com/usememos/memos/tree/d7c8b6703e101a4eb9a7cc1091adebf7024a26de) · [Dockge 目录](https://github.com/louislam/dockge/tree/0329dabb5003f206d4fd9f7403a6af26d7138497) · [Turborepo 示例](https://github.com/vercel/turborepo/tree/4ec5c46c4e69307849ca6bdad64bcd7946412039/examples/kitchen-sink/apps)

## 框架与进程

首版直接使用 Fastify，优先控制本地应用的依赖和装配成本。一个 HTTP 监听端口提供构建好的 React 页面和后端接口。应用入口负责注册路由、初始化资源，并在关闭时释放资源。

发布版只有一个平台 HTTP 主进程。React 和 draw.io 查看器 的 JavaScript 由浏览器执行。Node 主进程运行 Fastify、Pi SDK 和嵌入式 SQLite。启用一个本地 stdio MCP 连接时，加上 CodeGraph 子进程，平台侧通常有两个长期运行的进程。每张新图通过临时 draw.io MCP 子进程生成，保存后即可复用。浏览器自身、Git 下载等临时进程和开发时可选的 Vite 热更新进程单独计算。

若以后要求索引查询也在同一个 Node 进程内完成，可另行评估嵌入 CodeGraph 的 TypeScript 接口。这涉及重新讨论已确认的本地 MCP 接入决定。[CodeGraph 的 TypeScript 接口](https://github.com/colbymchenry/codegraph/blob/1dd70eb2f9987e2110f8962557f467f6107a94ae/site/src/content/docs/reference/api.md)

## 工具选择

| 用途 | 建议 | 考虑 |
| --- | --- | --- |
| 构建与交付 | Node.js 24、TypeScript ESM、npm、Vite | Vite 构建浏览器资源，TypeScript 编译服务端。由本地服务提供构建好的页面及 API，一次启动。 |
| 本地接口 | Fastify 已确认，建议搭配 HTTP JSON 和 SSE | 导入、提问等操作通过 HTTP 请求提交；索引进度、回答增量和完成状态通过 SSE 推送。 |
| 讲解与画图 | Zod、draw.io 官方本地 MCP | Zod 校验 Pi 产出的图文结构，服务端另行核对源码引用；draw.io 排版并生成原生图形，本地查看器聚焦当前步骤。 |
| 本地数据 | Node 内置的 `node:sqlite`、参数化 SQL 和按序执行的迁移 | 保存课程、问答和学习进度。CodeGraph 自行维护索引。 |
| 测试 | Vitest、Playwright | 模块测试就近放置，用临时 SQLite 库验证续学；浏览器测试检验导入、源码跳转和节点追问。真实 Pi 生成课程的教学验收按学习路线设计执行。 |

## 用一节课检验分工

浏览器请求某个知识点，本地应用先查询已保存的课程。需要生成内容时，教学模块让 Pi 通过本地 MCP 查索引，结合仓库原文生成步骤、图和源码引用。教学模块请工作区模块核对路径和行号，处理待查证的引用。本地应用把结果交给学习记录模块保存，并通知浏览器。本地 draw.io MCP 根据课程数据排版，浏览器聚焦节点并打开源码。同一知识点下次打开可以读取已保存的课程。
