import { remote } from 'webdriverio'; import { execSync, spawn } from 'node:child_process'; import fs from 'node:fs';
const A = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, l) => (v.startsWith('--') ? a.concat([[v.slice(2), l[i + 1]]]) : a), []));
const sh = (c) => execSync(c, { encoding: 'utf8' }).trim(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync('out', { recursive: true });
spawn('node', ['vid/server.mjs'], { stdio: 'inherit' }); await sleep(1000);
const rt = JSON.parse(sh('xcrun simctl list runtimes -j')).runtimes.find((r) => r.name === A.runtime), dt = JSON.parse(sh('xcrun simctl list devicetypes -j')).devicetypes.find((d) => d.name === A.device);
const udid = sh(`xcrun simctl create vlab "${dt.identifier}" "${rt.identifier}"`); sh(`xcrun simctl boot ${udid}`); sh(`xcrun simctl bootstatus ${udid} -b`);
const d = await remote({ hostname: '127.0.0.1', port: 4723, logLevel: 'error', connectionRetryTimeout: 1200000, connectionRetryCount: 0, capabilities: { platformName: 'iOS', browserName: 'Safari', 'appium:automationName': 'XCUITest', 'appium:udid': udid, 'appium:platformVersion': rt.version, 'appium:deviceName': A.device, 'appium:nativeWebTap': true, 'appium:newCommandTimeout': 600, 'appium:wdaLaunchTimeout': 900000, 'appium:wdaConnectionTimeout': 900000, 'appium:safariInitialUrl': 'about:blank', ...(process.env.WDA_APP ? { 'appium:usePreinstalledWDA': true, 'appium:prebuiltWDAPath': process.env.WDA_APP } : {}) } });
const all = [];
for (const c of A.cases.split(';')) {   // name,kbps,rtt,size,js
  const [name, kbps, rtt, size, js] = c.split(',');
  try {
    await (await fetch(`http://127.0.0.1:8099/net?kbps=${kbps}&rtt=${rtt}`)).json(); await (await fetch('http://127.0.0.1:8099/logs')).json();
    await d.url(`http://127.0.0.1:8099/?run=${name}&size=${size || ''}&js=${js || '/player.js'}&x=${Date.now()}`); await sleep(1500);
    const t0 = Date.now(); const tap = d.$('#go').then((e) => e.click()).catch((e) => console.log(name, 'tap', e.message));
    for (let i = 0; i < 9; i++) { await sleep(Math.max(0, t0 + 2500 * (i + 1) - Date.now())); try { sh(`xcrun simctl io ${udid} screenshot --type=jpeg out/${name}-${String(i).padStart(2, '0')}.jpg`); } catch (e) { console.log(e.message); } }
    await tap; const logs = await (await fetch('http://127.0.0.1:8099/logs')).json(); all.push({ name, t0, logs });
    for (const l of logs.filter((x) => x.run)) console.log(name, ((l.at - t0) / 1000).toFixed(1), JSON.stringify({ ...l, at: undefined, run: undefined }));
    for (const l of logs.filter((x) => x.req)) console.log(name, ((l.at - t0) / 1000).toFixed(1), 'REQ', l.req, l.range, l.ua);
  } catch (e) { console.log(name, 'FAILED', e.message); }
}
fs.writeFileSync('out/logs.json', JSON.stringify(all)); await d.deleteSession().catch(() => {}); process.exit(0);
