const { createChecker } = require('../../availability');
const taken = ['github.io', 'google.de', 'google.co', 'google.me', 'google.eu', 'google.ch', 'google.li', 'google.co.jp', 'google.us', 'google.it', 'google.se', 'abc.xyz'];
(async () => {
    if (process.argv[2] !== 'results') return;
    const check = createChecker();
    const out = await Promise.all(taken.map(async (t) => {
        const free = `zq7x-unlikely-48213k${t.slice(t.indexOf('.'))}`;
        return `${t} ${JSON.stringify(await check(t))}\n${free} ${JSON.stringify(await check(free))}`;
    }));
    console.log(`::notice title=results::${out.join('\n').replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
})();
