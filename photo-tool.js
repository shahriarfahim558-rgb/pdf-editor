/* PDF ঘর — photo & signature tool engine (shared by passport-photo and signature-resize) */
(()=>{
const PG=window.PG,cfg=window.PHOTO_CFG;if(!PG||!cfg)return;
const $=PG.$,T=PG.t,cl=(v,a,b)=>Math.min(b,Math.max(a,v)),sign=cfg.mode==='sign';
const E=id=>document.getElementById(id);
let src=null,W=cfg.w,H=cfg.h,zoom=100,ox=0,oy=0,ang=0,proc=null,raf=0,dirty=false,tmr=0,seq=0,blob=null,busy=false;
const cv=E('cv'),g=cv.getContext('2d');
const bg=()=>E('bg')?E('bg').value:'#ffffff';

function size(){
  const v=E('preset').value;
  if(v==='custom'){W=cl(+E('cw').value||cfg.w,20,4000);H=cl(+E('ch').value||cfg.h,20,4000)}
  else{const a=v.split('x').map(Number);W=a[0];H=a[1]}
  E('cust').classList.toggle('hidden',v!=='custom');
}
function fit(){
  const ps=sign?Math.min(3,Math.max(.25,760/W)):Math.min(3,Math.max(.25,480/Math.max(W,H)));
  cv.width=Math.max(1,Math.round(W*ps));cv.height=Math.max(1,Math.round(H*ps));
  const gd=E('gd');if(gd&&E('guide'))gd.classList.toggle('hidden',!E('guide').checked);
}
function ui(){
  const x=Math.round(ox*200),y=Math.round(oy*200);
  E('hx').value=x;E('hy').value=y;E('zm').value=zoom;E('rt').value=ang;
}
function home(){zoom=100;ox=oy=0;ang=0;ui()}

/* signature: rotate + whiten + trim (same as before) */
function process(){
  if(!sign||!src)return;
  const th=ang*Math.PI/180,ca=Math.abs(Math.cos(th)),sa=Math.abs(Math.sin(th)),
  rw=Math.round(src.width*ca+src.height*sa),rh=Math.round(src.width*sa+src.height*ca),
  c=document.createElement('canvas');c.width=rw;c.height=rh;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,rw,rh);x.translate(rw/2,rh/2);x.rotate(th);x.drawImage(src,-src.width/2,-src.height/2);x.setTransform(1,0,0,1,0,0);
  const t=255-(+E('clean').value),k=255/t,im=x.getImageData(0,0,rw,rh),d=im.data;
  let x0=rw,y0=rh,x1=0,y1=0;
  for(let y=0,p=0;y<rh;y++)for(let xx=0;xx<rw;xx++,p+=4){
    const r=Math.min(255,d[p]*k),gg=Math.min(255,d[p+1]*k),b=Math.min(255,d[p+2]*k);
    d[p]=r;d[p+1]=gg;d[p+2]=b;
    if((r+gg+b)/3<215){if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(y<y0)y0=y;if(y>y1)y1=y}
  }
  x.putImageData(im,0,0);
  let sx=0,sy=0,sw=rw,sh=rh;
  if(E('trim').checked&&x1>x0&&y1>y0){
    const pad=Math.round(Math.max(x1-x0,y1-y0)*.03)+2;
    sx=Math.max(0,x0-pad);sy=Math.max(0,y0-pad);sw=Math.min(rw,x1+pad)-sx;sh=Math.min(rh,y1+pad)-sy;
  }
  proc={c,sx,sy,sw,sh};
}
function draw(ctx,w,h){
  const k=w/W;
  ctx.fillStyle=sign?'#fff':bg();ctx.fillRect(0,0,w,h);
  if(!src)return;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  if(sign){
    if(!proc)return;
    const s=Math.min(W*.94/proc.sw,H*.88/proc.sh)*(zoom/100)*k,dw=proc.sw*s,dh=proc.sh*s;
    ctx.drawImage(proc.c,proc.sx,proc.sy,proc.sw,proc.sh,w/2+ox*w-dw/2,h/2+oy*h-dh/2,dw,dh);
  }else{
    const th=ang*Math.PI/180,swap=Math.abs(Math.sin(th))>.7071,
    iw=swap?src.height:src.width,ih=swap?src.width:src.height,
    s=Math.max(W/iw,H/ih)*(zoom/100)*k,dw=src.width*s,dh=src.height*s;
    ctx.save();ctx.translate(w/2+ox*w,h/2+oy*h);ctx.rotate(th);ctx.drawImage(src,-dw/2,-dh/2,dw,dh);ctx.restore();
  }
}
function refresh(p){
  if(p)dirty=true;
  if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(dirty){process();dirty=false}draw(g,cv.width,cv.height)});
  later();
}
/* live size check (debounced) */
function later(){clearTimeout(tmr);tmr=setTimeout(build,350)}
async function build(){
  if(!src)return null;
  const my=++seq;
  if(dirty){process();dirty=false}
  const ex=document.createElement('canvas');ex.width=W;ex.height=H;draw(ex.getContext('2d'),W,H);
  const kb=+E('kb').value,max=kb>0?Math.round(kb*1024):0;
  const r=await PG.jpegTo(ex,max,false);
  if(my!==seq)return blob;
  blob=r.blob;
  const ok=!max||blob.size<=max;
  E('info').innerHTML='<b>'+W+'×'+H+' px</b> · <b>'+PG.fmt(blob.size)+'</b>'+(max?' · <span class="'+(ok?'okc':'bad')+'">'+(ok?'✓ '+T('সীমার মধ্যে আছে','within the limit'):'⚠ '+T('KB সীমা ছাড়িয়েছে — মাপ ছোট করুন বা KB বাড়ান','over the KB limit — use a smaller size or raise KB'))+'</span>':'');
  return blob;
}
async function download(){
  if(!src||busy)return;busy=true;clearTimeout(tmr);
  try{
    const b=await build();if(!b)return;
    const u=URL.createObjectURL(b),a=document.createElement('a');
    a.href=u;a.download=cfg.name+'.jpg';document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(u),5000);
  }catch(e){console.error(e);PG.toast(T('কাজটি হয়নি','Failed'))}
  finally{busy=false}
}
function preset(){
  size();
  const o=E('preset').selectedOptions[0];
  if(o&&o.dataset.kb!==undefined)E('kb').value=o.dataset.kb;
  fit();
}

