const test = require('node:test');
const assert = require('node:assert');
const { createChecker, interpretWhois, parseDomain, whoisLookup } = require('../availability');

// Samples for .io, .co, .de, .eu, .jp, .se and .us are shortened from live replies (December 2026).
// The others are written from documented registry wording.
const free = {
    'x1.com': 'No match for "X1.COM".\r\n>>> Last update of whois database: 2026-12-23T00:00:00Z <<<',
    'x1.co.uk': '\r\n    No match for "x1.co.uk".\r\n\r\n    This domain name has not been registered.\r\n',
    'x1.io': 'Domain not found.\r\n>>> Last update of WHOIS database <<<',
    'x1.co': 'The queried object does not exist: DOMAIN NOT FOUND\r\n\r\n>>> Last update of WHOIS database <<<',
    'x1.us': 'No Data Found\r\n',
    'x1.eu': '% Registrant and on-site contact information can be obtained through use of the\n% web-based WHOIS service.\n%\n% WHOIS x1.eu\nDomain: x1.eu\nScript: LATIN\nStatus: AVAILABLE\n',
    'x1.de': 'Domain: x1.de\nStatus: free\n',
    'x1.nl': 'x1.nl is free\n',
    'x1.fr': '%% NOT FOUND\n',
    'x1.be': 'Domain:\tx1.be\nStatus:\tAVAILABLE\n',
    'x1.jp': '[ JPRS database provides information on network administration. ]\n\nNo match!!\n',
    'x1.se': 'domain "x1.se" not found.\n',
    'x1.cz': '%ERROR:101: no entries found\n',
};
const taken = {
    'x1.com': '   Domain Name: X1.COM\r\n   Registrar: Example Inc.\r\n   Creation Date: 1997-09-15T04:00:00Z\r\n',
    'x1.co.uk': '\r\n    Domain name:\r\n        x1.co.uk\r\n\r\n    Registrar:\r\n        Example Ltd\r\n',
    'x1.de': 'Domain: x1.de\nNserver: ns1.example.com\nStatus: connect\n',
    'x1.be': 'Domain:\tx1.be\nStatus:\tNOT AVAILABLE\nRegistered:\tTue Dec 12 2000\n',
    'x1.co.jp': 'Domain Information:\na. [Domain Name]                X1.CO.JP\np. [Name Server]                ns1.example.com\n[Registered Date]               2001/03/22\n',
    'x1.se': 'state:            active\ndomain:           x1.se\nholder:           abc-123\ncreated:          2003-08-27\n',
    'x1.org': 'Domain Name: x1.org\nRegistrar: Example\nRegistrant Organization: Not Found Records\nTERMS: excessive queries give a quota exceeded error\n',
};
const unclear = {
    'rate limit': 'WHOIS LIMIT EXCEEDED - SEE WWW.PIR.ORG/WHOIS FOR DETAILS\n',
    'denic refusal': '% Error: 55000000002 Connection refused; access control limit exceeded.\n',
    'web only': 'Requests of this client are not permitted. Please use https://www.nic.ch/whois/ for queries.\n',
    empty: '',
    reserved: 'This name is reserved by the Registry.\n',
    'another name': 'Domain Name: other.com\nRegistrar: Example\n',
    contradictory: 'Domain Name: x1.com\nRegistrar: Example\nNot found.\n',
};

for (const [name, text] of Object.entries(free)) {
    test(`WHOIS free: ${name}`, () => assert.equal(interpretWhois(name, text), 'available'));
}
for (const [name, text] of Object.entries(taken)) {
    test(`WHOIS taken: ${name}`, () => assert.equal(interpretWhois(name, text), 'unavailable'));
}
for (const [label, text] of Object.entries(unclear)) {
    test(`WHOIS unclear: ${label}`, () => assert.equal(interpretWhois('x1.com', text), 'unknown'));
}

