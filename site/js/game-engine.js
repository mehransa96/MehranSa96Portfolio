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
  function move2048(board,dir){
    if(!['left','right','up','down'].includes(dir))throw Error('Invalid direction');
    const out=Array(16).fill(0);let points=0;
    for(let line=0;line<4;line++){
      const indices=Array.from({length:4},(_,j)=>dir==='left'?line*4+j:dir==='right'?line*4+3-j:dir==='up'?j*4+line:(3-j)*4+line);
      const vals=indices.map(i=>board[i]).filter(Boolean), merged=[];
      for(let j=0;j<vals.length;j++){if(vals[j]===vals[j+1]){const n=2*vals[j];merged.push(n);points+=n;j++;}else merged.push(vals[j]);}
      indices.forEach((idx,j)=>out[idx]=merged[j]||0);
    }
    return {board:out,points,changed:out.some((n,i)=>n!==board[i])};
  }
  function spawn(board,rng=Math.random){
    const empty=board.map((n,i)=>n===0?i:-1).filter(i=>i!==-1);
    if(!empty.length)return board.slice();
    const next=board.slice();next[empty[Math.floor(rng()*empty.length)]]=rng()<.9?2:4;return next;
  }
  function canMove(b){return ['left','right','up','down'].some(d=>move2048(b,d).changed)}
  function memoryDeck(rng=Math.random){const a=Array.from({length:16},(_,i)=>i%8);for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  const api={winner,aiMove,move2048,spawn,canMove,memoryDeck};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GameEngine=api;
})(globalThis);
