# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Next.js 15.4.4 application with TypeScript and Tailwind CSS v4, using the App Router architecture. The project is freshly bootstrapped and ready for chat application development.

## Development Commands

- `npm run dev` - Start development server with Turbopack at http://localhost:3000
- `npm run build` - Create production build
- `npm run start` - Start production server
- `npm run lint` - Run ESLint

## Architecture

**Framework**: Next.js 15.4.4 with App Router (not Pages Router)
**Styling**: Tailwind CSS v4 with CSS custom properties for theming
**TypeScript**: Configured with path aliases (`@/*` → `./src/*`)

### Key Directories
- `src/app/` - App Router pages and layouts
- `src/app/layout.tsx` - Root layout with font optimization
- `src/app/page.tsx` - Home page component
- `src/app/globals.css` - Global styles with Tailwind imports
- `public/` - Static assets

### Configuration Files
- `next.config.ts` - Next.js configuration (TypeScript)
- `eslint.config.mjs` - ESLint v9 with FlatConfig format
- `postcss.config.mjs` - PostCSS for Tailwind CSS v4
- `tsconfig.json` - TypeScript with Next.js optimizations

## Development Notes

- Uses React 19 and Next.js font optimization with Geist fonts
- Turbopack enabled for fast development builds
- CSS custom properties configured for light/dark theming
- No testing framework currently configured
- Project uses latest Next.js App Router patterns, not legacy Pages Router