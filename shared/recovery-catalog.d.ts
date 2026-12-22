export type RecoveryKind='pool'|'massage'|'spa'|'cold'|'hyperbaric';
export const recoveryKinds:readonly RecoveryKind[];
export const recoveryLabels:Readonly<Record<RecoveryKind,string>>;
export function parseRecoveryKinds(v:unknown):RecoveryKind[];
export function ratingSourceLabel(v:unknown):string;
