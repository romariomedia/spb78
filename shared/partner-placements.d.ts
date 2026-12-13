export type PartnerPlacement='feed'|'home'|'city';
export const PARTNER_PLACEMENTS:PartnerPlacement[];
export const PARTNER_PLACEMENT_LABELS:Record<PartnerPlacement,string>;
export const PARTNER_PLACEMENT_LIMITS:Record<PartnerPlacement,number>;
export function validPartnerPlacement(value:unknown):value is PartnerPlacement;
export function normalizePartnerPlacements(value:unknown):PartnerPlacement[];
export function placementsForCampaign(item?:{businessOwnerId?:string;placements?:PartnerPlacement[]}):PartnerPlacement[];
export function appearsInPlacement(item:unknown,placement:unknown):boolean;
