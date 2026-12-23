const whois = require('whois');
const { createChecker } = require('../../availability');
const F = 'zq7x-unlikely-48213k';
const notice = (title, text) => console.log(`::notice title=${title}::${text.replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`);
const raw = (d, server) => new Promise((r) => whois.lookup(d, { follow: 0, timeout: 10000, ...(server && { server }) }, (e, t) => r(e ? `ERR ${e.message}` : t)));
(async () => {
    if (process.argv[2] === 'results') {
        const check = createChecker();
        await check('example.com');
        const r = await Promise.all(['abc.xyz', `${F}.xyz`].map(async (d) => `${d} ${JSON.stringify(await check(d))}`));
        notice('results', r.join('\n'));
        return;
    }
    await Promise.all([
        (async () => {
            const iana = await raw('co', 'whois.iana.org');
            notice('iana co', iana);
            const s = (iana.match(/^whois:\s*(\S+)/m) || [])[1];
            if (s) for (const d of ['google.co', `${F}.co`]) notice(`co via ${s}`, (await raw(d, s)).slice(0, 1200));
        })(),
        (async () => notice('eu tail', (await raw(`${F}.eu`)).slice(-500)))(),
        ...['google.ch', `${F}.ch`].map(async (d) => {
            const x = await fetch(`https://rdap.nic.ch/domain/${d}`, { signal: AbortSignal.timeout(10000) }).then(async (r) => `${r.status} ${(await r.text()).slice(0, 500)}`, (e) => `ERR ${e.cause || e}`);
            notice(`rdap ${d}`, x);
        }),
    ]);
})();
