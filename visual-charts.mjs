// Dependency-free, accessible charts. Values are real records passed by authenticated screens.
const colors=["#668374","#c7846d","#c4a064","#8b799b","#8a624b","#819aa5"];
const esc=s=>String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const n=x=>Number.isFinite(Number(x))?Math.max(0,Number(x)):0;
export const money=v=>new Intl.NumberFormat("en-AU",{style:"currency",currency:"AUD",maximumFractionDigits:2}).format(v);
export const hours=v=>Number(v).toFixed(1)+"h";
export function donut(items,{caption="Total",format=money}={}){
 const rows=items.map((x,i)=>({label:x.label,value:n(x.value),color:colors[i%colors.length]}));
 const sum=rows.reduce((a,x)=>a+x.value,0);let at=0;
 const segments=rows.filter(x=>x.value>0).map(x=>{const start=at;at+=x.value/sum*100;return x.color+" "+start+"% "+at+"%"});
 const background=sum?"conic-gradient("+segments.join(",")+")":"#e9e1d6";
 return '<div class="hoa-donut-chart"><div class="hoa-donut" style="background:'+background+'"><div class="hoa-donut-center"><small>'+esc(caption)+'</small><strong>'+esc(format(sum))+'</strong></div></div><div class="hoa-chart-legend">'+rows.map(x=>'<div class="hoa-legend-row"><span class="hoa-chart-key" style="background:'+x.color+'"></span><span>'+esc(x.label)+'</span><strong>'+esc(format(x.value))+'</strong></div>').join("")+(!sum?'<small class="muted">No recorded amounts in this period.</small>':'')+'</div></div>';
}
export function columns(rows,series,{format=money,legend=true}={}){
 const max=Math.max(0,...rows.flatMap(r=>series.map(s=>n(r[s.key]))));
 const step=max?Math.ceil(max/4*100)/100:1, ceiling=step*4;
 return '<div class="hoa-column-chart">'+(legend?'<div class="hoa-series-legend">'+series.map((s,i)=>'<span><i style="background:'+colors[i%colors.length]+'"></i>'+esc(s.label)+'</span>').join("")+'</div>':'')+'<div class="hoa-bar-plot"><div class="hoa-axis" aria-hidden="true">'+[4,3,2,1,0].map(x=>'<span>'+esc(format(step*x))+'</span>').join("")+'</div><div class="hoa-column-grid" style="--columns:'+Math.max(1,rows.length)+'">'+rows.map(r=>'<div class="hoa-column-group"><div class="hoa-column-bars">'+series.map((s,i)=>{const v=n(r[s.key]);return '<div class="hoa-column-slot"><div class="hoa-column-bar" title="'+esc(r.label+" · "+s.label+": "+format(v))+'" aria-label="'+esc(r.label+" "+s.label+" "+format(v))+'" role="img" style="height:'+(v/ceiling*100)+'%;background:'+colors[i%colors.length]+'"></div></div>'}).join("")+'</div><small>'+esc(r.label)+'</small></div>').join("")+'</div></div>'+(!max?'<small class="muted hoa-chart-empty">No recorded activity in this period.</small>':'')+'</div>';
}
export function horizontal(rows,{format=money}={}){
 const max=Math.max(0,...rows.map(x=>n(x.value)));if(!rows.length)return '<p class="muted">No recorded activity in this period.</p>';
 return '<div class="hoa-horizontal-chart">'+rows.map((x,i)=>'<div class="hoa-horizontal-row"><div><span>'+esc(x.label)+'</span><strong>'+esc(format(n(x.value)))+'</strong></div><div class="hoa-track"><span style="width:'+(max?n(x.value)/max*100:0)+'%;background:'+colors[i%colors.length]+'"></span></div></div>').join("")+'</div>';
}
