import type { UserProfile } from './types';

export function sharedSports(mine: readonly string[], theirs: readonly string[]): string[] {
  const own=new Set(mine);
  return [...new Set(theirs)].filter(s=>own.has(s));
}

export function visibleMatches(user: UserProfile, allUsers: readonly UserProfile[]): UserProfile[] {
  const byId=new Map(allUsers.map(profile=>[profile.id,profile]));
  const blocked=new Set(user.blockedUserIds||[]);
  return [...new Set(user.matchIds||[])].flatMap(id=>{
    const profile=byId.get(id);
    return profile&&id!==user.id&&!blocked.has(id)?[profile]:[];
  });
}
