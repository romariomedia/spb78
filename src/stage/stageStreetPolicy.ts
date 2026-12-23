// The public user opens the map intentionally. The private stage remains
// opt-in; VPN/offline Android fixtures must never contact an external map.
export function streetMapPolicy(scope:string,requireConsent:boolean,disabled:boolean){
 const production=scope==='migrated-production';
 const isolated=scope.startsWith('migration-android');
 return {production,isolated,initialEnabled:!isolated&&(production?!disabled:!requireConsent)};
}
