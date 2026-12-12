import type { Training } from './types';
import { getTrainingStart, toDayKey } from '../services/schedule';

export function getHomeUpcoming(trainings: Training[], now=Date.now()): Training[] {
  return trainings.filter(t=>!t.isCompleted&&!t.cancelledAt&&(!t.isOfficial||t.officialStatus==='published'))
    .filter(t=>typeof t.dateKey==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(t.dateKey)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))
    .map(t=>({training:t,start:getTrainingStart(t)}))
    .filter(({training,start})=>Number.isFinite(start.getTime())&&toDayKey(start)===training.dateKey&&start.getTime()>=now)
    .sort((a,b)=>a.start.getTime()-b.start.getTime()).slice(0,4).map(({training})=>training);
}
