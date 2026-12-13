import type { Training, UserProfile } from './types';
import { getTrainingStart, toDayKey, formatFullDate } from '../services/schedule';
import { trainingGenderError } from './trainingEligibility';

export type ActivitySection='catalog'|'personal'|'ranking';
export type ActivityScope='all'|'upcoming'|'history';
export type ActivitySource='all'|'official'|'community';
export type TrainingStatus='upcoming'|'completed'|'cancelled'|'other';

export function trainingStartMs(t:Training):number|null {
  if(!t.dateKey||!/^\d{4}-\d{2}-\d{2}$/.test(t.dateKey)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))return null;
  const date=getTrainingStart(t);
  return Number.isFinite(date.getTime())&&toDayKey(date)===t.dateKey?date.getTime():null;
}
export function trainingStatus(t:Training,now=Date.now()):TrainingStatus{
  if(t.cancelledAt||t.officialStatus==='cancelled')return 'cancelled';
  if(t.isCompleted||t.officialStatus==='completed')return 'completed';
  const start=trainingStartMs(t);
  return start!==null&&start>=now?'upcoming':'other';
}
export function isVisibleTraining(t:Training):boolean{
  return !(t.isOfficial&&t.officialStatus==='draft');
}
export function myTraining(t:Training,uid:string):boolean{
  return !!uid&&(t.participantIds.includes(uid)||(!t.isOfficial&&t.createdBy===uid));
}
export function selectActivityTrainings(trainings:readonly Training[],scope:ActivityScope,source:ActivitySource='all',uid?:string,now=Date.now()):Training[]{
  const list=trainings.filter(t=>isVisibleTraining(t)&&(!uid||myTraining(t,uid))&&
    (source==='all'||(source==='official'?Boolean(t.isOfficial):!t.isOfficial))&&
    (scope==='all'||trainingStatus(t,now)===(scope==='history'?'completed':'upcoming')));
  if(scope==='all')return list;
  return list.slice().sort((a,b)=>{
    const x=trainingStartMs(a),y=trainingStartMs(b);
    if(x===null)return y===null?0:1;
    if(y===null)return -1;
    return scope==='history'?y-x:x-y;
  });
}
export function trainingRegistration(t:Training,uid:string,user?:UserProfile|null,pending=false){
  const joined=t.participantIds.includes(uid),organizer=!t.isOfficial&&t.createdBy===uid;
  const status=trainingStatus(t);
  const genderError=!joined?trainingGenderError(t,user):null;
  const full=!Number.isInteger(t.participantsMax)||t.participantsMax<=0||t.participantIds.length>=t.participantsMax;
  const disabled=!uid||pending||status==='completed'||status==='cancelled'||organizer||Boolean(genderError)||(!joined&&(full||status!=='upcoming'))||!isVisibleTraining(t);
  const label=pending?'Обновляем…':status==='cancelled'?'Отменена':status==='completed'?'Завершена':organizer?'Вы организатор':joined?'Отменить запись':status!=='upcoming'?'Запись закрыта':genderError?'Запись недоступна':full?'Мест нет':'Записаться';
  return {joined,organizer,status,genderError,full,disabled,label};
}
export const activityLevelLabel=(level:Training['level'])=>level==='pro'?'Профи':level==='semi-pro'?'Любители+':'Начинающие';
export const activityIllustration=(sport:string)=>sport==='Бег'?'/elite/running-card.webp':'/elite/training-card.webp';

export const activityDateText=(t:Training)=>trainingStartMs(t)!==null&&t.dateKey?formatFullDate(t.dateKey):t.dateLabel;
