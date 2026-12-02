import {z} from 'zod'
import {Reference,verified,type Grounding,type Ref} from './grounding.ts'
import type {Repository} from '../workspace/index.ts'

const Node=z.object({id:z.string().min(1),title:z.string().min(1),explanation:z.string(),ref:z.unknown().nullable()})
const Edge=z.object({from:z.string(),to:z.string(),label:z.string(),uncertain:z.boolean()})
const Step=z.object({node:z.string(),text:z.string()})
const Graph=z.object({nodes:z.array(Node).min(1).max(30),edges:z.array(Edge).max(80),steps:z.array(Step).optional(),selfCheck:z.object({question:z.string(),answer:z.string()})})
export type Diagram={nodes:{id:string;title:string;explanation:string;ref:Ref|null}[];edges:z.infer<typeof Edge>[];warnings:string[];steps:z.infer<typeof Step>[];selfCheck:{question:string;answer:string}}
export async function diagram(ground:Grounding,repo:Repository,task:string,query:string):Promise<Diagram>{
 const raw=await ground.ask(repo,task+'\n每个节点 ref 是 {path,line,end}（找不到依据时为 null）。使用唯一 id。连线应描述调用、数据传递或条件；动态目标需注明不确定。',Graph,query)
 const warnings:string[]=[],nodes:Diagram['nodes']=[]
 for(const n of raw.nodes){
   if(nodes.some(old=>old.id===n.id)){warnings.push('重复节点 '+n.title+' 待确认');continue}
   const parsed=Reference.safeParse(n.ref)
   let ref=parsed.success&&await verified(repo,parsed.data)?parsed.data:null
   if(!ref){
     const fix=await ground.ask(repo,'TASK=FIX_REFERENCE\n核查此节点的位置，无法核实时返回 null。'+JSON.stringify(n),z.object({ref:Reference.nullable()}),n.title).catch(()=>null)
     if(fix?.ref && await verified(repo,fix.ref))ref=fix.ref
   }
   if(!ref)warnings.push(n.title+' 的源码位置待确认')
   nodes.push({...n,ref})
 }
 const ids=new Set(nodes.map(n=>n.id)),edges:Diagram['edges']=[]
 for(const edge of raw.edges){
   if(ids.has(edge.from)&&ids.has(edge.to))edges.push(edge)
   else {
     const fixed=await ground.ask(repo,'TASK=FIX_EDGE\n仅修复这条连线，起终点必须来自 '+JSON.stringify([...ids])+'。原连线 '+JSON.stringify(edge),z.object({edge:Edge.nullable()}),edge.label).catch(()=>null)
     if(fixed?.edge&&ids.has(fixed.edge.from)&&ids.has(fixed.edge.to))edges.push(fixed.edge)
     else warnings.push(edge.label+' 的连线待确认')
   }
 }
 const steps:z.infer<typeof Step>[]=[]
 for(const step of raw.steps??[]){
   if(ids.has(step.node)){steps.push(step);continue}
   const fixed=await ground.ask(repo,'TASK=FIX_STEP\n仅修复此讲解步骤，聚焦节点须来自 '+JSON.stringify([...ids])+'。原步骤 '+JSON.stringify(step),z.object({step:Step.nullable()}),step.text).catch(()=>null)
   if(fixed?.step&&ids.has(fixed.step.node))steps.push(fixed.step)
   else warnings.push(step.text+' 的聚焦节点待确认')
 }
 if(!steps.length)for(const node of nodes)steps.push({node:node.id,text:node.explanation})
 return {nodes,edges,steps,warnings,selfCheck:raw.selfCheck}
}
