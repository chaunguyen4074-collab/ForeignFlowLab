// Prefer the current server. Older static launchers use the local live service.
export async function fetchLiveSnapshot(fetcher, location, signal, symbol) {
    const path=symbol?`/api/live?symbol=${encodeURIComponent(symbol)}`:'/api/live';
    const endpoints=[path];
    if(['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&location.port!=='3001') {
        endpoints.push(`http://127.0.0.1:3001${path}`);
    }
    let waiting=null;
    for(const endpoint of endpoints) {
        try {
            const response=await fetcher(endpoint,{cache:'no-store',signal});
            if(!response.ok)continue;
            const data=await response.json();
            if(!Array.isArray(data.rows)||typeof data.state!=='string')continue;
            if(data.state==='waiting_session'&&endpoint===endpoints[0]&&endpoints.length>1) {
                waiting=data;
                continue;
            }
            return data;
        } catch(error) {
            if(signal?.aborted)throw error;
        }
    }
    if(waiting)return waiting;
    throw Error('Live service unavailable');
}
