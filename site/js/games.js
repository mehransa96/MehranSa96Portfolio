(() => {
  'use strict';
  const E=window.GameEngine, $=id=>document.getElementById(id), boardEl=$('board'), symbols=['◆','●','▲','★','■','✚','☀','♥'];
  let locale='fa', game='merge', board=[], score=0, best=0, turns=0, wins=0, shown=[], matches=new Set(), timer=0, start=null, lastWin=false, phase='', streak=0;
  const tr=(fa,en)=>locale==='fa'?fa:en;
  const descriptions={
    merge:['با کلیدهای جهت‌دار، دکمه‌ها یا کشیدن انگشت، کاشی‌های یکسان را ترکیب کن.','Use arrow keys, buttons or swipe to merge matching tiles.'],
    memory:['دو کارت را برگردان و جفت‌های مشابه را با کمترین تعداد حرکت پیدا کن.','Flip two cards at a time and find all pairs in the fewest moves.'],
    ttt:['سه علامت در یک ردیف، ستون یا قطر قرار بده. تو × هستی و حریف کامپیوتر است.','Get three in a row. You are X; the computer plays O.']};
  function get(k){try{return localStorage.getItem(k)}catch{return null}}
  function set(k,v){try{localStorage.setItem(k,String(v))}catch{}}
  function record(k){const x=Number(get('gm-games:'+k));return Number.isSafeInteger(x)&&x>=0?x:0;}
  function save(k,v){set('gm-games:'+k,v)}
  function status(){
    if(game==='merge')return phase==='over'?tr('حرکت دیگری نمانده؛ دوباره تلاش کن.','No moves left. Try again.'):lastWin?tr('به 2048 رسیدی! ادامه بده.','2048 reached! Keep going.'):tr('هر حرکت، یک کاشی تازه.','Every valid move adds a new tile.');
    if(game==='memory')return phase==='won'?tr('آفرین! همهٔ جفت‌ها پیدا شدند.','Great! All pairs found.'):phase==='match'?tr('جفت درست!','A match!'):phase==='miss'?tr('یک بار دیگر امتحان کن.','Try another pair.'):tr('دو کارت را انتخاب کن.','Pick two cards.');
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
    clearTimeout(timer);timer=0;game=next;score=0;turns=0;shown=[];matches=new Set();lastWin=false;phase='';start=null;
    if(game==='merge'){board=E.spawn(E.spawn(Array(16).fill(0)));best=record('merge-best');}
    if(game==='memory'){board=E.memoryDeck();best=record('memory-best');}
    if(game==='ttt'){board=Array(9).fill('');wins=record('ttt-wins');streak=record('ttt-draws');best=streak;}
    render();
  }
  function render(){
    const title={merge:'2048',memory:tr('حافظه','Memory'),ttt:tr('دوز','Tic-Tac-Toe')};
    $('game-title').textContent=title[game];$('game-index').textContent=({merge:'01',memory:'02',ttt:'03'})[game]+' / 03';
    $('instructions').textContent=descriptions[game][locale==='fa'?0:1];
    $('score-label').textContent=game==='merge'?tr('امتیاز','Score'):game==='memory'?tr('حرکت‌ها','Moves'):tr('بردها','Wins');
    $('best-label').textContent=game==='merge'?tr('بهترین امتیاز','Best score'):game==='memory'?tr('کمترین حرکت','Fewest moves'):tr('مساوی‌ها','Draws');
    $('score').textContent=game==='ttt'?wins:game==='memory'?turns:score;$('best').textContent=game==='memory'&&!best?'–':best;
    $('controls').hidden=game!=='merge';boardEl.className=game;
    boardEl.setAttribute('aria-label',title[game]);
    document.querySelectorAll('[data-game]').forEach(b=>{const selected=b.dataset.game===game;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected))});
    // Preserve keyboard focus when board cells are replaced.
    const focused=boardEl.contains(document.activeElement)?document.activeElement.dataset.index:null;
    boardEl.replaceChildren(...board.map((v,i)=>{
      const el=document.createElement(game==='merge'?'div':'button');if(game!=='merge'){el.type='button';el.dataset.index=i;el.className='cell';}else{el.className='tile';el.dataset.value=v;el.textContent=v||'';if(v>2048)el.classList.add('high');return el;}
      if(game==='memory'){
        const matched=matches.has(i), open=shown.includes(i)||matched;
        el.textContent=open?symbols[v]:'?';el.classList.toggle('revealed',open);el.classList.toggle('matched',matched);
        el.setAttribute('aria-label',tr('کارت ','Card ')+(i+1)+(open?' '+symbols[v]:''));
        el.setAttribute('aria-disabled',String(matched||shown.includes(i)||shown.length===2||phase==='won'));
        el.addEventListener('click',()=>flip(i));
      }else{
        el.textContent=v;el.setAttribute('aria-label',tr('خانه ','Cell ')+(i+1)+(v?' '+v:''));
        el.setAttribute('aria-disabled',String(Boolean(v||phase)));
        el.classList.toggle('win',Boolean(E.winner(board)?.includes(i)));
        el.addEventListener('click',()=>ttt(i));
      }return el;
    }));
    if(focused!==null)boardEl.querySelector('[data-index="'+focused+'"]')?.focus({preventScroll:true});
    $('status').textContent=status();
  }
  function move(dir){if(game!=='merge'||phase==='over')return;const result=E.move2048(board,dir);if(!result.changed)return;board=E.spawn(result.board);score+=result.points;if(score>best){best=score;save('merge-best',best)}lastWin=lastWin||board.some(n=>n>=2048);if(!E.canMove(board))phase='over';render();}
  function flip(i){if(game!=='memory'||phase==='won'||matches.has(i)||shown.includes(i)||shown.length===2)return;phase='';shown.push(i);
    if(shown.length===2){turns++;if(board[shown[0]]===board[shown[1]]){shown.forEach(j=>matches.add(j));shown=[];phase='match';if(matches.size===16){phase='won';if(!best||turns<best){best=turns;save('memory-best',best)}}}else{phase='miss';timer=setTimeout(()=>{shown=[];phase='';timer=0;render()},650);}}
    render();
  }
  function ttt(i){if(game!=='ttt'||board[i]||phase)return;board[i]='X';if(E.winner(board)){phase='win';wins++;save('ttt-wins',wins);}else if(board.every(Boolean)){phase='draw';best++;save('ttt-draws',best);}else{const j=E.aiMove(board);if(j>=0)board[j]='O';if(E.winner(board))phase='lose';else if(board.every(Boolean)){phase='draw';best++;save('ttt-draws',best);}}render();}
  document.querySelectorAll('[data-game]').forEach(b=>b.addEventListener('click',()=>newGame(b.dataset.game)));
  $('reset').addEventListener('click',()=>newGame());
  $('language').addEventListener('click',()=>setLanguage(locale==='fa'?'en':'fa'));
  document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>move(b.dataset.dir)));
  document.addEventListener('keydown',e=>{const dir={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.key];if(game==='merge'&&dir&&!e.altKey&&!e.metaKey&&!e.ctrlKey){e.preventDefault();move(dir)}});
  boardEl.addEventListener('pointerdown',e=>{if(game==='merge'&&e.isPrimary)start={x:e.clientX,y:e.clientY,id:e.pointerId}});
  boardEl.addEventListener('pointerup',e=>{if(game!=='merge'||!start||e.pointerId!==start.id)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.max(Math.abs(dx),Math.abs(dy))<22)return;move(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up')});
  boardEl.addEventListener('pointercancel',()=>start=null);
  newGame();const query=new URLSearchParams(location.search).get('lang');setLanguage(query||get('gm-lang')||'fa');
})();
