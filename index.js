const express = require('express');
const { createChecker, parseDomain } = require('./availability');

const app = express();
const checkAvailability = createChecker();

app.use(express.json());

async function respond(name, res) {
    const domain = parseDomain(name);
    if (!domain) {
        res.status(400).json({ error: 'Provide a registrable domain name, such as example.com' });
        return;
    }
    res.json(await checkAvailability(domain));
}

app.get('/domain/:name', (req, res) => respond(req.params.name, res));

/*Post Example*/
app.post('/domain', (req, res) => respond(req.body.name, res));

app.listen(3000, () => {
    console.log('Server running on port 3000');
});
