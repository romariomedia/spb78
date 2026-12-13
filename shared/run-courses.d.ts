export type CourseCoordinate={lat:number;lng:number};
export type CourseSource={title:string;url:string};
export type CandidateCourse={id:string;name:string;district:string;description:string;status:'survey_required';sources:readonly CourseSource[]};
export type VerifiedCourse={id:string;name:string;district:string;description:string;status:'verified';sources:readonly CourseSource[];revision:string;meters:number;geometry:readonly CourseCoordinate[];measurement:{method:'field_survey';measuredAt:string;evidence:string;pedestrianAccessConfirmed:true};images:readonly {src:string;alt:string;kind:'photo'|'illustration'}[]};
export type RunCourse=CandidateCourse|VerifiedCourse;
export const RUN_COURSES:readonly RunCourse[];
export function findRunCourse(id:string):RunCourse|undefined;
