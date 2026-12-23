export type RussianClientSession={uid:string;sessionId:string;accessToken:string};
export type RussianTransport=(path:string,init:RequestInit)=>Promise<Response>;
export class RussianClientError extends Error{
 constructor(readonly status:number,readonly code:string){
  const media:Record<string,string>={
   MEDIA_TOO_LARGE:'Файл слишком большой. Выберите фото до 10 МБ или видео до 25 МБ.',
   MEDIA_UNSUPPORTED_TYPE:'Этот формат не поддерживается. Для фото выберите JPEG, PNG или WebP, для видео — MP4.',
   MEDIA_INVALID_FILE:'Не удалось обработать файл. Выберите другое фото или видео.',
   MEDIA_UPLOAD_BUSY:'Другая загрузка ещё выполняется. Дождитесь её завершения.',
   MEDIA_QUOTA_EXCEEDED:'Достигнут лимит загрузки медиа. Попробуйте позже.',
   MEDIA_PROFILE_STALE:'Фотографии профиля изменились. Обновите профиль перед новой загрузкой.',
   MEDIA_NOT_FOUND:'Фотография недоступна. Обновите профиль.',
   SOCIAL_MEETING_RESTRICTED:'Новые знакомства и встречи временно ограничены из-за подтверждённых неявок. Подробности в разделе «Мои встречи».',
   SOCIAL_MEETING_CHANGED:'Встреча уже изменилась. Обновите список.',
   SOCIAL_MEETING_PLACE_REQUIRED:'Сначала предложите место встречи.',
   SOCIAL_MEETING_TIME_INVALID:'Выберите время от 30 минут до 30 дней вперёд.',
   SOCIAL_MEETING_EXISTS:'У вас уже есть незавершённая встреча с этим участником.',
   SOCIAL_MEETING_REPORT_WINDOW:'Сообщить о неявке можно через 30 минут после начала, в течение 48 часов, после отметки своего присутствия.',
   SOCIAL_INVITATION_REQUIRED:'Сначала примите приглашение на тренировку или активный отдых.',
   SOCIAL_INVITATION_CHANGED:'Приглашение изменилось. Обновите совпадения.',
   SOCIAL_INVITATION_PLACE_UNAVAILABLE:'Это место больше недоступно. Выберите другое.',
   SOCIAL_MATCH_LIMIT:'Достигнут лимит бесплатных совпадений: 5 за 7 дней. Продолжить можно после освобождения лимита или с Premium.',
   SOCIAL_MATCH_PROFILE_REQUIRED:'Для знакомства необходимо заполнить спортивный профиль и выполнить условия поиска.',
   SOCIAL_PREMIUM_REQUIRED:'Эта возможность доступна с Premium.',
   SOCIAL_VERIFICATION_REQUIRED:'Заполните профиль, добавьте аватар и фото в портфолио, чтобы публиковать записи.',
   STORY_PROFILE_REQUIRED:'Заполните профиль, добавьте аватар и фото в портфолио, чтобы публиковать истории.',
   SOCIAL_PUBLICATION_LIMIT:'Достигнут лимит публикаций за 24 часа. Попробуйте позже.',
   SOCIAL_FRIEND_REQUEST_LIMIT:'Достигнут лимит запросов в друзья за 24 часа. Попробуйте позже.',
   TRAINING_CREATE_LIMIT:'Достигнут лимит новых тренировок за 24 часа. Попробуйте позже.',
   SOCIAL_PARTNER_ENTITY_INVALID:'Проверьте выбранный статус, ФИО / наименование, ИНН и регистрационный номер.',
   SOCIAL_PARTNER_ENTITY_CONFLICT:'Реквизиты отличаются от проверенной заявки. Для другого юридического лица используйте отдельный аккаунт или обратитесь к администратору.',
   SOCIAL_PARTNER_REVIEW_REQUIRED:'Кабинет партнёра открывается после проверки заявки.',
   SOCIAL_PARTNER_APPLICATION_LIMIT:'У вас уже есть несколько заявок на проверке. Дождитесь решения администратора.',
   SOCIAL_PARTNER_APPLICATION_CONFLICT:'Заявка уже существует или изменилась. Обновите список.',
   SOCIAL_PARTNER_CARD_INCOMPLETE:'Заполните описание, стоимость, контакты и добавьте фото перед публикацией.',
   SOCIAL_PARTNER_POINT_REQUIRED:'Отметьте расположение объекта на карте перед публикацией.',
   SOCIAL_PARTNER_INVALID_POINT:'Выберите точку объекта в заявленном городе. Частные специалисты не публикуют координаты.',
   SOCIAL_PARTNER_PILOT_CLOSED:'Самостоятельная публикация доступна в пилотный период.',
   SOCIAL_ACCESS_DENIED:'Анкета или действие больше недоступны. Обновите список.',
   REFERRAL_DISABLED:'Программа приглашений сейчас отключена.',
   REFERRAL_THRESHOLD_REQUIRED:'Порог подтверждённых приглашений ещё не достигнут.',
   DEVICE_TEST_BUSY:'Тестовый сервер занят. Повторите немного позже.'
  };
  super(Object.prototype.hasOwnProperty.call(media,code)?media[code]:status===401?'Войдите в аккаунт заново.':status===429?'Слишком много запросов. Повторите немного позже.':status===403?'Доступ к операции ограничен.':'Не удалось выполнить запрос.');
 }
}
export function createRussianSessionTransport({session,request}:{session:()=>Promise<RussianClientSession|null>;request:RussianTransport}){
 async function requireSession(uid:string,sessionId:string){
  const current=await session();
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid)||current?.uid!==uid||current.sessionId!==sessionId||!current.accessToken||!sessionId)throw Error('Аккаунт изменился.');
  return current;
 }
 async function call(uid:string,sessionId:string,path:string,body:Record<string,unknown>|null,signal?:AbortSignal,rtf=false):Promise<unknown>{
  const current=await requireSession(uid,sessionId),controller=new AbortController();
  const abort=()=>controller.abort();
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20000);
  const check=async()=>{if(controller.signal.aborted)throw new DOMException('Запрос отменён','AbortError');await requireSession(uid,sessionId);if(controller.signal.aborted)throw new DOMException('Запрос отменён','AbortError');};
  try{
   await check();
   const response=await request(path,{method:body===null?'GET':'POST',headers:{Authorization:'Bearer '+current.accessToken,...(body===null?{}:{'Content-Type':'application/json'})},...(body===null?{}:{body:JSON.stringify(body)}),signal:controller.signal,cache:'no-store',redirect:'error'});
   await check();
   if(rtf&&response.ok){
    if(!/^application\/rtf(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('Некорректный формат договора.');
    const blob=await response.blob();await check();
    if(!blob.size||blob.size>1024*1024||!(await blob.slice(0,5).text()).startsWith('{\\rtf'))throw Error('Некорректный файл договора.');
    await check();return blob;
   }
   if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw Error('Некорректный ответ сервера.');
   const data:unknown=await response.json();await check();
   if(!response.ok){
    const value=data&&typeof data==='object'?(data as Record<string,unknown>):{};
    throw new RussianClientError(response.status,typeof value.error==='string'?value.error:'UNAVAILABLE');
   }
   return data;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 return {requireSession,downloadRtf:async(uid:string,sessionId:string,path:string,body:Record<string,unknown>,signal?:AbortSignal):Promise<Blob>=>{const file=await call(uid,sessionId,path,body,signal,true);if(!(file instanceof Blob))throw Error('Некорректный файл договора.');return file;},post:(uid:string,sessionId:string,path:string,body:Record<string,unknown>,signal?:AbortSignal)=>call(uid,sessionId,path,body,signal),get:(uid:string,sessionId:string,path:string,signal?:AbortSignal)=>call(uid,sessionId,path,null,signal)};
}
