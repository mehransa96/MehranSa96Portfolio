(() => {
  'use strict';
  const E=window.GameEngine, $=id=>document.getElementById(id), boardEl=$('board'), symbols=['◆','●','▲','★','■','✚','☀','♥'];
  let locale='fa', game='merge', board=[], score=0, best=0, turns=0, wins=0, shown=[], matches=new Set(), timer=0, start=null, lastWin=false, phase='', streak=0, bird=null, frame=0, lastFrame=0, birdNodes=null, paused=false, undoState=null, mergeLayer=null, difficulty='normal';
  const tr=(fa,en)=>locale==='fa'?fa:en;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const reduceMotion=()=>motion.matches;
  const descriptions={
    merge:['با کلیدهای جهت‌دار، دکمه‌ها یا کشیدن انگشت، کاشی‌های یکسان را ترکیب کن.','Use arrow keys, buttons or swipe to merge matching tiles.'],
    memory:['دو کارت را برگردان و جفت‌های مشابه را با کمترین تعداد حرکت پیدا کن.','Flip two cards at a time and find all pairs in the fewest moves.'],
    ttt:['سه علامت در یک ردیف، ستون یا قطر قرار بده. تو × هستی و حریف کامپیوتر است.','Get three in a row. You are X; the computer plays O.'],
    bird:['با لمس بازی یا کلید فاصله بال بزن و از میان ستون‌ها عبور کن.','Tap the playfield or press Space to fly through the columns.']};
  const cardColors=['#bda8ff','#8ce5ca','#f8c17f','#ffe68e','#98c5ff','#f7a8c6','#bfe99a','#ffa5a5'];
  let deltaTimer=0, stageTimer=0;
  const sessions=new Map();
  function showRoundResult(){
    const result=$('round-result'),line=$('win-line');
    const winner=game==='ttt'?E.winner(board):null;
    line.toggleAttribute('hidden',!winner);
    if(winner){
      const point=i=>[52+98*(i%3),52+98*Math.floor(i/3)];
      const [x1,y1]=point(winner[0]),[x2,y2]=point(winner[2]),l=line.firstElementChild;
      for(const [key,value] of Object.entries({x1,y1,x2,y2}))l.setAttribute(key,value);
      line.dataset.winner=board[winner[0]];
    }
    const data=game==='merge'&&phase==='over'?
      [tr('پایان بازی','GAME OVER'),tr('امتیاز نهایی','Final score'),String(score),false]:
      game==='memory'&&phase==='won'?
      [tr('۸ جفت کامل شد','8 PAIRS COMPLETE'),tr('عالی بود!','Perfect match!'),tr('تعداد حرکت: ','Moves: ')+turns,true]:
      game==='ttt'&&['win','lose','draw'].includes(phase)?
      [tr('نتیجه دور','ROUND RESULT'),phase==='win'?tr('تو برنده شدی!','You win!'):phase==='draw'?tr('مساوی!','Draw!'):tr('حریف برنده شد','Opponent wins'),tr('بردهای شما: ','Your wins: ')+wins,phase==='win']:null;
    const alreadyVisible=!result.hidden;
    result.hidden=!data;
    if(data){
      result.dataset.outcome=data[3]?'win':'end';
      $('result-kicker').textContent=data[0];$('result-title').textContent=data[1];$('result-detail').textContent=data[2];
      if(!alreadyVisible&&!reduceMotion())result.animate([{opacity:.5,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
    }
  }
  function refreshChooser(){
    for(const b of document.querySelectorAll('[data-game]')){
      const key=b.dataset.game,selected=key===game,saved=sessions.get(key);
      const resumable=saved&&(key==='bird'?saved.bird.phase==='playing':key==='merge'?saved.undoState||saved.score>0:key==='memory'?saved.turns>0||saved.shown.length>0:saved.board.some(Boolean));
      b.classList.toggle('has-session',Boolean(resumable&&!selected));
      b.classList.toggle('active',selected);
      b.setAttribute('aria-pressed',String(selected));
      let badge=b.querySelector('.session-badge');
      if(!badge){badge=document.createElement('span');badge.className='session-badge';b.append(badge);}
      badge.hidden=!resumable||selected;badge.textContent=tr('ادامه','Resume');
    }
  }
  function saveRound(){
    clearTimeout(timer);timer=0;
    // Settle pending actions before parking: no callbacks from a previous game.
    if(game==='memory'&&shown.length===2){shown=[];phase='';}
    if(game==='ttt'&&phase==='thinking'){
      const k=E.opponentMove(board,difficulty);if(k>=0)board[k]='O';phase='';endTtt();
    }
    if(game==='bird'&&bird.phase==='playing')paused=true;
    sessions.set(game,{board,score,best,turns,wins,shown,matches,lastWin,phase,bird,paused,undoState,difficulty});
  }
  function switchGame(next){
    if(next===game)return;
    saveRound();
    const saved=sessions.get(next);
    if(!saved){newGame(next);return;}
    sessions.delete(next);
    showScoreDelta(0);stopBird();clearMergeFx();start=null;game=next;
    ({board,score,best,turns,wins,shown,matches,lastWin,phase,bird,paused,undoState,difficulty}=saved);
    // Keep the user's selected opponent level even when other rounds were active.
    const savedLevel=get('gm-games:ttt-difficulty');if(['easy','normal','expert'].includes(savedLevel))difficulty=savedLevel;
    boardEl.replaceChildren();render();animateStage();
  }
  function animateStage(){
    clearTimeout(stageTimer);const arena=document.querySelector('.arena');arena.classList.remove('is-changing');
    if(!reduceMotion()){arena.classList.add('is-changing');stageTimer=setTimeout(()=>arena.classList.remove('is-changing'),210);}
  }
  function updateStage(){
    let state='ready',label=tr('در حال بازی','Now playing');
    if(game==='ttt'&&phase==='thinking'){state='waiting';label=tr('نوبت حریف','Opponent turn');}
    else if(game==='ttt'&&!phase){label=tr('نوبت شما · ×','Your turn · X');}
    else if((game==='memory'&&phase==='won')||(game==='ttt'&&phase==='win')){state='success';label=tr('پیروزی','Victory');}
    else if((game==='merge'&&phase==='over')||(game==='ttt'&&['lose','draw'].includes(phase))||(game==='bird'&&bird.phase==='over')){state='finished';label=tr('پایان دور','Round complete');}
    else if(game==='bird'&&paused){state='waiting';label=tr('مکث','Paused');}
    else if(game==='bird'&&bird.phase==='ready'){label=tr('آماده پرواز','Ready to fly');}
    else if(game==='bird'){state='playing';label=tr('در حال پرواز','In flight');}
    $('cabinet').dataset.state=state;
    $('stage-state').textContent=label;
    $('stage-hint').textContent={
      merge:tr('لمس و کشیدن · ↑ ↓ ← →','Swipe · Arrow keys'),
      memory:tr('دو کارت هم‌شکل','Match two cards'),
      ttt:tr('سه در یک ردیف','Three in a row'),
      bird:tr('لمس · Space','Tap · Space')
    }[game];
  }
  function showScoreDelta(points){
    const el=$('score-delta');
    clearTimeout(deltaTimer);el.textContent='';
    if(points>0){
      el.textContent='+'+points;
      if(!reduceMotion()){
        el.getAnimations().forEach(a=>a.cancel());
        el.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'},{opacity:1,offset:.7},{opacity:0,transform:'translateY(-10px)'}],{duration:560,easing:'ease-out'});
      }
      deltaTimer=setTimeout(()=>{el.textContent='';},reduceMotion()?900:560);
    }
  }
  function get(k){try{return localStorage.getItem(k)}catch{return null}}
  function set(k,v){try{localStorage.setItem(k,String(v))}catch{}}
  function record(k){const x=Number(get('gm-games:'+k));return Number.isSafeInteger(x)&&x>=0?x:0;}
  function save(k,v){set('gm-games:'+k,v)}
  function status(){
    if(game==='merge')return phase==='over'?tr('حرکت دیگری نمانده؛ دوباره تلاش کن.','No moves left. Try again.'):lastWin?tr('به 2048 رسیدی! ادامه بده.','2048 reached! Keep going.'):tr('هر حرکت، یک کاشی تازه.','Every valid move adds a new tile.');
    if(game==='memory')return phase==='won'?tr('آفرین! همهٔ جفت‌ها پیدا شدند.','Great! All pairs found.'):phase==='match'?tr('جفت درست!','A match!'):phase==='miss'?tr('یک بار دیگر امتحان کن.','Try another pair.'):tr('دو کارت را انتخاب کن.','Pick two cards.');
    if(game==='bird')return bird.phase==='over'?tr('پایان پرواز! دوباره امتحان کن.','Flight over! Try again.'):paused?tr('پرواز متوقف شده.','Flight paused.'):bird.phase==='ready'?tr('برای شروع ضربه بزن.','Tap to start.'):tr('از بین ستون‌ها عبور کن!','Fly through the gaps!');
    if(phase==='thinking')return tr('نوبت کامپیوتر…','Computer is thinking…');
    return phase==='win'?tr('برنده شدی!','You win!'):phase==='lose'?tr('کامپیوتر برنده شد. دوباره بازی کن.','Computer wins. Play again.'):phase==='draw'?tr('مساوی!','Draw!'):tr('نوبت توست.','Your turn.');
  }
  function setLanguage(next){
    locale=next==='en'?'en':'fa';document.documentElement.lang=locale;document.documentElement.dir=locale==='fa'?'rtl':'ltr';
    $('language').textContent=locale==='fa'?'EN':'فا';$('language').setAttribute('aria-label',tr('تغییر زبان به انگلیسی','Switch to Persian'));
    document.querySelectorAll('[data-fa][data-en]').forEach(el=>el.textContent=el.dataset[locale]);
    for(const id of ['home','footer-home'])$(id).href='index.html?lang='+locale;
    document.querySelector('.choices').setAttribute('aria-label',tr('انتخاب بازی','Choose game'));
    for(const b of document.querySelectorAll('[data-dir]'))b.setAttribute('aria-label',{up:tr('بالا','Up'),down:tr('پایین','Down'),left:tr('چپ','Left'),right:tr('راست','Right')}[b.dataset.dir]);
    set('gm-lang',locale);clearMergeFx();render();updateFocusLabel();
  }
  function newGame(next=game){
    const changed=next!==game;
    showScoreDelta(0);stopBird();clearMergeFx();clearTimeout(timer);timer=0;undoState=null;game=next;score=0;turns=0;shown=[];matches=new Set();lastWin=false;phase='';start=null;
    if(game==='merge'){board=E.spawn(E.spawn(Array(16).fill(0)));best=record('merge-best');}
    if(game==='memory'){board=E.memoryDeck();best=record('memory-best');}
    if(game==='ttt'){board=Array(9).fill('');wins=record('ttt-wins');streak=record('ttt-draws');best=streak;}
    if(game==='bird'){bird=E.newBird();best=record('bird-best');board=[];paused=false;}
    boardEl.replaceChildren();
    render();
    if(changed)animateStage();
  }
  function render(){
    const title={merge:'2048',memory:tr('حافظه','Memory'),ttt:tr('دوز','Tic-Tac-Toe'),bird:tr('پرواز پرنده','Sky Flight')};
    $('game-title').textContent=title[game];$('game-index').textContent=({merge:'01',memory:'02',ttt:'03',bird:'04'})[game]+' / 04';
    $('instructions').textContent=descriptions[game][locale==='fa'?0:1];
    $('score-label').textContent=['merge','bird'].includes(game)?tr('امتیاز','Score'):game==='memory'?tr('حرکت‌ها','Moves'):tr('بردها','Wins');
    $('best-label').textContent=['merge','bird'].includes(game)?tr('بهترین امتیاز','Best score'):game==='memory'?tr('کمترین حرکت','Fewest moves'):tr('مساوی‌ها','Draws');
    $('score').textContent=game==='ttt'?wins:game==='memory'?turns:score;$('best').textContent=game==='memory'&&!best?'–':best;
    $('controls').hidden=game!=='merge';$('bird-controls').hidden=game!=='bird';boardEl.className=game;
    $('cabinet').dataset.active=game;
    $('undo').hidden=game!=='merge';$('undo').disabled=!undoState;
    $('difficulty-wrap').hidden=game!=='ttt';$('difficulty').value=difficulty;
    $('game-tools').hidden=!['merge','ttt'].includes(game);
    updateProgress();updateStage();
    boardEl.setAttribute('aria-label',title[game]);
    if(game==='bird'||game==='merge')boardEl.tabIndex=0;else boardEl.removeAttribute('tabindex');
    refreshChooser();
    if(game==='bird'){
      if(!birdNodes)mountBird();
      paintBird(); updateBirdControls();
    }else{
      // Keep interactive cells mounted so focus and CSS transitions survive each move.
      const reuse=boardEl.children.length===board.length;
      const winning=game==='ttt'?E.winner(board):null;
      if(!reuse)boardEl.replaceChildren(...board.map((v,i)=>{
        const el=document.createElement(game==='merge'?'div':'button');
        if(game==='merge'){el.className='tile';}
        else{el.type='button';el.dataset.index=i;el.className='cell';
          if(game==='memory')el.innerHTML='<span class="card-inner" aria-hidden="true"><span class="card-face card-back">◇</span><span class="card-face card-front"></span></span>';
          el.addEventListener('click',()=>game==='memory'?flip(i):ttt(i));}
        return el;
      }));
      board.forEach((v,i)=>{
        const el=boardEl.children[i], text=el.textContent;
        if(game==='merge'){el.dataset.value=v;el.textContent=v||'';el.classList.toggle('high',v>2048);return;}
        if(game==='memory'){
          const matched=matches.has(i),open=shown.includes(i)||matched;
          el.style.setProperty('--card-color',cardColors[v]);el.querySelector('.card-front').textContent=symbols[v];el.classList.toggle('revealed',open);el.classList.toggle('matched',matched);
          el.setAttribute('aria-label',tr('کارت ','Card ')+(i+1)+(open?' '+symbols[v]:''));
          el.setAttribute('aria-disabled',String(matched||shown.includes(i)||shown.length===2||phase==='won'));
        }else{
          el.textContent=v;el.dataset.mark=v;el.setAttribute('aria-label',tr('خانه ','Cell ')+(i+1)+(v?' '+v:''));
          el.setAttribute('aria-disabled',String(Boolean(v||phase)));el.classList.toggle('win',Boolean(winning?.includes(i)));
        }
        if(game==='ttt'&&text!==el.textContent&&el.textContent&&!reduceMotion())el.animate([{transform:'scale(.92)',opacity:.7},{transform:'scale(1)',opacity:1}],{duration:160,easing:'ease-out'});
      });
    }
    $('status').textContent=status();showRoundResult();
  }
  function updateProgress(){
    let value=0,label='';
    if(game==='merge'){const max=Math.max(2,...board);value=Math.min(1,Math.log2(max)/11);label=tr('بزرگ‌ترین کاشی: ','Largest tile: ')+max+' / 2048';}
    if(game==='memory'){value=matches.size/16;label=tr('جفت‌های پیدا شده: ','Pairs found: ')+(matches.size/2)+' / 8';}
    if(game==='ttt'){value=board.filter(Boolean).length/9;label=tr('خانه‌های پر شده: ','Occupied cells: ')+board.filter(Boolean).length+' / 9';}
    if(game==='bird'){value=(score%4)/4;label=tr('مرحله ','Level ')+(1+Math.floor(score/4));}
    $('progress-label').textContent=label;
    $('progress-fill').style.transform='scaleX('+value+')';
  }
  function clearMergeFx(){
    if(mergeLayer){mergeLayer.remove();mergeLayer=null;}
    boardEl.querySelectorAll('.merge-arriving').forEach(el=>el.classList.remove('merge-arriving'));
    boardEl.querySelectorAll('.tile').forEach(el=>el.getAnimations().forEach(a=>a.cancel()));
  }
  // Separate the moving artwork from the authoritative grid, allowing rapid moves
  // without input lag or race conditions, including both halves of a merge.
  function animateMerge(slides,previous){
    if(reduceMotion())return;
    const cells=Array.from(boardEl.children), origin=boardEl.getBoundingClientRect();
    const rects=cells.map(c=>c.getBoundingClientRect()), count=new Map(), moving=new Set();
    for(const {from,to} of slides){count.set(to,(count.get(to)||0)+1);if(from!==to)moving.add(to);}
    const layer=document.createElement('div');layer.className='merge-fx';layer.setAttribute('aria-hidden','true');
    mergeLayer=layer;boardEl.appendChild(layer);const pending=[];
    const reveal=new Set();
    for(const {from,to} of slides){
      if(!moving.has(to)&&count.get(to)===1)continue;
      const a=rects[from],b=rects[to],ghost=document.createElement('div');
      ghost.className='tile-fx';ghost.textContent=previous[from];ghost.dataset.value=previous[from];
      if(previous[from]>2048)ghost.classList.add('high');
      Object.assign(ghost.style,{left:(a.x-origin.x-boardEl.clientLeft)+'px',top:(a.y-origin.y-boardEl.clientTop)+'px',width:a.width+'px',height:a.height+'px'});
      layer.appendChild(ghost);cells[to].classList.add('merge-arriving');reveal.add(to);
      const anim=ghost.animate([{transform:'translate(0,0)'},{transform:'translate('+(b.x-a.x)+'px,'+(b.y-a.y)+'px)'}],{duration:135,easing:'cubic-bezier(.2,.75,.25,1)',fill:'forwards'});
      pending.push(anim.finished.catch(()=>{}));
    }
    cells.forEach((cell,i)=>{if(board[i]&&!count.has(i)){cell.animate([{transform:'scale(.6)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:180,easing:'ease-out'});}});
    Promise.all(pending).then(()=>{
      if(mergeLayer!==layer)return;
      layer.remove();mergeLayer=null;
      for(const i of reveal){
        const cell=cells[i];cell.classList.remove('merge-arriving');
        if(count.get(i)>1)cell.animate([{transform:'scale(.89)'},{transform:'scale(1.07)'},{transform:'scale(1)'}],{duration:155,easing:'ease-out'});
      }
    });
  }
  function move(dir){
    if(game!=='merge'||phase==='over')return;
    const previous=board.slice(),result=E.move2048(board,dir);if(!result.changed)return;
    clearMergeFx();undoState={board:previous,score,lastWin,phase};board=E.spawn(result.board);
    score+=result.points;if(score>best){best=score;save('merge-best',best)}
    lastWin=lastWin||board.some(n=>n>=2048);if(!E.canMove(board))phase='over';render();animateMerge(result.slides,previous);showScoreDelta(result.points);
  }
  function undo(){
    if(game!=='merge'||!undoState)return;
    showScoreDelta(0);clearMergeFx();({board,score,lastWin,phase}=undoState);undoState=null;render();
  }
  function flip(i){if(game!=='memory'||phase==='won'||matches.has(i)||shown.includes(i)||shown.length===2)return;phase='';shown.push(i);
    if(shown.length===2){turns++;if(board[shown[0]]===board[shown[1]]){shown.forEach(j=>matches.add(j));shown=[];phase='match';if(matches.size===16){phase='won';if(!best||turns<best){best=turns;save('memory-best',best)}}}else{phase='miss';timer=setTimeout(()=>{shown=[];phase='';timer=0;render()},650);}}
    render();
  }
  function endTtt(){
    const won=E.winner(board);
    if(won){phase=board[won[0]]==='X'?'win':'lose';if(phase==='win'){wins++;save('ttt-wins',wins);}return true;}
    if(board.every(Boolean)){phase='draw';best++;save('ttt-draws',best);return true;}
    return false;
  }
  function ttt(i){
    if(game!=='ttt'||board[i]||phase)return;
    board[i]='X';if(endTtt()){render();return;}
    phase='thinking';render();
    timer=setTimeout(()=>{timer=0;if(game!=='ttt'||phase!=='thinking')return;
      const j=E.opponentMove(board,difficulty);if(j>=0)board[j]='O';phase='';endTtt();render();
    },reduceMotion()?0:180);
  }
  function stopBird(){cancelAnimationFrame(frame);frame=0;lastFrame=0;birdNodes=null;}
  function mountBird(){
    boardEl.innerHTML=`<svg class="flight-scene" viewBox="0 0 360 440" aria-hidden="true">
      <defs>
        <linearGradient id="sky-bg" x2="0%" y2="100%"><stop stop-color="#163b49"/><stop offset="1" stop-color="#0b1d25"/></linearGradient>
        <linearGradient id="pipe-fill"><stop stop-color="#245e53"/><stop offset=".5" stop-color="#59c99d"/><stop offset="1" stop-color="#286b55"/></linearGradient>
        <linearGradient id="ground-fill" x2="0%" y2="100%"><stop stop-color="#285c48"/><stop offset="1" stop-color="#102921"/></linearGradient>
      </defs>
      <rect width="360" height="440" fill="url(#sky-bg)"/>
      <circle cx="279" cy="83" r="47" fill="#f6d08a" opacity=".09"/><circle cx="279" cy="83" r="33" fill="#f6d08a" opacity=".88"/><path d="M23 39h11m-5.5-5.5v11M124 61h8m-4-4v8M213 37h7m-3.5-3.5v7" stroke="#cce4d7" stroke-width="1.5" opacity=".65"/>
      <g class="flight-clouds" fill="#b0d4d7" opacity=".23"><path d="M14 85Q27 65 44 80Q58 56 79 81Q100 74 110 93H9Z"/><path d="M174 137Q185 116 202 131Q225 105 247 136Q266 126 277 145H170Z"/></g>
      <path d="M0 289 63 214 129 298 202 197 289 290 360 223V408H0Z" fill="#21434a"/>
      <path d="M0 345Q47 282 121 342T250 321T360 339V408H0Z" fill="#24534d"/><path d="M0 385Q40 342 89 379T183 365T274 378T360 355V408H0Z" fill="#193e35"/>
      <g class="flight-pipes"></g>
      <rect y="408" width="360" height="32" fill="url(#ground-fill)"/><path d="M0 409H360" stroke="#8bdfac" stroke-width="3"/>
      <path class="flight-ground" d="M-24 423l15-9m33 9l15-9m33 9l15-9m33 9l15-9m33 9l15-9m33 9l15-9m33 9l15-9m33 9l15-9m33 9l15-9m33 9l15-9" stroke="#72d6a7" opacity=".34" stroke-width="3" fill="none"/>
      <g class="flight-bird"><path d="M-13 1-22-5-18 7-11 9Z" fill="#eea44c"/>
      <ellipse rx="17" ry="13" fill="#ffdc86" stroke="#8c6234" stroke-width="1.4"/>
      <ellipse class="flight-wing" cx="-6" cy="4" rx="10" ry="6" fill="#f3a54b"/><circle cx="7" cy="-5" r="4.3" fill="#fff4d8"/><circle cx="8" cy="-5" r="2.4" fill="#18282d"/>
      <path d="M14-1 24 2 14 6Z" fill="#ff9457"/></g>
    </svg><div class="flight-hud" aria-hidden="true" hidden><span></span><span></span></div><div class="flight-overlay"><strong></strong><em hidden></em><span></span></div>`;
    const scene=boardEl.querySelector('svg');
    birdNodes={pipes:scene.querySelector('.flight-pipes'),bird:scene.querySelector('.flight-bird'),overlay:boardEl.querySelector('.flight-overlay'),hud:boardEl.querySelector('.flight-hud'),ground:scene.querySelector('.flight-ground'),wing:scene.querySelector('.flight-wing')};
    for(let i=0;i<2;i++){
      const g=document.createElementNS('http://www.w3.org/2000/svg','g');
      g.innerHTML='<rect width="58" rx="4" fill="url(#pipe-fill)"/><rect x="-3" width="64" height="13" rx="4" fill="#72d6a7"/><rect width="58" rx="4" fill="url(#pipe-fill)"/><rect x="-3" width="64" height="13" rx="4" fill="#72d6a7"/>';
      birdNodes.pipes.append(g);
    }
  }
  function paintBird(){
    const r=E.birdRules;
    birdNodes.bird.setAttribute('transform',`translate(${r.x} ${bird.y}) rotate(${Math.max(-24,Math.min(65,bird.vy*.09))})`);
    Array.from(birdNodes.pipes.children).forEach((g,i)=>{
      const p=bird.pipes[i];g.style.display=p?'':'none';if(!p)return;
      g.setAttribute('transform',`translate(${p.x} 0)`);
      if(g._pipe===p)return;g._pipe=p;
      const top=p.center-p.gap/2, bottom=p.center+p.gap/2, [a,b,c,d]=g.children;
      a.setAttribute('height',top);b.setAttribute('y',top-13);
      c.setAttribute('y',bottom);c.setAttribute('height',r.ground-bottom);d.setAttribute('y',bottom);
    });
    if(!reduceMotion()){
      birdNodes.ground.setAttribute('transform','translate('+(-bird.distance%48)+' 0)');
      birdNodes.wing.setAttribute('transform','rotate('+(Math.sin(bird.distance*.17)*21)+' -6 4)');
    }
    const overlay=birdNodes.overlay,hud=birdNodes.hud;
    hud.hidden=bird.phase!=='playing'||paused;
    const scoreText=String(score),levelText='Lv '+(1+Math.floor(score/4));
    if(hud.children[0].textContent!==scoreText)hud.children[0].textContent=scoreText;
    if(hud.children[1].textContent!==levelText)hud.children[1].textContent=levelText;
    overlay.dir=locale==='fa'?'rtl':'ltr';
    overlay.hidden=bird.phase==='playing'&&!paused;
    if(!overlay.hidden){
      overlay.children[0].textContent=bird.phase==='over'?tr('پایان پرواز','Flight over'):paused?tr('مکث','Paused'):tr('آماده‌ای؟','Ready to fly?');
      overlay.children[1].hidden=bird.phase!=='over';overlay.children[1].textContent=score;
      overlay.children[2].textContent=bird.phase==='over'?tr('رکورد: ','Best: ')+best+' · '+tr('دوباره بازی کن','Try again'):paused?tr('برای ادامه ضربه بزن','Tap to resume'):tr('لمس، کلیک یا Space','Tap, click or Space');
    }
  }
  function updateBirdControls(){
    $('bird-flap').textContent=bird.phase==='over'?tr('دوباره بازی کن','Play again'):paused?tr('ادامه ↑','Resume ↑'):bird.phase==='ready'?tr('شروع پرواز ↑','Start flight ↑'):tr('بال بزن ↑','Flap ↑');
    $('bird-pause').disabled=bird.phase!=='playing';
    $('bird-pause').textContent=paused?tr('ادامه','Resume'):tr('توقف','Pause');
    $('status').textContent=status();updateStage();
  }
  function fly(now){
    frame=0;if(game!=='bird'||paused||bird.phase!=='playing')return;
    E.stepBird(bird,lastFrame?Math.min((now-lastFrame)/1000,.1):0);lastFrame=now;
    if(bird.score!==score){score=bird.score;$('score').textContent=score;if(score>best){best=score;save('bird-best',best);$('best').textContent=best;}updateProgress();
      if(!reduceMotion())$('score').animate([{transform:'scale(1.17)'},{transform:'scale(1)'}],{duration:210,easing:'ease-out'});}
    paintBird();
    if(bird.phase==='playing')frame=requestAnimationFrame(fly);else{lastFrame=0;updateBirdControls();}
  }
  function flap(){
    if(game!=='bird')return;
    if(bird.phase==='over')newGame('bird');
    if(paused){paused=false;lastFrame=0;}
    E.birdFlap(bird);paintBird();updateBirdControls();
    if(!frame)frame=requestAnimationFrame(fly);
  }
  function togglePause(){
    if(game!=='bird'||bird.phase!=='playing')return;
    paused=!paused;cancelAnimationFrame(frame);frame=0;lastFrame=0;
    if(!paused)frame=requestAnimationFrame(fly);
    paintBird();updateBirdControls();
  }
  function updateFocusLabel(){
    const on=document.body.classList.contains('focus-mode');
    $('focus-mode').setAttribute('aria-pressed',String(on));
    $('focus-label').textContent=on?tr('خروج از تمرکز','Exit focus'):tr('حالت تمرکز','Focus mode');
  }
  function focusMode(){
    if(game==='bird'&&bird.phase==='playing'&&!paused)togglePause();
    document.body.classList.toggle('focus-mode');updateFocusLabel();
    // Focus mode should not begin halfway down the page; keep the header action reachable.
    if(document.body.classList.contains('focus-mode'))window.scrollTo({top:0,behavior:'instant'});
    else $('cabinet').scrollIntoView({block:'start',behavior:reduceMotion()?'instant':'smooth'});
  }
  function ensureBoardVisible(){
    const rect=boardEl.getBoundingClientRect();
    if(rect.bottom>innerHeight-12||rect.top<0)$('cabinet').scrollIntoView({block:'start',behavior:reduceMotion()?'instant':'smooth'});
  }
  document.querySelectorAll('[data-game]').forEach(b=>b.addEventListener('click',()=>{
    if(game!==b.dataset.game)switchGame(b.dataset.game);
    if(game==='bird'||game==='merge')boardEl.focus({preventScroll:true});
    ensureBoardVisible();
  }));
  $('reset').addEventListener('click',()=>newGame());
  $('replay').addEventListener('click',()=>{newGame();if(game==='merge')boardEl.focus({preventScroll:true});else boardEl.querySelector('.cell')?.focus({preventScroll:true});});
  $('undo').addEventListener('click',undo);
  $('focus-mode').addEventListener('click',focusMode);
  $('difficulty').addEventListener('change',e=>{difficulty=e.target.value;set('gm-games:ttt-difficulty',difficulty);newGame('ttt');});
  $('language').addEventListener('click',()=>setLanguage(locale==='fa'?'en':'fa'));
  $('bird-flap').addEventListener('click',flap);
  $('bird-pause').addEventListener('click',togglePause);
  document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>move(b.dataset.dir)));
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.target.closest?.('select,input,textarea'))return;
    if(e.key==='Escape'&&document.body.classList.contains('focus-mode')){focusMode();return;}
    if(game==='bird'&&e.key.toLowerCase()==='p'&&!e.repeat){togglePause();return;}
    const dir={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.key];
    if(game==='merge'&&dir){e.preventDefault();move(dir)}
    if((game==='memory'||game==='ttt')&&dir&&e.target.closest?.('#board .cell')){
      const i=Number(e.target.dataset.index),cols=game==='memory'?4:3;
      const row=Math.floor(i/cols),col=i%cols;
      const offset={left:col>0?-1:0,right:col<cols-1?1:0,up:row>0?-cols:0,down:row<cols-1?cols:0}[dir];
      e.preventDefault();boardEl.children[i+offset]?.focus({preventScroll:true});
    }
    if(game==='bird'&&(e.code==='Space'||e.key==='ArrowUp')&&!e.repeat){
      if(e.code==='Space'&&e.target.closest?.('button,a'))return;
      e.preventDefault();flap();
    }
  });
  boardEl.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    if(game==='bird'){e.preventDefault();boardEl.focus({preventScroll:true});flap();return;}
    if(game==='merge'){start={x:e.clientX,y:e.clientY,id:e.pointerId};boardEl.setPointerCapture?.(e.pointerId);}
  });
  boardEl.addEventListener('pointerup',e=>{if(game!=='merge'||!start||e.pointerId!==start.id)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.max(Math.abs(dx),Math.abs(dy))<22)return;move(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up')});
  boardEl.addEventListener('pointercancel',()=>start=null);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&game==='bird'&&bird.phase==='playing'&&!paused)togglePause();});
  const query=new URLSearchParams(location.search),savedDifficulty=get('gm-games:ttt-difficulty');
  if(['easy','normal','expert'].includes(savedDifficulty))difficulty=savedDifficulty;
  const requested=query.get('game');
  newGame(['merge','memory','ttt','bird'].includes(requested)?requested:'merge');
  setLanguage(query.get('lang')||get('gm-lang')||'fa');
})();
