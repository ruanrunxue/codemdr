import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {SidebarProvider,Sidebar,SidebarContent,SidebarGroup,SidebarGroupLabel,SidebarMenu,SidebarMenuItem,SidebarMenuButton,SidebarInset,SidebarTrigger} from '@/components/ui/sidebar'
import {api} from './api.ts'
import {ImportForm} from './ImportForm.tsx'
import {Source,type Location} from './Source.tsx'
import type {Repository} from '../packages/workspace/index.ts'
import './style.css'

function App(){
  const [root,setRoot]=useState(''),[repo,setRepo]=useState<Repository|null>(null),[error,setError]=useState(''),[location,setLocation]=useState<Location|null>(null)
  useEffect(()=>{api<{root:string}>('config').then(v=>setRoot(v.root)).catch(e=>setError(String(e)))},[])
  function select(r:Repository|null){setRepo(r);setLocation(null)}
  return <SidebarProvider><Sidebar><SidebarContent><SidebarGroup><SidebarGroupLabel>工作区</SidebarGroupLabel><SidebarMenu><SidebarMenuItem><SidebarMenuButton onClick={()=>select(null)}>＋ 导入代码仓</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup></SidebarContent></Sidebar><SidebarInset><header className="brand"><SidebarTrigger/><b>codemdr</b><span>源码学习工作台</span></header>
  <div className="p-5 md:p-12">{error&&<p role="alert">{error}</p>}{repo ? <><h1>{repo.name}</h1><Source key={repo.id} repo={repo} location={location} open={setLocation}/></> : root&&<ImportForm initialRoot={root} opened={select}/>}</div></SidebarInset></SidebarProvider>
}
createRoot(document.getElementById('root')!).render(<App/>)
