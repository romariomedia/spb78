import {CITIES,type CityId} from '../../shared/cities.js';
import { Bell, Lock, MapPin, MessageCircle, RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import { AvatarImage } from './AvatarImage';
import { InstallApp } from './InstallApp';
import type { UserProfile } from '../lib/types';

type Props = {city:CityId;onCity:()=>void;currentUser:UserProfile|null; userLocationLabel:string; isOffline:boolean; isRefreshing:boolean; isPremium:boolean; messagesActive:boolean; unreadNotifCount:number; chatUnreadCount:number; installAutoPrompt:boolean; onNotifications:()=>void; onMessages:()=>void; onProfile:()=>void; onGuide:()=>void; onRefresh:()=>void};
export function EliteHeader({city,onCity,currentUser,userLocationLabel,isOffline,isRefreshing,isPremium,messagesActive,unreadNotifCount,chatUnreadCount,installAutoPrompt,onNotifications,onMessages,onProfile,onGuide,onRefresh}:Props){
  return (
      <header className="sb-app-header sb-elite-header sticky top-0 z-40 pt-safe">
        <div className="sb-elite-header-inner mx-auto max-w-md lg:max-w-5xl">
          <div className="sb-elite-header-top">
            <div className="sb-elite-brand">
              <h1 className="sb-elite-wordmark">SPORTBUDDY<span>78</span></h1>
              <p>Культ спорта и здоровых отношений</p>
            </div>
            <div className="sb-elite-header-actions">
              <button type="button" onClick={()=>onNotifications()} className="sb-elite-icon-button" aria-label="Уведомления"><Bell />{unreadNotifCount>0&&<span className="sb-elite-badge">{Math.min(unreadNotifCount,99)}</span>}</button>
              <button type="button" onClick={()=>onMessages()} aria-label={chatUnreadCount ? `Сообщения: ${chatUnreadCount} непрочитанных` : 'Сообщения'} aria-pressed={messagesActive} className="sb-elite-icon-button"><MessageCircle />{chatUnreadCount>0&&<span className="sb-elite-badge">{chatUnreadCount>99?'99+':chatUnreadCount}</span>}{!isPremium&&<Lock className="sb-elite-lock"/>}</button>
              {currentUser&&<button type="button" onClick={()=>onProfile()} className="sb-elite-header-avatar" aria-label="Мой профиль"><AvatarImage src={currentUser.avatar} alt=""/></button>}
            </div>
          </div>
          <div className="sb-elite-header-secondary">
            <button type="button" className="sb-elite-location" onClick={onCity} aria-label="Изменить город" title={userLocationLabel}><MapPin/><span>{CITIES[city].name} ▾</span>{isOffline&&<WifiOff aria-label="Офлайн"/>}</button>
            <div className="sb-elite-utility-actions">
              <button type="button" onClick={()=>onGuide()} aria-label="Возможности SportBuddy" title="Что умеет SportBuddy"><Sparkles/></button>
              <button type="button" onClick={onRefresh} disabled={isRefreshing} aria-label="Обновить данные"><RefreshCw className={isRefreshing?'animate-spin':''}/></button>
              <InstallApp autoPromptEnabled={installAutoPrompt}/>
            </div>
          </div>
        </div>
      </header>
  );
}
