import tickets from '../assets/rewards/tickets.webp';
import premium from '../assets/rewards/premium.webp';
import gear from '../assets/rewards/gear.webp';
import discount from '../assets/rewards/discount.webp';
import certificate from '../assets/rewards/certificate.webp';
import type {RewardItem} from './types';

const artwork={tickets,premium,gear,discount,certificate} as const;
export type RewardArtworkKind=keyof typeof artwork|'box';

// Local bundled illustrations; never use partner URLs or prize claim codes in artwork.
export function rewardArtworkStyle(kind:RewardArtworkKind){
 if(kind==='box')return undefined; // Keep the original branded BOX artwork.
 return {backgroundImage:`url(${artwork[kind]})`,backgroundSize:'cover',backgroundPosition:'center'};
}

export function rewardCategoryArtwork(category:RewardItem['category']):Exclude<RewardArtworkKind,'box'>{
 switch(category){
  case 'ticket':return 'tickets';
  case 'premium':return 'premium';
  case 'gear':return 'gear';
  case 'certificate':return 'certificate';
  default:return 'discount';
 }
}
