import Fastify from 'fastify'
import staticFiles from '@fastify/static'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openRecords } from '../packages/learning-records/index.ts'
import { preview, download, files, source, type ImportRequest } from '../packages/workspace/index.ts'

const home = process.env.CODEMDR_HOME || join(homedir(),'.codemdr')
const records = openRecords(home)
const app = Fastify()
app.addHook('onRequest',async (request,reply)=>{
  const host = request.headers.host || ''
  const origin = request.headers.origin
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || (origin && origin !== 'http://'+host))
    return reply.code(403).send({message:'请从本机应用打开此页面'})
})
app.setErrorHandler((error: Error,_req,reply)=>reply.code(400).send({message:error.message}))
app.get('/api/config',async()=>({root:join(homedir(),'codemdr-workspace')}))
app.get('/api/repos',async()=>records.all())
app.post<{Body:ImportRequest}>('/api/preview',async req=>preview(req.body))
app.post<{Body:ImportRequest}>('/api/import',async req=>{
  const plan=preview(req.body)
  if(plan.path!==req.body.destination) throw Error('请重新确认下载位置')
  const repo=await download(plan)
  records.save(repo)
  return repo
})
app.get<{Params:{id:string}}>('/api/repos/:id/files',req=>files(records.get(req.params.id)))
app.get<{Params:{id:string},Querystring:{path:string}}>('/api/repos/:id/source',async req=>({text:await source(records.get(req.params.id),req.query.path)}))
await app.register(staticFiles,{root:fileURLToPath(new URL('../dist',import.meta.url))})
app.addHook('onClose',async()=>records.close())
process.on('SIGTERM',()=>void app.close())
process.on('SIGINT',()=>void app.close())
console.log(await app.listen({port:Number(process.env.PORT ?? 4173),host:'127.0.0.1'}))
