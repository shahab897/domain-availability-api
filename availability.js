const { domainToASCII } = require('url');
const { parse } = require('tldts');
const whois = require('whois');

const BOOTSTRAP_URL = 'https://data.iana.org/rdap/dns.json';
const BOOTSTRAP_TTL_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 10000;

// Registries that run RDAP but are missing from IANA's list. Their WHOIS refuses public queries.
const UNLISTED_RDAP = { ch: 'https://rdap.nic.ch/', li: 'https://rdap.nic.li/' };

/*
 * Whole-line phrases registries use for "this name is not registered".
 * A phrase inside a longer line (legal text, a registrant's name) does not count.
 * NAME stands for the domain that was looked up.
 */
const NOT_REGISTERED = [
    'no match for "?(domain )?NAME"?',
    'no match(!!)?',
    'no match found for "?NAME"?',
    '(the queried object does not exist: )?(domain )?not found',
    'not found: NAME',
    'domain "?NAME"? (was )?not found',
    'no data found',
    'no (entries|object|record) found( for "?\'?NAME\'?"?| for the selected sources?(\\(s\\))?)?',
    'error:101: no entries found',
    'no matching record',
    'nothing found',
    'NAME is free',
    'status: ?(free|available)',
    'th(e|is) domain( name)? has not been registered',
    'no information available about domain name NAME( in the registry nask database)?',
];

// Fields that only appear once a name has been registered.
const REGISTRATION_FIELD = /^\W*(registrar|registrant|holder|created|creation date|registered( on| date)?|expiry date|paid-till|nserver|name ?servers?|changed)\b[^:\]\n]*[:\]]/im;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function interpretWhois(domain, text) {
    const name = escapeRegExp(domain);
    const lines = String(text || '').split(/\r?\n/)
        .map((line) => line.replace(/^[\s%#*>]+/, '').replace(/[\s.<]+$/, '').replace(/\s+/g, ' '));

    const free = new RegExp(`^(${NOT_REGISTERED.join('|').replace(/NAME/g, name)})$`, 'i');
    const saysFree = lines.some((line) => free.test(line));

    // The reply must be about this exact name, e.g. "Domain: x" or "[Domain Name] x".
    // Some registries put the name on the line after the label.
    const echo = new RegExp(`^([a-z]\\. )?\\[?domain( ?name)?\\]?:?\\s?${name}$`, 'im');
    const saysRegistered = echo.test(lines.filter(Boolean).join('\n'))
        && REGISTRATION_FIELD.test(lines.join('\n'));

    if (saysFree === saysRegistered) return 'unknown';
    return saysFree ? 'available' : 'unavailable';
}

function parseDomain(input) {
    if (typeof input !== 'string') return null;
    const domain = domainToASCII(input.trim().replace(/\.$/, ''));
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return null;
    // Registries answer "not found" for www.example.com or co.uk, which would look available.
    return parse(domain, { allowPrivateDomains: false }).domain === domain ? domain : null;
}

function queryWhois(name, options) {
    return new Promise((resolve, reject) => {
        // follow: 0 keeps the registry's own answer instead of the registrar's.
        whois.lookup(name, { follow: 0, timeout: TIMEOUT_MS, ...options }, (err, data) => (err ? reject(err) : resolve(data)));
    });
}

const movedServers = new Map();

async function whoisLookup(domain, query = queryWhois) {
    const tld = domain.split('.').pop();
    if (!movedServers.has(tld)) {
        try {
            return await query(domain);
        } catch (err) {
            if (err.code !== 'ENOTFOUND' && !/no whois server is known/.test(err.message)) throw err;
            // The whois package's server list is out of date for this ending, so ask IANA.
            const found = /^whois:[ \t]*(\S+)/m.exec(await query(tld, { server: 'whois.iana.org' }));
            if (!found) throw err;
            movedServers.set(tld, found[1]);
        }
    }
    return query(domain, { server: movedServers.get(tld) });
}

function createChecker({ fetch = globalThis.fetch, lookup = whoisLookup } = {}) {
    let bootstrap;

    const get = (url, accept) => fetch(url, {
        headers: { accept },
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    async function rdapServer(domain) {
        const tld = domain.split('.').pop();
        if (!bootstrap || Date.now() - bootstrap.fetchedAt > BOOTSTRAP_TTL_MS) {
            try {
                const res = await get(BOOTSTRAP_URL, 'application/json');
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const servers = new Map();
                for (const [tlds, urls] of (await res.json()).services) {
                    const url = urls.find((u) => u.startsWith('https:')) || urls[0];
                    for (const listed of tlds) servers.set(listed.toLowerCase(), url);
                }
                bootstrap = { servers, fetchedAt: Date.now() };
            } catch (err) {
                if (!bootstrap) throw new Error(`RDAP server list unavailable (${err.message})`);
                // Otherwise keep using the previous list.
            }
        }
        return bootstrap.servers.get(tld) || UNLISTED_RDAP[tld];
    }

    async function checkRdap(domain) {
        const server = await rdapServer(domain);
        if (!server) throw new Error('no RDAP server for this domain ending');
        const res = await get(`${server.replace(/\/?$/, '/')}domain/${domain}`, 'application/rdap+json');
        if (res.status === 404) return 'available';
        if (res.status !== 200) throw new Error(`RDAP returned HTTP ${res.status}`);
        const body = await res.json();
        if (body.objectClassName !== 'domain' || String(body.ldhName).toLowerCase().replace(/\.$/, '') !== domain) {
            throw new Error('RDAP reply was not about this domain');
        }
        return 'unavailable';
    }

    /* Expects a name accepted by parseDomain. Never throws: failures become "unknown". */
    return async function checkAvailability(domain) {
        const reasons = [];
        try {
            return { status: await checkRdap(domain), source: 'rdap' };
        } catch (err) {
            reasons.push(err.message);
        }
        try {
            const status = interpretWhois(domain, await lookup(domain));
            if (status !== 'unknown') return { status, source: 'whois' };
            reasons.push('WHOIS reply was unclear');
        } catch (err) {
            reasons.push(`WHOIS failed (${err.message})`);
        }
        return { status: 'unknown', reason: reasons.join('; ') };
    };
}

module.exports = { createChecker, interpretWhois, parseDomain, whoisLookup };
