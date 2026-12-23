const express = require('express');
const whois = require('whois');

const app = express();

// One dot-separated part of a domain name. Unicode letters are allowed because
// whois converts internationalized names to punycode itself.
const DOMAIN_LABEL = /^(?!-)[\p{L}\p{M}\p{N}\p{Join_Control}-]{1,63}(?<!-)$/u;

function isValidDomain(name) {
    if (typeof name !== 'string' || name.length > 253) {
        return false;
    }
    const labels = name.split('.');
    const tld = labels[labels.length - 1];
    return labels.length > 1 && labels.every((label) => DOMAIN_LABEL.test(label)) && !/^\d+$/.test(tld);
}

function requireValidDomain(getName) {
    return (req, res, next) => {
        const name = getName(req);
        if (name === undefined || name === null || name === '') {
            return res.status(400).json({ error: 'Domain name is required' });
        }
        if (!isValidDomain(name)) {
            return res.status(400).json({ error: 'Invalid domain name' });
        }
        next();
    };
}

app.get('/domain/:name?', requireValidDomain((req) => req.params.name), (req, res) => {
    const domainName = req.params.name;

    whois.lookup(domainName, function (err, data) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            if (data.indexOf("No match for") != -1) {
                res.json({ status: 'available' });
            } else {
                res.json({ status: 'unavailable' });
            }
        }
    });
});

/*Post Example*/
app.post('/domain', express.json(), requireValidDomain((req) => req.body.name), (req, res) => {
    const domainName = req.body.name;

    whois.lookup(domainName, function (err, data) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            if (data.indexOf("No match for") != -1) {
                res.json({ status: 'available' });
            } else {
                res.json({ status: 'unavailable' });
            }
        }
    });
});

// Malformed JSON bodies and malformed URL encoding reach here with status 400.
app.use((err, req, res, next) => {
    if (err.status !== 400) {
        return next(err);
    }
    const error = err.type === 'entity.parse.failed' ? 'Request body must be valid JSON' : 'Malformed request';
    res.status(400).json({ error });
});

app.listen(3000, () => {
    console.log('Server running on port 3000');
});