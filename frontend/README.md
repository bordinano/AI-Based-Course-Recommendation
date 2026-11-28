# Frontend

Student-facing Next.js application built with React and JSX.

## Start the frontend

Install the locked npm dependencies once, then start the development server:

```bash
npm ci
npm run dev
```

Open http://localhost:3000. The API defaults to http://127.0.0.1:8000. Set
NEXT_PUBLIC_API_URL if the backend is running at a different address.

React pages and components use JSX files. Plain JavaScript utilities use JS
files. npm and package-lock.json are the project's package manager and lockfile.
