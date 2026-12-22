// Static, category-specific glyphs. No user text is inserted into the HTML.
const glyphs={
 trainings:'<rect x="4" y="6" width="16" height="15" rx="3"/><path d="M8 3v6m8-6v6M4 11h16m-11 5 2 2 4-4"/>',
 places:'<path d="M7 7v10m10-10v10M4 10v4m16-4v4M7 12h10M2 12h2m16 0h2"/>',
 leisure:'<circle cx="12" cy="12" r="9"/><path d="m15 9-2 4-4 2 2-4 4-2Z"/>',
 rinks:'<path d="M12 3v18M4.2 7.5l15.6 9m0-9-15.6 9M9 5l3 3 3-3m-6 14 3-3 3 3"/>',
 events:'<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7Z"/><path d="M13 8v2m0 4v2"/>',
 recovery:'<path d="M20.8 8.5c0-2.6-2-4.5-4.5-4.5-1.6 0-3.1.9-4.3 2.4C10.8 4.9 9.3 4 7.7 4 5.2 4 3.2 5.9 3.2 8.5c0 3.2 3.1 6.7 8.8 11 5.7-4.3 8.8-7.8 8.8-11Z"/><path d="M4 12h4l2-3 3 6 2-3h5"/>',
 trainers:'<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>'
} as const;
export type StageMapGlyph=keyof typeof glyphs;
export function stageMapMarker(category:StageMapGlyph,count:number):string{
 return `<span aria-hidden="true">${count>1?Math.max(2,Math.floor(count)):`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${glyphs[category]}</svg>`}</span>`;
}
