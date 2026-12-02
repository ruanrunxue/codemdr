import type {FastifyInstance} from 'fastify'
import {z} from 'zod'
import {Reference,verified,type Grounding,type Ref} from '../packages/teaching/grounding.ts'
import type {Records} from '../packages/learning-records/index.ts'

export type Turn={question:string;text:string;refs:Ref[];uncertain:boolean}
export function questionRoutes(app:FastifyInstance,ground:Grounding,records:Records){
 const busy=new Set<string>()
 app.get<{Params:{id:string}}>('/api/repos/:id/questions',async req=>records.read<Turn[]>(records.get(req.params.id).id,'chat',[]))
 app.post<{Params:{id:string};Body:{question:string}}>('/api/repos/:id/questions',async req=>{
   const repo=records.get(req.params.id),key='chat'
   const question=z.string().trim().min(1).max(5000).parse(req.body.question)
   const lock=repo.id+':'+key
   if(busy.has(lock))throw Error('正在回答前一个问题')
   busy.add(lock)
   try{
     const history=records.read<Turn[]>(repo.id,key,[])
     const schema=z.object({text:z.string().min(1),refs:z.array(Reference)})
     const data=await ground.ask(repo,'TASK=ANSWER\n回答仓库问题，给出支撑答案的源码行。历史对话：'+JSON.stringify(history.slice(-8))+'\n本次问题：'+question,schema,question)
     const refs:Ref[]=[]
     for(const ref of data.refs)if(await verified(repo,ref))refs.push(ref)
     const turn={question,text:data.text,refs,uncertain:!refs.length||refs.length!==data.refs.length}
     const messages=[...history,turn];records.write(repo.id,key,messages);return messages
   }finally{busy.delete(lock)}
 })
}
