import {RunPanelCore,type RunPanelProps} from './RunPanelCore';
import {syncPersonalRuns,loadRunPage,loadRunTrack,loadCourseRanking} from '../services/personalRuns';
const transport={syncPersonalRuns,loadRunPage,loadRunTrack,loadCourseRanking};
/** Existing live app remains on its original transport. */
export function RunPanel(props:RunPanelProps){return <RunPanelCore {...props} transport={transport}/>;}
