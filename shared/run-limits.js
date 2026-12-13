export const MAX_RUN_POINTS=12000;
export const MAX_RUN_MS=24*60*60*1000;
export const MAX_RUN_ACCURACY=35;
export const MAX_RUN_SPEED=10;
export const MAX_RUN_GAP_MS=60000;
export const RUN_SYNC_CONSENT_VERSION='SB78-RUN-PRIVATE-2026-12-13';
export const RUN_RANKING_CONSENT_VERSION='SB78-RUN-RANKING-2026-12-13';
export const MAX_BIKE_SPEED=22;
export function isGpsActivity(value){return value==='run'||value==='bike';}
export function gpsSpeedLimit(activity='run'){return activity==='bike'?MAX_BIKE_SPEED:MAX_RUN_SPEED;}
