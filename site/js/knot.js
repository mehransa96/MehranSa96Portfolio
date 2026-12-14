// Project a family of filaments around a closed space curve. No GPU context required.
(() => {
  const canvas = document.getElementById('knot');
  const ctx = canvas.getContext('2d');
  const root = document.documentElement;
  const {sin, cos, PI} = Math;
  const tau = 2*PI;
  const steps = 360;
  const strands = innerWidth < 600 ? 58 : 86;
  const curve = [];
  for (let i=0; i<=steps; i++) {
    const t = tau*i/steps;
    const x = sin(t)+2*sin(2*t), y = cos(t)-2*cos(2*t);
    const dx = cos(t)+4*cos(2*t), dy = -sin(t)+4*sin(2*t);
    const normal = Math.atan2(dx,-dy);
    curve.push({x,y,z:-sin(3*t),nx:cos(normal),ny:sin(normal),t});
  }
  const dust = Array.from({length:480},()=>[Math.random()*tau,1+Math.random()*3.8,Math.random()]);
  let x=0,y=0,u=0,v=0,angle=-.33,drag=null,time=0,last=0,pulse=9;
  let frame=0,visible=true,active=false;
  function wake() {
    if (active && visible && !frame && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function sync() {
    active = !window.__gmCore || (root.dataset.focus==='0' && scrollY<innerHeight*.26);
    root.classList.toggle('filaments',active);
    wake();
  }
  function resize(){
    canvas.width=canvas.height=Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2));
    wake();
  }
  function draw(now){
    frame=0;
    if (!active || !visible) return;
    const paused=root.classList.contains('paused');
    const dt=paused?0:Math.min(.05,(now-last)/1000);
    last=now;
    time+=dt; pulse+=dt;
    x+=(u-x)*(paused?1:dt*6); y+=(v-y)*(paused?1:dt*6);
    const side=canvas.width, scale=side/9;
    ctx.setTransform(scale,0,0,scale,side/2,side/2);
    ctx.clearRect(-5,-5,10,10);
    ctx.rotate(angle+.12*sin(time*.37));
    ctx.globalCompositeOperation='lighter';
    for(const [a,r,q] of dust){
      const t=a+time*.02*q;
      ctx.fillStyle='rgba(92,255,189,'+(.1+.55*q*q)*(1-Math.max(0,r-3.8))+')';
      ctx.fillRect(r*cos(t),r*sin(t),.009+.019*q,.009+.019*q);
    }
    const rx=.27*sin(time*.54)+y, ry=.24*cos(time*.4)+x;
    const ax=cos(rx), bx=sin(rx), ay=cos(ry), by=sin(ry);
    const domain=Number(root.dataset.focus||0);
    const burst=pulse<1?sin(pulse*PI)*.38:0;
    // The centerline twist is shared by all strands. Evaluate it once per sample.
    for(const p of curve){
      const twist=(2+domain)*p.t+time*.43+.55*sin(3*p.t-time*.5);
      p.ct=cos(twist); p.st=sin(twist);
    }
    for(let j=0;j<strands;j++){
      const phase=tau*j/strands;
      const bright=(.5+.5*cos(3*phase+time*.8))**3;
      const radius=.69+.11*cos(phase*3+time*.56)+burst*cos(phase*7);
      const rc=radius*cos(phase), rs=radius*sin(phase);
      ctx.beginPath();
      for(let i=0;i<=steps;i++){
        const p=curve[i];
        const d=rc*p.ct-rs*p.st;
        const X=p.x+p.nx*d,Y=p.y+p.ny*d,Z=p.z+rs*p.ct+rc*p.st;
        const px=X*ay+Z*by, pz=Z*ay-X*by;
        const py=Y*ax-pz*bx;
        const depth=1+.052*(pz*ax+Y*bx);
        ctx.lineTo(px*depth,py*depth);
      }
      ctx.lineWidth=.009+bright*.006;
      ctx.strokeStyle='rgba('+Math.floor(12+bright*90)+',255,'+Math.floor(126+105*bright)+','+(.23+.44*bright)+')';
      ctx.stroke();
    }
    if(!paused) wake();
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,angle};
  };
  canvas.onpointermove=e=>{
    if(drag) angle=drag.angle+(e.clientX-drag.x)*.009;
    u=(e.offsetX/canvas.clientWidth-.5)*1.2;
    v=(e.offsetY/canvas.clientHeight-.5)*1.2;
    wake();
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onpointerleave=()=>{u=v=0;wake()};
  canvas.onclick=()=>{if(!root.classList.contains('paused')) pulse=0};
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake()}).observe(canvas);
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-focus','class']});
  addEventListener('gm:core-ready',sync);
  addEventListener('scroll',sync,{passive:true});
  document.addEventListener('visibilitychange',wake);
  resize();sync();
})();
