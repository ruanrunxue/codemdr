import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdir,link,copyFile,realpath,lstat} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {dirname,join,relative,resolve} from 'node:path'
import {files,type Repository} from './index.ts'
import type {Records} from '../learning-records/index.ts'

export const graphCli=join(dirname(createRequire(import.meta.url).resolve('@colbymchenry/codegraph/package.json')),'npm-shim.js')
const exec=promisify(execFile)
export type IndexState={status:'building'|'ready'|'error';message:string;indexed?:number;total?:number;languages?:string[]}
export function indexing(home:string,records:Records){
 const jobs=new Map<string,Promise<void>>()
 const stopping=new AbortController()
 const directory=(repo:Repository)=>join(home,'indexes',repo.id)
 async function cli(cwd:string,args:string[]){
   return (await exec(process.execPath,[graphCli,...args],{cwd,signal:stopping.signal,timeout:600000,maxBuffer:8*1024*1024,env:{...process.env,CODEGRAPH_TELEMETRY:'0',CODEGRAPH_NO_DAEMON:'1'}})).stdout
 }
 async function build(repo:Repository,rebuild:boolean){
   const cwd=directory(repo);await mkdir(cwd,{recursive:true})
   const root=await realpath(repo.path)
   const paths=await files(repo)
   for(const path of paths){
     if(path.split('/').some(s=>s==='.git'||s==='.codegraph'))continue
     const target=join(cwd,path)
     if(existsSync(target))continue
     const from=resolve(root,path)
     if(relative(root,await realpath(from))!==path.split('/').join(process.platform==='win32'?'\\':'/')||!(await lstat(from)).isFile())continue
     await mkdir(dirname(target),{recursive:true})
     try{await link(from,target)}catch{await copyFile(from,target)}
   }
   if(!existsSync(join(cwd,'.codegraph','codegraph.db'))) await cli(cwd,['init','--local-only','--yes'])
   else if(rebuild) await cli(cwd,['index','--force','--quiet'])
   const stats=JSON.parse(await cli(cwd,['status','--json']))
   if(!stats.initialized)throw Error('索引未能初始化')
   const parsed=Object.values(stats.parsedFilesByLanguage??{}).reduce<number>((n,v)=>n+Number(v),0)
   records.write(repo.id,'index',{status:'ready',message:'索引就绪',indexed:parsed,total:paths.length,languages:stats.languages??[]})
 }
 function ensure(repo:Repository,rebuild=false):IndexState {
   const saved=records.read<IndexState|null>(repo.id,'index',null)
   if(!jobs.has(repo.id) && (rebuild||!saved||saved.status==='building'||(saved.status==='ready'&&!existsSync(join(directory(repo),'.codegraph','codegraph.db'))))){
     const pending:IndexState={status:'building',message:'正在建立本地索引'}
     records.write(repo.id,'index',pending)
     jobs.set(repo.id,build(repo,rebuild).catch(e=>{records.write(repo.id,'index',{status:'error',message:'索引不可用，可继续阅读原文。'+String(e.message).slice(0,300)})}).finally(()=>jobs.delete(repo.id)))
     return pending
   }
   return saved??{status:'building',message:'正在建立本地索引'}
 }
 return {directory,ensure,async close(){stopping.abort();await Promise.allSettled(jobs.values())}}
}
export type Indexing=ReturnType<typeof indexing>
