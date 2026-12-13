import { districtLabel } from '../../shared/districts.js';
import { trainingGenderLabel } from '../lib/trainingEligibility';
import React from 'react';
import { CalendarDays, MapPin, BadgeCheck, Share2, ChevronRight, Users, Check } from 'lucide-react';
import type { Training, UserProfile } from '../lib/types';
import { AvatarImage } from './AvatarImage';
import { getCheckInsFor } from '../services/checkin';
import { calculateDistanceKm, type Coords } from '../services/geolocation';
import { activityDateText, activityIllustration, activityLevelLabel, trainingRegistration } from '../lib/eliteActivity';

interface TrainingCardProps {
  training: Training;
  creator?: UserProfile;
  currentUserId: string;
  currentUser?: UserProfile | null;
  userCoords: Coords | null;
  pending?: boolean;
  onSelect: (training: Training) => void;
  onJoin: (training: Training) => void;
  onShare: (training: Training) => void;
}
const TrainingCardInner: React.FC<TrainingCardProps> = ({
  training: tr, creator,currentUserId,currentUser,userCoords,pending=false,onSelect,onJoin,onShare
}) => {
  const state=trainingRegistration(tr,currentUserId,currentUser,pending);
  const distance=userCoords?calculateDistanceKm(userCoords.lat,userCoords.lng,tr.lat,tr.lng):null;
  const percent=tr.participantsMax>0?Math.min(100,Math.round(tr.participantIds.length/tr.participantsMax*100)):0;
  const arrivedCount=getCheckInsFor(tr.id).length;
  const district=districtLabel(tr.districtId);
  return <article aria-label={'Тренировка: '+tr.title} className="sb-training-card sb-elite-card sb-activity-training">
    <button type="button" className="sb-activity-training-head" onClick={()=>onSelect(tr)} aria-label={'Подробности тренировки: '+tr.title}>
      <div className="sb-activity-training-photo"><img src={activityIllustration(tr.sport)} alt="" width={600} height={400} loading="lazy" decoding="async"/><div/></div>
      <div className="sb-activity-training-title">
        <span className="sb-activity-training-source">{tr.isOfficial?<><BadgeCheck size={15}/> ОФИЦИАЛЬНАЯ SB78</>:'СООБЩЕСТВО'}</span>
        <h3>{tr.title}</h3><span className="sb-activity-training-sport">{tr.sport} · {activityLevelLabel(tr.level)}</span>
      </div><span className="sb-activity-training-arrow"><ChevronRight size={19}/></span>
    </button>
    <div className="sb-activity-training-body">
      <div className="sb-activity-training-labels">
        <span>{trainingGenderLabel(tr.participantGender)}</span>
        {state.status==='cancelled'?<span className="sb-activity-state is-cancelled">Отменена</span>:state.status==='completed'?<span className="sb-activity-state">Завершена</span>:state.joined?<span className="sb-activity-state"><Check size={13}/> Вы записаны</span>:state.organizer?<span className="sb-activity-state">Вы организатор</span>:null}
      </div>
      <div className="sb-activity-training-meta">
        <div><CalendarDays size={17}/><span><strong>{activityDateText(tr)}</strong><small>{tr.time}</small></span></div>
        <div><MapPin size={17}/><span><strong>{tr.locationName}</strong><small>{district||tr.address}{distance!==null&&Number.isFinite(distance)?(district||tr.address?' · ':'')+'~'+distance.toFixed(1)+' км':''}</small></span></div>
      </div>
      {tr.venueName&&<div className="sb-activity-venue"><MapPin size={15}/><span>{tr.venueName}{tr.venueRentalConfirmed&&<small>{tr.sport==='Фитнес-зал'?'Условия посещения уточнены организатором':'Аренда подтверждена организатором'}</small>}</span></div>}
      <div className="sb-activity-capacity">
        <div><span><Users size={15}/> Участники</span><strong>{tr.participantIds.length} / {tr.participantsMax}</strong></div>
        <div className="sb-activity-progress" role="progressbar" aria-label="Заполненность группы" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:percent+'%'}}/></div>
        {arrivedCount>0&&<small>На месте: {arrivedCount} из {tr.participantIds.length}</small>}
      </div>
      {state.genderError&&!state.joined&&state.status!=='completed'&&state.status!=='cancelled'&&<p className="sb-activity-note">{state.genderError}</p>}
      <div className="sb-activity-training-footer">
        <div className="sb-activity-organizer">
          {tr.isOfficial?<span className="sb-activity-s78">SB<span>78</span></span>:<AvatarImage src={creator?.avatar||'/avatar-placeholder.svg'} alt="" loading="lazy"/>}
          <span><small>Организатор</small><strong>{tr.isOfficial?(tr.officialOrganizerName||'SportBuddy78'):(creator?.name||'Атлет')}</strong></span>
        </div>
        <button className="sb-activity-share" type="button" onClick={()=>onShare(tr)} aria-label="Поделиться тренировкой"><Share2 size={19}/></button>
        <button className={state.joined?'sb-activity-join is-joined':'sb-activity-join sb-elite-action'} type="button" disabled={state.disabled} onClick={()=>onJoin(tr)} title={state.genderError||undefined}>{state.label}</button>
      </div>
    </div>
  </article>;
};
export const TrainingCard=React.memo(TrainingCardInner,(p,n)=>p.currentUser===n.currentUser&&p.currentUserId===n.currentUserId&&p.training===n.training&&p.creator===n.creator&&p.userCoords===n.userCoords&&p.pending===n.pending&&p.onSelect===n.onSelect&&p.onJoin===n.onJoin&&p.onShare===n.onShare);
