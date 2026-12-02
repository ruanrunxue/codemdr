import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {defineTool} from '@earendil-works/pi-coding-agent'
import {Type} from 'typebox'
import {z} from 'zod'
import {createRequire} from 'node:module'
import {join,dirname} from 'node:path'
import {graphCli,type Indexing} from '../workspace/indexing.ts'
import {source,type Repository} from '../workspace/index.ts'
import type {Teacher} from './model.ts'

export const Reference=z.object({path:z.string().min(1),line:z.number().int().min(1),end:z.number().int().min(1).optional()})
export type Ref=z.infer<typeof Reference>
export async function verified(repo:Repository,ref:Ref){
 try {const n=(await source(repo,ref.path)).split(/\r?\n/).length;return ref.line<=n && (ref.end??ref.line)>=ref.line && (ref.end??ref.line)<=n}catch{return false}
}
export function grounding(teacher:Teacher,indexes:Indexing){
 const clients=new Map<string,Promise<Client>>()
 async function connect(repo:Repository){
   const cwd=indexes.directory(repo)
   const client=new Client({name:'codemdr',version:'0.1.0'})
   let command=process.execPath,args=[graphCli]
   if(process.platform!=='win32'){
     const pkg=createRequire(import.meta.url).resolve('@colbymchenry/codegraph-'+process.platform+'-'+process.arch+'/package.json')
     command=join(dirname(pkg),'bin','codegraph');args=[]
   }
   const transport=new StdioClientTransport({command,args:[...args,'serve','--mcp','--path',cwd,'--no-watch','--no-telemetry'],cwd,env:{CODEGRAPH_NO_DAEMON:'1',CODEGRAPH_TELEMETRY:'0'},stderr:'ignore'})
   await client.connect(transport);client.onclose=()=>clients.delete(repo.id)
   return client
 }
 async function explore(repo:Repository,query:string){
   let pending=clients.get(repo.id)
   if(!pending){pending=connect(repo).catch(e=>{clients.delete(repo.id);throw e});clients.set(repo.id,pending)}
   const result=await (await pending).callTool({name:'codegraph_explore',arguments:{query,maxFiles:5,projectPath:indexes.directory(repo)}})
   if(result.isError)throw Error('CodeGraph 未能定位相关代码')
   return JSON.stringify(result.content).slice(0,18000)
 }
 async function ask<T>(repo:Repository,instruction:string,schema:z.ZodType<T>,query:string){
   const state=indexes.ensure(repo)
   const tool=defineTool({name:'codegraph_explore',label:'查询本地代码索引',description:'Explore local symbols and relationships by file or symbol name.',parameters:Type.Object({query:Type.String()}),async execute(_id,{query}){return {content:[{type:'text',text:await explore(repo,query)}],details:{}}}})
   let context='索引覆盖不足，请用原文核对。'
   if(state.status==='ready')try{context=await explore(repo,query)}catch{/* Use the snapshot tools when MCP is unavailable. */}
   const prompt=instruction+'\n本地索引线索：'+context+'\n只输出符合以下 JSON Schema 的 JSON。文件引用从 1 行开始。\n'+JSON.stringify(z.toJSONSchema(schema))
   let reason=''
   for(let attempt=0;attempt<2;attempt++){
     const raw=await teacher.generate(repo,prompt+reason,state.status==='ready'?[tool]:[])
     try{return schema.parse(JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'')))}catch{reason='\n上次输出无法解析，请重新生成符合上面结构的 JSON。'}
   }
   throw Error('Pi 返回的课程格式有误，请重试')
 }
 return {ask,async close(){await Promise.allSettled([...clients.values()].map(async c=>(await c).close()))}}
}
export type Grounding=ReturnType<typeof grounding>
