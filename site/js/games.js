(() => {
  'use strict';
  const E=window.GameEngine, $=id=>document.getElementById(id), boardEl=$('board'), symbols=['◆','●','▲','★','■','✚','☀','♥'];
  let locale='fa', game='merge', board=[], score=0, best=0, turns=0, wins=0, shown=[], matches=new Set(), timer=0, start=null, lastWin=false, phase='', streak=0, bird=null, frame=0, lastFrame=0, birdNodes=null, paused=false;
  const tr=(fa,en)=>locale==='fa'?fa:en;
  const descriptions={
    merge:['با کلیدهای جهت‌دار، دکمه‌ها یا کشیدن انگشت، کاشی‌های یکسان را ترکیب کن.','Use arrow keys, buttons or swipe to merge matching tiles.'],
    memory:['دو کارت را برگردان و جفت‌های مشابه را با کمترین تعداد حرکت پیدا کن.','Flip two cards at a time and find all pairs in the fewest moves.'],
    ttt:['سه علامت در یک ردیف، ستون یا قطر قرار بده. تو × هستی و حریف کامپیوتر است.','Get three in a row. You are X; the computer plays O.'],
    bird:['با لمس بازی یا کلید فاصله بال بزن و از میان ستون‌ها عبور کن.','Tap the playfield or press Space to fly through the columns.']};
  function get(k){try{return localStorage.getItem(k)}catch{return null}}
  function set(k,v){try{localStorage.setItem(k,String(v))}catch{}}
  function record(k){const x=Number(get('gm-games:'+k));return Number.isSafeInteger(x)&&x>=0?x:0;}
  function save(k,v){set('gm-games:'+k,v)}
  function status(){
    if(game==='merge')return phase==='over'?tr('حرکت دیگری نمانده؛ دوباره تلاش کن.','No moves left. Try again.'):lastWin?tr('به 2048 رسیدی! ادامه بده.','2048 reached! Keep going.'):tr('هر حرکت، یک کاشی تازه.','Every valid move adds a new tile.');
    if(game==='memory')return phase==='won'?tr('آفرین! همهٔ جفت‌ها پیدا شدند.','Great! All pairs found.'):phase==='match'?tr('جفت درست!','A match!'):phase==='miss'?tr('یک بار دیگر امتحان کن.','Try another pair.'):tr('دو کارت را انتخاب کن.','Pick two cards.');
    if(game==='bird')return bird.phase==='over'?tr('پایان پرواز! دوباره امتحان کن.','Flight over! Try again.'):paused?tr('پرواز متوقف شده.','Flight paused.'):bird.phase==='ready'?tr('برای شروع ضربه بزن.','Tap to start.'):tr('از بین ستون‌ها عبور کن!','Fly through the gaps!');
    return phase==='win'?tr('برنده شدی!','You win!'):phase==='lose'?tr('کامپیوتر برنده شد. دوباره بازی کن.','Computer wins. Play again.'):phase==='draw'?tr('مساوی!','Draw!'):tr('نوبت توست.','Your turn.');
  }
  function setLanguage(next){
    locale=next==='en'?'en':'fa';document.documentElement.lang=locale;document.documentElement.dir=locale==='fa'?'rtl':'ltr';
    $('language').textContent=locale==='fa'?'EN':'فا';$('language').setAttribute('aria-label',tr('تغییر زبان به انگلیسی','Switch to Persian'));
    document.querySelectorAll('[data-fa][data-en]').forEach(el=>el.textContent=el.dataset[locale]);
    for(const id of ['home','footer-home'])$(id).href='index.html?lang='+locale;
    set('gm-lang',locale);render();
  }
  function newGame(next=game){
    stopBird();clearTimeout(timer);timer=0;game=next;score=0;turns=0;shown=[];matches=new Set();lastWin=false;phase='';start=null;
    if(game==='merge'){board=E.spawn(E.spawn(Array(16).fill(0)));best=record('merge-best');}
    if(game==='memory'){board=E.memoryDeck();best=record('memory-best');}
    if(game==='ttt'){board=Array(9).fill('');wins=record('ttt-wins');streak=record('ttt-draws');best=streak;}
    if(game==='bird'){bird=E.newBird();best=record('bird-best');board=[];paused=false;}
    boardEl.replaceChildren();
    render();
  }
  function render(slides=null){
    const title={merge:'2048',memory:tr('حافظه','Memory'),ttt:tr('دوز','Tic-Tac-Toe'),bird:tr('پرواز پرنده','Sky Flight')};
    $('game-title').textContent=title[game];$('game-index').textContent=({merge:'01',memory:'02',ttt:'03',bird:'04'})[game]+' / 04';
    $('instructions').textContent=descriptions[game][locale==='fa'?0:1];
    $('score-label').textContent=['merge','bird'].includes(game)?tr('امتیاز','Score'):game==='memory'?tr('حرکت‌ها','Moves'):tr('بردها','Wins');
    $('best-label').textContent=['merge','bird'].includes(game)?tr('بهترین امتیاز','Best score'):game==='memory'?tr('کمترین حرکت','Fewest moves'):tr('مساوی‌ها','Draws');
    $('score').textContent=game==='ttt'?wins:game==='memory'?turns:score;$('best').textContent=game==='memory'&&!best?'–':best;
    $('controls').hidden=game!=='merge';$('bird-controls').hidden=game!=='bird';boardEl.className=game;
    boardEl.setAttribute('aria-label',title[game]);
    if(game==='bird')boardEl.tabIndex=0;else boardEl.removeAttribute('tabindex');
    document.querySelectorAll('[data-game]').forEach(b=>{const selected=b.dataset.game===game;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected))});
    if(game==='bird'){
      if(!birdNodes)mountBird();
      paintBird(); updateBirdControls();
    }else{
      // Keep interactive cells mounted so focus and CSS transitions survive each move.
      const reuse=game!=='merge'&&boardEl.children.length===board.length;
      const winning=game==='ttt'?E.winner(board):null;
      if(!reuse)boardEl.replaceChildren(...board.map((v,i)=>{
        const el=document.createElement(game==='merge'?'div':'button');
        if(game==='merge'){el.className='tile';}
        else{el.type='button';el.dataset.index=i;el.className='cell';el.addEventListener('click',()=>game==='memory'?flip(i):ttt(i));}
        return el;
      }));
      board.forEach((v,i)=>{
        const el=boardEl.children[i], text=el.textContent;
        if(game==='merge'){el.dataset.value=v;el.textContent=v||'';el.classList.toggle('high',v>2048);return;}
        if(game==='memory'){
          const matched=matches.has(i),open=shown.includes(i)||matched;
          el.textContent=open?symbols[v]:'?';el.classList.toggle('revealed',open);el.classList.toggle('matched',matched);
          el.setAttribute('aria-label',tr('کارت ','Card ')+(i+1)+(open?' '+symbols[v]:''));
          el.setAttribute('aria-disabled',String(matched||shown.includes(i)||shown.length===2||phase==='won'));
        }else{
          el.textContent=v;el.setAttribute('aria-label',tr('خانه ','Cell ')+(i+1)+(v?' '+v:''));
          el.setAttribute('aria-disabled',String(Boolean(v||phase)));el.classList.toggle('win',Boolean(winning?.includes(i)));
        }
        if(text!==el.textContent&&el.textContent&&!reduceMotion())el.animate([{transform:'scale(.92)',opacity:.7},{transform:'scale(1)',opacity:1}],{duration:160,easing:'ease-out'});
      });
      if(game==='merge'&&slides&&!reduceMotion()){
        const cells=Array.from(boardEl.children), seen=new Set();
        for(const {from,to} of slides){
          if(seen.has(to))continue;seen.add(to);
          const a=cells[from].getBoundingClientRect(),b=cells[to].getBoundingClientRect();
          if(from!==to)cells[to].animate([{transform:'translate('+(a.x-b.x)+'px,'+(a.y-b.y)+'px)',zIndex:2},{transform:'translate(0,0)',zIndex:2}],{duration:130,easing:'cubic-bezier(.22,.8,.24,1)'});
        }
        cells.forEach((cell,i)=>{if(board[i]&&!seen.has(i))cell.animate([{transform:'scale(.6)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:180,easing:'ease-out'});});
      }
    }
    $('status').textContent=status();
  }
  function move(dir){if(game!=='merge'||phase==='over')return;const result=E.move2048(board,dir);if(!result.changed)return;board=E.spawn(result.board);score+=result.points;if(score>best){best=score;save('merge-best',best)}lastWin=lastWin||board.some(n=>n>=2048);if(!E.canMove(board))phase='over';render(result.slides);}
  function flip(i){if(game!=='memory'||phase==='won'||matches.has(i)||shown.includes(i)||shown.length===2)return;phase='';shown.push(i);
    if(shown.length===2){turns++;if(board[shown[0]]===board[shown[1]]){shown.forEach(j=>matches.add(j));shown=[];phase='match';if(matches.size===16){phase='won';if(!best||turns<best){best=turns;save('memory-best',best)}}}else{phase='miss';timer=setTimeout(()=>{shown=[];phase='';timer=0;render()},650);}}
    render();
  }
  function ttt(i){if(game!=='ttt'||board[i]||phase)return;board[i]='X';if(E.winner(board)){phase='win';wins++;save('ttt-wins',wins);}else if(board.every(Boolean)){phase='draw';best++;save('ttt-draws',best);}else{const j=E.aiMove(board);if(j>=0)board[j]='O';if(E.winner(board))phase='lose';else if(board.every(Boolean)){phase='draw';best++;save('ttt-draws',best);}}render();}
  const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  function stopBird(){cancelAnimationFrame(frame);frame=0;lastFrame=0;birdNodes=null;}
  function mountBird(){
    boardEl.innerHTML=`<svg class="flight-scene" viewBox="0 0 360 440" aria-hidden="true">
      <defs>
        <linearGradient id="sky-bg" x2="0%" y2="100%"><stop stop-color="#163b49"/><stop offset="1" stop-color="#0b1d25"/></linearGradient>
        <linearGradient id="pipe-fill"><stop stop-color="#245e53"/><stop offset=".5" stop-color="#59c99d"/><stop offset="1" stop-color="#286b55"/></linearGradient>
        <linearGradient id="ground-fill" x2="0%" y2="100%"><stop stop-color="#285c48"/><stop offset="1" stop-color="#102921"/></linearGradient>
      </defs>
      <rect width="360" height="440" fill="url(#sky-bg)"/>
      <circle cx="279" cy="83" r="33" fill="#f6d08a" opacity=".82"/>
      <g fill="#b0d4d7" opacity=".23"><path d="M14 85Q27 65 44 80Q58 56 79 81Q100 74 110 93H9Z"/><path d="M174 137Q185 116 202 131Q225 105 247 136Q266 126 277 145H170Z"/></g>
      <path d="M0 289 63 214 129 298 202 197 289 290 360 223V408H0Z" fill="#21434a"/>
      <path d="M0 345Q47 282 121 342T250 321T360 339V408H0Z" fill="#24534d"/>
      <g class="flight-pipes"></g>
      <rect y="408" width="360" height="32" fill="url(#ground-fill)"/><path d="M0 409H360" stroke="#8bdfac" stroke-width="3"/>
      <g class="flight-bird"><path d="M-13 1-22-5-18 7-11 9Z" fill="#eea44c"/>
      <ellipse rx="17" ry="13" fill="#ffdc86" stroke="#8c6234" stroke-width="1.4"/>
      <ellipse cx="-6" cy="4" rx="10" ry="6" fill="#f3a54b"/><circle cx="7" cy="-5" r="4.3" fill="#fff4d8"/><circle cx="8" cy="-5" r="2.4" fill="#18282d"/>
      <path d="M14-1 24 2 14 6Z" fill="#ff9457"/></g>
    </svg><div class="flight-overlay"><strong></strong><span></span></div>`;
    const scene=boardEl.querySelector('svg');
    birdNodes={pipes:scene.querySelector('.flight-pipes'),bird:scene.querySelector('.flight-bird'),overlay:boardEl.querySelector('.flight-overlay')};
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
      const top=p.center-p.gap/2, bottom=p.center+p.gap/2, [a,b,c,d]=g.children;
      a.setAttribute('height',top);b.setAttribute('y',top-13);
      c.setAttribute('y',bottom);c.setAttribute('height',r.ground-bottom);d.setAttribute('y',bottom);
    });
    const overlay=birdNodes.overlay;
    overlay.dir=locale==='fa'?'rtl':'ltr';
    overlay.hidden=bird.phase==='playing'&&!paused;
    if(!overlay.hidden){
      overlay.children[0].textContent=bird.phase==='over'?tr('پایان پرواز','Flight over'):paused?tr('مکث','Paused'):tr('آماده‌ای؟','Ready to fly?');
      overlay.children[1].textContent=bird.phase==='over'?tr('ضربه بزن تا دوباره شروع کنی','Tap to try again'):paused?tr('برای ادامه ضربه بزن','Tap to resume'):tr('لمس، کلیک یا Space','Tap, click or Space');
    }
  }
  function updateBirdControls(){
    $('bird-flap').textContent=bird.phase==='over'?tr('دوباره بازی کن','Play again'):paused?tr('ادامه ↑','Resume ↑'):bird.phase==='ready'?tr('شروع پرواز ↑','Start flight ↑'):tr('بال بزن ↑','Flap ↑');
    $('bird-pause').disabled=bird.phase!=='playing';
    $('bird-pause').textContent=paused?tr('ادامه','Resume'):tr('توقف','Pause');
    $('status').textContent=status();
  }
  function fly(now){
    frame=0;if(game!=='bird'||paused||bird.phase!=='playing')return;
    E.stepBird(bird,lastFrame?Math.min((now-lastFrame)/1000,.05):0);lastFrame=now;
    if(bird.score!==score){score=bird.score;$('score').textContent=score;if(score>best){best=score;save('bird-best',best);$('best').textContent=best;}}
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
  document.querySelectorAll('[data-game]').forEach(b=>b.addEventListener('click',()=>{if(game!==b.dataset.game){newGame(b.dataset.game);if(game==='bird')boardEl.focus({preventScroll:true});}}));
  $('reset').addEventListener('click',()=>newGame());
  $('language').addEventListener('click',()=>setLanguage(locale==='fa'?'en':'fa'));
  $('bird-flap').addEventListener('click',flap);
  $('bird-pause').addEventListener('click',togglePause);
  document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>move(b.dataset.dir)));
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    const dir={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.key];
    if(game==='merge'&&dir){e.preventDefault();move(dir)}
    if(game==='bird'&&(e.code==='Space'||e.key==='ArrowUp')&&!e.repeat){
      if(e.code==='Space'&&e.target.closest('button,a'))return;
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
  newGame();const query=new URLSearchParams(location.search).get('lang');setLanguage(query||get('gm-lang')||'fa');
})();
