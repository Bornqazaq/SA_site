import { ownedCourses, legacyCourses } from '../public/courses.js';
export { ownedCourses };
export function attachOwnedCourses(state) {
  const addedNotes=0;let addedResources=0;
  if(!state.topics.some(t=>t.id==='dsa')){
    state.topics.push({id:'dsa',title:'Algorithms & DSA',description:'Твой курс Scott Barrett: структуры данных и алгоритмы на JavaScript. Можно проходить параллельно после основ JavaScript.',areas:['foundation'].filter(id=>state.areas.some(a=>a.id===id)),x:120,y:state.settings?.treeDirection==='down'?(state.topics.find(t=>t.id==='js')?.y??160)+180:160,icon:'tree',order:5.5,status:'Not started',notes:'',repo:'',resources:[]});
    if(state.topics.some(t=>t.id==='js'))state.dependencies.push({from:'js',to:'dsa'});
  }
  for(const course of ownedCourses){
    for(const id of course.topicIds){
      const topic=state.topics.find(t=>t.id===id);
      if(topic&&!topic.resources.some(r=>r.url===course.url)){topic.resources.push({title:'Мой курс · '+course.title,url:course.url});addedResources++;}
    }
  }
  const recommended=[
    {id:'ts',title:'Рекомендация · Understanding TypeScript — Maximilian (ещё не куплен)',url:'https://www.udemy.com/course/understanding-typescript/'},
    {id:'sql',title:'Рекомендация · SQL and PostgreSQL — Stephen Grider (ещё не куплен)',url:'https://www.udemy.com/course/sql-and-postgresql/'}
  ];
  for(const r of recommended){const topic=state.topics.find(t=>t.id===r.id);if(topic&&!topic.resources.some(link=>link.url===r.url)){topic.resources.push({title:r.title,url:r.url});addedResources++;}}
  if(state.courses===undefined)state.courses=legacyCourses(state);
  return {state,addedNotes,addedResources};
}

