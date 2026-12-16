(()=>{
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* navegación, menú y WhatsApp: nada aparece sobre el hero */
  const nav=document.getElementById('nav'),hero=document.getElementById('top'),wa=document.getElementById('wa'),contacto=document.getElementById('contacto');
  const menu=document.getElementById('menu'),btn=document.getElementById('menuBtn'),cls=document.getElementById('menuClose');
  const setMenu=o=>{menu.classList.toggle('open',o);btn.setAttribute('aria-expanded',o);(o?cls:btn).focus();chrome();};
  btn.addEventListener('click',()=>setMenu(true));cls.addEventListener('click',()=>setMenu(false));
  menu.querySelectorAll('nav a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));
  addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.classList.contains('open'))setMenu(false);});
  const tones=[...document.querySelectorAll('.dark,.light')];
  function chrome(){
    const past=scrollY>hero.offsetHeight*.92;nav.classList.toggle('on',past);
    let onl=false;for(const s of tones){const r=s.getBoundingClientRect();if(r.top<=30&&r.bottom>30){onl=s.classList.contains('light');break;}}
    nav.classList.toggle('onlight',onl);
    const c=contacto.getBoundingClientRect();
    const op=document.getElementById('inicio').getBoundingClientRect();
    wa.classList.toggle('on',past&&op.bottom<innerHeight*.5&&!menu.classList.contains('open')&&c.top>innerHeight*.75);
  }



  /* fuentes: se descargan en silencio al cargar y se aplican al primer movimiento */
  const pf=()=>['archivo-ancho','plexmono-400'].forEach(f=>{const l=document.createElement('link');l.rel='prefetch';l.as='font';l.type='font/woff2';l.crossOrigin='anonymous';l.href='/fonts/'+f+'.woff2';document.head.append(l);});
  if(document.readyState==='complete')pf();else addEventListener('load',pf,{once:true});
  let fontsP=null;const fl=()=>{if(fontsP)return fontsP;const l=document.createElement('link');l.rel='stylesheet';l.href='/css/fuentes.css';document.head.append(l);
    const wait=new Promise(r=>{l.onload=r;l.onerror=r;}).then(()=>document.fonts?Promise.all([document.fonts.load('900 1em Archivo'),document.fonts.load('400 1em \'IBM Plex Mono\'')]).catch(()=>{}):0);
    fontsP=Promise.race([wait,new Promise(r=>setTimeout(r,2500))]);return fontsP;};

  /* la línea */
  const NS='http://www.w3.org/2000/svg',flow=document.getElementById('flow'),svg=document.getElementById('thread');
  let paths=[],nodes=[],tip=null,flowTop=0,knot=null,untangled=false,measure=null,W=0;
  const st={t:0,started:false,done:reduce,path:null,ring:null};
  const opn=document.getElementById('inicio'),h1i=document.querySelector('[data-t="intro"]');let relTarget=0;
  const mk=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e;};
  const boxOf=e=>{const r=e.getBoundingClientRect(),f=flow.getBoundingClientRect();return{x:r.left-f.left,y:r.top-f.top,w:r.width,h:r.height};};
  /* curva centrípeta: pasa por cada punto sin rizos ni quiebres, aunque haya tramos largos junto a curvas cortas */
  const ctl=(p0,p1,p2,p3)=>{
    const a=Math.sqrt(Math.hypot(p1.x-p0.x,p1.y-p0.y)),b=Math.sqrt(Math.hypot(p2.x-p1.x,p2.y-p1.y))||1e-3,c=Math.sqrt(Math.hypot(p3.x-p2.x,p3.y-p2.y));
    let x1,y1,x2,y2;
    if(a<1e-3){x1=p1.x+(p2.x-p1.x)/3;y1=p1.y+(p2.y-p1.y)/3;}
    else{const k=3*a*(a+b);x1=p1.x+(a*a*(p2.x-p1.x)+b*b*(p1.x-p0.x))/k;y1=p1.y+(a*a*(p2.y-p1.y)+b*b*(p1.y-p0.y))/k;}
    if(c<1e-3){x2=p2.x-(p2.x-p1.x)/3;y2=p2.y-(p2.y-p1.y)/3;}
    else{const k=3*c*(c+b);x2=p2.x-(c*c*(p2.x-p1.x)+b*b*(p3.x-p2.x))/k;y2=p2.y-(c*c*(p2.y-p1.y)+b*b*(p3.y-p2.y))/k;}
    return [x1,y1,x2,y2];
  };
  const seg=(p0,p1,p2,p3)=>{const c=ctl(p0,p1,p2,p3);return ` C${c[0].toFixed(1)} ${c[1].toFixed(1)} ${c[2].toFixed(1)} ${c[3].toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;};
  function smooth(p){let d=`M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;for(let i=0;i<p.length-1;i++)d+=seg(p[i-1]||p[i],p[i],p[i+1],p[i+2]||p[i+1]);return d;}
  function lengths(p){const cum=[0];for(let i=0;i<p.length-1;i++){const p1=p[i],p2=p[i+1],c=ctl(p[i-1]||p1,p1,p2,p[i+2]||p2);let L=0,px=p1.x,py=p1.y;for(let k=1;k<=8;k++){const t=k/8,u=1-t,A=u*u*u,B=3*u*u*t,C=3*u*t*t,D=t*t*t,x=A*p1.x+B*c[0]+C*c[2]+D*p2.x,y=A*p1.y+B*c[1]+C*c[3]+D*p2.y;L+=Math.hypot(x-px,y-py);px=x;py=y;}cum.push(cum[i]+L);}return cum;}
  function addPath(p,kind){
    /* los cruces horizontales se dibujan con el scroll, no de golpe */
    /* si un bloque con ritmo propio (foco, huella, titulares) llega tarde, se recorre entero en vez de dibujarse de golpe */
    let carry=0;
    for(let i=1;i<p.length;i++){const a=p[i-1],c=p[i];
      if(!c.d){if(a.d||i===1)carry=Math.max(0,a.trig-c.trig);c.trig+=carry;}
      const m=a.trig+(c.d?Math.hypot(c.x-a.x,c.y-a.y)*.4:0);c.trig=Math.max(m,c.trig);}
    const core=mk('path',{d:smooth(p),class:'core'});svg.append(core);
    const cum=lengths(p),L=core.getTotalLength(),fL=L/(cum[cum.length-1]||1);for(let i=0;i<cum.length;i++)cum[i]*=fL;
    core.style.strokeDasharray=L+' '+(L+10);core.style.strokeDashoffset=L;
    const o={p,cum,L,core,kind,drawn:-1};paths.push(o);return o;
  }
  const P=(x,y,trig)=>({x,y,trig:trig??y,d:trig==null});
  function spread(pts,from,to){const n=pts.length-1||1;pts.forEach((q,i)=>{q.trig=from+(to-from)*i/n;q.d=false;});return pts;}
  const dot=(x,y,r,when,cls)=>{const q={x,y,when,trig:y,el:mk('circle',{cx:x,cy:y,r,class:cls||'node'})};nodes.push(q);return q;};

  /* ---- trazo: tramos rectos y curvas amplias, sin lazos ni quiebres ---- */
  const KQ=.5523;
  const bz=(o,p0,p1,p2,p3,n)=>{for(let i=1;i<=n;i++){const t=i/n,u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;o.push(P(a*p0.x+b*p1.x+c*p2.x+d*p3.x,a*p0.y+b*p1.y+c*p2.y+d*p3.y));}return o;};
  /* quiebres rectos con la esquina redondeada */
  function poly(o,q,r){
    for(let i=1;i<q.length;i++){const c=q[i];
      if(i===q.length-1){o.push(P(c.x,c.y));break;}
      const a=q[i-1],n=q[i+1],l1=Math.hypot(c.x-a.x,c.y-a.y)||1,l2=Math.hypot(n.x-c.x,n.y-c.y)||1,rr=Math.min(r,l1/2,l2/2);
      const p1=P(c.x-(c.x-a.x)/l1*rr,c.y-(c.y-a.y)/l1*rr),p2=P(c.x+(n.x-c.x)/l2*rr,c.y+(n.y-c.y)/l2*rr);
      o.push(p1);for(let k=1;k<=7;k++){const t=k/7,u=1-t;o.push(P(u*u*p1.x+2*u*t*c.x+t*t*p2.x,u*u*p1.y+2*u*t*c.y+t*t*p2.y));}
    }return o;
  }
  /* une el último punto con b. Por defecto baja recta por su lado y cruza cerca del destino con un codo redondeado
     (baja, gira, cruza, gira, baja). ese: una curva amplia de lado a lado. early: cruza al salir y luego baja. */
  function link(o,b,opt){
    opt=opt||{};const a=o[o.length-1],dx=b.x-a.x,ax=Math.abs(dx),s=Math.sign(dx);
    if(ax<1.5){if(b.y>a.y+1)o.push(P(b.x,b.y));return o;}
    /* nunca regresa hacia arriba: si el destino quedó a la altura o arriba, cruza hacia abajo desde donde está */
    if(b.y-a.y<24)b=P(b.x,a.y+Math.min(92,Math.max(24,ax)));
    const dy=b.y-a.y;
    if(opt.ese){const k=dy*(opt.f||.5);bz(o,a,P(a.x,a.y+k),P(b.x,b.y-k),b,Math.max(10,Math.round(Math.hypot(dx,dy)/14)));return o;}
    if(ax<=64){const span=Math.min(dy,Math.max(96,ax*3)),y0=opt.early?a.y:b.y-span;
      if(y0-a.y>1)o.push(P(a.x,y0));
      const q=o[o.length-1],k=span*.5;bz(o,q,P(q.x,q.y+k),P(b.x,q.y+span-k),P(b.x,q.y+span),12);
      if(b.y-(q.y+span)>1)o.push(P(b.x,b.y));return o;}
    const R=opt.r||46,r1=Math.min(R,dy/2,ax/2),r2=Math.min(opt.r2||R,dy-r1,ax-r1),span=r1+r2,y0=opt.early?a.y:b.y-span,ym=y0+r1;
    if(y0-a.y>1)o.push(P(a.x,y0));
    bz(o,P(a.x,y0),P(a.x,y0+KQ*r1),P(a.x+s*(r1-KQ*r1),ym),P(a.x+s*r1,ym),10);
    if(ax-r1-r2>1)o.push(P(b.x-s*r2,ym));
    bz(o,P(b.x-s*r2,ym),P(b.x-s*(r2-KQ*r2),ym),P(b.x,ym+r2-KQ*r2),P(b.x,ym+r2),10);
    if(b.y-(ym+r2)>1)o.push(P(b.x,b.y));
    return o;
  }

  /* apertura: la línea baja desde un punto, cruza el primer renglón, regresa por detrás del segundo,
     atraviesa el tercero letra por letra, hace un rizo y termina en un aro */
  function intro(h1,gut){
    const s=boxOf(h1.closest('section')),ls=[...h1.querySelectorAll('.ln')].map(boxOf),fs=parseFloat(getComputedStyle(h1).fontSize);
    const[L1,L2,L3]=ls,left=Math.min(L1.x,L2.x,L3.x),Wt=Math.max(L1.x+L1.w,L2.x+L2.w,L3.x+L3.w)-left,pitch=L2.y-L1.y;
    const U=u=>left+u*Wt,V=v=>L1.y+v*pitch;
    const x0=left+Math.min(fs*.22,26),y0=s.y+Math.max(78,(L1.y-s.y)*.28),d0=V(-.1)-y0;
    const xl=Math.max(6,left-fs*.14),ys=V(2.36),E={x:L3.x+L3.w-fs*.3,y:ys},F=(a,b)=>P(E.x+a*fs,E.y+b*fs);
    const rho=pitch*.16,A=d=>P(U(.335)+rho*Math.cos(d*Math.PI/180),V(.74)+rho*Math.sin(d*Math.PI/180));
    const pts=[P(x0,y0),P(x0+Wt*.006,y0+d0*.34),P(x0+Wt*.03,y0+d0*.66),P(U(.115),y0+d0*.9),
      P(U(.18),V(-.1)),P(U(.265),V(.36)),A(-75),A(-40),A(-5),A(30),A(60),
      P(U(.27),V(1.13)),P(U(.17),V(1.38)),P(U(.075),V(1.62)),P(Math.max(xl+5,U(.022)),V(1.8)),P(xl,V(2.03)),P(xl+fs*.12,V(2.27)),P(U(.085),ys),
      P(U(.3),ys),P(U(.55),ys),P(E.x-fs*.5,ys),P(E.x,ys),
      F(.26,.26),F(.115,.52),F(-.17,.575),F(-.4,.43),F(-.26,.29),F(-.086,.52),F(-.086,.75),
      F(-.03,.98),F(-.26,1.26),F(-.32,1.49),F(-.6,1.72),F(-.63,2.01),F(-.78,2.21)];
    return{pts,ring:pts[pts.length-1],s};
  }
  /* reparte el disparo por longitud: se dibuja a velocidad constante */
  function spreadLen(pts,from,to){const acc=[0];for(let i=1;i<pts.length;i++)acc.push(acc[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));
    const T=acc[acc.length-1]||1;pts.forEach((q,i)=>{q.trig=from+(to-from)*acc[i]/T;q.d=false;});return pts;}

  /* el foco: entra desde la derecha, baja por el centro, hace la vuelta, rodea el bulbo, baja por el cuello
     y se dobla tres veces antes de terminar en un aro (mismo recorrido que la referencia) */
  const BULB=[[960,25],[820,52],[640,62],[548,72],[516,120],[512,170],[516,330],[526,560],[534,760],[537,810],[548,850],[575,867],[600,852],[612,810],[618,775],
    [655,720],[740,650],[820,560],[852,460],[838,355],[782,262],[690,196],[600,172],[512,170],[420,174],[330,198],[240,262],[182,352],[166,460],[192,566],[262,650],[345,720],[392,770],[408,820],
    [408,900],[408,975],[422,1020],[470,1040],[580,1040],[690,1040],[735,1058],[750,1095],[735,1132],[690,1150],[560,1150],[400,1150],[355,1168],[340,1205],[355,1242],[400,1260],
    [560,1260],[690,1260],[735,1280],[748,1315],[738,1345],[720,1365]];
  function foco(e,o,gut){
    const b=boxOf(e),k=Math.min(W,600)/1080,ox=(W-1080*k)/2,X=x=>ox+x*k,Y=y=>b.y+y*k,n0=o.length;
    /* baja por el margen, dobla con una curva amplia y entra al filamento por arriba */
    link(o,P(X(512),Y(170)),{r:46,r2:20});
    o.push(...BULB.slice(6).map(([x,y])=>P(X(x),Y(y))));
    const r=o[o.length-1];
    spreadLen(o.slice(n0),Y(170)-110,b.y+b.h*.93);
    e.querySelectorAll('.lab').forEach(l=>{const w=l.offsetWidth,lx=Math.min(X(+l.dataset.lx),W-w-16);l.style.left=(lx-b.x)+'px';l.style.top=(Y(+l.dataset.ly)-b.y-5)+'px';});
    return r;
  }
  /* la horquilla: baja por el margen, entra al centro con un arco, se abre en dos ramas con sus nodos y se vuelve a unir */
  function fork(e,o,fnodes){
    const lb=boxOf(e.querySelector('.fork-l')),cols=[...e.querySelectorAll('.col')].map(c=>({el:c,b:boxOf(c)}));
    const cb=boxOf(e.querySelector('.cols')),cx=(cols[0].b.x+cols[0].b.w+cols[1].b.x)/2;
    const xl=cols[0].b.x+cols[0].b.w+14,xr=cols[1].b.x-14,a=o[o.length-1],yA=lb.y-124;
    if(yA>a.y+2)o.push(P(a.x,yA));
    const q=o[o.length-1];bz(o,q,P(q.x,q.y+108),P(cx,q.y-78),P(cx,q.y+86),24);
    const S=P(cx,lb.y+lb.h+18);o.push(P(cx,lb.y+lb.h*.5),S);
    const yb=cb.y+cb.h+30;
    const branch=(c,x)=>{const ns=[...c.el.querySelectorAll('[data-node] h3')].map(h=>{const hb=boxOf(h),n=P(x,hb.y+Math.min(hb.h,22)/2);fnodes.push(n);return n;});
      const sh=Math.max(10,Math.min(Math.abs(x-cx)*.7,ns[0].y-S.y-26)),out=[];
      poly(out,[S,P(x,S.y+sh),ns[0]],20);out[out.length-1]=ns[0];out.push(...ns.slice(1));
      poly(out,[ns[ns.length-1],P(x,yb),P(cx,yb+sh)],20);out.push(P(cx,yb+sh+30));return out;};
    o.push(...branch(cols[0],xl));
    return[S,...branch(cols[1],xr)];
  }
  /* la huella: un solo trazo. Crestas concéntricas con forma de yema, núcleo en lazo,
     vueltas cerradas en cada extremo y una salida limpia hacia abajo */
  function print(b){
    const K=14,R=Math.min(b.w*.4,b.h*.36),d=R/(K+.6),cx=b.x+b.w*.5,cy=b.y+b.h*.43,rot=.16,tc=1.32,step=Math.max(3.5,d*.55);
    const rnd=k=>{const v=Math.sin(k*127.1+311.7)*43758.5453;return v-Math.floor(v);};
    const rad=i=>d*(1.1+i);
    const pt=(i,t)=>{const f=Math.min(1,Math.max(0,i/K)),r=rad(i)*(1+.022*Math.sin(2*t+i*.25)),asp=1.72-.46*f,
      ox=-(1-f)*.07*R,oy=(1-f)*.2*R,x=r*Math.cos(t)*(1-.08*Math.sin(t))+ox,y=r*asp*Math.sin(t)+oy;
      return P(cx+x*Math.cos(rot)-y*Math.sin(rot),cy+x*Math.sin(rot)+y*Math.cos(rot));};
    /* bordes de la abertura (abajo a la derecha); las crestas de afuera se cortan antes, abajo a la izquierda */
    const gh=p=>Math.min(1.4,1.9*d/rad(p-1));
    const aR=p=>tc-gh(p)*(1+.35*rnd(p));
    const aL=p=>tc+gh(p)*(1+.35*rnd(p+60))+Math.max(0,p/K-.5)*2.1*(.65+.7*rnd(p+90));
    const side=p=>(K-p)%2===0?'R':'L';
    const edge=p=>side(p)==='R'?aR(p):aL(p)-Math.PI*2;
    const out=[];
    const arc=(i,t0,t1)=>{const n=Math.max(2,Math.ceil(Math.abs(t1-t0)*rad(i)*1.3/step));for(let j=0;j<=n;j++)out.push(pt(i,t0+(t1-t0)*j/n));};
    const turn=(i,t,dir)=>{for(let j=1;j<6;j++){const f=Math.PI*j/6,ii=i-.5+.5*Math.cos(f);out.push(pt(ii,t+dir*.5*Math.sin(f)*d/rad(ii)));}};
    /* entrada: baja por fuera del lado derecho, se dobla y entra a la primera cresta */
    /* entra bajando por el costado derecho, ya en la dirección de la primera cresta */
    arc(K,tc-1.62,aR(K));
    for(let k=K-1;k>=0;k--){
      const s0=edge(k+1),s1=k>0?edge(k):(side(0)==='R'?tc-1.4:tc+1.4-Math.PI*2);
      turn(k+1,s0,side(k+1)==='R'?1:-1);
      arc(k,s0,s1);
    }
    /* salida: cruza la abertura y cae recta */
    const e0=side(0)==='R'?tc-1.4:tc+1.4;
    for(let j=1;j<=4;j++)out.push(pt(.15,e0+(tc-e0)*j/4));
    for(let i=.8;i<=K+1.6;i+=.8)out.push(pt(i,tc));
    const q=out[out.length-1];out.push(P(q.x,Math.max(q.y+24,b.y+b.h+26)));
    return{pts:spread(out,b.y-b.h*.3,b.y+b.h*1.75),end:out[out.length-1]};
  }
  /* la maraña final: una bola de rizos con su cable hasta el aro */
  function tangle(b){
    const cx=b.x+b.w/2,R=Math.min(b.w*.5,(b.h-150)/1.9,220),cy=b.y+52+R*.95,ring=b.y+b.h-46,N=360,pts=[P(cx,b.y+40)],TAU=6.2832,ss=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
    /* lazos grandes y alargados que giran sobre sí mismos, como una madeja */
    for(let i=1;i<=N;i++){const t=i/N,a1=-TAU/4+TAU*.8*t,a2=-TAU/4+TAU*5.6*t,r=.72+.12*Math.sin(TAU*2.3*t+2),ex=r*Math.cos(a2),ey=.55*r*Math.sin(a2),f=TAU*1.3*t+.6;
      let x=cx+R*(.26*Math.cos(a1)+ex*Math.cos(f)-ey*Math.sin(f)),y=cy+R*.95*(.26*Math.sin(a1)+ex*Math.sin(f)+ey*Math.cos(f));
      const wi=ss(t/.05),wo=ss((1-t)/.05);x=cx*(1-wi)+x*wi;y=(b.y+40)*(1-wi)+y*wi;x=(cx+R*.04)*(1-wo)+x*wo;y=(cy+R*.95)*(1-wo)+y*wo;
      pts.push(P(x,y));}
    pts.push(P(cx,ring));
    const straight=pts.map((q,i)=>P(cx,b.y+40+(ring-b.y-40)*i/(pts.length-1)));
    spread(pts,b.y+100,Math.max(b.y+300,ring-innerHeight*.04));straight.forEach((q,i)=>{q.trig=pts[i].trig;q.d=false;});
    return{pts,straight,ring:{x:cx,y:ring}};
  }

  /* las letras que quedan por encima de la línea: así la línea entra y sale entre ellas */
  let wv=null;
  function weave(path){
    const h1=document.querySelector('[data-t="intro"]');if(!h1)return;
    if(!wv){wv=document.createElement('div');wv.id='weave';wv.className='display';wv.setAttribute('aria-hidden','true');flow.append(wv);}
    const hb=boxOf(h1),cs=getComputedStyle(h1);
    wv.innerHTML=[...h1.querySelectorAll('.ln')].map(l=>'<span class="ln">'+l.textContent+'</span>').join('');
    Object.assign(wv.style,{left:hb.x+'px',top:hb.y+'px',width:hb.w+'px',fontSize:cs.fontSize,lineHeight:cs.lineHeight,letterSpacing:cs.letterSpacing,visibility:'visible'});
    const L=path.getTotalLength(),pts=[];for(let l=0;l<=L;l+=3)pts.push(path.getPointAtLength(l));
    const hits=[],rg=document.createRange();
    h1.querySelectorAll('.ln').forEach(ln=>{const tn=ln.firstChild;if(!tn||tn.nodeType!==3)return;
      for(let c=0;c<tn.length;c++){if(tn.data[c]===' ')continue;rg.setStart(tn,c);rg.setEnd(tn,c+1);const r=rg.getBoundingClientRect(),f=flow.getBoundingClientRect(),b={x:r.left-f.left,y:r.top-f.top,w:r.width,h:r.height},ix=b.w*.12,iy=b.h*.16;
        const i=pts.findIndex(q=>q.x>b.x+ix&&q.x<b.x+b.w-ix&&q.y>b.y+iy&&q.y<b.y+b.h-iy);if(i>=0)hits.push({i,b});}});
    hits.sort((a,c)=>a.i-c.i);
    let d='';hits.forEach((h,n)=>{if(n%2)return;const b=h.b;d+=`M${(b.x-hb.x).toFixed(1)} ${(b.y-hb.y-4).toFixed(1)}h${b.w.toFixed(1)}v${(b.h+8).toFixed(1)}h${(-b.w).toFixed(1)}Z`;});
    if(d)wv.style.clipPath=wv.style.webkitClipPath=`path('${d}')`;else wv.style.visibility='hidden';
  }
  /* el título tan grande como quepa en el ancho (sin pasar del 60% del alto de la pantalla) */
  function fitTitle(){
    if(!h1i)return;h1i.style.fontSize='';
    const lines=[...h1i.querySelectorAll('.ln')],w=Math.max(...lines.map(l=>l.getBoundingClientRect().width)),avail=h1i.parentElement.clientWidth;
    if(!w||!avail)return;const fs=parseFloat(getComputedStyle(h1i).fontSize);
    h1i.style.fontSize=Math.min(fs*avail/w*.995,innerHeight*.6/(lines.length*.9),220).toFixed(2)+'px';
  }
  /* titulares y títulos de caso: la línea los atraviesa como un hilo. Cada letra queda por delante o por detrás de la línea,
     alternadas; los renglones se recorren con el scroll y entran desenfocados */
  const heads=[...document.querySelectorAll('#flow .sec h2.display,#flow .sec h3.display:not(.case-t)')],caseTs=[...document.querySelectorAll('#flow .case-t')],titled=[...heads,...caseTs];
  const split=()=>titled.forEach(h=>{
    const walk=n=>[...n.childNodes].forEach(c=>{if(c.nodeType===3){const f=document.createDocumentFragment();c.data.split(/(\s+)/).forEach(q=>{if(!q)return;if(/^\s+$/.test(q))f.append(q);else{const s=document.createElement('span');s.className='w';s.textContent=q;f.append(s);}});c.replaceWith(f);}else if(c.nodeType===1&&c.tagName!=='SMALL')walk(c);});
    walk(h);h.classList.add('mv');});
  heads.forEach(h=>h.dataset.t='head');
  /* los títulos de caso ocupan todo el ancho en celular, como letreros */
  function fitCases(){
    const wide=innerWidth>=900;
    caseTs.forEach(h=>{h.style.fontSize='';h.style.whiteSpace='nowrap';
      const ws=[...h.querySelectorAll('.w')];if(!ws.length)return;
      const rs=ws.map(w=>w.getBoundingClientRect()),w=Math.max(...rs.map(r=>r.right))-Math.min(...rs.map(r=>r.left)),avail=h.parentElement.clientWidth,fs=parseFloat(getComputedStyle(h).fontSize);
      if(!w||!avail)return;const fit=fs*avail/w*.985;
      h.style.fontSize=(wide?Math.min(fs,fit):Math.min(fit,innerWidth*.31)).toFixed(2)+'px';});
  }
  /* ninguna palabra se parte ni se sale: si no cabe en su renglón, el titular baja de tamaño lo justo */
  function fitHeads(){
    heads.forEach(h=>{h.style.fontSize='';const ws=[...h.querySelectorAll('.w')];if(!ws.length)return;
      const l=h.getBoundingClientRect().left,av=document.documentElement.clientWidth-2*Math.max(14,l),mw=Math.max(...ws.map(w=>w.getBoundingClientRect().width));
      if(mw>av)h.style.fontSize=(parseFloat(getComputedStyle(h).fontSize)*av/mw*.985).toFixed(2)+'px';});
  }
  let headLines=[],caseBox=[];
  function measureHeads(){
    caseTs.forEach(c=>c.style.left='');
    headLines=heads.map(h=>{const ws=[...h.querySelectorAll('.w')];ws.forEach(w=>w.style.left='');const tops=[];
      const li=ws.map(w=>{const y=w.offsetTop;let k=tops.findIndex(v=>Math.abs(v-y)<4);if(k<0){tops.push(y);k=tops.length-1;}return k;});
      ws.forEach((w,i)=>w.style.transitionDelay=(li[i]*.09).toFixed(2)+'s');
      const r=h.getBoundingClientRect();
      return{h,ws,li,fs:parseFloat(getComputedStyle(h).fontSize),top:r.top+scrollY,hh:r.height,last:null};});
    caseBox=caseTs.map(c=>{const r=c.getBoundingClientRect();return{c,top:r.top+scrollY,hh:r.height,last:null};});
  }
  const SH=[0,.5,.16,.9,.32,.7];
  function moveHeads(){
    if(reduce)return;const vh=innerHeight,vw=innerWidth,sy=scrollY;
    for(const o of headLines){const top=o.top-sy;if(top+o.hh<-80||top>vh+80)continue;
      const p=Math.max(-1,Math.min(1,(top+o.hh/2-vh/2)/(vh*.6))),k=Math.round((.5-.5*p)*200)/200;if(k===o.last)continue;o.last=k;
      o.ws.forEach((w,i)=>{w.style.left=(o.fs*SH[o.li[i]%SH.length]*k).toFixed(1)+'px';});}
    for(const o of caseBox){const top=o.top-sy;if(top+o.hh<-80||top>vh+80)continue;
      const x=((top+o.hh/2-vh/2)/(vh*.8)*vw*.12).toFixed(1);if(x===o.last)continue;o.last=x;o.c.style.left=x+'px';}
  }
  const watch=()=>{if(!reduce&&'IntersectionObserver'in window){const io2=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io2.unobserve(e.target);}}),{rootMargin:'0px 0px -8% 0px'});titled.forEach(h=>io2.observe(h));}
  else titled.forEach(h=>h.classList.add('in'));};
  let rest=null;
  function build(){
    svg.innerHTML='';paths=[];nodes=[];knot=null;st.path=null;rest=null;
    fitTitle();fitHeads();fitCases();measureHeads();
    W=flow.clientWidth;const H=flow.scrollHeight,wide=innerWidth>=900,gut=wide?Math.max(28,(W-1240)/4+24):15;
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.style.height=H+'px';
    measure=mk('path',{});measure.style.display='none';svg.append(measure);
    flowTop=flow.getBoundingClientRect().top+scrollY;
    const main=[],side=[];let introPts=null,printEnd=null;
    const last=()=>main[main.length-1],fnodes=[],rings=[];
    /* la línea baja por en medio: sus carriles quedan dentro del texto (a un quinto de cada lado), nunca en la orilla */
    const cw=Math.min(W-2*(wide?Math.max(72,gut):14),1240),c0=(W-cw)/2,MID=wide?.2:.2;
    const fOf=d=>d>380?.3:d>240?.4:.5,L=c0+cw*MID,R=c0+cw*(1-MID),RM=R;
    const X=(v,b)=>v==='gl'?L:v==='gr'?R:v==='last'?last().x:b.x+parseFloat(v)*b.w;
    const laneX=el=>{const b=boxOf(el);return wide?b.x+b.w*.14:L;};
    /* llega a (x,y) cruzando por en medio con curvas amplias; si ya está del mismo lado y falta mucho, ondula al otro lado y regresa */
    const travel=(x,y)=>{const a=last(),dy=y-a.y;if(dy<=4)return;
      if(Math.abs(x-a.x)<W*.14){
        if(dy>300){const m=a.x>W/2?L:R,ym=a.y+dy*.5;link(main,P(m,ym),{ese:1,f:fOf(dy*.5)});link(main,P(x,y),{ese:1,f:fOf(dy*.5)});}
        else link(main,P(x,y));return;}
      const sp=Math.min(dy,720);if(dy>sp)main.push(P(a.x,y-sp));link(main,P(x,y),{ese:1,f:fOf(sp)});};
    /* el lado por donde un título de caso sale: el de su carril de datos */
    const caseT=ct=>{const nl=ct.nextElementSibling;if(nl&&nl.dataset.t==='lane')return laneX(nl);
      const d=ct.dataset,xv=(!wide&&d.mx)?d.mx:(d.x??'.5');return wide?(ct.closest('.flip')?W-gut:gut):X(xv,boxOf(ct));};
    const els=[...document.querySelectorAll('[data-t]')];let hint=null;
    els.forEach((e,i)=>{
      const ds=e.dataset,t=ds.t,ref=ds.ref==='wrapx'?e:ds.ref==='sec'?e.closest('section,article'):ds.ref==='wrap'?e.closest('.wrap'):e,b=boxOf(ref);
      if(t==='intro'){const r=intro(e,gut);introPts=r.pts;st.ring=r.ring;relTarget=r.s.y+innerHeight*.62;
        /* del aro al margen derecho con una sola curva, y recto hacia abajo */
        const xr=R,o=[P(r.ring.x,r.ring.y)],dx=xr-r.ring.x,dq=Math.max(60,Math.min(Math.max(80,dx*.7),r.s.y+r.s.h-16-r.ring.y));
        bz(o,o[0],P(r.ring.x-14,r.ring.y+24),P(xr,r.ring.y+dq*.4),P(xr,r.ring.y+dq),18);
        o.push(P(xr,Math.max(r.ring.y+dq+2,r.s.y+r.s.h-16)));
        spreadLen(o,relTarget,Math.max(relTarget+1,o[o.length-1].y));
        main.push(...o);return;}
      if(!main.length)return;
      if(t==='head'){
        /* el hilo cruza el titular de lado a lado, por detrás de sus letras. Si debajo hay un párrafo antes de la lista,
           sale del lado contrario al carril para cruzar también el párrafo en diagonal */
        const a=last();
        let j=i+1;while(els[j]&&els[j].dataset.t==='sweep')j++;
        const nx=els[j],lane=nx&&nx.dataset.t==='lane'?laneX(nx):null,nb=els[i+1]?boxOf(els[i+1]):null,body=nb?nb.y-(b.y+b.h):0;
        let exit;
        if(lane!=null){const ls=lane<W/2?L:R;exit=body>140?(ls===L?R:L):ls;}
        else if(hint!=null)exit=hint>W/2?L:R;
        else exit=a.x>W/2?L:R;
        const far=exit===L?R:L,want=Math.min((R-L)*.62,b.h+150),extra=Math.max(0,want-b.h);
        let pT=Math.min(70,Math.max(12,extra*.6));const pB=Math.min(46,Math.max(16,extra*.4));
        hint=null;
        if(b.y-pT-a.y>=90)travel(far,b.y-pT);
        else{pT=Math.max(12,b.y-a.y-20);}
        const y0=b.y-pT;if(y0>last().y+2)main.push(P(last().x,y0));
        link(main,P(exit,Math.max(b.y+b.h+pB,last().y+70)),{ese:1,f:.46});}
      else if(t==='p'&&e.classList.contains('case-t')){
        /* sale de la última pieza y cruza el título en diagonal, por entre sus letras */
        const rs=[...e.querySelectorAll('.w')].map(boxOf),wy=Math.min(...rs.map(r=>r.y)),wb=Math.max(...rs.map(r=>r.y+r.h));
        const T=caseT(e),a=last(),y0=wy-24;
        if(y0>a.y+2)main.push(P(a.x,y0));
        link(main,P(T,Math.max(wb+14,last().y+70)),{ese:1,f:.46});}
      else if(t==='p'){const xv=(!wide&&ds.mx)?ds.mx:(ds.x??'.5'),bx=ds.ref==='wrapx'?boxOf(e.closest('.wrap')):b,top=ds.ref==='sec'&&ds.y==='0';
        if(xv==='last'&&ds.ref==='sec')return;
        if(ds.ref==='sec'&&ds.y==='1')return;
        if(ds.ref==='sec'&&top&&e.closest('.case'))return;
        if(ds.ref==='wrapx'&&els[i+1]&&els[i+1].dataset.t==='print')return;
        if(top&&els[i+1]&&els[i+1].dataset.t==='head'){hint=X(xv,bx);return;}
        const q=P(X(xv,bx)+(+ds.ox||0),b.y+parseFloat(ds.y??.5)*b.h+(top?Math.max(84,+ds.oy||0):(+ds.oy||0))),a=last();
        if(ds.ref==='sec'&&(top||ds.y==='1')&&Math.abs(q.x-a.x)>W*.14){
          /* cambio de margen entre secciones: una S amplia que cruza la frontera, no una escuadra */
          const pad=parseFloat(getComputedStyle(ref).paddingTop)||88,edge=top?b.y:b.y+b.h,y1=top?Math.max(q.y,edge+pad*.75):edge+pad*.75,yA=Math.max(a.y+6,edge-pad);
          if(y1-yA>=110){if(yA>a.y+2)main.push(P(a.x,yA));link(main,P(q.x,y1),{ese:1});return;}
        }
        link(main,q);}
      else if(t==='bulb')rings.push(foco(e,main,gut));
      else if(t==='fork')side.push(fork(e,main,fnodes));
      else if(t==='sweep'){const nx=e.nextElementSibling,xb=nx?laneX(nx):last().x,a=last(),yb=b.y+b.h;
        if(Math.abs(a.x-xb)>W*.14&&yb-a.y>100)travel(xb,yb);
        else{if(b.y>a.y+2)main.push(P(a.x,b.y));link(main,P(xb,yb),{early:1});}}
      else if(t==='lane'){
        /* serpiente: baja junto a un renglón, da la vuelta sobre el separador y baja junto al siguiente por el otro lado */
        const items=[];let pend=null;
        [...e.children].forEach(it=>{const bx=boxOf(it);if(bx.h<2)return;
          const h=it.querySelector('h3,h4,dt');
          if(!h||it.classList.contains('sub')||it.classList.contains('vs-head')){if(pend==null)pend=bx.y;return;}
          items.push({top:pend??bx.y,bot:bx.y+bx.h,h,hb:boxOf(h),it});pend=null;});
        const xL=laneX(e);
        if(!items.length){link(main,P(xL,b.y));if(b.y+b.h>last().y+2)main.push(P(xL,b.y+b.h));}
        else{
          let xR=wide?b.x+b.w*.86:RM;
          {/* si el renglón tiene título y texto lado a lado, va por el pasillo entre los dos */
            let L1=-1e9,L2=1e9;const rg=document.createRange(),f=flow.getBoundingClientRect();
            items.forEach(o=>{rg.selectNodeContents(o.h);const tr=rg.getBoundingClientRect().right-f.left;L1=Math.max(L1,tr);
              [...o.it.children].forEach(c=>{if(c===o.h||c.contains(o.h))return;const cb=boxOf(c);if(cb.h>2&&cb.x>o.hb.x+20)L2=Math.min(L2,cb.x);});});
            if(wide&&L2<1e8&&L2-L1>=18)xR=Math.min(b.x+b.w*.86,L2+(b.x+b.w-L2)*.5);
          }
          const R=wide?30:22,seg=[],arc=(cx,cy,a0,a1)=>{for(let k=1;k<=7;k++){const a=a0+(a1-a0)*k/7;seg.push(P(cx+R*Math.cos(a),cy+R*Math.sin(a)));}};
          const d0=items[0].top;link(main,P(xL,d0));const st=last();seg.push(st);
          let x=xL;const nodeAt=[];
          items.forEach((o,k)=>{
            const yN=o.hb.y+Math.min(o.hb.h,26)/2,yEnd=k<items.length-1?items[k+1].top:o.bot;
            if(yN>last2()+R*.6&&yN<yEnd-R-6){const q=P(x,yN);seg.push(q);nodeAt.push(q);}
            if(k<items.length-1){
              const d=yEnd,to=x===xL?xR:xL,s=Math.sign(to-x);
              seg.push(P(x,d-R));arc(x+s*R,d-R,s>0?Math.PI:0,Math.PI/2);
              seg.push(P(to-s*R,d));arc(to-s*R,d+R,-Math.PI/2,s>0?0:-Math.PI);
              x=to;}
            else seg.push(P(x,Math.max(o.bot,last2()+8)));
          });
          function last2(){return seg[seg.length-1].y;}
          /* el dibujo avanza con el scroll: lo vertical a su ritmo y los cruces un poco más rápido */
          const acc=[0];for(let n=1;n<seg.length;n++){const a=seg[n-1],c=seg[n];acc.push(acc[n-1]+Math.abs(c.y-a.y)+.45*Math.abs(c.x-a.x));}
          const T=acc[acc.length-1]||1,y0=seg[0].y,y1=seg[seg.length-1].y;
          seg.forEach((q,n)=>{q.trig=y0+(y1-y0)*acc[n]/T;q.d=false;});
          main.push(...seg.slice(1));
        }}
      else if(t==='print'){const r=print(b),n0=main.length,dxp=Math.abs(r.pts[0].x-last().x);travel(r.pts[0].x,r.pts[0].y);
        /* la huella empieza cuando la línea llega y termina mientras sigue completa en pantalla */
        const ent=main.slice(n0),yA=r.pts[0].y+Math.min(120,dxp*.4);
        if(ent.length>1)spreadLen(ent,ent[0].y,yA);
        spread(r.pts,yA,Math.max(yA+b.h*.75,b.y+innerHeight*.62+60));
        main.push(...r.pts.slice(1));printEnd=r.end;}
      else if(t==='thread'){
        /* llega por el margen, entra por detrás de la primera pieza y pasa de una a otra con curvas amplias */
        const kids=[...e.children].map(boxOf).sort((a,c)=>(a.y+a.h/2)-(c.y+c.h/2)),k0=kids[0];
        travel(k0.x+k0.w*.5,k0.y+18);
        const ct=e.closest('section,article').querySelector('.case-t');let fl=.5;
        if(ct)fl=caseT(ct)>W/2?.14:.86;
        kids.forEach((k,n)=>{const q=P(k.x+k.w*(n===kids.length-1?fl:.5),k.y+k.h*.5);if(q.y>last().y+8)link(main,q,{ese:1});});
      }
      else if(t==='knot'){knot={box:b,...tangle(b)};const n0=main.length;travel(b.x+b.w/2,b.y+40);
        const ent=main.slice(n0);if(ent.length>1)spreadLen(ent,ent[0].y,b.y+100);}
    });
    /* nunca pegada al borde: siempre visible */
    for(const q of main)q.x=Math.min(W-13,Math.max(13,q.x));
    for(const q of fnodes){const g=mk('g',{class:'fn',transform:`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`});g.append(mk('circle',{r:5.5}),mk('circle',{r:2,class:'c'}));q.el=g;nodes.push(q);}
    addPath(main,'main');
    for(const r of rings){const g=mk('g',{class:'node',transform:`translate(${r.x.toFixed(1)} ${r.y.toFixed(1)})`});g.append(mk('circle',{r:9}),mk('circle',{r:3,fill:'#FC3A12',stroke:'none'}));nodes.push({x:r.x,y:r.y,get trig(){return r.trig;},el:g});}
    side.forEach(s=>addPath(s,'side'));
    if(introPts){st.path=addPath(introPts,'intro');st.path.p.forEach((q,i)=>q.trig=st.path.cum[i]/st.path.L);
      dot(introPts[0].x,introPts[0].y,3.4,'start','dot');
      rest=mk('circle',{cx:st.ring.x.toFixed(1),cy:st.ring.y.toFixed(1),r:10,class:'rest'});svg.append(rest);}
    if(printEnd){const q=dot(printEnd.x,printEnd.y,3.4,null,'dot');q.trig=printEnd.trig;}
    if(knot){const m=main[main.length-1],lag=Math.max(0,m.trig-knot.pts[0].trig);
      if(lag)for(const a of[knot.pts,knot.straight])for(const q of a)q.trig+=lag;
      addPath(untangled?knot.straight.map(q=>({...q})):knot.pts.map(q=>({...q})),'knot');
      const q=dot(knot.ring.x,knot.ring.y,8);q.trig=knot.pts[knot.pts.length-1].trig;}
    for(const q of nodes)if(!q.el){q.el=mk('circle',{cx:q.x,cy:q.y,r:4.5,class:'node'});}
    for(const q of nodes)svg.append(q.el);
    tip=mk('circle',{r:5.2,fill:'#FC3A12'});svg.append(tip);
    update(true);
  }
  function drawnAt(o,target){
    const p=o.p,n=p.length;if(target<=p[0].trig)return 0;if(target>=p[n-1].trig)return o.L;
    let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(p[m].trig<=target)lo=m;else hi=m;}
    const span=p[hi].trig-p[lo].trig,f=span>0?(target-p[lo].trig)/span:1;return o.cum[lo]+(o.cum[hi]-o.cum[lo])*f;
  }
  function set(o,l,force){if(force||Math.abs(l-o.drawn)>=.5){o.drawn=l;o.core.style.strokeDashoffset=o.L-l;}}
  function update(force){
    chrome();moveHeads();
    const vh=innerHeight,raw=scrollY+vh*.62-flowTop;
    /* la apertura: al llegar, la página se detiene y la línea baja sola entre las letras */
    if(!st.started&&!reduce){const top=opn.getBoundingClientRect().top;
      if(top<-vh*.5){st.started=true;st.done=true;st.t=1;}
      else if(top<=vh*.22)playIntro();}
    const target=reduce?1e9:(st.done?raw:-1e9);
    let head=null;
    if(st.path){set(st.path,st.path.L*(st.done?1:st.t),force);if(st.started&&!st.done)head=st.path;}
    for(const o of paths){if(o.kind==='intro')continue;set(o,drawnAt(o,target),force);if(!head&&o.drawn>0&&o.drawn<o.L&&o.kind!=='side')head=o;}
    const m=paths.find(o=>o.kind==='main');
    if(head){const q=head.core.getPointAtLength(head.drawn);tip.setAttribute('transform',`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`);tip.style.opacity=1;}
    else if(st.done&&m&&m.drawn<=0&&st.ring){tip.setAttribute('transform',`translate(${st.ring.x.toFixed(1)} ${st.ring.y.toFixed(1)})`);tip.style.opacity=1;}
    else if(tip)tip.style.opacity=0;
    if(rest)rest.classList.toggle('on',!!(st.done&&m&&m.drawn<=0));
    for(const q of nodes)q.el.classList.toggle('on',q.when==='start'?(st.started||st.done):target>=q.trig);
  }
  let locked=false;
  const block=e=>{if(locked)e.preventDefault();};
  addEventListener('touchmove',block,{passive:false});addEventListener('wheel',block,{passive:false});
  addEventListener('keydown',e=>{if(locked&&[' ','ArrowDown','ArrowUp','PageDown','PageUp','Home','End'].includes(e.key))e.preventDefault();});
  const lock=on=>{locked=on;document.documentElement.classList.toggle('lock',on);};
  function playIntro(){
    if(st.started)return;st.started=true;lock(true);
    const y0=scrollY,y1=opn.getBoundingClientRect().top+scrollY,t0=performance.now(),snap=380,dur=3200,wait=180;
    const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
    (function f(now){
      const e=now-t0;
      if(e<snap+60)scrollTo(0,y0+(y1-y0)*ease(Math.min(1,e/snap)));
      st.t=ease(Math.min(1,Math.max(0,(e-wait)/dur)));
      if(e>=wait+dur){st.t=1;st.done=true;lock(false);}
      update(false);
      if(!st.done)requestAnimationFrame(f);
    })(t0);
  }
  if(reduce){st.started=true;st.done=true;st.t=1;}

  let raf=0;addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;update(false);});},{passive:true});
  let rt=0,lastFH=-1;const rebuild=()=>{clearTimeout(rt);rt=setTimeout(()=>{build();lastFH=flow.offsetHeight;placeGlint();},140);};
  let lw=innerWidth,lh=innerHeight;
  addEventListener('resize',()=>{if(innerWidth!==lw||Math.abs(innerHeight-lh)>140){lw=innerWidth;lh=innerHeight;rebuild();}else update(false);});
  /* la línea no se ve en la portada: se arma una sola vez, cuando la página ya cargó y las letras están listas */
  const ro='ResizeObserver'in window?new ResizeObserver(()=>{if(lastFH>=0&&Math.abs(flow.offsetHeight-lastFH)>2)rebuild();}):null;
  const start=()=>fl().then(()=>setTimeout(()=>{build();lastFH=flow.offsetHeight;if(ro)ro.observe(flow);},0));
  /* se arma al primer movimiento de la persona (o a los 8 s): quien solo mira la portada no paga ese trabajo */
  let armed=false;const go=()=>{if(armed)return;armed=true;document.documentElement.classList.remove('cv');fl();split();titled.forEach(h=>{if(h.getBoundingClientRect().top>innerHeight)h.classList.add('hide');});watch();start();};
  ['scroll','wheel','touchstart','keydown','pointerdown'].forEach(e=>addEventListener(e,go,{once:true,passive:true}));
  const later=()=>setTimeout(go,8000);
  if(document.readyState==='complete')later();else addEventListener('load',later,{once:true});

  /* tirar para desenredar */
  const knotBtn=document.getElementById('knot'),talk=document.getElementById('talk');
  let startY=null;
  const untangle=()=>{
    if(untangled||!knot)return;untangled=true;
    const o=paths.find(d=>d.kind==='knot');if(!o)return;
    const from=knot.pts,to=knot.straight,t0=performance.now(),dur=reduce?1:1400;
    const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
    (function step(now){const k=ease(Math.min(1,(now-t0)/dur)),d=smooth(from.map((a,i)=>P(a.x+(to[i].x-a.x)*k,a.y+(to[i].y-a.y)*k)));
      o.core.setAttribute('d',d);const L=o.core.getTotalLength();
      o.core.style.strokeDasharray=L+' '+(L+10);o.core.style.strokeDashoffset=0;
      if(k<1)requestAnimationFrame(step);else{knotBtn.querySelector('span').textContent='Listo. Ahora sí, hablemos.';talk.focus({preventScroll:true});build();}
    })(t0);
  };
  knotBtn.addEventListener('click',untangle);
  knotBtn.addEventListener('pointerdown',e=>{startY=e.clientY;});
  knotBtn.addEventListener('pointermove',e=>{if(startY!==null&&e.clientY-startY>40){startY=null;untangle();}});
  addEventListener('pointerup',()=>{startY=null;});
})();
