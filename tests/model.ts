import { createServer } from 'node:http'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
export async function fixtureModel(root: string) {
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const data = JSON.parse(body)
    const prompt = JSON.stringify(
      data.messages.filter((m: { role: string }) => m.role === 'user').at(-1)?.content,
    )
    const readChapterTemplate = prompt.includes('TASK=BOOK_OVERVIEW')
    const evidenceNeeded = prompt.includes('TASK=ANSWER') || prompt.includes('TASK=FLOW')
    const toolResponse = data.messages.findLast(
      (message: { role: string }) => message.role === 'tool',
    )
    const useIndex = data.tools?.some(
      (tool: { function: { name: string } }) => tool.function.name === 'codegraph_explore',
    )
    const tool = useIndex ? 'codegraph_explore' : 'search_source'
    const requestTool = (evidenceNeeded || readChapterTemplate) && !toolResponse
    const result = JSON.stringify(toolResponse?.content ?? '')
    const expectedFile = prompt.includes('搜索未索引的文件') ? 'reader.unparsed' : 'reader.ts'
    const answer =
      (readChapterTemplate && !result.includes('动机 → 定义')) ||
      (evidenceNeeded && (!result.includes('skip') || !result.includes(expectedFile)))
        ? '缺少源码依据'
        : teachingReply(
            prompt,
            JSON.stringify(
              data.messages.filter(
                (m: { role: string }) => m.role === 'system' || m.role === 'developer',
              ),
            ),
          )
    const delta = requestTool
      ? {
          role: 'assistant',
          tool_calls: [
            {
              index: 0,
              id: 'call_reader',
              type: 'function',
              function: {
                name: readChapterTemplate ? 'read_skill_reference' : tool,
                arguments: JSON.stringify(
                  readChapterTemplate
                    ? { name: 'textbook-chapter/references/chapter-template.md' }
                    : { query: useIndex ? 'reader.ts read' : 'skip' },
                ),
              },
            },
          ],
        }
      : { role: 'assistant', content: answer }

    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    for (const choice of [
      { delta, finish_reason: null },
      { delta: {}, finish_reason: requestTool ? 'tool_calls' : 'stop' },
    ]) {
      res.write(
        'data: ' +
          JSON.stringify({
            id: 'fixture',
            object: 'chat.completion.chunk',
            created: 1,
            model: 'reader',
            choices: [{ index: 0, ...choice }],
          }) +
          '\n\n',
      )
    }
    res.end('data: [DONE]\n\n')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const pi = join(root, 'state', 'pi')
  await mkdir(pi, { recursive: true })
  await writeFile(
    join(pi, 'models.json'),
    JSON.stringify({
      providers: {
        fixture: {
          api: 'openai-completions',
          baseUrl: 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/v1',
          apiKey: 'fixture',
          models: [{ id: 'reader' }],
        },
      },
    }),
  )
  return () => server.close()
}
function teachingReply(prompt: string, instructions: string) {
  const bookStage = prompt.match(/TASK=BOOK_(INIT|OUTLINE|OVERVIEW|ALIGN)/)?.[1]
  if (bookStage) {
    const headings: Record<string, string> = {
      INIT: '# textbook-init',
      OUTLINE: '# textbook-outline',
      ALIGN: '# textbook-outline',
      OVERVIEW: '# textbook-chapter',
    }
    const stageHeading = headings[bookStage]
    if (
      !instructions.includes('# textbook\\n') ||
      !stageHeading ||
      !instructions.includes(stageHeading) ||
      !instructions.includes('## 事实保真')
    ) {
      return '模型请求缺少本阶段的教材规范'
    }
  }

  if (bookStage === 'ALIGN' && prompt.includes('辨认接口边界') && prompt.includes('模块边界'))
    return JSON.stringify({ destinations: ['2. 模块边界'] })
  if (bookStage === 'INIT')
    return JSON.stringify({
      subject: '文件筛选模块',
      audience: '首次阅读 Reader 的程序员',
      sources: ['reader.ts'],
    })

  if (prompt.includes('TASK=ANSWER') && prompt.includes('两个 return 语句'))
    return JSON.stringify({
      text: 'hidden=true => skip\nhidden=false => read',
      refs: [
        { path: 'reader.ts', line: 2 },
        { path: 'reader.ts', line: 3 },
      ],
    })
  if (prompt.includes('TASK=ANSWER') && prompt.includes('搜索未索引的文件'))
    return JSON.stringify({
      text: '根据原文，隐藏时跳过。',
      refs: [{ path: 'reader.unparsed', line: 2, end: 2 }],
    })

  if (bookStage === 'OUTLINE' && prompt.includes('首次阅读 Reader 的程序员'))
    return JSON.stringify({
      title: 'Reader 设计与实现',
      design: {
        bigIdeas: [
          prompt.includes('用中文写作，保留实际代码标识符')
            ? '用返回值表达决策'
            : 'Tool instructions',
        ],
        understandings: ['决策与实际读取分离'],
        questions: ['由谁执行实际读取？'],
        transfer: ['能在相邻模块中辨认决策边界'],
        objectives: ['指出返回值的消费方', '辨认接口边界'],
      },
      parts: [
        {
          title: '工程总览',
          chapters: [
            {
              title: '仓库结构',
              goal: '定位项目说明及实现',
              understandings: [1],
              objectives: [1],
              sources: ['README.md'],
              sections: ['项目定位'],
            },
            {
              title: '模块边界',
              goal: '说明决策函数的输入和输出',
              understandings: [1],
              objectives: [1],
              sources: ['reader.ts'],
              sections: ['源码组织'],
            },
          ],
        },
        {
          title: '文件筛选',
          chapters: [
            {
              title: '隐藏标记',
              goal: '解释分支',
              understandings: [1],
              objectives: [1],
              sources: ['reader.ts'],
              sections: ['分支与返回值'],
            },
          ],
        },
      ],
    })
  if (
    bookStage === 'OVERVIEW' &&
    prompt.includes('分支与返回值') &&
    prompt.includes('用返回值表达决策')
  ) {
    if (prompt.includes('本章：第 1 篇第 1 章《仓库结构》。本章目标：定位项目说明及实现'))
      return JSON.stringify({
        paragraphs: prompt.includes('上次输出无法解析')
          ? ['README.md 介绍了 Reader 的文件筛选用途。']
          : ['项目定位'],
        summary: '第一章定位了入口',
        terms: [{ name: '决策', definition: '输入到结果的映射' }],
      })
    if (
      prompt.includes('本章：第 1 篇第 2 章《模块边界》。本章目标：说明决策函数的输入和输出') &&
      prompt.split('全书目录与设计：')[0].includes('辨认接口边界') &&
      prompt.includes('第一章定位了入口') &&
      prompt.includes('输入到结果的映射')
    )
      return JSON.stringify({
        paragraphs: ['reader.ts 根据隐藏标记返回读取或跳过的决定。'],
        summary: '已解释决策函数',
        terms: [],
      })
  }
  if (prompt.includes('TASK=FIX_REFERENCE')) return '{"ref":null}'
  if (prompt.includes('TASK=FIX_EDGE') && prompt.includes('可见'))
    return JSON.stringify({
      edge: {
        from: 'n0',
        to: 'n2',
        label: '可见',
        uncertain: false,
        ref: { path: 'reader.ts', line: 3 },
        evidence: "return 'read'",
      },
    })
  if (prompt.includes('TASK=FIX_EDGE')) return '{"edge":null}'
  if (prompt.includes('TASK=VERIFY_DIRECTIONS'))
    return JSON.stringify({
      directions: [
        { index: 0, from: 'n0', to: 'n1' },
        { index: 1, from: 'n0', to: 'n2' },
        { index: 2, from: 'n0', to: 'n1' },
      ],
    })
  if (prompt.includes('TASK=FIX_STEP')) return '{"step":null}'
  if (prompt.includes('TASK=FLOW'))
    return JSON.stringify({
      nodes: ['检查标记', '跳过文件', '读取文件', '外部配置'].map((title, i) => ({
        id: 'n' + i,
        title,
        explanation: title,
        ref: { path: i === 3 ? 'absent.ts' : 'reader.ts', line: i + 1 },
      })),
      edges: [
        {
          from: 'n0',
          to: 'n1',
          label: '隐藏',
          uncertain: false,
          ref: { path: 'reader.ts', line: 2 },
          evidence: "if (hidden) return 'skip'",
        },
        {
          from: 'n0',
          to: 'n2',
          label: '可见',
          uncertain: false,
          ref: { path: 'reader.ts', line: 0 },
          evidence: "return 'read'",
        },
        {
          from: 'n0',
          to: 'n2',
          label: 'hidden 为真',
          uncertain: false,
          ref: { path: 'reader.ts', line: 2 },
          evidence: "if (hidden) return 'skip'",
        },
        {
          from: 'n2',
          to: 'n0',
          label: '回到入口',
          uncertain: false,
          ref: { path: 'reader.ts', line: 1 },
          evidence: 'function read(hidden: boolean)',
        },
        {
          from: 'n0',
          to: 'n3',
          label: '读取配置',
          uncertain: false,
          ref: { path: 'reader.ts', line: -1 },
        },
        { from: 'n0', to: 'missing', label: '其他关系', uncertain: true },
      ],
      steps: [
        { node: 'n0', text: '判断文件是否隐藏' },
        { node: 'n1', text: '命中条件后跳过' },
        { node: 'n2', text: '否则读取文件' },
        { node: 'missing', text: '动态配置' },
      ],
      selfCheck: { question: '何时跳过？', answer: '隐藏时。' },
    })
  if (prompt.includes('TASK=REPLAN'))
    return JSON.stringify({
      stations: [2, 1].map((index) => ({
        index,
        reason: '先看返回值对应的分支。',
        ref: { path: 'reader.ts', line: 3 },
      })),
    })
  if (prompt.includes('TASK=ROUTE'))
    return JSON.stringify({
      topics: ['为何跳过文件？', '怎样读取文件？', '怎样返回结果？'].map((title) => ({
        title,
        theme: '读取流程',
        reason: '从可观察行为追踪实现。',
        ref: { path: 'reader.ts', line: 2 },
      })),
    })
  if (prompt.includes('TASK=LESSON'))
    return JSON.stringify({
      text: '隐藏标记决定文件能否被读取。',
      refs: [{ path: 'reader.ts', line: 2, end: 3 }],
    })
  if (prompt.includes('TASK=ARCHITECTURE'))
    return JSON.stringify({
      nodes: [
        {
          id: 'read',
          title: '文件读取模块',
          explanation: '根据标记读取文件',
          ref: { path: 'reader.ts', line: 1 },
        },
      ],
      edges: [],
      selfCheck: { question: '哪个模块决定跳过文件？', answer: '文件读取模块。' },
    })
  if (
    prompt.includes('TASK=ANSWER') &&
    prompt.includes('命中条件后跳过') &&
    prompt.includes('reader.ts')
  )
    return JSON.stringify({
      text: '当前步骤在第二行检查隐藏标记。',
      refs: [{ path: 'reader.ts', line: 2, end: 2 }],
    })
  if (prompt.includes('TASK=ANSWER'))
    return JSON.stringify({
      text: '隐藏文件会跳过，其他文件会读取。',
      refs: [{ path: 'reader.ts', line: 2, end: 2 }],
    })
  return 'Reader 帮助开发者读取文件，典型用法是检查文件是否隐藏。'
}
