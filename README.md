# Domain Availability API

A simple API that checks the availability of a domain name using RDAP, with WHOIS as a fallback.

## Getting Started

These instructions will get you a copy of the project up and running on your local machine for development and testing purposes.

### Prerequisites

- Node.js 18 or later
- npm

### Installing

1. Clone the repository

    git clone https://github.com/shahab897/domain-availability-api.git

2. Install the dependencies

   npm install

3. Start the server

   node index.js

The server will start running on `http://localhost:3000`

## Usage

Make a GET request to the endpoint `http://localhost:3000/domain/:name`, where `:name` is the domain name you want to check.

Or make a POST request to `http://localhost:3000/domain` with the domain name in a JSON body. The `Content-Type: application/json` header is required:

    curl -X POST http://localhost:3000/domain -H "Content-Type: application/json" -d '{"name": "example.com"}'

Both endpoints return one of these JSON responses:

    {"status": "available", "source": "rdap"}
    {"status": "unavailable", "source": "whois"}
    {"status": "unknown", "reason": "RDAP returned HTTP 429; WHOIS reply was unclear"}

- `source` says which lookup gave the answer.
- `unknown` means neither lookup gave a clear answer, for example because of a rate limit or a network failure. Do not treat it as available.
- `available` means the registry has no registration for the name. Reserved, blocked or premium names can also look this way, so confirm with a registrar before relying on it.

If the domain name is missing or invalid, or the POST body is not valid JSON, the response is a `400` with an `error` message. A name that cannot be registered directly, such as `www.example.com` or `co.uk`, counts as invalid.

## Tests

    npm test

The tests do not use the network.

## Built With

- [Express](https://expressjs.com/) - The web framework used
- [whois](https://www.npmjs.com/package/whois) - WHOIS fallback
- [tldts](https://www.npmjs.com/package/tldts) - Recognises registrable names such as `example.co.uk`