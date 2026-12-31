# THE ARCHIV CO.

An independent archive of contemporary visual art.

## Project status

The gallery redesign uses published artwork from Sanity. Customer sign-in is
connected to a test Supabase project but requires further end-to-end testing.
Online purchasing and the referral programme are not yet available.

See [DEVELOPMENT.md](./DEVELOPMENT.md) for the proposed architecture, roadmap
and decisions to make before implementation.

## Local development

Requires Node.js 22.21 or later and npm.

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run `npm run lint` and
`npm run build` to check the application. The focused tests run with
`node --experimental-strip-types --test tests/*.test.mjs`.

To connect the content studio, follow the Sanity setup in
[DEVELOPMENT.md](./DEVELOPMENT.md#content-studio). Without configuration, the
public gallery shows empty states.

## Deployment

The existing site is hosted on Vercel. The gallery redesign is not deployed
until its changes are published.
