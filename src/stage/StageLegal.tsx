import {Building2,ChevronDown,FileText,LifeBuoy,Mail,Scale,ShieldCheck} from 'lucide-react';
import {APP_LEGAL_INFO,LEGAL_DOCUMENTS} from '../lib/legal';
import {SAFETY_RULES} from '../legal/terms';
import {MeetingSafetyNotice} from '../components/MeetingSafetyNotice';
import {StageProfileConsent} from './StageProfileConsent';
import type {RussianModules} from '../services/russianModules';
export function StageLegal({modules}:{modules:RussianModules}){
 return <section className="stage-legal"><header className="stage-legal-hero"><ShieldCheck size={32}/><h2 className="sb-elite-heading">Право и безопасность</h2><p>Документы, правила сообщества и управление видимостью профиля.</p></header>
 <MeetingSafetyNotice/>
 <section className="stage-legal-group"><h3><FileText size={20}/> Документы SportBuddy78</h3><p className="stage-legal-note">Документы из продакшена, в исходных редакциях. Перед публичным запуском новой инфраструктуры требуется их актуализация. Открытие документа не считается согласием.</p>{LEGAL_DOCUMENTS.map(doc=><details key={doc.id} className="stage-legal-doc"><summary><FileText size={19}/><span><strong>{doc.title}</strong><small>Редакция {doc.updatedAt}</small></span><ChevronDown size={18}/></summary><div className="stage-legal-text">{doc.sections.map((s,i)=><section key={i}><h4>{s.heading}</h4>{s.body.map((p,j)=><p key={j}>{p}</p>)}</section>)}</div></details>)}</section>
 <section className="stage-legal-group"><h3><ShieldCheck size={20}/> Правила безопасности</h3>{SAFETY_RULES.map((rule,i)=><details key={rule.heading} className={'stage-legal-doc'+(i===0?' stage-legal-main-rule':'')}><summary><ShieldCheck size={19}/><span><strong>{rule.heading}</strong></span><ChevronDown size={18}/></summary><div className="stage-legal-text">{rule.body.map((p,j)=><p key={j}>{p}</p>)}</div></details>)}<a className="stage-legal-contact" href={'mailto:'+APP_LEGAL_INFO.email}><LifeBuoy size={19}/> Сообщить о проблеме в поддержку</a></section>
 <section className="stage-legal-group"><h3><Scale size={20}/> Персональные данные</h3><StageProfileConsent modules={modules}/></section>
 <section className="stage-legal-group stage-legal-operator"><h3><Building2 size={20}/> Сведения об операторе</h3><strong>{APP_LEGAL_INFO.operator}</strong><p>{APP_LEGAL_INFO.inn}<br/>{APP_LEGAL_INFO.ogrnip}<br/>{APP_LEGAL_INFO.region}</p><a className="stage-legal-contact" href={'mailto:'+APP_LEGAL_INFO.contactEmail}><Mail size={18}/><span>Юридические вопросы<br/>{APP_LEGAL_INFO.contactEmail}</span></a><a className="stage-legal-contact" href={'mailto:'+APP_LEGAL_INFO.email}><LifeBuoy size={18}/><span>Поддержка<br/>{APP_LEGAL_INFO.email}</span></a><p>{APP_LEGAL_INFO.appName} · {APP_LEGAL_INFO.ageRating}</p></section></section>;
}
