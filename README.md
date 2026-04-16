# BulkEngine

BulkEngine is a mobile-friendly bulking tracker built with React, Vite, Tailwind CSS, and Supabase.

It helps you track:

- daily weight logs
- meal calories and macros
- food library items with per-100g nutrition
- workout logs, exercise notes, pain notes, and continuity
- dashboard trends across a date range

## Stack

- React 19
- Vite
- Tailwind CSS 4
- Supabase

## Features

- Bottom navigation for `Dashboard`, `Weight`, `Macros`, and `Workout`
- Dashboard with:
  - weight chart
  - calorie trend chart
  - missed-day habit tracking
  - today workout summary
  - today nutrition progress
  - before-sleep completion check
- Weight tab with:
  - daily log form
  - searchable past logs
  - edit-by-date flow
- Macros tab with:
  - today-first macro progress
  - searchable food autocomplete
  - separate food library screen
  - separate add-food screen
  - gram-based nutrition scaling for any amount
- Workout tab with:
  - streak tracking
  - searchable training notes by date
  - exercise-level notes and session notes

## Project Structure

```txt
src/
  App.jsx
  lib/
    dataStore.js
    foodLibrary.js
    supabase.js
supabase/
  schema.sql
```

## Local Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Add environment variables

Create:

`/Users/saimaheshwar/Documents/BulkEngine/.env.local`

Add:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Notes:

- use the Supabase **publishable** key, not the secret key
- the key should start with `sb_publishable_`

### 3. Create the Supabase tables

Open your Supabase project and run:

[supabase/schema.sql](/Users/saimaheshwar/Documents/BulkEngine/supabase/schema.sql:1)

in the SQL Editor.

### 4. Start the app

```bash
npm run dev
```

## Supabase Notes

The app uses Supabase as the main data source for:

- `profile_settings`
- `foods`
- `weight_logs`
- `meals`
- `meal_items`
- `workouts`
- `workout_exercises`

The app also keeps a small local cache for resilience, but Supabase is the source of truth once configured.

On first load, if the `foods` table is empty, the app seeds the food library automatically.

## Available Scripts

```bash
npm run dev
npm run build
npm run preview
npm run lint
```

## Netlify Deployment

### Build settings

- Build command: `npm run build`
- Publish directory: `dist`

### Netlify environment variables

Add these in Netlify site settings:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

After adding or changing env vars, trigger a new deploy.

Because the app currently uses hash-based routes like `/#macros`, it does not need SPA redirect rules for Netlify.

Optional `netlify.toml`:

```toml
[build]
  command = "npm run build"
  publish = "dist"
```

## Data Library

The built-in food library includes a large starter set covering:

- eggs
- chicken
- rice
- daal variants
- spinach daal
- oats and muesli
- dry fruits
- fruits and berries
- paneer
- vegetables
- coffee and tea
- ON protein powders
- peanut butter
- bread and dairy
- fruit juices
- chocolates and chikki
- chaat items
- biryanis
- burgers
- pizzas

You can also add your own food items from inside the app.

## Security Note

The current Supabase setup is designed for quick personal use with browser access. The schema uses broad anon policies so the frontend can read and write directly.

That is convenient, but not production-grade multi-user security.

If you want to harden this later, the next step is:

- add Supabase Auth
- store data per user
- replace broad anon policies with authenticated user-specific RLS

## Troubleshooting

### Invalid API key

Make sure:

- `VITE_SUPABASE_PUBLISHABLE_KEY` is correct
- it starts with `sb_publishable_`
- you restarted the Vite dev server after editing `.env.local`

### Schema cache / missing column errors

Make sure you ran:

[supabase/schema.sql](/Users/saimaheshwar/Documents/BulkEngine/supabase/schema.sql:1)

in Supabase SQL Editor.

### Env vars not updating

After editing `.env.local`, restart:

```bash
npm run dev
```
