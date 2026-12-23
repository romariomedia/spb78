import {useState} from 'react';
import {ArrowRight,ArrowLeft,BriefcaseBusiness,Check,ChartNoAxesCombined,FileText,Image,Info,Megaphone,ShieldCheck,Store,Tag} from 'lucide-react';
import {Modal} from './Modal';
import {usePresentation} from '../stage/StagePresentation';
const steps=[
 {id:'partnerOverview',label:'Обзор',Icon:BriefcaseBusiness},
 {id:'partnerCards',label:'Карточка',Icon:Store},
 {id:'partnerPrices',label:'Цены',Icon:Tag},
 {id:'partnerMedia',label:'Фотографии',Icon:Image},
 {id:'partnerPublish',label:'Публикация',Icon:Check},
 {id:'partnerAnalytics',label:'Аналитика',Icon:ChartNoAxesCombined},
 {id:'partnerAds',label:'Реклама',Icon:Megaphone},
 {id:'partnerDocuments',label:'Документы',Icon:FileText},
 {id:'partnerRules',label:'Правила',Icon:ShieldCheck}
] as const;
export type PartnerGuideStep=typeof steps[number]['id'];
export function PartnerGuideModal({initial='partnerOverview',onClose}:{initial?:PartnerGuideStep;onClose:()=>void}){
 const [index,setIndex]=useState(Math.max(0,steps.findIndex(x=>x.id===initial)));
 const {id,label,Icon}=steps[index]!,content=usePresentation('guide.'+id);
 return <Modal portal variant="elite" maxWidth="md" isOpen onClose={onClose} title="SPORTBUDDY78 BUSINESS" subtitle={'Руководство партнёра · '+(index+1)+' / '+steps.length}>
  <div className="sb-business sb-partner-guide"><div className="sb-partner-guide-art"><div><p className="sb-business-eyebrow">SB78 / BUSINESS GUIDE</p><h3>{label}</h3></div><Icon size={64} strokeWidth={1.5} aria-hidden/></div>
   <div className="sb-partner-guide-progress" aria-label="Шаги руководства">{steps.map((x,i)=><button type="button" key={x.id} aria-label={x.label} aria-current={i===index?'step':undefined} onClick={()=>setIndex(i)}/>)}</div>
   <section className="sb-business-surface"><h3>{content.title}</h3><p>{content.body}</p></section>
   <div className="sb-partner-guide-actions"><button type="button" className="sb-profile-outline" disabled={index===0} onClick={()=>setIndex(i=>i-1)}><ArrowLeft size={17}/> Назад</button><button type="button" className="sb-business-primary" onClick={()=>index<steps.length-1?setIndex(i=>i+1):onClose()}>{index<steps.length-1?'Далее':'Понятно'} <ArrowRight size={17}/></button></div><button type="button" className="sb-business-link" onClick={onClose}>Закрыть подсказку</button>
  </div></Modal>;
}
export function PartnerHelpButton({step,label='Как это работает'}:{step:PartnerGuideStep;label?:string}){
 const [open,setOpen]=useState(false);
 return <><button type="button" className="sb-business-link" onClick={()=>setOpen(true)}><Info size={16}/> {label}</button>{open&&<PartnerGuideModal initial={step} onClose={()=>setOpen(false)}/>}</>;
}
