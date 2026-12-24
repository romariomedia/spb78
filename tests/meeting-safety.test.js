import test from 'node:test';
import assert from 'node:assert/strict';
import {unsafeMeetingSignals,FIRST_MEETING_RULE_TEXT,FIRST_MEETING_SHORT,MEETING_MONEY_RULE,MATCH_NOTIFICATION_COPY,UNSAFE_SUGGESTION_WARNING} from '../shared/meeting-safety.js';
test('the first-meeting rule explicitly allows sport and active leisure and warns about cafes, restaurants and private transfers',()=>{
 for(const t of [FIRST_MEETING_RULE_TEXT,FIRST_MEETING_SHORT,MATCH_NOTIFICATION_COPY,UNSAFE_SUGGESTION_WARNING]){assert.match(t,/тренировк|спорт/);assert.match(t,/активн.*отдых/);assert.match(t,/кафе/);assert.match(t,/ресторан/);}
 assert.match(MEETING_MONEY_RULE,/личную карту/);assert.match(MEETING_MONEY_RULE,/организатора/);
});
test('local advisory detects explicit cafe/restaurant, private transfers and code requests',()=>{
 for(const text of ['Давай в ресторан!','Пойдём в кафе?','Пошли в реcторан.','Давай ко мне домой','Скинь деньги на мою карту','Переведи 500 ₽ на карту','Оплати бронь по этой ссылке','Пришли код из СМС','Сообщи код подтверждения'])assert.ok(unsafeMeetingSignals(text).length,text);
});
test('legitimate sports clubs, facilities and official organizer tickets do not trigger keyword-only warnings',()=>{
 for(const text of ['Спортивный клуб находится рядом с парком','В комплексе есть кафе и барокамера','Давай на каток','Пойдём на хоккей','Билет можно купить на официальном сайте организатора','Оплати корт напрямую клубу','Не соглашайся на первую встречу в кафе','Сегодня без тренировки','Код из СМС никому не передавай',''])assert.deepEqual(unsafeMeetingSignals(text),[],text);
});
