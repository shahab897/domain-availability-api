const whois = require('whois');
const { createChecker } = require('../../availability');
const taken = ['github.io', 'google.de', 'google.co', 'google.me', 'google.eu', 'google.ch', 'google.co.jp', 'google.us', 'google.it', 'google.se'];
const names = taken.flatMap((t) => [t, `zq7x-unlikely-48213k${t.slice(t.indexOf('.'))}`]);
const notice = (title, text) => console.log(`::notice title=${title}::${text.replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const raw = (d) => new Promise((r) => whois.lookup(d, { follow: 0, timeout: 10000 }, (e, t) => r(e ? `ERR ${e.message}` : t)));
(async () => {
    const out = [];
    if (process.argv[2] === 'results') {
        const check = createChecker();
        for (const d of names) { out.push(`${d} ${JSON.stringify(await check(d))}`); await sleep(1500); }
        notice('results', out.join('\n'));
    } else {
        for (const t of taken) {
            let text = '';
            for (const d of names.filter((n) => n.slice(n.indexOf('.')) === t.slice(t.indexOf('.')))) {
                text += `### ${d}\n${(await raw(d)).slice(0, 1500)}\n`; await sleep(1500);
            }
            notice(`raw ${t}`, text);
        }
    }
})();
