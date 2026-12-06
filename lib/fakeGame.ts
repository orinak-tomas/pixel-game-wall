// Used only when AI_FAKE=1 outside production, to try the whole flow without an API key.
export function fakeGame(request: string): { summary: string; html: string } {
  const label = request.replace(/[<>&"]/g, "").slice(0, 60);
  return {
    summary: `Demo game (AI_FAKE is on): a dot-catcher for "${label}".`,
    html: `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#111;color:#fff;font:14px system-ui;overflow:hidden}canvas{display:block}#h{position:fixed;top:6px;left:8px}</style></head>
<body><div id="h">Move with mouse, touch or arrows. Catch the dots. Score: <b id="s">0</b></div><canvas id="c"></canvas><script>
const c=document.getElementById('c'),x=c.getContext('2d');let W,H,p={x:0,y:0},d={x:0,y:0},s=0;
function r(){W=c.width=innerWidth;H=c.height=innerHeight;p.x=W/2;p.y=H/2;n()}function n(){d.x=Math.random()*W;d.y=Math.random()*H}
addEventListener('resize',r);addEventListener('pointermove',e=>{p.x=e.clientX;p.y=e.clientY});
addEventListener('keydown',e=>{const k={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];if(k){p.x+=k[0];p.y+=k[1]}});
function f(){x.fillStyle='#111';x.fillRect(0,0,W,H);x.fillStyle='#ffd34d';x.beginPath();x.arc(d.x,d.y,8,0,7);x.fill();x.fillStyle='#7c5cff';x.beginPath();x.arc(p.x,p.y,14,0,7);x.fill();
if(Math.hypot(p.x-d.x,p.y-d.y)<22){s++;document.getElementById('s').textContent=s;n()}requestAnimationFrame(f)}r();f();
</script></body></html>`,
  };
}
