// One community rule for both city sections, first meetings and private chats.
// Warnings are local guidance, not a fraud verdict, sanction or admission check.
export const FIRST_MEETING_RULE_TITLE='Правило первой встречи SportBuddy78';
export const FIRST_MEETING_HEADLINE='Первая встреча — через спорт';
export const FIRST_MEETING_RULE_TEXT='SportBuddy78 создан для знакомств через спорт и активный отдых, а не для свиданий в кафе и ресторанах. Первую встречу назначайте на совместной тренировке, открытой спортивной площадке, в парке, на катке или спортивном событии из каталога. Не соглашайтесь на приглашения в кафе, рестораны, бары или частные места.';
export const FIRST_MEETING_SHORT='Знакомства через совместную тренировку или активный отдых. Не соглашайтесь на первую встречу в кафе или ресторане.';
export const MEETING_MONEY_RULE='Не переводите деньги незнакомцам, не оплачивайте «бронь» на чужую личную карту или по присланной ссылке и не сообщайте коды из СМС. Платные услуги и билеты проверяйте у официального организатора.';
export const MEETING_REPORT_RULE='Если собеседник настаивает на встрече вне правил или просит деньги, откажитесь и нажмите «Пожаловаться» в чате. Администрация проверит обращение.';
export const MATCH_SAFETY_REMINDER=FIRST_MEETING_RULE_TEXT+' '+MEETING_MONEY_RULE+' '+MEETING_REPORT_RULE;
export const UNSAFE_SUGGESTION_WARNING='Будьте осторожны: сообщение может содержать небезопасное предложение. Первую встречу проводите через спорт или активный отдых. Не соглашайтесь на кафе и рестораны, не переводите деньги незнакомцам и не сообщайте коды из СМС. При необходимости нажмите «Пожаловаться».';
export const MATCH_NOTIFICATION_COPY='Вы на одной волне! Первая встреча — на тренировке или активном отдыхе, не в кафе и ресторане.';
const lookalikes={a:'а',c:'с',e:'е',o:'о',p:'р',x:'х',y:'у',k:'к',m:'м',t:'т',h:'н',b:'в'};
function normalize(input){
 return input.toLowerCase().replace(/ё/g,'е').replace(/[a-zа-я]+/g,word=>/[а-я]/.test(word)?word.replace(/[aceopxykmthb]/g,ch=>lookalikes[ch]):word).replace(/[^\p{L}\p{N}\s₽]/gu,' ').replace(/\s+/g,' ').trim();
}
const venue=/(?:^|\s)(?:кафе|ресторан[а-я]*|кофейн[а-я]*|бар(?:е|а|у|ом)?|паб(?:е|а|у|ом)?|ночн[а-я]* клуб[а-я]*|свидани[а-я]*)(?:\s|$)/u;
const invitation=/(?:^|\s)(?:давай(?:те)?|пойдем(?:те)?|пошли|сходим|встретим[а-я]*|зайдем|подъед[а-я]*|увидимся|приглаша[а-я]*|приглас[а-я]*|хочешь|поужина[а-я]*|пообеда[а-я]*|выпьем)(?:\s|$)/u;
const privatePlace=/(?:^|\s)(?:ко мне домой|к тебе домой|у меня дома|вместо тренировки|без тренировки)(?:\s|$)/u;
const paymentRequest=/(?:^|\s)(?:переведи[а-я]*|перевед[а-я]*|перевести|скинь[а-я]*|пришли|отправь[а-я]*|оплати[а-я]*|оплатить|внеси[а-я]*|заплати[а-я]*|предоплата)(?:\s|$)/u;
const riskyPayment=/(?:^|\s)(?:деньг[а-я]*|рубл[а-я]*|руб|₽|предоплат[а-я]*|залог[а-я]*|мне|на (?:личную |мою |чужую )?карт[а-я]*|по (?:этой |моей |присланной )?ссылке|бронь на карт[а-я]*)(?:\s|$)/u;
const codeRequest=/(?:^|\s)(?:пришли|скинь[а-я]*|сообщи[а-я]*|скажи[а-я]*|назови[а-я]*|отправь[а-я]*|продиктуй[а-я]*)(?:\s|$)/u;
const code=/(?:^|\s)(?:код из (?:смс|sms)|смс код|sms код|код подтверждения|одноразовый код)(?:\s|$)/u;
export function unsafeMeetingSignals(input){
 if(typeof input!=='string'||input.trim().length<3)return [];
 const t=normalize(input.slice(0,2000)),out=[];
 // Avoid warning just because a sports club has a cafe, a barbell or a barochamber.
 if((venue.test(t)||privatePlace.test(t))&&invitation.test(t)&&!/(?:^|\s)не (?:пойдем|соглашайся|соглашайтесь|идем) (?:в|на) /u.test(t))out.push('встреча вне спортивной активности');
 if(paymentRequest.test(t)&&riskyPayment.test(t))out.push('просьба об оплате или переводе');
 if(codeRequest.test(t)&&code.test(t))out.push('просьба сообщить код подтверждения');
 return out;
}
