// 用不同程度的「模擬玩家」跑大量比賽，檢查難度
import { Race } from '../src/sim.js'; import { TRACKS } from '../src/tracks.js';
const P = { '完美': { miss: 0, delay: .2, look: 46 }, '熟手': { miss: .05, delay: .6, look: 42 }, '普通': { miss: .10, delay: 1.2, look: 38 }, '新手': { miss: .2, delay: 3, look: 34 }, '完全不按': { miss: 1, delay: 999, look: 0 } };
const N = 60, only = process.argv[2];
if (!only) { // 每條路線一個程序，平行跑
  const { spawn } = await import('node:child_process');
  await Promise.all(Object.keys(TRACKS).map(id => new Promise(ok => spawn(process.execPath, [import.meta.filename, id], { stdio: 'inherit' }).on('exit', ok))));
  process.exit();
}
for (const [id, t] of Object.entries(TRACKS).filter(([id]) => id === only)) for (const [name, p] of Object.entries(P)) {
  let win = 0, rank = 0, hits = 0, time = 0, wh = 0;
  for (let i = 0; i < N; i++) { const r = new Race(t, { seed: 1000 + i, playerAI: { ...p } }); while (!r.over) r.step(1 / 60); win += r.winner.id === 0; rank += r.player.rank; hits += r.player.hits; time += r.time; wh += r.winner.hits; }
  console.log(id.padEnd(10), name.padEnd(5), `勝率 ${(win / N * 100).toFixed(0)}%`.padEnd(9), `平均名次 ${(rank / N).toFixed(1)}  撞 ${(hits / N).toFixed(1)}  冠軍撞 ${(wh / N).toFixed(1)}  時間 ${(time / N).toFixed(0)}s`);
}
