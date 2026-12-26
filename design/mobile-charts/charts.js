
var MON=["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
var BLUE="#4890fd",PALE="#bcd3fb",INK="#14171c",RULE="#d8d1c0";
function F(n,d){return n==null?"—":n.toLocaleString("he-IL",{minimumFractionDigits:d,maximumFractionDigits:d})}
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;")}
var ICON_EX='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
var ICON_X='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';

/* ---------- configs (all numbers are real; see SPEC.md "Data sources") ---------- */
var PCOL={1:"#1f4e79",3:"#4169E1",4:"#0066CC",9:"#E91E63",28:"#DC143C"};
var PNAME={};DATA.latest.forEach(function(p){PNAME[p.id]=p.n});
function dmy(iso){var a=iso.split("-");return a[2]+"."+a[1]+"."+a[0]}
var partySeries=function(vals){return [1,3,4,9,28].map(function(id,k){return{n:PNAME[id],c:PCOL[id],v:vals(k,id)}})};
var CFG={
 mur:{kind:"bar",title:"מספר מקרי הרצח בחברה הערבית בכל שנה",sub:"המשרד לביטחון לאומי",unit:"מקרי רצח",dec:0,
  x:MUR_V.map(function(v,i){return{l:""+(2012+i),r:""+(2012+i),k:"שנה"}}),series:[{n:"מקרי רצח",c:BLUE,v:MUR_V}],
  ranges:[[5,"5 שנים"],[10,"10 שנים"],[0,"הכל"]],r:0,tag:"עמודות · נתוני האתר",src:"נתונים: מדד הרצח בחברה הערבית (קרוסלת המדדים באתר), 2012–2025."},
 house:{kind:"line",title:"מדד מחירי הדירות בכל חודש",sub:"משרד האוצר",unit:"נק׳",dec:1,
  x:HOUSE.map(function(p){var a=p[0].split(".");return{l:a[1]==="01"?a[2]:"",r:MON[+a[1]-1]+" "+a[2],k:"חודש",c:a[1]==="01"}}),
  series:[{n:"מדד מחירי דירות",c:BLUE,v:HOUSE.map(function(p){return p[1]})}],
  ranges:[[60,"5 שנים"],[120,"10 שנים"],[0,"הכל"]],r:2,tag:"קו · נתוני האתר",src:"נתונים: מדד מחירי הדירות החודשי, ינואר 2010 עד היום."},
 donut:{kind:"donut",title:"חלוקת המנדטים לפי מפלגה — ממוצע משוקלל של הסקרים",sub:"סקרים · בחירות",unit:"מנדטים",dec:1,
  slices:(function(){var big=DATA.latest.filter(function(p){return p.s>=2}),oth=DATA.latest.filter(function(p){return p.s<2});
   var a=big.map(function(p){return{n:p.n,c:p.c,v:p.s}});a.push({n:"אחרות ("+oth.length+")",c:"#9aa0a8",v:oth.reduce(function(s,p){return s+p.s},0)});return a})(),
  tag:"דונאט · דוגמה",src:"דוגמה: באתר אין כרגע מדד מסוג עוגה (הקוד תומך בו ב-IndexTrendChart). הנתונים אמיתיים — ממוצע משוקלל, "+dmy(DATA.asOf)+"; מפלגות מתחת ל-2 מנדטים מאוחדות ל״אחרות״."},
 multi:{kind:"line",multi:true,zero:true,title:"מגמת ממוצע משוקלל — 5 המפלגות הגדולות",sub:"סקרים · מנדטים לאורך זמן",unit:"מנדטים",dec:1,
  x:DATA.aggData.dates.map(function(d){var a=d.split("-");return{l:a[2]+"."+a[1],r:dmy(d),k:"תאריך"}}),
  series:partySeries(function(k){return DATA.aggData.series[k].v}),
  ranges:[[4,"4 שבועות"],[8,"8 שבועות"],[0,"הכל"]],r:2,tag:"רב־סדרות · נתוני האתר",src:"נתונים: poll_aggregates (method=weighted), נקודה אחת לכל 7 ימי נתונים, 01.07–24.10.2026."},
 polls:{kind:"line",multi:true,zero:true,dots:true,title:"סקרי חדשות 13 — מנדטים לפי סקר",sub:"סקרים · מפלגה לפי סקר",unit:"מנדטים",dec:0,
  x:DATA.polls.map(function(p){var a=p.dt.split("-");return{l:a[2]+"."+a[1],r:dmy(p.dt),k:"סקר",s:p.pollster}}),
  series:partySeries(function(k){return DATA.polls.map(function(p){return p.v[k]})}),
  ranges:[[5,"5 סקרים"],[8,"8 סקרים"],[0,"הכל"]],r:2,tag:"סקרים · נתוני האתר",src:"נתונים: 12 הסקרים האחרונים של Channel 13 (לא תרחישים), עד 27.10.2026; שם הסוקר כפי שנשמר במסד."}
};
Object.keys(CFG).forEach(function(k){var c=CFG[k];c.id=k;c.hid={};c.subs=[];c.sel=c.kind==="donut"?0:c.x.length-1});

/* ---------- helpers ---------- */
function win(c){var N=c.x.length,n=c.ranges?c.ranges[c.r][0]:0,s=n&&n<N?N-n:0;return{s:s,e:N}}
function vis(c){return c.series.filter(function(s){return !c.hid[s.n]})}
function niceStep(x){var p=Math.pow(10,Math.floor(Math.log10(x))),f=x/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p}
function sgn(n,d){return (n>0?"+":n<0?"−":"")+F(Math.abs(n),d)}
function chgOf(c,i){var s=c.series[0],w=win(c);if(i<=w.s||s.v[i-1]==null)return"";var p=s.v[i-1],d=s.v[i]-p;return '<span class="chg" dir="ltr">'+sgn(p?d/p*100:0,1)+'%</span> <span class="sub">לעומת '+esc(c.x[i-1].r)+'</span>'}

/* ---------- time-series chart (bar / line / multi / polls) ---------- */
function drawTS(host,c){
 var W=host.clientWidth,H=host.clientHeight,big=W>=560,L=big?46:36,R=big?16:10,T=big?22:20,B=26,w=win(c),n=w.e-w.s,V=vis(c),lo=Infinity,hi=-Infinity;
 V.forEach(function(s){for(var i=w.s;i<w.e;i++){var v=s.v[i];if(v==null)continue;if(v<lo)lo=v;if(v>hi)hi=v}});
 if(c.kind==="bar"||c.zero)lo=0;else{var pd=(hi-lo)*.08;lo-=pd;hi+=pd}
 var tc=Math.max(2,Math.min(big?6:3,Math.floor((H-T-B)/52))),st=niceStep((hi-lo)/tc),t0=Math.floor(lo/st+1e-9)*st,t1=Math.ceil(hi/st-1e-9)*st;if(t1===t0)t1=t0+st;
 var Y=function(v){return T+(H-T-B)*(1-(v-t0)/(t1-t0))},isBar=c.kind==="bar",pw=W-L-R,bw=pw/n,X=isBar?function(i){return L+bw*(i+.5)}:function(i){return L+(n>1?pw*i/(n-1):pw/2)};
 c.geo={L:L,pw:pw,n:n,bw:bw,bar:isBar,s:w.s};
 var o='<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(c.title)+'">';
 for(var t=t0;t<=t1+st/2;t+=st){var y=Y(t);o+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="'+(t===t0?INK:RULE)+'" stroke-width="'+(t===t0?1:.8)+'"/><text x="'+(L-6)+'" y="'+(y+4)+'" text-anchor="end">'+F(+t.toFixed(6),st<1?1:0)+'</text>'}
 var sel=c.sel<w.s||c.sel>=w.e?w.e-1:c.sel;
 if(isBar){var s0=V[0],bwid=Math.min(bw*.68,56);
  for(i=0;i<n;i++){var v=s0.v[w.s+i],x=X(i),y=Y(v),on=w.s+i===sel;
   o+='<rect x="'+(x-bwid/2)+'" y="'+y+'" width="'+bwid+'" height="'+(Y(t0)-y)+'" fill="'+(on?BLUE:PALE)+'"/>';
   if(on||bw>=(big?34:44))o+='<text x="'+x+'" y="'+(y-5)+'" text-anchor="middle" class="'+(on?'sv':'vl')+'">'+F(v,c.dec)+'</text>'}}
 else{V.forEach(function(s){var d="",pen=false;for(var i=0;i<n;i++){var v=s.v[w.s+i];if(v==null){pen=false;continue}d+=(pen?"L":"M")+X(i).toFixed(1)+" "+Y(v).toFixed(1);pen=true}
   o+='<path d="'+d+'" fill="none" stroke="'+s.c+'" stroke-width="'+(c.multi?2.25:2.5)+'" stroke-linejoin="round" stroke-linecap="round"/>';
   if(c.dots)for(i=0;i<n;i++){v=s.v[w.s+i];if(v!=null)o+='<circle cx="'+X(i)+'" cy="'+Y(v)+'" r="3" fill="'+s.c+'"/>'}});
  var sx=X(sel-w.s);o+='<line x1="'+sx+'" x2="'+sx+'" y1="'+T+'" y2="'+(H-B)+'" stroke="'+INK+'" stroke-width="1" stroke-dasharray="3 3"/>';
  V.forEach(function(s){var v=s.v[sel];if(v!=null)o+='<circle cx="'+sx+'" cy="'+Y(v)+'" r="5.5" fill="'+s.c+'" stroke="#fff" stroke-width="2"/>'})}
 /* x labels: greedy from the latest point backwards, min gap from label width */
 var last=1e9,labs=[];for(var i=n-1;i>=0;i--){var xi=c.x[w.s+i];if(!xi.l||xi.c===false)continue;var hw=Math.max(xi.l.length*3.6,14)+6,xx=X(i);if(xx+hw<last){labs.push([xx,xi.l,i===w.s+sel-w.s]);last=xx-hw}}
 labs.forEach(function(a){var xx=Math.min(Math.max(a[0],L+14),W-R-14);o+='<text x="'+xx+'" y="'+(H-6)+'" text-anchor="middle">'+a[1]+'</text>'});
 host.innerHTML=o+'</svg>';
}
function idxAt(host,c,ev){var r=host.getBoundingClientRect(),x=ev.clientX-r.left,g=c.geo;if(!g)return c.sel;var i=g.bar?Math.floor((x-g.L)/g.bw):Math.round((x-g.L)/(g.n>1?g.pw/(g.n-1):1));return g.s+Math.max(0,Math.min(g.n-1,i))}

/* ---------- donut ---------- */
function polar(cx,cy,r,a){return[cx+r*Math.cos(a),cy+r*Math.sin(a)]}
function drawDonut(host,c){
 var W=host.clientWidth,H=host.clientHeight,S=Math.min(W,H),cx=W/2,cy=H/2,Ro=S/2-12,Ri=Ro*.6,tot=c.slices.reduce(function(s,p){return s+p.v},0),a=-Math.PI/2,o='<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(c.title)+'">';
 c.slices.forEach(function(p,i){var a2=a+p.v/tot*2*Math.PI,on=i===c.sel,m=(a+a2)/2,dx=on?Math.cos(m)*7:0,dy=on?Math.sin(m)*7:0,r1=Ro,r0=Ri,lg=a2-a>Math.PI?1:0,p1=polar(cx,cy,r1,a),p2=polar(cx,cy,r1,a2-.004),p3=polar(cx,cy,r0,a2-.004),p4=polar(cx,cy,r0,a);
  o+='<path data-i="'+i+'" transform="translate('+dx+' '+dy+')" d="M'+p1+'A'+r1+' '+r1+' 0 '+lg+' 1 '+p2+'L'+p3+'A'+r0+' '+r0+' 0 '+lg+' 0 '+p4+'Z" fill="'+p.c+'" stroke="#faf7f0" stroke-width="2" opacity="'+(on?1:.88)+'"/>';a=a2});
 var p=c.slices[c.sel];o+='<text x="'+cx+'" y="'+(cy-6)+'" text-anchor="middle" style="font-size:26px;font-weight:500;fill:#14171c">'+F(p.v,1)+'</text><text x="'+cx+'" y="'+(cy+16)+'" text-anchor="middle" style="font-size:13px;fill:#4a4f58">'+esc(p.n.length>13?p.n.slice(0,12)+"…":p.n)+'</text>';
 host.innerHTML=o+'</svg>';
}

/* ---------- readout ---------- */
function roHTML(c){
 var h,i=c.sel;
 if(c.kind==="donut"){var tot=c.slices.reduce(function(s,p){return s+p.v},0),p=c.slices[i];
  h='<div class="big"><span class="dot" style="background:'+p.c+'"></span>'+esc(p.n)+'</div><div class="sub"><b>'+F(p.v,1)+'</b> '+c.unit+' · '+F(p.v/tot*100,1)+'% מתוך '+F(tot,0)+'</div>'}
 else if(c.multi){var x=c.x[i];
  h='<div class="sub"><b>'+esc(x.r)+'</b>'+(x.s?' · <span dir="ltr">'+esc(x.s)+'</span>':'')+' · '+c.unit+'</div><div class="rg">'+c.series.map(function(s){var off=c.hid[s.n];return '<div class="'+(off?'off':'')+'"><span class="dot" style="background:'+s.c+'"></span>'+esc(s.n)+'<b>'+(off?'—':F(s.v[i],c.dec))+'</b></div>'}).join("")+'</div>'}
 else{var s=c.series[0];h='<div class="big">'+F(s.v[i],c.dec)+' <small>'+esc(c.unit)+'</small></div><div class="sub"><b>'+esc(c.x[i].r)+'</b> '+chgOf(c,i)+'</div>'}
 return h}
function stepSel(c,d){var w=win(c);if(c.kind==="donut")return (c.sel+d+c.slices.length)%c.slices.length;return Math.max(w.s,Math.min(w.e-1,c.sel+d))}
function select(c,i){if(i===c.sel)return;c.sel=i;fire(c)}
function fire(c){c.subs.forEach(function(f){f()})}

/* ---------- table ---------- */
function tableHTML(c){
 var h='<table><caption class="sr" style="position:absolute;left:-9999px">'+esc(c.title)+'</caption><thead><tr>';
 if(c.kind==="donut"){h+='<th scope="col">מפלגה</th><th scope="col">מנדטים</th><th scope="col">אחוז</th></tr></thead><tbody>';var tot=c.slices.reduce(function(s,p){return s+p.v},0);
  c.slices.forEach(function(p,i){h+='<tr data-i="'+i+'"><td class="nm"><span class="dot" style="background:'+p.c+'"></span>'+esc(p.n)+'</td><td>'+F(p.v,1)+'</td><td>'+F(p.v/tot*100,1)+'%</td></tr>'})}
 else{var w=win(c);h+='<th scope="col">'+c.x[0].k+'</th>';
  c.series.forEach(function(s){if(!c.hid[s.n])h+='<th scope="col">'+(c.multi?'<span class="dot" style="background:'+s.c+'"></span>':'')+esc(c.multi?s.n:c.unit)+'</th>'});
  if(!c.multi)h+='<th scope="col">שינוי</th>';
  h+='</tr></thead><tbody>';
  for(var i=w.e-1;i>=w.s;i--){h+='<tr data-i="'+i+'"><td class="nm">'+esc(c.x[i].r)+(c.x[i].s?' <small dir="ltr">'+esc(c.x[i].s)+'</small>':'')+'</td>';
   c.series.forEach(function(s){if(!c.hid[s.n])h+='<td>'+F(s.v[i],c.dec)+'</td>'});
   if(!c.multi){var p=i>w.s?c.series[0].v[i-1]:null,d=p==null?null:(c.series[0].v[i]-p)/p*100;h+='<td dir="ltr" style="text-align:end">'+(d==null?'—':sgn(d,1)+'%')+'</td>'}
   h+='</tr>'}}
 return h+'</tbody></table>'}

/* ---------- one rendered instance of a chart (inline box or popup) ---------- */
function makeParts(c,pop){
 var ro=document.createElement("div");ro.className="ro";ro.setAttribute("role","group");ro.setAttribute("aria-label","הערך הנבחר");
 ro.innerHTML='<button type="button" data-d="-1" aria-label="הקודם"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><div class="rc" aria-live="polite" aria-atomic="true"></div><button type="button" data-d="1" aria-label="הבא"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>';
 var host=document.createElement("div");host.className="chhost"+(c.kind==="donut"?" dn":"");host.tabIndex=0;host.setAttribute("role","group");
 host.setAttribute("aria-label",c.title+". חיצי מקלדת ימינה ושמאלה מזיזים את הנקודה הנבחרת");
 var ctl=document.createElement("div");ctl.className="ctl";var h="";
 if(c.ranges)h+='<div class="chips" role="group" aria-label="טווח זמן">'+c.ranges.map(function(r,i){return '<button type="button" data-r="'+i+'">'+r[1]+'</button>'}).join("")+'</div>';
 if(c.multi)h+='<div class="lg" role="group" aria-label="הצגת סדרות">'+c.series.map(function(s){return '<button type="button" data-s="'+esc(s.n)+'" aria-pressed="true"><span class="dot" style="background:'+s.c+'"></span>'+esc(s.n)+'</button>'}).join("")+'</div>';
 if(c.kind==="donut"){var tot=c.slices.reduce(function(s,p){return s+p.v},0);h+='<div class="lg rows" role="group" aria-label="מקרא — בחירת מפלגה">'+c.slices.map(function(p,i){return '<button type="button" data-i="'+i+'" aria-pressed="false"><span class="dot" style="background:'+p.c+'"></span><span class="n">'+esc(p.n)+'</span><span class="vv">'+F(p.v,1)+'</span></button>'}).join("")+'</div>'}
 if(pop)h+='<p class="hint">אפשר גם לסובב את המכשיר לתצוגה רחבה.</p>';
 ctl.innerHTML=h;
 var tw=null;if(pop){tw=document.createElement("div");tw.className="tw";tw.innerHTML='<h3>טבלת נתונים</h3><div class="twin" tabindex="0" role="region" aria-label="טבלת נתונים של הגרף"></div>'}
 var key="",rc=ro.querySelector(".rc");
 function render(){
  rc.innerHTML=roHTML(c);
  if(c.kind==="donut")drawDonut(host,c);else drawTS(host,c);
  ctl.querySelectorAll("[data-r]").forEach(function(b){b.setAttribute("aria-pressed",String(+b.dataset.r===c.r))});
  ctl.querySelectorAll("[data-s]").forEach(function(b){b.setAttribute("aria-pressed",String(!c.hid[b.dataset.s]))});
  if(c.kind==="donut")ctl.querySelectorAll(".rows [data-i]").forEach(function(b){b.setAttribute("aria-pressed",String(+b.dataset.i===c.sel))});
  if(tw){var k=c.r+"|"+Object.keys(c.hid).join(),box=tw.querySelector(".twin");if(k!==key){key=k;box.innerHTML=tableHTML(c)}
   var cur=box.querySelector("tr.sel");if(cur){cur.classList.remove("sel");cur.removeAttribute("aria-current")}
   var row=box.querySelector('tr[data-i="'+c.sel+'"]');if(row){row.classList.add("sel");row.setAttribute("aria-current","true");
    if(box.scrollHeight>box.clientHeight+2){var t=row.offsetTop-row.offsetHeight*2;if(row.offsetTop<box.scrollTop+row.offsetHeight*2||row.offsetTop>box.scrollTop+box.clientHeight-row.offsetHeight*2)box.scrollTop=Math.max(0,t)}}}
 }
 /* events */
 ro.addEventListener("click",function(e){var b=e.target.closest("button[data-d]");if(b)select(c,stepSel(c,+b.dataset.d))});
 ctl.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;
  if(b.dataset.r!=null){c.r=+b.dataset.r;var w=win(c);c.sel=w.e-1;fire(c)}
  else if(b.dataset.s){var on=vis(c).length;if(c.hid[b.dataset.s])delete c.hid[b.dataset.s];else if(on>1)c.hid[b.dataset.s]=1;fire(c)}
  else if(b.dataset.i!=null)select(c,+b.dataset.i)});
 if(tw)tw.addEventListener("click",function(e){var r=e.target.closest("tr[data-i]");if(r)select(c,+r.dataset.i)});
 host.addEventListener("keydown",function(e){var d={ArrowRight:1,ArrowLeft:-1,ArrowUp:1,ArrowDown:-1}[e.key];if(d){e.preventDefault();select(c,stepSel(c,d))}else if(e.key==="Home"||e.key==="End"){e.preventDefault();var w=win(c);select(c,e.key==="Home"?(c.kind==="donut"?0:w.s):(c.kind==="donut"?c.slices.length-1:w.e-1))}});
 if(c.kind==="donut")host.addEventListener("click",function(e){var p=e.target.closest("path[data-i]");if(p)select(c,+p.dataset.i)});
 else{var down=false;host.addEventListener("pointerdown",function(e){down=true;try{host.setPointerCapture(e.pointerId)}catch(_){}select(c,idxAt(host,c,e))});
  host.addEventListener("pointermove",function(e){if(down||e.pointerType==="mouse")select(c,idxAt(host,c,e))});
  host.addEventListener("pointerup",function(){down=false});host.addEventListener("pointercancel",function(){down=false})}
 var lw=0,lh=0,ro2=new ResizeObserver(function(){if(host.clientWidth!==lw||host.clientHeight!==lh){lw=host.clientWidth;lh=host.clientHeight;if(lw)render()}});
 c.subs.push(render);
 return{ro:ro,host:host,ctl:ctl,tw:tw,render:render,watch:function(){ro2.observe(host)},dispose:function(){ro2.disconnect();c.subs=c.subs.filter(function(f){return f!==render})}};
}

