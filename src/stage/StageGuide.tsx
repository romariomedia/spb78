import {createContext,useContext,useEffect,useId,useState,type ReactNode} from 'react';
import {Check,ChevronDown,Info} from 'lucide-react';

// Version the guide independently of permissions and legal agreements.
const guides = {
 home:{title:'Спорт. Люди. Город.',body:'Найдите единомышленников, выберите тренировку или место для активного отдыха. Начните со спортивной анкеты в профиле — и откройте свой город с SportBuddy78.'},
 profile:{title:'Ваша спортивная анкета',body:'Укажите любимые виды спорта, цели и район, чтобы другим спортсменам было проще найти вас. Вы сами выбираете, какую информацию показывать сообществу.'},
 profileEdit:{title:'Настройте поиск под себя',body:'Добавьте виды спорта и удобный район, а флаг «Ищу партнёров для тренировок» используйте, когда готовы к новым спортивным знакомствам. Не забудьте сохранить изменения.'},
 privacy:{title:'Вы управляете видимостью',body:'Выберите только те группы данных, которыми готовы делиться. Изменения вступят в силу после отдельного подтверждения; согласие можно отозвать здесь же.'},
 people:{title:'Найдите людей на одной волне',body:'Выберите вид спорта и просматривайте анкеты. Симпатия — это интерес к человеку, а не обязательство встретиться. При взаимной симпатии можно предложить совместную тренировку или отдых.'},
 matches:{title:'От знакомства к встрече',body:'Выберите формат приглашения. Когда второй участник согласится, предложите место и время. Встреча подтверждается обоими; отказ — нормальная часть общения.'},
 friends:{title:'Ваш спортивный круг',body:'Отправьте запрос в друзья или ответьте на входящую заявку. Дружба появляется после согласия обеих сторон; управлять запросами можно здесь.'},
 messages:{title:'Общайтесь с уважением',body:'Личные и групповые диалоги собраны в одном месте. Учитывайте границы других участников. Доступ к чату зависит от ваших связей и условий Premium.'},
 invitation:{title:'Первый шаг — приглашение',body:'Предложите тренировку или активный отдых. Это пока не запись и не бронирование. Если человек согласится, вы вместе выберете место и договоритесь о времени.'},
 meeting:{title:'Договоритесь о встрече',body:'Предложение места не бронирует площадку. Выберите время по городу встречи и дождитесь подтверждения второго участника. Если планы изменились, отмените встречу заранее.'},
 feed:{title:'Поделитесь спортивным моментом',body:'Расскажите о тренировке, достижении или спортивном событии. Добавьте фото или короткое видео, выберите тему и проверьте запись перед публикацией. Уважайте участников и их личные данные.'},
 city:{title:'Ваш город для спорта',body:'Откройте каталог площадок, тренеров, мест отдыха, катков и доступных событий. Уточняйте условия в карточке; выбор места сам по себе не означает бронирование.'},
 activity:{title:'Тренируйтесь вместе',body:'Откройте официальные тренировки SB78 или тренировки сообщества, выберите подходящую дату и запишитесь. После записи доступен групповой чат.'},
 createTraining:{title:'Соберите команду на тренировку',body:'Укажите вид спорта, адрес, дату, время и число участников. Проверьте детали перед сохранением. Если ваши планы изменятся, предупредите участников и обновите тренировку.'},
 joinTraining:{title:'Участие в тренировке',body:'Записывайтесь, если планируете прийти. На площадке нажмите «Я на месте»: за час до начала или в первые 90 минут тренировки. Разрешите точную геолокацию; приложение Android проверяет свежесть координаты и системный признак тестового местоположения. Для зачёта требуется не менее 15 минут после начала и подтверждения присутствия. После завершения нажмите «Зачесть тренировку». Если планы изменятся, отмените запись заранее.'},
 run:{title:'Запишите свою активность',body:'Выберите пробежку или велопрогулку и разрешите GPS, когда будете готовы начать. Завершите запись, чтобы сохранить личный результат.'},
 routes:{title:'Маршруты и личные результаты',body:'Повторяйте личные треки или выбирайте официальные трассы SB78. Личная история не участвует в рейтинге; для открытого рейтинга официальной трассы требуется корректное прохождение.'},
 sportId:{title:'Ваша спортивная история',body:'Заполняйте спортивную биографию, получайте медали за вход и отслеживайте прогресс. На золотом ранге 25 разных дней входа из 30 и 14 подтверждённых тренировок дают 30 дней Premium. Для подтверждения разряда или достижения отправьте официальную ссылку либо документ.'},
 premium:{title:'Возможности клуба Premium',body:'Для BOX нужна непрерывная оплаченная подписка. Подарочные дни открывают остальные возможности Premium. Мы ценим вашу активность: цель программы — полезные подарки, а не формальные акции для новых клиентов.'},
 box:{title:'Тренировки, которые учитываются',body:'От первой тренировки до открытия BOX должен действовать оплаченный Premium. Награды могут включать билеты, экипировку, дни Premium и скидки партнёров, которыми могут воспользоваться их действующие клиенты. Если призы закончились, прогресс сохраняется до конца оплаченной подписки. После подтверждения награды церемонию можно пропустить или включить её фирменный звук — подарок уже сохранён.'},
} as const;
type GuideId=keyof typeof guides;

