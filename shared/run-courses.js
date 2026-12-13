/** Course locations are public. No inferred distances or coordinate arrays are published. */
export const RUN_COURSES = Object.freeze([
 Object.freeze({id:'primorsky-victory',name:'Приморский парк Победы',district:'Петроградский район',description:'Крестовский остров и парковые аллеи.',status:'survey_required',sources:[{title:'Городской путеводитель по Крестовскому острову',url:'https://mostotrest-spb.krti.gov.spb.ru/football/route/tam-na-nevedomyh-dorozhkah'}]}),
 Object.freeze({id:'park-300',name:'Парк 300-летия Санкт-Петербурга',district:'Приморский район',description:'Парк на берегу Финского залива.',status:'survey_required',sources:[{title:'Официальный сайт парка',url:'https://park300.kb.gov.spb.ru/'}]}),
 Object.freeze({id:'neva-embankments',name:'Набережные Невы',district:'Центральный район',description:'Центральные набережные Санкт-Петербурга.',status:'survey_required',sources:[{title:'Организатор марафона «Белые ночи»',url:'https://wnmarathon.runc.run/'}]}),
]);
export function findRunCourse(id){return RUN_COURSES.find(course=>course.id===id);}
