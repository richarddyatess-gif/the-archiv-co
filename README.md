# THE ARCHIV CO.

**AN INDEPENDENT CREATIVE COMPANY.**

THE ARCHIV CO. brings together three creative divisions: PRINTS, STUDIOS and
DESIGNS. This repository will become the company's website and creative
platform.

## Project status

The first website foundation is in place: a homepage and introductory
PRINTS, STUDIOS and DESIGNS pages, plus a Sanity-powered content studio for
portfolio work. Enquiries and online checkout are not yet built.

See [DEVELOPMENT.md](./DEVELOPMENT.md) for the proposed architecture, roadmap
and decisions to make before implementation.

## Local development

Requires Node.js 22.21 or later and npm.

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run `npm run lint` and
`npm run build` to check the application. The focused content-query tests run
with `node --experimental-strip-types --test tests/content.test.mjs`.

To connect the content studio, follow the Sanity setup in
[DEVELOPMENT.md](./DEVELOPMENT.md#content-studio). Without configuration, the
public pages show their initial placeholder content.

## Deployment

The Next.js application is ready to be connected to Vercel. A production
domain, content and launch configuration are still to be agreed.