test('only registrable names are accepted', () => {
    assert.equal(parseDomain('Example.COM.'), 'example.com');
    assert.equal(parseDomain('example.co.uk'), 'example.co.uk');
    assert.equal(parseDomain('bücher.de'), 'xn--bcher-kva.de');
    for (const bad of ['www.example.com', 'co.uk', 'com', '', 'a b.com', 'https://example.com/', '1.2.3.4', undefined, {}]) {
        assert.equal(parseDomain(bad), null, String(bad));
    }
});

function checker({ rdap, bootstrapStatus = 200, whois = async () => { throw new Error('whois down'); } }) {
    const urls = [];
    const fetch = async (url) => {
        urls.push(url);
        if (url.includes('data.iana.org')) {
            return new Response(JSON.stringify({ services: [[['com'], ['https://rdap.test/com/v1/']]] }), { status: bootstrapStatus });
        }
        return rdap();
    };
    return { check: createChecker({ fetch, lookup: whois }), urls };
}
const reply = (status, body) => () => new Response(body === undefined ? null : JSON.stringify(body), { status });

test('RDAP decides when it answers, and the server list is cached', async () => {
    const { check, urls } = checker({ rdap: reply(404) });
    assert.deepEqual(await check('x1.com'), { status: 'available', source: 'rdap' });
    await check('x2.com');
    assert.deepEqual(urls.slice(1), ['https://rdap.test/com/v1/domain/x1.com', 'https://rdap.test/com/v1/domain/x2.com']);
    const found = checker({ rdap: reply(200, { objectClassName: 'domain', ldhName: 'X1.COM' }) });
    assert.deepEqual(await found.check('x1.com'), { status: 'unavailable', source: 'rdap' });
});

test('WHOIS is used when RDAP is limited, malformed, missing or its list is down', async () => {
    const whois = async (d) => `No match for "${d}".`;
    const expected = { status: 'available', source: 'whois' };
    assert.deepEqual(await checker({ rdap: reply(429), whois }).check('x1.com'), expected);
    assert.deepEqual(await checker({ rdap: reply(200, {}), whois }).check('x1.com'), expected);
    assert.deepEqual(await checker({ rdap: reply(404), whois }).check('x1.io'), expected);
    assert.deepEqual(await checker({ rdap: reply(404), bootstrapStatus: 503, whois }).check('x1.com'), expected);
});

test('unknown with a reason when both fail or WHOIS is unclear', async () => {
    const failed = await checker({ rdap: reply(429) }).check('x1.com');
    assert.equal(failed.status, 'unknown');
    assert.match(failed.reason, /429.*whois down/);
    const unclearReply = await checker({ rdap: reply(500), whois: async () => 'quota exceeded' }).check('x1.com');
    assert.equal(unclearReply.status, 'unknown');
});

test('.ch uses its RDAP server although IANA does not list it', async () => {
    const { check, urls } = checker({ rdap: reply(404) });
    assert.deepEqual(await check('x1.ch'), { status: 'available', source: 'rdap' });
    assert.equal(urls[1], 'https://rdap.nic.ch/domain/x1.ch');
});

test('IANA is asked once for the WHOIS server when the known one is gone', async () => {
    const calls = [];
    const query = async (name, { server } = {}) => {
        calls.push([name, server]);
        if (server === 'whois.iana.org') return 'domain:       CO\nwhois:        whois.new.test\n';
        if (server === 'whois.new.test') return 'answer';
        throw Object.assign(new Error('getaddrinfo ENOTFOUND whois.old.test'), { code: 'ENOTFOUND' });
    };
    assert.equal(await whoisLookup('x1.co', query), 'answer');
    assert.equal(await whoisLookup('x2.co', query), 'answer');
    assert.deepEqual(calls, [
        ['x1.co', undefined], ['co', 'whois.iana.org'], ['x1.co', 'whois.new.test'], ['x2.co', 'whois.new.test'],
    ]);
    const refused = async () => { throw new Error('lookup: timeout'); };
    await assert.rejects(whoisLookup('x1.io', refused), /timeout/);
});
