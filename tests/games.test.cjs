const test=require('node:test'), a=require('node:assert/strict'), E=require('../site/js/game-engine.js');
test('2048 merges once per move and counts resulting values',()=>{let b=[2,2,2,2,4,4,8,0,0,0,0,0,0,0,0,0];const r=E.move2048(b,'left');a.deepEqual(r.board.slice(0,8),[4,4,0,0,8,8,0,0]);a.equal(r.points,16);a.equal(b[0],2)});
test('2048 directional symmetry',()=>{const b=[2,2,4,4,2,0,4,0,0,0,0,0,0,0,0,0];a.deepEqual(E.move2048(b,'right').board.slice(0,4),[0,0,4,8]);a.deepEqual(E.move2048(b,'up').board.slice(0,4),[4,2,8,4]);a.deepEqual(E.move2048(b,'down').board.slice(12),[4,2,8,4]);});
test('blocked board and full spawn',()=>{let b=[2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2];a.equal(E.canMove(b),false);a.deepEqual(E.spawn(b),b);a.equal(E.move2048(b,'up').changed,false)});
test('spawn one empty position',()=>{let b=Array(16).fill(0);b[0]=4;let c=E.spawn(b,()=>0);a.deepEqual(c.slice(0,3),[4,2,0]);a.equal(b[1],0)});
test('memory deck has exactly two of each symbol',()=>{let deck=E.memoryDeck();a.equal(deck.length,16);for(let i=0;i<8;i++)a.equal(deck.filter(v=>v===i).length,2)});
test('TTT detects winner and chooses winning/blocking move',()=>{a.deepEqual(E.winner(['X','X','X','','','','','','']),[0,1,2]);a.equal(E.aiMove(['O','O','','X','X','','','','X']),2);a.equal(E.aiMove(['X','X','','','O','','','','']),2)});
test('TTT perfect AI never loses for any legal human sequence',()=>{function play(b){for(let i=0;i<9;i++){if(b[i])continue;let c=b.slice();c[i]='X';a.equal(E.winner(c),null);if(c.every(Boolean))continue;const j=E.aiMove(c);a.ok(j>=0&&!c[j]);c[j]='O';if(!E.winner(c)&&!c.every(Boolean))play(c);}}play(Array(9).fill(''))});
test('2048 slide destinations match merged values',()=>{
  const b=Array(16).fill(0);b[1]=2;b[2]=2;b[3]=4;
  const r=E.move2048(b,'left');
  a.deepEqual(r.slides,[{from:1,to:0},{from:2,to:0},{from:3,to:1}]);
  a.deepEqual(r.board.slice(0,4),[4,4,0,0]);
});
test('bird ready has no physics until first flap',()=>{
  const b=E.newBird(), y=b.y;E.stepBird(b,.05);a.equal(b.y,y);
  E.birdFlap(b,()=>.5);a.equal(b.phase,'playing');a.equal(b.pipes.length,2);
  E.stepBird(b,.05);a.ok(b.y<y);a.ok(b.pipes[0].x<370);
});
test('bird collisions stop movement; restart restores defaults',()=>{
  const b=E.newBird();E.birdFlap(b,()=>.5);b.y=13;b.vy=-300;
  E.stepBird(b,.04);a.equal(b.phase,'over');let y=b.y;E.birdFlap(b);E.stepBird(b,.05);a.equal(b.y,y);
  const n=E.newBird();a.equal(n.phase,'ready');a.equal(n.score,0);
  E.birdFlap(n,()=>.5);n.y=395;n.vy=300;E.stepBird(n,.05);a.equal(n.phase,'over');
});
test('bird passes a gap and scores only once',()=>{
  const b=E.newBird();E.birdFlap(b,()=>.5);b.y=200;b.vy=0;
  b.pipes[0]={x:25,gap:160,center:200,passed:false};
  E.stepBird(b,.05);a.equal(b.score,1);a.equal(b.phase,'playing');
  E.stepBird(b,.05);a.equal(b.score,1);
});
test('bird hits a column outside the opening',()=>{
  const b=E.newBird();E.birdFlap(b,()=>.5);b.y=80;b.vy=0;
  b.pipes[0]={x:90,gap:150,center:220,passed:false};E.stepBird(b,.01);
  a.equal(b.phase,'over');a.equal(b.score,0);
});
test('bird spawns a replacement column at safe spacing',()=>{
  const b=E.newBird();E.birdFlap(b,()=>.5);b.y=200;b.vy=0;
  b.pipes[0]={x:-59,gap:160,center:200,passed:true};b.pipes[1].x=220;
  E.stepBird(b,.02,()=>.99);a.equal(b.pipes.length,2);
  a.ok(Math.abs(b.pipes[1].x-b.pipes[0].x-E.birdRules.spacing)<1e-6);
  a.ok(b.pipes[1].center+b.pipes[1].gap/2<=E.birdRules.ground-45);
});
test('opponent difficulty preserves legal moves, terminal boards, tactical win and block',()=>{
  const board=['X','X','','','O','','','',''];
  for(const mode of ['easy','normal','expert']){
    for(const value of [0,.49,.99]){const i=E.opponentMove(board,mode,()=>value);a.ok(i>=0&&!board[i]);}
    a.equal(E.opponentMove(['X','X','X','','','','','',''],mode),-1);
  }
  a.equal(E.opponentMove(board,'normal',()=>0),2);
  a.equal(E.opponentMove(['O','O','','X','X','','','','X'],'normal',()=>0),2);
});
test('bird distance advances only during simulation and remains independent of render',()=>{
  const b=E.newBird();a.equal(b.distance,0);E.stepBird(b,.05);a.equal(b.distance,0);
  E.birdFlap(b,()=>.5);E.stepBird(b,.05);a.ok(b.distance>0);
  const d=b.distance;b.phase='over';E.stepBird(b,.05);a.equal(b.distance,d);
});
