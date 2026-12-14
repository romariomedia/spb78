import { isBetaActive, BETA_END } from '../lib/release';
import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Ticket, Copy, Check, Gift, Sparkles,
  AlertCircle
} from 'lucide-react';
import { UserProfile, PromoCode } from '../lib/types';
import {
  redeemPromoCode, fetchMyPromoCodes, premiumDaysLeft,
  isPremiumActive
} from '../services/promo';
import { triggerHapticImpact } from '../services/native';
import { PremiumBrand } from './EliteProfile';
import { CollapsibleCard } from './CollapsibleCard';

interface PromoSectionProps {
  user: UserProfile;
  onUpdateUser: (user: UserProfile) => void;
  loadCodes?:typeof fetchMyPromoCodes;
  redeem?:typeof redeemPromoCode;
  serverAccess?:{beta:boolean;active:boolean;days:number};
}

export const PromoSection: React.FC<PromoSectionProps> = ({ user, onUpdateUser, loadCodes=fetchMyPromoCodes, redeem=redeemPromoCode, serverAccess }) => {
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const redeemBusy=useRef(false);
  const [redeeming,setRedeeming]=useState(false);
  const [promoLoad,setPromoLoad]=useState<'loading'|'ready'|'error'>('loading');
  const [myPromos, setMyPromos] = useState<PromoCode[]>([]);
  useEffect(() => {
    let cancelled = false;
    setMyPromos([]);setPromoLoad('loading');
    loadCodes().then(codes => { if (!cancelled) {setMyPromos(codes);setPromoLoad('ready');} })
      .catch(() => { if (!cancelled) {setPromoLoad('error');setFeedback({ok:false,text:'Не удалось загрузить награды. Откройте профиль повторно, чтобы попробовать ещё раз.'});} });
    return () => { cancelled = true; };
  }, [user.id, user.totalDailyMedals, user.premiumUntil, loadCodes]);
  const unusedPromos = myPromos.filter((p) => !p.usedAt);
  const beta = serverAccess?.beta ?? isBetaActive();
  const bankedDays = unusedPromos.reduce((sum,p) => sum + Number(p.days || 0),0);
  const daysLeft = serverAccess?.days ?? (beta ? Math.ceil((BETA_END-Date.now())/86400000) : premiumDaysLeft(user));
  const active = serverAccess?.active ?? isPremiumActive(user);


  const handleRedeem = async () => {
    if(beta){setFeedback({ok:false,text:'Активация с 1 января 2027 года. Ваши промокоды сохраняются.'});return;}
    if(redeemBusy.current||!code.trim())return;
    redeemBusy.current=true;setRedeeming(true);
    try{triggerHapticImpact('medium');const result=await redeem(user,code);
      if(!result.ok||!result.user){setFeedback({ok:false,text:result.error||'Ошибка активации'});return;}
      onUpdateUser(result.user);setFeedback({ok:true,text:`«${result.title}» активирован. Начислено ${result.days} дней Premium.`});setCode('');
    }finally{redeemBusy.current=false;setRedeeming(false);}
  };

  const handleCopy = async (value: string) => {
    triggerHapticImpact('light');
    try {
      await navigator.clipboard.writeText(value);
      setCopiedCode(value);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };


  return (
    <div className="sb-profile-promo">
      <PremiumBrand beta={beta} active={active} days={daysLeft}/>
      {/* ---------------- Promo code redemption ---------------- */}
      <CollapsibleCard
        storageKey="sportbuddy_profile_promo_open_v1"
        className="sb-elite-card sb-promo-card"
        defaultOpen={false}
        icon={
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
            <Ticket className="w-5 h-5 text-emerald-400" />
          </div>
        }
        title="Промокоды"
        subtitle={beta ? "Копите сейчас — активируйте с 1 января 2027" : "Подарочные дни Premium"}
        collapsedSummary={
          promoLoad==='loading'?'Загружаем подарочные коды':promoLoad==='error'?'Коды временно недоступны':unusedPromos.length > 0
            ? `В запасе ${bankedDays} дней Premium · ${unusedPromos.length} кодов`
            : 'Активировать подарочный код'
        }
        badge={
          unusedPromos.length > 0 ? (
            <span className="text-[10px] font-black bg-emerald-500/20 text-emerald-300 px-2 py-1 rounded-lg border border-emerald-500/40">
              {unusedPromos.length}
            </span>
          ) : undefined
        }
      >
        <>{beta && <p className="text-xs text-emerald-300 mb-3">Подарочные дни не расходуются во время тестирования. С 1 января активируйте коды по очереди: дни суммируются.</p>}</>
        <div className="sb-promo-entry">
          <input
            type="text"
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setFeedback(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') handleRedeem(); }}
            placeholder="BOX-XXXX-XXXX"
            className="min-w-0 flex-1 bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm font-mono font-bold tracking-wider text-emerald-300 placeholder-slate-600 uppercase focus:outline-none focus:border-emerald-500 transition"
          />
          <button
            onClick={handleRedeem}
            disabled={beta || redeeming || !code.trim()}
            className={`px-5 rounded-2xl font-black text-xs transition shrink-0 ${
              code.trim()
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_18px_rgba(16,185,129,0.5)] active:scale-95'
                : 'bg-slate-800 text-slate-600 cursor-not-allowed'
            }`}
          >
            {beta ? 'С 1 января' : redeeming ? 'Применяем…' : 'Применить'}
          </button>
        </div>

        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            className={`text-xs font-semibold p-3 rounded-2xl border flex items-start gap-2 ${
              feedback.ok
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/50 text-rose-300'
            }`}
          >
            {feedback.ok ? <Sparkles className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{feedback.text}</span>
          </motion.div>
        )}

        {/* My gift codes */}
        <div className="pt-3 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-amber-400" /> Мои подарочные коды
            </h4>
            <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-lg border border-slate-700">
              доступно: {unusedPromos.length}
            </span>
          </div>

          {myPromos.length === 0 ? (
            <p className="text-[11px] text-slate-500 leading-relaxed bg-slate-950 p-3 rounded-2xl border border-slate-800">
              {promoLoad==='loading'?'Загружаем подарочные коды…':promoLoad==='error'?'Не удалось получить список кодов.':'Подарочные коды начисляются сервером за завершённые медальные циклы и по подтверждённым акциям.'}
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto no-scrollbar">
              {myPromos.map((p) => (
                <div
                  key={p.code}
                  className={`p-3 rounded-2xl border flex items-center gap-3 ${
                    p.usedAt
                      ? 'bg-slate-950/60 border-slate-800/70 opacity-60'
                      : 'bg-slate-950 border-emerald-500/40'
                  }`}
                >
                  <span className="text-xl shrink-0">{p.source === 'streak' ? '🥇' : '🎁'}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-black font-mono tracking-wider text-emerald-300 truncate">
                      {p.code}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {p.title} • +{p.days} дн. Premium
                    </p>
                  </div>
                  {p.usedAt ? (
                    <span className="text-[10px] font-bold text-slate-500 shrink-0">использован</span>
                  ) : (
                    <button
                      onClick={() => handleCopy(p.code)}
                      className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-300 transition active:scale-90 shrink-0"
                      aria-label="Скопировать код"
                    >
                      {copiedCode === p.code ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <p className="sb-box-note">Показываем только коды, фактически начисленные вашему аккаунту.</p>
        </div>
      </CollapsibleCard>

    </div>
  );
};
