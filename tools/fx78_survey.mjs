import fs from 'fs';
const c = JSON.parse(fs.readFileSync('data/v2/coins.json', 'utf8'));
for (const co of c.coins) {
  for (const g of ['faces', 'up']) {
    for (const k of ['H', 'T']) {
      const f = co[g] && co[g][k];
      if (!f || typeof f.text !== 'string') continue;
      if (f.text.includes('🔥') && !/^🔥\d /.test(f.text)) console.log('MID', co.id, g, k, f.text);
      if (/^\s|\s$/.test(f.text)) console.log('WS', co.id, f.text);
      if (g === 'up' && f.heat === undefined && f.text.includes('🔥')) console.log('UPNOHEAT', co.id, k, f.text);
    }
  }
  for (const k of ['H', 'T']) {
    const u = co.up && co.up[k];
    if (u && u.heat !== undefined && u.text === undefined) console.log('UPHEAT_NOTEXT', co.id, k);
    if (u && u.heat === undefined && u.text !== undefined && /방어|피해/.test(u.text)) console.log('UPTEXT_NOHEAT', co.id, k, u.text);
  }
}
