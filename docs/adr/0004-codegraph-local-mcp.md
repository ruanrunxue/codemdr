# Pi 通过本地 MCP 使用 CodeGraph

教学平台为学习者选定的仓库构建 CodeGraph 索引，并将对应的检索工具通过本地 MCP 提供给 Pi 的教学会话。CodeGraph 管理自己的源码索引；平台用独立的 SQLite 学习记录保存课程、进度和引用对应的提交版本，使索引可以重建而学习进度可以继续使用。

Pi 用索引定位相关符号和调用关系，并回到对应版本的源码核对具体实现。[CodeGraph 工具说明](https://github.com/colbymchenry/codegraph/blob/1dd70eb2f9987e2110f8962557f467f6107a94ae/README.md#L602-L612) · [Pi 的 MCP 接口](https://github.com/earendil-works/pi/blob/v1.7.0/packages/coding-agent/docs/mcp.md)
