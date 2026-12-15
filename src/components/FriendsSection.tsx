import React from 'react';
import { UserProfile } from '../lib/types';
import {
  acceptFriendRequest,
  declineFriendRequest, removeFriend, cancelFriendRequest
} from '../services/friends';
import {FriendsSectionView} from './FriendsSectionView';

interface FriendsSectionProps {
  user: UserProfile;
  allUsers: UserProfile[];
  isPremium: boolean;
  syncError?: boolean;
  elite?: boolean;
  onUpdateUser: (user: UserProfile) => void;
  onOpenProfile: (target: UserProfile) => void;
  onOpenChat: (target: UserProfile) => void;
  onGoPremium: () => void;
}

export const FriendsSection:React.FC<FriendsSectionProps>=({user,allUsers,isPremium,syncError,elite=false,onUpdateUser,onOpenProfile,onOpenChat,onGoPremium})=><FriendsSectionView graph={{friendIds:user.friendIds||[],friendRequestsReceived:user.friendRequestsReceived||[],friendRequestsSent:user.friendRequestsSent||[]}} people={allUsers} isPremium={isPremium} syncError={syncError} elite={elite} storageKey={elite?'sportbuddy_people_friends_open_v1':'sportbuddy_profile_friends_open_v1'} onOpenProfile={onOpenProfile} onOpenChat={onOpenChat} onGoPremium={onGoPremium} onMutate={async(op,id)=>{const mutate={accept:acceptFriendRequest,decline:declineFriendRequest,cancel:cancelFriendRequest,remove:removeFriend}[op];onUpdateUser(await mutate(user,id));}}/>;
