# Education Frontend

A reporting and analytics portal for New Hampshire K-12 schools. This application transforms data collected by the New Hampshire Department of Education (NH DOE) into accessible, insightful visualizations and reports for parents, educators, and taxpayers.

The platform makes valuable educational data transparent and actionable, allowing stakeholders to:
- Access school performance metrics and trends
- Compare data across different NH schools and districts
- Understand resource allocation and educational outcomes
- Make informed decisions based on comprehensive NH educational data

## Technologies

- **Frontend Framework**: React 18
- **State Management**: Redux Toolkit
- **UI Components**: Material UI (MUI v6)
- **Routing**: React Router v6
- **API Client**: Axios
- **Data Visualization**: Recharts
- **Build Tool**: Vite
- **Testing**: Vitest with React Testing Library
- **Type Safety**: TypeScript
- **Formatting/Linting**: ESLint, Prettier

## Prerequisites

- Node.js 24.x (the version in `.nvmrc`; production uses the same major version via `engines` in `package.json`)
- npm 10.x

## Getting Started

### Installation

```sh
# Clone the repository
git clone <repository-url>
cd education-frontend

# Install dependencies
npm install
```

### Development

```sh
# Start development server
npm run dev
```

This will start the development server at http://localhost:5173 (or another port if 5173 is already in use).

### Production Build

```sh
# Create production build
npm run build

# Preview production build locally
npm run preview
```

After `vite build`, `scripts/prerender.ts` writes an HTML page for every address on the site (each
district and school page, the statewide and general pages) with its own title, description, share
tags and links, so search engines and link previews see more than an empty page. A district's or
school's pages also carry its key figures, the same as its overview's tiles (all of them on the
overview, a topic page's own on that page), from the same calculation; the statewide pages and the
home page carry the statewide overview's. It reads the district, school and town lists and the
figures of each district, each school and the state from the production API (about 2,600 requests,
six at a time), so the build needs the API to be up. It also writes `dist/serve.json`, which serves those pages and answers any
other address with a 404.
To check it locally: `npm run build && npm start`.

It also draws the picture a shared link shows (`og:image`) for each district, school and statewide
topic, and one for the other pages, into `dist/share/` (about three minutes;
`src/seo/shareImage.ts` says what each one shows). The photos are in `share-photos/`, cropped to
1200 x 630: `schools/<school id>.jpg`, `town-halls/<district id>.jpg` and `generic.jpg`, with where
each came from in `share-photos/sources.csv`. A district uses its largest school's photo; a school
or district without one uses the generic photo. To add a photo, add the file and rebuild.

### Load test

`node scripts/load-test.mjs` sends simulated visitors through the live site, in stages of 5, 15, 30
and 60 at once. Each visit loads a page and the API calls the app makes for it. The test stops early
when more than 2% of requests fail or the 95th-percentile time passes 4 seconds, and lists the
requests that failed. It leaves out Ask a Question, whose new answers cost money. Options are at the
top of the script.

## Available Scripts

- `npm run dev` - Start development server
- `npm start` - Serve production build
- `npm run build` - Build for production
- `npm run preview` - Preview production build locally
- `npm run test` - Run tests
- `npm run format` - Format code with Prettier
- `npm run lint` - Check code with ESLint
- `npm run lint:fix` - Fix ESLint issues
- `npm run type-check` - Check TypeScript types

## Project Structure

```
src/
├── components/    # Reusable UI components
├── features/      # Domain-driven feature modules (auth, school, district)
│   ├── auth/      # Authentication feature with its own components, services, and store
│   ├── school/    # School management feature module
│   └── district/  # District management feature module
├── hooks/         # Custom React hooks
├── pages/         # Page components
├── routes/        # React Router configuration
├── services/      # API services
├── store/         # Redux store setup
├── theme/         # MUI theme configuration
├── types/         # TypeScript types
└── utils/         # Utility functions
```

Each feature module follows a consistent structure:
- `components/` - UI components specific to the feature
- `pages/` - Page-level components for the feature
- `services/` - API services for the feature
- `store/` - Redux state management (reducers, actions, selectors)

This domain-driven architecture helps with code organization, maintainability, and separation of concerns.

## Deployment

The application is configured for deployment on Heroku:

```sh
# Deploy to Heroku
git push heroku main
```

## License

MIT License

Copyright (c) 2024 Education Frontend

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.