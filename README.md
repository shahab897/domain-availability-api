# Domain Availability API

A simple API that checks the availability of a domain name using the whois package.

## Getting Started

These instructions will get you a copy of the project up and running on your local machine for development and testing purposes.

### Prerequisites

- Node.js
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

Both endpoints will return a JSON response with the following format:

{
"status": "available" | "unavailable"
}

If the domain name is missing or invalid, or the POST body is not valid JSON, the response is a `400` with an error message:

{
"error": "Invalid domain name"
}

## Built With

- [Express](https://expressjs.com/) - The web framework used
- [whois](https://www.npmjs.com/package/whois) - The package used to check domain availability