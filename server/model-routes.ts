import type {FastifyInstance} from 'fastify'
import type {Teacher,ModelChoice} from '../packages/teaching/model.ts'
import type {Records} from '../packages/learning-records/index.ts'
import {randomUUID} from 'node:crypto'

export function modelRoutes(app:FastifyInstance,teacher:Teacher,records:Records){
  type Login={id:string;status:string;message:string;url?:string;prompt?:string;options?:readonly {id:string;label:string}[];secret?:boolean}
  let current:Login|null=null
  let answer:((s:string)=>void)|undefined
  let abort:AbortController|undefined
  app.get('/api/models',()=>teacher.choices())
  app.post<{Body:ModelChoice}>('/api/models/select',async r=>{await teacher.select(r.body);return {ok:true}})
  app.get('/api/login',async()=>current)
  app.post<{Body:{provider:string;type:'oauth'|'api_key'}}>('/api/login',async req=>{
    abort?.abort()
    const controller=new AbortController();abort=controller;answer=undefined
    const login:Login={id:randomUUID(),status:'pending',message:'正在连接…'};current=login
    const rt=await teacher.runtime
    void rt.login(req.body.provider,req.body.type,{signal:controller.signal,notify(event){
      if(event.type==='auth_url'){login.url=event.url;login.message=event.instructions||'打开登录页面'}
      else if(event.type==='device_code'){login.url=event.verificationUri;login.message=event.userCode}
      else login.message=event.message
    },prompt(prompt){return new Promise((resolve,reject)=>{
      login.prompt=prompt.message;login.secret=prompt.type==='secret';login.options=prompt.type==='select'?prompt.options:undefined
      const cancelled=()=>{reject(Error('已结束登录'))}
      controller.signal.addEventListener('abort',cancelled,{once:true});prompt.signal?.addEventListener('abort',cancelled,{once:true})
      answer=value=>{delete login.prompt;resolve(value)}
    })}}).then(()=>{login.status='done';login.message='登录成功'},e=>{login.status='error';login.message=String(e)})
    return login
  })
  app.post<{Body:{id:string;value:string}}>('/api/login/answer',async req=>{
    if(req.body.id!==current?.id || !answer) throw Error('登录请求已过期')
    answer(req.body.value);answer=undefined;return {ok:true}
  })
  app.addHook('onClose',async()=>abort?.abort())
  app.post<{Params:{id:string}}>('/api/repos/:id/overview',async req=>{
    const repo=records.get(req.params.id)
    return {text:await records.generate(repo.id,'overview',()=>teacher.generate(repo,'任务：初步概览。请用简短的中文段落讲清目标用户、解决的问题、典型用法与主要模块。'))}
  })
}
