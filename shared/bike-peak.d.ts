export function validBikePeak(v:unknown):v is number;
export function bikePeakKmh(points:readonly {lat:number;lng:number;at:number;accuracy:number;segment?:number}[]):number|null;
