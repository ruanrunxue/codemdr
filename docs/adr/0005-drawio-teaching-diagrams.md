# 用 draw.io 展示项目概览图和源码流程图

首版选择 draw.io 作为两类教学图的共同画布，取代最初选用的 tldraw。教学平台计划随本地应用向学习者分发，draw.io 源码的 Apache 2.0 许可适合这一交付方式，两类图也可以共用节点选择、聚焦和源码跳转逻辑。[draw.io 源码许可与素材条款](https://github.com/jgraph/drawio/tree/v32.7.10#license)

采用固定版本的官方 MCP App Server，通过本机标准输入输出调用 `create_diagram`。Pi 和 CodeGraph 查证课程关系，平台把这些关系交给 MCP，以 Mermaid 表达节点、分支标签和待确认的虚线。官方服务完成布局并返回可编辑的 draw.io XML。此接口也支持已有课程允许的 30 个节点。[官方服务与工具说明](https://github.com/jgraph/drawio-mcp/tree/b7941af5541ba45edb72d6db164302294bf6cb40/mcp-app-server)

每张图首次打开时，平台读取已保存的课程，生成的图另存于 SQLite。同一课程节点始终对应同一个图形 ID，课内查看器据此联动讲解步骤、源码和追问。
