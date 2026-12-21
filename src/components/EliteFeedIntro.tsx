import { ImagePlus, Lock, Newspaper, PenLine, Plus, Video } from 'lucide-react';
import { AvatarImage } from './AvatarImage';
import './EliteFeed.css';

export function EliteFeedIntro({banner,userName,avatar,canPublish,onCompose,onRecord}:{
 banner?:{title:string;body:string;image:string};userName?:string;avatar?:string;canPublish:boolean;onCompose:()=>void;onRecord:()=>void
}){
 return <>
  <section className="sb-feed-hero" aria-labelledby="sb-feed-title">
   <img className="sb-feed-hero-photo" src={banner?.image||'/elite/training-card.webp'} onError={e=>{if(e.currentTarget.getAttribute('src')!=='/elite/training-card.webp')e.currentTarget.src='/elite/training-card.webp';}} alt="" width={600} height={400} decoding="async"/>
   <div className="sb-feed-hero-copy">
    <p className="sb-feed-kicker"><span/> SPORTBUDDY<b>78</b> / COMMUNITY</p>
    <h2 id="sb-feed-title" className="sb-elite-heading">{banner?banner.title.split('\n').map((line,i,lines)=>i===lines.length-1?<em key={i}>{line}</em>:<b key={i} style={{fontWeight:'inherit'}}>{line}<br/></b>):<>ЛЕНТА <em>СООБЩЕСТВА</em></>}</h2>
    <p>{banner?.body??'Тренировки. Истории. Моменты, которыми хочется делиться.'}</p>
   </div>
  </section>
  <section className="sb-elite-card sb-feed-composer" aria-label="Новая публикация">
   <button type="button" className="sb-feed-composer-main" onClick={onCompose}>
    <AvatarImage src={avatar} alt="" className="sb-feed-avatar"/>
    <span><strong>{userName?.trim().split(/\s+/)[0]||'Спортсмен'}, что нового?</strong><small>{canPublish?'Поделись своим спортивным моментом':'Открой условия публикации'}</small></span>
    <span className="sb-feed-compose-icon">{canPublish?<Plus size={21}/>:<Lock size={19}/>}</span>
   </button>
   <div className="sb-feed-compose-actions">
    <button type="button" onClick={onCompose}><PenLine size={17}/><span>Запись</span></button>
    <button type="button" onClick={onCompose}><ImagePlus size={17}/><span>Фото / видео</span></button>
    <button type="button" onClick={onRecord}><Video size={17}/><span>Записать</span></button>
   </div>
  </section>
 </>;
}
export function EliteFeedEmpty(){
 return <section className="sb-elite-card sb-feed-empty" aria-label="Публикаций пока нет">
  <span className="sb-feed-empty-icon"><Newspaper size={25}/></span>
  <h3 className="sb-elite-heading">Твой момент — первый</h3>
  <p>Здесь появятся записи спортсменов. Поделись своей тренировкой, прогулкой или спортивной историей.</p>
 </section>;
}
