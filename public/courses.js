export const ownedCourses = [
  { title:'Build Responsive Real-World Websites with HTML and CSS', instructor:'Jonas Schmedtmann', url:'https://www.udemy.com/course/design-and-develop-a-killer-website-with-html5-and-css3/', progress:26, topicIds:['html','css'], noteTopic:'html' },
  { title:'The Complete JavaScript Course 2025: From Zero to Expert!', instructor:'Jonas Schmedtmann', url:'https://www.udemy.com/course/the-complete-javascript-course/', progress:13, topicIds:['js'], noteTopic:'js' },
  { title:'JavaScript Data Structures & Algorithms + LEETCODE Exercises', instructor:'Scott Barrett', url:'https://www.udemy.com/course/data-structures-algorithms-javascript/', progress:0, topicIds:['dsa'], noteTopic:'dsa' },
  { title:'The Ultimate React Course 2025: React, Next.js, Redux & More', instructor:'Jonas Schmedtmann', url:'https://www.udemy.com/course/the-ultimate-react-course/', progress:0, topicIds:['react'], noteTopic:'react' },
  { title:'Back-end для начинающих', instructor:'Max [RED GROUP]', platform:'HTMLLessons', url:'https://htmllessons.io/intensives/back-end-dlya-nachinayuschih', progress:13, topicIds:['fastapi','sql'], noteTopic:'fastapi' },
  { title:'Front-end для начинающих', instructor:'Max [RED GROUP]', platform:'HTMLLessons', url:'https://htmllessons.io/intensives/front-end-dlya-nachinayuschih', progress:23, topicIds:['react','tailwind'], noteTopic:'tailwind' }
].map((course,index)=>({...course,id:['html-css','javascript','dsa','react-next','htmllessons-backend','htmllessons-frontend'][index],platform:course.platform||'Udemy'}));

// Upgrade older backups from their existing owned-course resource links.
export function legacyCourses(state) {
  const topics=state.topics||[];
  return ownedCourses.filter(course=>topics.some(t=>(t.resources||[]).some(r=>r.url===course.url))).map(course=>({
    id:course.id,title:course.title,instructor:course.instructor,platform:course.platform,url:course.url,
    progress:course.progress,topicIds:course.topicIds.filter(id=>topics.some(t=>t.id===id))
  }));
}
