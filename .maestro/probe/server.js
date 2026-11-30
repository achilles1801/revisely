// Throwaway: the tone file over HTTP with ranges, as everyayah.com serves its own, at about 5 Mbit/s.
const http = require('http'), fs = require('fs'), path = require('path');
const body = fs.readFileSync(path.join(__dirname, 'tones.mp3'));
http.createServer((req, res) => {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  let from = 0, to = body.length - 1;
  if (m) {
    if (m[1]) { from = +m[1]; if (m[2]) to = Math.min(+m[2], to); } else if (m[2]) from = Math.max(0, body.length - +m[2]);
  }
  res.writeHead(m ? 206 : 200, { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, ...(m ? { 'Content-Range': `bytes ${from}-${to}/${body.length}` } : {}) });
  if (req.method === 'HEAD') return res.end();
  let at = from;
  const step = () => { if (res.destroyed) return; if (at > to) return res.end(); res.write(body.subarray(at, Math.min(to + 1, at + 32768))); at += 32768; setTimeout(step, 50); };
  setTimeout(step, 120);
}).listen(8787, '0.0.0.0', () => console.log('tones on 8787'));