/* ---------- popup ---------- */
var lastBtn=null;
function openPop(c,btn){
 var app=document.getElementById("app"),mb=document.createElement("div");mb.className="mb";
 var md=document.createElement("div");md.className="md";md.setAttribute("role","dialog");md.setAttribute("aria-modal","true");md.setAttribute("aria-labelledby","pt-"+c.id);
 md.innerHTML='<div class="mh"><h2 class="t" id="pt-'+c.id+'">'+esc(c.title)+'<small>'+esc(c.sub)+'</small></h2><button type="button" class="cl" aria-label="סגירה">'+ICON_X+'</button></div><div class="mbody"></div>';
 var body=md.querySelector(".mbody"),P=makeParts(c,true),side=document.createElement("div");side.className="mside";
 side.appendChild(P.ro);side.appendChild(P.ctl);side.appendChild(P.tw);body.appendChild(P.host);body.appendChild(side);
 mb.appendChild(md);document.body.appendChild(mb);document.body.classList.add("lock");app.setAttribute("inert","");
 P.render();P.watch();var cl=md.querySelector(".cl");cl.focus();
 function close(){document.removeEventListener("keydown",onKey,true);P.dispose();mb.remove();document.body.classList.remove("lock");app.removeAttribute("inert");fire(c);if(btn)btn.focus()}
 function onKey(e){if(e.key==="Escape"){e.preventDefault();close()}
  else if(e.key==="Tab"){var f=[].filter.call(md.querySelectorAll("button,[tabindex='0']"),function(n){return n.offsetParent!==null});if(!f.length)return;var a=f[0],z=f[f.length-1];
   if(e.shiftKey&&(document.activeElement===a||!md.contains(document.activeElement))){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}}
 document.addEventListener("keydown",onKey,true);cl.addEventListener("click",close);mb.addEventListener("click",function(e){if(e.target===mb)close()});
 window.__closePop=close;
}

/* ---------- page ---------- */
var ORDER=["mur","house","donut","multi","polls"],grid=document.getElementById("grid");
ORDER.forEach(function(k){var c=CFG[k],box=document.createElement("section");box.className="box";box.id="b-"+k;
 var bh=document.createElement("div");bh.className="bh";bh.innerHTML='<h2 class="t">'+esc(c.title)+'<small>'+esc(c.sub)+'</small><span class="tag">'+esc(c.tag)+'</span></h2><button type="button" class="ex" aria-haspopup="dialog" aria-label="הרחב גרף: '+esc(c.title)+'" title="הרחב">'+ICON_EX+'</button>';
 box.appendChild(bh);var P=makeParts(c,false);box.appendChild(P.ro);box.appendChild(P.host);box.appendChild(P.ctl);
 var s=document.createElement("p");s.className="src";s.textContent=c.src;box.appendChild(s);grid.appendChild(box);P.render();P.watch();
 bh.querySelector(".ex").addEventListener("click",function(e){openPop(c,e.currentTarget)})});
