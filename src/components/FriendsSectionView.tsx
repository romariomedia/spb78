import { useRef, useState } from 'react';
import { AvatarImage } from './AvatarImage';
import { motion } from 'framer-motion';
import { UserPlus, UserCheck, UserX, MessageCircle, Users2, Lock } from 'lucide-react';
import type {PeoplePreview} from './ElitePeople';
import { CollapsibleCard } from './CollapsibleCard';

type FriendGraph={friendIds:string[];friendRequestsReceived:string[];friendRequestsSent:string[]};
type Props<T extends PeoplePreview>={graph:FriendGraph;people:T[];isPremium:boolean;freeAccess?:boolean;syncError?:boolean;elite?:boolean;storageKey:string;onMutate:(op:'accept'|'decline'|'cancel'|'remove',id:string)=>Promise<void>;onOpenProfile:(target:T)=>void;onOpenChat:(target:T)=>void;onGoPremium:()=>void;disabled?:boolean};
export function FriendsSectionView<T extends PeoplePreview>({graph:user,people:allUsers,isPremium,freeAccess=false,syncError,elite=false,storageKey,onMutate,onOpenProfile,onOpenChat,onGoPremium,disabled=false}:Props<T>){
 const friends=allUsers.filter(u=>user.friendIds.includes(u.id));
 const requests=user.friendRequestsReceived.map(id=>allUsers.find(u=>u.id===id)||{id,name:'Спортсмен',avatar:'',sports:[]});
 const outgoing=user.friendRequestsSent;
 const [pending,setPending]=useState(false),busy=useRef(false);
 const [feedback,setFeedback]=useState<{text:string;error:boolean}|null>(null);
 async function run(op:'accept'|'decline'|'cancel'|'remove',id:string,success:string){
  if(busy.current||disabled)return;busy.current=true;setPending(true);setFeedback(null);
  try{await onMutate(op,id);setFeedback({text:success,error:false});}catch(e){setFeedback({text:e instanceof Error?e.message:'Не удалось выполнить действие. Попробуйте ещё раз.',error:true});}finally{busy.current=false;setPending(false);}
 }
  if (!isPremium&&!freeAccess) {
    return (
      <div className={elite?"sb-elite-card rounded-3xl p-5 space-y-3 text-center":"bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-3 shadow-xl text-center"}>
        <div className="w-14 h-14 rounded-3xl bg-amber-500/15 border border-amber-500/40 mx-auto flex items-center justify-center text-2xl">
          🔒
        </div>
        <h3 className="text-sm font-extrabold text-white">Друзья — функция Premium</h3>
        <p className="text-[11px] text-slate-400 leading-relaxed max-w-xs mx-auto">
          Добавляйте спортсменов Санкт-Петербурга в друзья, общайтесь в чате и следите
          за их прогрессом в таблице лидеров.
        </p>
        <button
          onClick={onGoPremium}
          className="w-full py-3 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black rounded-2xl text-xs transition active:scale-95 flex items-center justify-center gap-2"
        >
          <Lock className="w-4 h-4" /> Открыть Premium
        </button>
      </div>
    );
  }

  return (
    <CollapsibleCard
      storageKey={storageKey}
      className={elite?"sb-elite-card sb-people-friends":"bg-slate-900 border border-slate-800"}
      defaultOpen={elite || requests.length > 0}
      icon={
        <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
          <Users2 className="w-5 h-5 text-emerald-400" />
        </div>
      }
      title="Мои друзья"
      subtitle="Спортивное сообщество СПб"
      collapsedSummary={
        requests.length > 0
          ? `${(user.friendIds || []).length} друзей • ${requests.length} новых заявок`
          : `${(user.friendIds || []).length} друзей`
      }
      badge={
        <span className="text-[10px] font-black bg-emerald-500/20 text-emerald-300 px-2 py-1 rounded-lg border border-emerald-500/40">
          {requests.length > 0 ? `+${requests.length}` : (user.friendIds || []).length}
        </span>
      }
    >
      {syncError && <p role="status" className="text-xs text-amber-300">Не удалось обновить друзей. Сохранили последние данные и повторяем подключение.</p>}
      {feedback && <p role={feedback.error ? 'alert' : 'status'} className={`text-xs ${feedback.error ? 'text-rose-300' : 'text-emerald-300'}`}>{feedback.text}</p>}
      {/* Incoming requests */}
      {requests.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-400">
            Заявки в друзья ({requests.length})
          </h4>
          {requests.map((r) => (
            <motion.div
              key={r.id}
              layout
              className="bg-slate-950 border border-amber-500/40 rounded-2xl p-3 flex items-center gap-3"
            >
              <AvatarImage src={r.avatar} alt={r.name} loading="lazy"
                className="w-10 h-10 rounded-full object-cover border border-amber-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <h5 className="text-xs font-extrabold text-white truncate">{r.name}</h5>
                <p className="text-[10px] text-slate-400 truncate">{r.sports.slice(0, 2).join(' • ')}</p>
              </div>
              <button
                disabled={pending||disabled}
                onClick={() => void run('accept', r.id, "Заявка принята — вы теперь друзья!")}
                className="p-2 bg-emerald-500 text-slate-950 rounded-xl active:scale-90 transition shrink-0"
                aria-label="Принять"
              >
                <UserCheck className="w-4 h-4" />
              </button>
              <button
                disabled={pending||disabled}
                onClick={() => void run('decline', r.id, "Заявка отклонена")}
                className="p-2 bg-slate-800 text-rose-400 border border-slate-700 rounded-xl active:scale-90 transition shrink-0"
                aria-label="Отклонить"
              >
                <UserX className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </div>
      )}

      {outgoing.length > 0 && <div className="space-y-2">
        <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">Отправленные заявки ({outgoing.length})</h4>
        {outgoing.map(id => {
          const target = allUsers.find(u => u.id === id);
          return <div key={id} className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-950 p-3">
            <AvatarImage src={target?.avatar || ''} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{target?.name || 'Спортсмен'}</p><p className="text-[10px] text-slate-500">Ожидаем ответа</p></div>
            <button disabled={pending||disabled} onClick={() => void run('cancel', id, 'Заявка отменена')} className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300 disabled:opacity-50">Отменить</button>
          </div>;
        })}
      </div>}
      {(user.friendIds || []).length > friends.length && <p role="status" className="text-xs text-slate-400">Часть анкет друзей пока не загружена. Обновите данные приложения.</p>}
      {/* Friends list */}
      {(user.friendIds || []).length === 0 ? (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 text-center space-y-2">
          <UserPlus className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-xs font-bold text-slate-300">Список друзей пуст</p>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Добавляйте спортсменов в друзья из анкет в разделе «Знакомства» или из таблицы лидеров.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {friends.map((f) => (
            <motion.div
              key={f.id}
              layout
              className="bg-slate-950 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-3 flex items-center gap-3 transition"
            >
              <button disabled={disabled} onClick={() => onOpenProfile(f)} className="shrink-0">
                <AvatarImage src={f.avatar} alt={f.name} loading="lazy"
                  className="w-11 h-11 rounded-full object-cover border-2 border-emerald-500/60" />
              </button>

              <button onClick={() => onOpenProfile(f)} className="flex-1 min-w-0 text-left">
                <h5 className="text-xs font-extrabold text-white truncate flex items-center gap-1">
                  {f.name}
                  {f.subscriptionPlan === 'premium' && (
                    <span className="sb-people-premium-inline">PREMIUM</span>
                  )}
                </h5>
                <p className="text-[10px] text-slate-400 truncate">{f.locationName}</p>
                <p className="text-[10px] text-emerald-400/80 truncate">
                  {typeof f.totalWorkouts==='number'?f.totalWorkouts+' трен.':''}{typeof f.dailyMedalStreak==='number'?' · '+f.dailyMedalStreak+' дн.':''}
                </p>
              </button>

              <button
                disabled={disabled} onClick={() => onOpenChat(f)}
                className="p-2 bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 rounded-xl active:scale-90 transition shrink-0"
                aria-label="Написать"
              >
                <MessageCircle className="w-4 h-4" />
              </button>
              <button
                disabled={pending||disabled}
                onClick={() => { if (window.confirm(`Удалить ${f.name} из друзей?`)) void run('remove', f.id, "Пользователь удалён из друзей"); }}
                className="p-2 bg-slate-900 text-slate-500 hover:text-rose-400 border border-slate-800 rounded-xl active:scale-90 transition shrink-0"
                aria-label="Удалить из друзей"
              >
                <UserX className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </div>
      )}

      <p className="text-[10px] text-slate-600 flex items-center gap-1.5">
        <Lock className="w-3 h-3 shrink-0" />
        Общаться можно только со взаимными друзьями
      </p>
    </CollapsibleCard>
  );
};
