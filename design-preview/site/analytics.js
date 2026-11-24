// Dependency-free research engine. Values remain fractions, not percent.
export const valid=x=>typeof x==='number'&&Number.isFinite(x);
export const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
export const sd=a=>a.length>1?Math.sqrt(a.reduce((s,x)=>s+(x-mean(a))**2,0)/(a.length-1)):null;
function ranks(a){const s=a.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v),r=[];for(let i=0;i<s.length;){let j=i+1;while(j<s.length&&s[j].v===s[i].v)j++;for(let k=i;k<j;k++)r[s[k].i]=(i+j+1)/2;i=j;}return r;}
function logGamma(z){const p=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];if(z<.5)return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-logGamma(1-z);z--;let x=.9999999999998099;for(let i=0;i<p.length;i++)x+=p[i]/(z+i+1);const t=z+7.5;return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(x);}
function betaCF(a,b,x){let c=1,d=1-(a+b)*x/(a+1);d=1/(Math.abs(d)<1e-30?1e-30:d);let h=d;for(let m=1;m<200;m++){let aa=m*(b-m)*x/((a+2*m-1)*(a+2*m));d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;h*=d*c;aa=-(a+m)*(a+b+m)*x/((a+2*m)*(a+2*m+1));d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;const delta=d*c;h*=delta;if(Math.abs(delta-1)<3e-14)break;}return h;}
function ibeta(x,a,b){if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x));return x<(a+1)/(a+b+2)?bt*betaCF(a,b,x)/a:1-bt*betaCF(b,a,1-x)/b;}
export const tP=(t,df)=>df>0?ibeta(df/(df+t*t),df/2,.5):null;
function tCritical(df){let lo=0,hi=100;for(let i=0;i<80;i++){const m=(lo+hi)/2;if(tP(m,df)>.05)lo=m;else hi=m;}return (lo+hi)/2;}
export function correlation(pairs,method='pearson'){pairs=pairs.filter(p=>p.every(valid));const n=pairs.length;if(n<3)return {n,r:null,p:null};let x=pairs.map(p=>p[0]),y=pairs.map(p=>p[1]);if(method==='spearman'){x=ranks(x);y=ranks(y);}const mx=mean(x),my=mean(y);const xx=x.reduce((s,v)=>s+(v-mx)**2,0),yy=y.reduce((s,v)=>s+(v-my)**2,0);if(!xx||!yy)return {n,r:null,p:null};const r=Math.max(-1,Math.min(1,x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/Math.sqrt(xx*yy)));return {n,r,p:Math.abs(r)===1?0:tP(r*Math.sqrt((n-2)/(1-r*r)),n-2)};}
function inverse(a){const n=a.length,m=a.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>+(i===j))]);for(let i=0;i<n;i++){let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(m[j][i])>Math.abs(m[pivot][i]))pivot=j;[m[i],m[pivot]]=[m[pivot],m[i]];if(Math.abs(m[i][i])<1e-10)throw Error('singular');const div=m[i][i];m[i]=m[i].map(x=>x/div);for(let j=0;j<n;j++)if(j!==i){const mul=m[j][i];m[j]=m[j].map((x,k)=>x-mul*m[i][k]);}}return m.map(r=>r.slice(n));}
export function ols(rows,names){rows=rows.filter(r=>r.every(valid));const n=rows.length,k=names.length+1;if(n<Math.max(30,k+5))return {error:'insufficient',n};const X=rows.map(r=>[1,...r.slice(1)]),y=rows.map(r=>r[0]);try{const xtx=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>X.reduce((s,r)=>s+r[i]*r[j],0)));const inv=inverse(xtx),xty=Array.from({length:k},(_,i)=>X.reduce((s,r,j)=>s+r[i]*y[j],0)),b=inv.map(r=>r.reduce((s,v,i)=>s+v*xty[i],0)),res=y.map((v,i)=>v-X[i].reduce((s,x,j)=>s+x*b[j],0)),sse=res.reduce((s,v)=>s+v*v,0),sst=y.reduce((s,v)=>s+(v-mean(y))**2,0);if(sst===0)return {error:'constant',n};
// Newey-West HAC covariance (Bartlett, bandwidth 3) for daily serial dependence.
const L=Math.min(3,n-1),meat=Array.from({length:k},()=>Array(k).fill(0));for(let t=0;t<n;t++)for(let i=0;i<k;i++)for(let j=0;j<k;j++)meat[i][j]+=res[t]**2*X[t][i]*X[t][j];for(let l=1;l<=L;l++)for(let t=l;t<n;t++)for(let i=0;i<k;i++)for(let j=0;j<k;j++)meat[i][j]+=(1-l/(L+1))*res[t]*res[t-l]*(X[t][i]*X[t-l][j]+X[t-l][i]*X[t][j]);const cov=inv.map((r,i)=>inv.map((_,j)=>r.reduce((s,v,a)=>s+v*meat[a].reduce((u,w,c)=>u+w*inv[c][j],0),0)*n/(n-k))),crit=tCritical(n-k);return {n,r2:1-sse/sst,adjustedR2:1-(sse/(n-k))/(sst/(n-1)),bandwidth:L,coefficients:['Intercept',...names].map((name,i)=>{const se=Math.sqrt(Math.max(0,cov[i][i]));return {name,b:b[i],se,p:se?tP(b[i]/se,n-k):null,lo:b[i]-crit*se,hi:b[i]+crit*se};})};}catch{return {error:'singular',n};}}
export function prepare(dataset){const meta=new Map(dataset.securities.map(s=>[s.symbol,s]));const sessions=[...new Set(dataset.rows.map(r=>r.trading_date))].sort(),sessionIndex=new Map(sessions.map((d,i)=>[d,i])),groups={};for(const raw of dataset.rows){const r={...raw,...meta.get(raw.symbol)};r.net=valid(r.total_foreign_buy_value)&&valid(r.total_foreign_sell_value)?r.total_foreign_buy_value-r.total_foreign_sell_value:null;r.netVolume=valid(r.total_foreign_buy)&&valid(r.total_foreign_sell)?r.total_foreign_buy-r.total_foreign_sell:null;r.intensity=valid(r.total_match_value)&&r.total_match_value>0&&valid(r.net)&&dataset.meta.flow_scope_verified?r.net/r.total_match_value:null;(groups[r.symbol]??=[]).push(r);}for(const rows of Object.values(groups)){rows.sort((a,b)=>a.trading_date.localeCompare(b.trading_date));for(let i=0;i<rows.length;i++){let r=rows[i],prev=rows[i-1];r.return=null;r.reason=!prev?'no_previous':!r.actions_checked?'actions_unchecked':(r.data_quality_issues||[]).concat(prev.data_quality_issues||[]).some(x=>['inconsistent_ohlc','invalid_close_price','missing_close_price','traded_without_close'].includes(x))?'bad_data':r.corporate_event?'corporate_event':!valid(r.total_match)||!valid(prev.total_match)||r.total_match<=0||prev.total_match<=0?'no_trade':sessionIndex.get(r.trading_date)-sessionIndex.get(prev.trading_date)!==1?'gap':!(valid(r.close_price)&&valid(prev.close_price)&&r.close_price>0&&prev.close_price>0)?'bad_price':null;if(!r.reason)r.return=r.close_price/prev.close_price-1;const window=rows.slice(Math.max(0,i-19),i+1).map(x=>x.return);r.volatility=window.length===20&&window.every(valid)?sd(window):null;}}return {groups,rows:Object.values(groups).flat(),sessions,sessionIndex};}
export function lagPairs(rows,lag,variable='net',sessionIndex,include=()=>true){
    const pairs=[];
    for(const [index,row] of rows.entries()){
        const previous=rows[index-lag];
        if(include(row)&&previous&&sessionIndex.get(row.trading_date)-sessionIndex.get(previous.trading_date)===lag
            &&valid(previous[variable])&&valid(row.return)) pairs.push([previous[variable],row.return]);
    }
    return pairs;
}
export function regressionRows(rows,indices,sessionIndex){const idx=new Map(indices.map(r=>[r.trading_date,r.return]));return rows.map((r,i)=>{const back=l=>{const b=rows[i-l];return b&&sessionIndex.get(r.trading_date)-sessionIndex.get(b.trading_date)===l?b:null;};return [r.return,r.intensity,back(1)?.intensity,back(3)?.intensity,back(1)?.return,idx.get(r.trading_date)];});}

export function sectorSessions(prepared, symbols, {minimumCoverage=1, flowScopeVerified=false}={}) {
    const members = new Set(symbols);
    const byDate = new Map();
    for (const symbol of members) {
        for (const row of prepared.groups[symbol] ?? []) {
            if (!valid(row.net) || !valid(row.return)) continue;
            if (!byDate.has(row.trading_date)) byDate.set(row.trading_date, new Map());
            byDate.get(row.trading_date).set(symbol, row);
        }
    }
    return prepared.sessions.map(trading_date => {
        const observed = [...(byDate.get(trading_date)?.values() ?? [])];
        const coverage = members.size ? observed.length / members.size : null;
        const included = observed.length > 0 && coverage >= minimumCoverage;
        const net = included ? observed.reduce((total, row) => total + row.net, 0) : null;
        const liquidity = included && flowScopeVerified && observed.every(row => valid(row.intensity))
            ? observed.reduce((total, row) => total + row.total_match_value, 0) : null;
        return {
            trading_date, eligible_count: observed.length, member_count: members.size, coverage, included, net,
            return: included ? mean(observed.map(row => row.return)) : null,
            intensity: liquidity > 0 ? net / liquidity : null,
        };
    });
}
