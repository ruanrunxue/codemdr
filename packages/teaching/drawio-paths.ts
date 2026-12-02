import { fileURLToPath } from 'node:url'

export const mcpRevision = 'b7941af5541ba45edb72d6db164302294bf6cb40'
export const viewerRevision = '7afea0175e310a1d0ac2dad8ccc3b4ada0b01b38'
export const drawioDirectory = fileURLToPath(
  new URL(
    '../../node_modules/.codemdr-drawio/' + mcpRevision + '-' + viewerRevision,
    import.meta.url,
  ),
)
