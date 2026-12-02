// The iframe keeps the upstream viewer's globals and document listeners scoped to one diagram.
window.openLessonDiagram = function (xml, onSelect, color) {
  const documentNode = new DOMParser().parseFromString(xml, 'application/xml').documentElement
  if (documentNode.nodeName !== 'mxGraphModel') throw Error('图形内容无法读取')
  const container = document.getElementById('graph')
  // The viewer places its toolbar in a margin above the graph.
  container.style.height = 'calc(100% - ' + GraphViewer.prototype.toolbarHeight + 'px)'
  mxResources.parse('zoomOut=缩小\nzoomIn=放大\nfit=适应画布\nclose=关闭')
  const viewer = new GraphViewer(container, documentNode, {
    lightbox: false,
    toolbar: 'zoom',
    'auto-fit': true,
    center: true,
    'toolbar-nohide': true,
    resize: false,
  })
  const graph = viewer.graph
  const highlight = new mxCellHighlight(graph, color, 3)
  graph.setPanning(true)
  graph.panningHandler.useLeftButtonForPanning = true
  let start
  graph.addMouseListener({
    mouseDown(_sender, event) {
      start = { x: event.getX(), y: event.getY(), id: event.getCell()?.id }
    },
    mouseMove() {},
    mouseUp(_sender, event) {
      const cell = event.getCell()
      if (
        start &&
        cell?.vertex &&
        cell.id === start.id &&
        Math.hypot(event.getX() - start.x, event.getY() - start.y) < graph.tolerance
      ) {
        onSelect(cell.id)
      }
      start = undefined
    },
  })
  return function focus(id) {
    const cell = graph.getModel().getCell(id)
    if (!cell) return
    if (graph.view.scale < 0.85) graph.zoomTo(1)
    graph.scrollCellToVisible(cell, true)
    highlight.highlight(graph.view.getState(cell))
  }
}
