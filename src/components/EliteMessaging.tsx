import type {ComponentProps} from 'react';
import {NotificationSettings} from './NotificationSettings';
import {EliteNotificationsView} from './EliteNotificationsView';
export {EliteChatsHeader,EliteChatPaywall,EliteChatList,EliteChatConversation} from './EliteChatViews';
export function EliteNotifications({ownerId,settingsContent,...props}:ComponentProps<typeof EliteNotificationsView>&{ownerId?:string}){
 return <EliteNotificationsView {...props} settingsContent={settingsContent??<NotificationSettings key={ownerId}/>}/>;
}
