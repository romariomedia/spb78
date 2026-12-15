import {ACCENT_THEMES,SURFACE_THEMES,DEFAULT_THEME,type ThemePreferences} from '../lib/themes';
export function normalizeStageTheme(value:unknown,premium:boolean):ThemePreferences{
 const p=value&&typeof value==='object'?value as Partial<ThemePreferences>:{};
 const accent=ACCENT_THEMES.find(t=>t.id===p.accent&&(!t.premium||premium));
 const surface=SURFACE_THEMES.find(t=>t.id===p.surface&&(!t.premium||premium));
 return {accent:accent?.id??DEFAULT_THEME.accent,surface:surface?.id??DEFAULT_THEME.surface,reducedMotion:p.reducedMotion===true,compactMode:premium&&p.compactMode===true};
}
const key=(uid:string)=>'sb78_stage_theme_v1:'+uid;
export function readStageTheme(uid:string){try{return normalizeStageTheme(JSON.parse(localStorage.getItem(key(uid))||'null'),true);}catch{return DEFAULT_THEME;}}
export function saveStageTheme(uid:string,p:ThemePreferences){try{localStorage.setItem(key(uid),JSON.stringify(p));}catch{/* Preference remains in memory. */}}
export function applyStageTheme(p:ThemePreferences){const root=document.documentElement;root.dataset.accent=p.accent;root.dataset.surface=p.surface;root.classList.toggle('sb-reduced-motion',p.reducedMotion);root.classList.toggle('sb-compact',p.compactMode);}