type GuideState={seen:readonly GuideId[];dismiss:(id:GuideId)=>void};
const GuideContext=createContext<GuideState|null>(null);
const storageKey=(uid:string)=>'sb78_stage_guides_v1:'+uid;
function readSeen(uid:string):GuideId[]{
 try{
  const raw:unknown=JSON.parse(localStorage.getItem(storageKey(uid))??'[]');
  return Array.isArray(raw)?[...new Set(raw.filter((x):x is GuideId=>typeof x==='string'&&Object.prototype.hasOwnProperty.call(guides,x)))]:[];
 }catch{return [];}
}
export function StageGuideProvider({uid,children}:{uid:string;children:ReactNode}){
 return <GuideSession key={uid} uid={uid}>{children}</GuideSession>;
}
function GuideSession({uid,children}:{uid:string;children:ReactNode}){
 const [seen,setSeen]=useState<GuideId[]>(()=>readSeen(uid));
 useEffect(()=>{try{localStorage.setItem(storageKey(uid),JSON.stringify(seen));}catch{/* Guidance still works in memory when storage is unavailable. */}},[uid,seen]);
 const dismiss=(id:GuideId)=>setSeen(old=>old.includes(id)?old:[...old,id]);
 return <GuideContext.Provider value={{seen,dismiss}}>{children}</GuideContext.Provider>;
}

/** Non-blocking, contextual help; never substitutes for consent or a confirmation. */
export function StageGuide({id}:{id:GuideId}){
 const context=useContext(GuideContext),bodyId=useId();
 const [reopened,setReopened]=useState<GuideId|null>(null);
 if(!context)return null;
 const {title,body}=guides[id];
 const expanded=!context.seen.includes(id)||reopened===id;
 function toggle(){
  if(expanded){context?.dismiss(id);setReopened(null);}
  else setReopened(id);
 }
 return <aside className={'stage-guide'+(expanded?' is-expanded':'')} data-guide={id} aria-label={title}>
  <div className="stage-guide-copy" id={bodyId} hidden={!expanded}>
   <Info size={20} aria-hidden="true"/>
   <div><h3>{title}</h3><p>{body}</p></div>
  </div>
  <button type="button" className="stage-guide-toggle" aria-label={(expanded?'Понятно: ':'Как это работает: ')+title} aria-expanded={expanded} aria-controls={bodyId} onClick={toggle}>
   {expanded?<><Check size={16} aria-hidden="true"/>Понятно</>:<><Info size={16} aria-hidden="true"/><span>Как это работает</span><ChevronDown size={16} aria-hidden="true"/></>}
  </button>
 </aside>;
}
