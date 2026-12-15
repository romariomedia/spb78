import {legalDraft,type LegalDraft,type LegalState} from './russianBusiness';
export type LegalEditor={base:LegalState;draft:LegalDraft;latest:LegalState;blocked:boolean};
export const legalEditorDirty=(e:LegalEditor)=>JSON.stringify(e.draft)!==JSON.stringify(legalDraft(e.base.profile));
export function openLegalEditor(snapshot:LegalState):LegalEditor{return {base:snapshot,draft:legalDraft(snapshot.profile),latest:snapshot,blocked:false};}
export function receiveLegalSnapshot(editor:LegalEditor|null,snapshot:LegalState):LegalEditor{
 if(!editor)return openLegalEditor(snapshot);
 if(snapshot.revision<editor.latest.revision)return editor;
 if(!legalEditorDirty(editor)||JSON.stringify(editor.draft)===JSON.stringify(legalDraft(snapshot.profile)))return openLegalEditor(snapshot);
 return {...editor,latest:snapshot,blocked:editor.blocked||snapshot.revision!==editor.base.revision};
}
