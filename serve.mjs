import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const arg=k=>process.argv[process.argv.indexOf(k)+1];
const port=process.argv.includes('--port')?Number(arg('--port')):3000,host=process.argv.includes('--host')?arg('--host'):'127.0.0.1',root=path.resolve('dist');
http.createServer((req,res)=>{
    let name;
    try{name=decodeURIComponent(new URL(req.url,'http://local').pathname);}
    catch{res.writeHead(400).end();return;}
    const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
    fs.stat(file,(error,stat)=>{
        if(error||!stat.isFile()){res.writeHead(404).end('Not found');return;}
        const headers={
            'Content-Type':({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json'})[path.extname(file)]||'application/octet-stream',
            'Content-Length':stat.size,
            'Last-Modified':stat.mtime.toUTCString(),
            'ETag':`"${stat.size}-${stat.mtimeMs}"`,
            'Cache-Control':'no-cache',
        };
        if(req.method==='HEAD'){res.writeHead(200,headers).end();return;}
        fs.readFile(file,(err,data)=>{
            if(err){res.writeHead(404).end('Not found');return;}
            headers['Content-Length']=data.length;
            res.writeHead(200,headers).end(data);
        });
    });
}).listen(port,host,()=>console.log(`Foreign Flow Lab: http://${host}:${port}`));