PG.drop(E('drop'),E('inp'),async fs=>{
  const f=fs.find(x=>/^image\//.test(x.type));if(!f)return;
  let bm;try{bm=await createImageBitmap(f)}catch(e){PG.toast(T('ছবিটি খোলা যায়নি','Could not open this image'));return}
  const k=Math.min(1,1600/Math.max(bm.width,bm.height));
  src=document.createElement('canvas');src.width=Math.max(1,Math.round(bm.width*k));src.height=Math.max(1,Math.round(bm.height*k));
  const sg=src.getContext('2d');
  if(sign){sg.fillStyle='#fff';sg.fillRect(0,0,src.width,src.height)}
  sg.imageSmoothingQuality='high';sg.drawImage(bm,0,0,src.width,src.height);
  home();preset();dirty=true;
  E('drop').classList.add('hidden');E('work').classList.remove('hidden');
  refresh(true);
});

/* drag on canvas */
cv.onpointerdown=e=>{
  if(!src)return;e.preventDefault();cv.setPointerCapture(e.pointerId);cv.style.cursor='grabbing';
  const sx=e.clientX,sy=e.clientY,x0=ox,y0=oy,r=cv.getBoundingClientRect();
  cv.onpointermove=v=>{ox=cl(x0+(v.clientX-sx)/r.width,-.5,.5);oy=cl(y0+(v.clientY-sy)/r.height,-.5,.5);ui();refresh()};
  cv.onpointerup=cv.onpointercancel=()=>{cv.onpointermove=null;cv.style.cursor='grab'};
};
const stepX=d=>{ox=cl(ox+d/200,-.5,.5);ui();refresh()},stepY=d=>{oy=cl(oy+d/200,-.5,.5);ui();refresh()};
E('lf').onclick=()=>stepX(-4);E('rg').onclick=()=>stepX(4);E('up').onclick=()=>stepY(-4);E('dn').onclick=()=>stepY(4);
E('hx').oninput=e=>{ox=e.target.value/200;refresh()};
E('hy').oninput=e=>{oy=e.target.value/200;refresh()};
E('zm').oninput=e=>{zoom=+e.target.value;refresh()};
E('zo').onclick=()=>{zoom=cl(zoom-10,+E('zm').min,+E('zm').max);ui();refresh()};
E('zi').onclick=()=>{zoom=cl(zoom+10,+E('zm').min,+E('zm').max);ui();refresh()};
E('rt').oninput=e=>{ang=+e.target.value;refresh(true)};
const wrap=a=>((a+540)%360)-180;
E('rl').onclick=()=>{ang=wrap(ang-90);ui();refresh(true)};
E('rr').onclick=()=>{ang=wrap(ang+90);ui();refresh(true)};
E('rs').onclick=()=>{home();refresh(true)};
E('rm').onclick=()=>{src=proc=blob=null;seq++;clearTimeout(tmr);home();E('inp').value='';E('info').textContent='';E('work').classList.add('hidden');E('drop').classList.remove('hidden')};
E('dl').onclick=download;
['preset'].forEach(i=>E(i).onchange=()=>{preset();refresh(true)});
['cw','ch'].forEach(i=>E(i).onchange=()=>{size();fit();refresh(true)});
E('kb').oninput=later;
if(E('bg'))E('bg').oninput=()=>refresh();
if(E('guide'))E('guide').onchange=fit;
if(sign){E('clean').oninput=e=>{E('cl').textContent=e.target.value;refresh(true)};E('trim').onchange=()=>refresh(true)}
size();E('kb').value=E('preset').selectedOptions[0].dataset.kb||'';
})();
