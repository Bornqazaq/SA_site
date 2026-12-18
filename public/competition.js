import { SCORE_RULES, LEVEL_STARTS } from './rating.js';
import { e, button, progressBar, empty } from './ui.js';

const signed=value=>(value>0?'+':'')+value;
const TIER_COLORS=['#a9adbb','#6fcf97','#6fcf97','#f2c66d','#f2c66d','#f2c66d','#f2c66d','#f39a5b','#f39a5b','#f57576'];
// Level emblem: a 10-segment gauge, filled up to the current level, with the number in the middle.
function levelSvg(level){
  const color=TIER_COLORS[level-1]||TIER_COLORS[0],r=19,cx=24,cy=24,start=135,sweep=270,gap=7,seg=(sweep-gap*9)/10;
  const point=a=>[cx+r*Math.cos(a*Math.PI/180),cy+r*Math.sin(a*Math.PI/180)].map(n=>n.toFixed(2)).join(' ');
  let arcs='';
  for(let i=0;i<10;i++){const a0=start+i*(seg+gap),a1=a0+seg;arcs+=`<path d="M${point(a0)}A${r} ${r} 0 0 1 ${point(a1)}" stroke="${i<level?color:'#ffffff1f'}"/>`;}
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="14.5" fill="${color}1f" stroke="${color}66" stroke-width="1"/><g fill="none" stroke-width="3.6" stroke-linecap="butt">${arcs}</g><text x="24" y="24" text-anchor="middle" dominant-baseline="central" fill="${color}" font-size="${level===10?14:16}" font-weight="600" font-family="IBM Plex Mono, monospace">${level}</text></svg>`;
}
const badge=player=>{const node=e('span',{className:'rank-badge level-'+player.level,role:'img','aria-label':'Уровень '+player.level});node.innerHTML=levelSvg(player.level);return node;};
export function competitionStrip(C) {
  if(!C.ranking)return null;
  return e('div',{className:'competition-strip'},C.ranking.players.filter(player=>player.active||player.id===C.user?.id).map(player=>e('button',{type:'button',className:'player-strip',onClick:()=>C.switchView('arena')},[
    badge(player),e('span',{},player.displayName),e('strong',{},player.score+' баллов'),null
  ])));
}
export function arenaPage(C) {
  const data=C.ranking;
  if(!data)return empty('Загружаю соревнование','Общий рейтинг скоро появится.',button('Повторить',async()=>{await C.refreshRanking();C.render();},'primary'));
  const period=C.ui.rankPeriod||'overall',key=period==='today'?'todayPoints':period==='week'?'weekPoints':'score';
  const players=[...data.players].sort((a,b)=>b[key]-a[key]||a.id-b.id);
  return e('div',{},[
    e('div',{className:'arena-heading'},[
      e('div',{className:'segmented'},[['overall','Всё время'],['week','Неделя'],['today','Сегодня']].map(([value,title])=>button(title,()=>{C.ui.rankPeriod=value;C.render();},period===value?'selected':'',undefined,{'aria-pressed':period===value}))),
      e('span',{className:'small muted'},'Общие сутки · Казахстан, UTC+5')
    ]),
    e('div',{className:'duel-grid'},players.map((player,index)=>e('article',{className:'player-card'+(player.id===C.user.id?' mine':''),dataset:{player:String(player.id)}},[
      e('div',{className:'row between wrap'},[
        e('div',{className:'player-identity'},[badge(player),e('div',{},[e('h2',{},player.displayName),e('span',{className:'small muted'},player.id===C.user.id?'Твой профиль':player.active?'Участник':'Аккаунт ещё не активирован')])]),
        e('span',{className:'tag'+(index===0&&player.active&&players.some(other=>other[key]<player[key])?' jade':'')},!player.active?'Ожидает старта':players.every(other=>other[key]===player[key])?'На равных':index===0?'Впереди':'Догоняет')
      ]),
      e('div',{className:'player-score'},[e('strong',{},player[key]),e('span',{},period==='today'?'баллов сегодня':period==='week'?'баллов за неделю':'общий рейтинг')]),
      e('div',{className:'row between small'},[e('span',{},'Уровень '+player.level+' / 10'),e('span',{className:'muted'},player.next===null?'Максимальный уровень':player.remaining+' до уровня '+(player.level+1))]),
      progressBar(player.percent,'До следующего уровня: '+player.displayName),
      e('div',{className:'player-facts'},[
        fact(player.tasksToday,'задач сегодня'),fact(player.practiceToday+' мин','практики сегодня'),fact(player.breakdown.topic.count,'этапов пройдено'),fact(player.breakdown.course.count,'курсов пройдено')
      ]),
      !player.active&&C.user.role==='owner'&&button('Пригласить друга',C.openInvite,'outline-jade','plus'),
      e('div',{className:'player-activity'},[
        e('h3',{},'Сегодня'),
        player.activity.length?player.activity.map(event=>e('div',{className:'activity-event'},[
          e('div',{className:'row between small'},[e('time',{},new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:data.timeZone}).format(new Date(event.at))),e('strong',{className:event.points<0?'coral-text':'jade-text'},signed(event.points)+' баллов')]),
          ...event.changes.slice(0,5).map(change=>e('p',{},activityText(change))),
          event.changes.length>5&&e('p',{className:'muted small'},'И ещё '+(event.changes.length-5)+' изменений')
        ])):e('p',{className:'muted small'},player.active?'Сегодня пока нет отмеченных результатов.':'После активации здесь появится прогресс друга.')
      ]),
      player.courses.length>0&&e('details',{className:'player-courses'},[e('summary',{},'Прогресс курсов'),...player.courses.map(course=>e('div',{},[e('p',{className:'small'},course.title+' · '+course.progress+'%'),progressBar(course.progress,course.title)]))])
    ]))),
    e('details',{className:'panel score-rules'},[
      e('summary',{},'Как считаются баллы и уровни'),
      e('div',{className:'rule-grid'},[
        fact('+'+SCORE_RULES.task,'завершённая задача'),fact('+'+SCORE_RULES.topic,'пройденный узел древа'),fact('+'+SCORE_RULES.course,'пройденный курс'),fact('+'+SCORE_RULES.achievement,'достижение по практике и задачам')
      ]),
      e('p',{className:'small muted'},'Рейтинг считает сервер по текущим результатам. Повторное нажатие на галочку не накапливает очки. Возврат задачи или курса в работу пересчитывает баллы назад. Достижение курса входит в награду за курс. За пропущенный день штрафа нет.'),
      e('div',{className:'level-ladder'},LEVEL_STARTS.map((start,index)=>e('div',{},[badge({level:index+1}),e('span',{},start+(index===9?'+':'–'+(LEVEL_STARTS[index+1]-1)))]))),
      e('p',{className:'small muted'},'Шкала вдохновлена FACEIT CS2; здесь она отражает отмеченный учебный прогресс. Старт — 0 баллов. На 10-м уровне общий балл продолжает расти.')
    ]),
    e('p',{className:'field-help',style:{marginTop:'18px'}},'В соревновании видны выполненные задачи, этапы, курсы и время практики. Личные заметки и репозитории остаются внутри своего аккаунта.')
  ]);
}
function fact(value,title){return e('div',{},[e('strong',{},value),e('span',{},title)]);}
function activityText(change){
  if(change.kind==='practice')return 'Практика: '+change.title+' · '+change.minutes+' мин';
  if(change.kind==='courseProgress')return 'Курс: '+change.title+' · '+change.progress+'%';
  const types={task:'Задача',topic:'Этап',course:'Курс',achievement:'Достижение'};
  return (change.completed?'✓ ':'↩ ')+(types[change.kind]||'Результат')+': '+change.title;
}
