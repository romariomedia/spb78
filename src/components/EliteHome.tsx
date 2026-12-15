import type {Training,UserProfile} from '../lib/types';
import {getCredits} from '../services/workoutLog';
import {getRunSummary} from '../lib/runTracking';
import {getHomeUpcoming} from '../lib/homeOverview';
import {EliteHomeView,type HomeActions} from './EliteHomeView';
type Props=HomeActions<Training>&{user:UserProfile;trainings:Training[];joinedIds:ReadonlySet<string>;runRevision:number};
export function EliteHome({user,trainings,joinedIds,runRevision,...actions}:Props){const since=Date.now()-7*86400000;const completed=getCredits(user.id).filter(c=>c.timestamp>=since&&c.timestamp<=Date.now()).length;const runs=getRunSummary(user.id,since);void runRevision;return <EliteHomeView {...actions} avatar={user.avatar} upcoming={getHomeUpcoming(trainings)} joinedIds={joinedIds} completed={completed} runKm={runs.km}/>;}
