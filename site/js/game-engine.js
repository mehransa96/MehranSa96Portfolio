// Shared, deterministic game rules (also usable by Node tests).
(function(root){
  'use strict';
  const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  function winner(b){return lines.find(l=>b[l[0]]&&l.every(i=>b[i]===b[l[0]]))||null}
  function aiMove(b){
    if(winner(b)||b.every(Boolean))return -1;
    function evaluate(a,player,depth){
      const w=winner(a);
      if(w)return a[w[0]]==='O'?10-depth:depth-10;
      if(a.every(Boolean))return 0;
      let best=player==='O'?-Infinity:Infinity;
      a.forEach((v,i)=>{if(v)return;const copy=a.slice();copy[i]=player;const score=evaluate(copy,player==='O'?'X':'O',depth+1);best=player==='O'?Math.max(best,score):Math.min(best,score);});
      return best;
    }
    let best=-Infinity, move=-1;
    for(const i of [4,0,2,6,8,1,3,5,7]){if(b[i])continue;const copy=b.slice();copy[i]='O';const score=evaluate(copy,'X',0);if(score>best){best=score;move=i;}}
    return move;
  }
  // Casual play makes mistakes; expert mode preserves the exhaustive solver.
  function opponentMove(board,mode='expert',rng=Math.random){
    if(winner(board)||board.every(Boolean))return -1;
    const empty=board.map((v,i)=>v?-1:i).filter(i=>i>=0);
    const pick=()=>empty[Math.min(empty.length-1,Math.floor(rng()*empty.length))];
    if(mode==='easy'&&rng()<.62)return pick();
    if(mode==='normal'){
      const win=empty.find(i=>{const copy=board.slice();copy[i]='O';return !!winner(copy);});
      if(win!==undefined)return win;
      const block=empty.find(i=>{const copy=board.slice();copy[i]='X';return !!winner(copy);});
      if(block!==undefined)return block;
      if(rng()<.48)return pick();
    }
    return aiMove(board);
  }
  function move2048(board,dir){
    if(!['left','right','up','down'].includes(dir))throw Error('Invalid direction');
    const out=Array(16).fill(0), slides=[];let points=0;
    for(let line=0;line<4;line++){
      const indices=Array.from({length:4},(_,j)=>dir==='left'?line*4+j:dir==='right'?line*4+3-j:dir==='up'?j*4+line:(3-j)*4+line);
      const occupied=indices.filter(i=>board[i]);
      let dest=0;
      for(let j=0;j<occupied.length;j++){
        const from=occupied[j], to=indices[dest++], value=board[from];
        if(j+1<occupied.length&&value===board[occupied[j+1]]){
          slides.push({from,to},{from:occupied[++j],to});
          out[to]=value*2; points+=value*2;
        }else{ slides.push({from,to}); out[to]=value; }
      }
    }
    return {board:out,points,slides,changed:out.some((n,i)=>n!==board[i])};
  }
  function spawn(board,rng=Math.random){
    const empty=board.map((n,i)=>n===0?i:-1).filter(i=>i!==-1);
    if(!empty.length)return board.slice();
    const next=board.slice();next[empty[Math.floor(rng()*empty.length)]]=rng()<.9?2:4;return next;
  }
  function canMove(b){return ['left','right','up','down'].some(d=>move2048(b,d).changed)}
  function memoryDeck(rng=Math.random){const a=Array.from({length:16},(_,i)=>i%8);for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  // Logical coordinates are independent of screen size.
  const birdRules=Object.freeze({width:360,height:440,ground:408,x:94,radius:12,pipeWidth:58,spacing:203,gravity:920,flap:-300});
  function newBird(){return {y:birdRules.height*.44,vy:0,pipes:[],score:0,distance:0,phase:'ready'};}
  function birdFlap(state,rng=Math.random){
    if(state.phase==='ready'){
      state.phase='playing';state.pipes=[birdPipe(370,0,rng),birdPipe(370+birdRules.spacing,0,rng)];
    }
    if(state.phase==='playing')state.vy=birdRules.flap;
  }
  function birdPipe(x,score,rng){
    const gap=Math.max(132,166-Math.floor(score/4)*6);
    return {x,gap,center:45+gap/2+(birdRules.ground-90-gap)*rng(),passed:false};
  }
  function stepBird(state,dt,rng=Math.random){
    if(state.phase!=='playing'||!Number.isFinite(dt)||dt<=0)return;
    const r=birdRules, total=Math.min(dt,.1);
    for(let left=total;left>1e-9&&state.phase==='playing';){
      const h=Math.min(left,1/120); left-=h;
      const speed=Math.min(210,132+state.score*2.8);
      state.vy+=r.gravity*h;state.y+=state.vy*h;state.distance+=speed*h;
      if(state.y-r.radius<=0||state.y+r.radius>=r.ground){state.y=Math.max(r.radius,Math.min(r.ground-r.radius,state.y));state.phase='over';break;}
      for(const p of state.pipes){
        p.x-=speed*h;
        const overlaps=p.x<r.x+r.radius&&p.x+r.pipeWidth>r.x-r.radius;
        if(overlaps&&(state.y-r.radius<p.center-p.gap/2||state.y+r.radius>p.center+p.gap/2)){state.phase='over';break;}
        if(!p.passed&&p.x+r.pipeWidth<=r.x-r.radius){state.score++;p.passed=true;}
      }
      if(state.phase==='over')break;
      if(state.pipes[0].x+r.pipeWidth<0){
        state.pipes.shift(); state.pipes.push(birdPipe(state.pipes.at(-1).x+r.spacing,state.score,rng));
      }
    }
  }
  const api={winner,aiMove,opponentMove,move2048,spawn,canMove,memoryDeck,birdRules,newBird,birdFlap,stepBird};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GameEngine=api;
})(globalThis);
