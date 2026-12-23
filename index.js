const express = require('express');
const { createChecker, parseDomain } = require('./availability');

const app = express();
const checkAvailability = createChecker();

async function respond(name, res) {
    if (name === undefined || name === null || name === '') {
        res.status(400).json({ error: 'Domain name is required' });
        return;
    }
    const domain = parseDomain(name);
    if (!domain) {
        res.status(400).json({ error: 'Invalid domain name. Use a registrable name, such as example.com' });
        return;
    }
    res.json(await checkAvailability(domain));
}

app.get('/domain/:name?', (req, res) => respond(req.params.name, res));

/*Post Example*/
app.post('/domain', express.json(), (req, res) => respond(req.body.name, res));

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
