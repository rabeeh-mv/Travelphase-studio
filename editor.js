const el=id=>document.getElementById(id);
const art=el('art'),city=el('city'),layout=el('layout'),zoom=el('zoom'),angle=el('angle'),file=el('file');
const drafts=new Map();
let catalog=[],frame=null,windows=[],selected=0,drag=null,version=0;
const key=()=>city.value+'/'+layout.value;
const photos=()=>drafts.get(key())||[];
function detect(image){
  const c=document.createElement('canvas');
  const w=c.width=450,h=c.height=Math.max(1,Math.round(w*image.height/image.width));
  const ctx=c.getContext('2d');ctx.drawImage(image,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h).data;
  const labels=new Int32Array(w*h),queue=new Int32Array(w*h),regions=[];
  let id=0;
  for(let seed=0;seed<labels.length;seed++){
    if(labels[seed]||pixels[seed*4+3]>=128)continue;
    id++;let end=1,left=w,right=0,top=h,bottom=0;
    queue[0]=seed;labels[seed]=id;
    function visit(n){
      if(!labels[n] && pixels[n*4+3]<128){labels[n]=id;queue[end++]=n}
    }
    for(let j=0;j<end;j++){
      const n=queue[j],x=n%w,y=Math.floor(n/w);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      if(x)visit(n-1);
      if(x+1<w)visit(n+1);
      if(y)visit(n-w);
      if(y+1<h)visit(n+w);
    }
    if(end<w*h*.005 || left===0 || top===0 || right===w-1 || bottom===h-1)continue;
    const path=new Path2D();
    for(let y=top;y<=bottom;y++){
      for(let x=left;x<=right;){
        if(labels[y*w+x]!==id){x++;continue}
        const start=x++;
        while(x<=right && labels[y*w+x]===id)x++;
        path.rect(start-.6,y-.6,x-start+1.2,2.2);
      }
    }
    regions.push({path,x:left,y:top,w:right-left+1,h:bottom-top+1});
  }
  return regions.sort((a,b)=>a.x-b.x||a.y-b.y);
}
function render(canvas=art){
  const ctx=canvas.getContext('2d'),s=canvas.width/450;
  ctx.setTransform(s,0,0,s,0,0);ctx.fillStyle='#efece4';
  ctx.fillRect(0,0,450,canvas.height/s);
  windows.forEach((r,i)=>{
    const p=photos()[i];ctx.save();ctx.clip(r.path);ctx.translate(r.x+r.w/2,r.y+r.h/2);
    if(p.img){
      ctx.translate(p.x,p.y);ctx.rotate(p.a*Math.PI/180);
      const k=Math.max(r.w/p.img.width,r.h/p.img.height)*p.z;
      ctx.drawImage(p.img,-p.img.width*k/2,-p.img.height*k/2,p.img.width*k,p.img.height*k);
    }else{
      ctx.fillStyle='#756f62';ctx.font='600 14px system-ui';ctx.textAlign='center';ctx.fillText('+ Add photo '+(i+1),0,0);
    }
    ctx.restore();
  });
  if(frame)ctx.drawImage(frame,0,0,450,canvas.height/s);
}
function update(){
  const p=photos()[selected];
  el('slots').replaceChildren(...windows.map((r,i)=>{
    const b=document.createElement('button');b.textContent='Photo '+(i+1)+(photos()[i].img?' ✓':'');
    b.setAttribute('aria-pressed',i===selected);b.onclick=()=>{selected=i;update()};return b;
  }));
  zoom.value=(p?.z||1)*100;angle.value=p?.a||0;
  el('zoomVal').value=zoom.value+'%';el('angleVal').value=angle.value+'°';
  el('upload').textContent=p?.img?'Replace selected photo':'+ Add photo';
  el('upload').disabled=!frame;
  for(const c of [zoom,angle,el('reset')])c.disabled=!frame||!p?.img;
  for(const id of ['download','share'])el(id).disabled=!frame||photos().some(p=>!p.img);
  render();
}
async function switchFrame(){
  const ticket=++version;
  selected=0;drag=null;frame=null;windows=[];el('msg').textContent='Loading frame…';update();
  try{
    const img=new Image();img.src='Destination/'+encodeURIComponent(city.value)+'/'+encodeURIComponent(layout.value);
    await img.decode();if(ticket!==version)return;
    windows=detect(img);if(!windows.length)throw Error();
    art.height=Math.round(art.width*img.height/img.width);
    if(!drafts.has(key()))drafts.set(key(),windows.map(()=>({img:null,x:0,y:0,z:1,a:0})));
    frame=img;el('msg').textContent='';update();
  }catch{if(ticket===version)el('msg').textContent='Check the frame PNG and its enclosed transparent photo openings.'}
}
function selectCity(){
  layout.replaceChildren(...catalog.find(d=>d.name===city.value).files.map(f=>new Option(f.slice(0,-4),f)));
  switchFrame();
}
async function start(){
  update();
  try{
    const response=await fetch('catalog.json',{cache:'no-store'});
    if(!response.ok)throw Error();
    const entries=await response.json();
    const destinations=new Map();
    for(const {destination,file} of entries){
      if(!destinations.has(destination))destinations.set(destination,[]);
      destinations.get(destination).push(file);
    }
    catalog=Array.from(destinations,([name,files])=>({name,files:files.sort()}))
      .sort((a,b)=>a.name.localeCompare(b.name));
    if(!catalog.length)throw Error();
    city.replaceChildren(...catalog.map(d=>new Option(d.name,d.name)));
    if(catalog.some(d=>d.name==='Hyderabad'))city.value='Hyderabad';
    city.onchange=selectCity;layout.onchange=switchFrame;selectCity();
  }catch{el('msg').textContent='Check that GitHub Pages has finished publishing and that Destination contains a folder with PNG frames.'}
}
let target;function pick(){target=photos()[selected];file.value='';file.click()}el('upload').onclick=pick;
file.onchange=async()=>{if(!file.files[0])return;const dest=target,url=URL.createObjectURL(file.files[0]);try{const img=new Image();img.src=url;await img.decode();Object.assign(dest,{img,x:0,y:0,z:1,a:0});el('msg').textContent='';update()}catch{el('msg').textContent='Please choose a browser-readable image such as JPEG or PNG.'}finally{URL.revokeObjectURL(url)}};
zoom.oninput=angle.oninput=()=>{Object.assign(photos()[selected],{z:+zoom.value/100,a:+angle.value});update()};el('reset').onclick=()=>{Object.assign(photos()[selected],{x:0,y:0,z:1,a:0});update()};
function point(e){const r=art.getBoundingClientRect();return [(e.clientX-r.left)*450/r.width,(e.clientY-r.top)*450/r.width]}
art.onpointerdown=e=>{if(drag)return;const [x,y]=point(e);const hit=windows.findIndex(r=>art.getContext("2d").isPointInPath(r.path,x*art.width/450,y*art.width/450));if(hit<0)return;selected=hit;const p=photos()[selected];update();if(!p.img){pick();return}drag={id:e.pointerId,x:x-p.x,y:y-p.y};art.setPointerCapture(e.pointerId)};
art.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const [x,y]=point(e);Object.assign(photos()[selected],{x:x-drag.x,y:y-drag.y});render()};art.onlostpointercapture=()=>drag=null;
art.onkeydown=e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(d && photos()[selected]?.img){e.preventDefault();photos()[selected].x+=d[0];photos()[selected].y+=d[1];render()}};
function save(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
async function output(sharing){const name='Travelphase-'+city.value+'-'+layout.value,c=document.createElement('canvas');try{c.width=frame.naturalWidth;c.height=frame.naturalHeight;render(c);const blob=await new Promise(r=>c.toBlob(r));if(!blob)throw Error();const f=new File([blob],name,{type:'image/png'});if(sharing&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}save(blob,name);el('msg').textContent=sharing?'PNG downloaded. Share the saved image from your device.':'Your PNG is ready.'}catch{el('msg').textContent='Export failed. Please try again.'}finally{c.width=c.height=1}}
el('download').onclick=()=>output(false);el('share').onclick=()=>output(true);start();

