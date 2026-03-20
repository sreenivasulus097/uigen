# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# First-time setup (install deps, generate Prisma client, run migrations)
npm run setup

# Development server (Turbopack)
npm run dev

# Build
npm run build

# Lint
npm run lint

# Run all tests
npm test

# Run a single test file
npx vitest run src/components/chat/__tests__/ChatInterface.test.tsx

# Reset database
npm run db:reset

# Regenerate Prisma client after schema changes
npx prisma generate

# Run a new migration
npx prisma migrate dev
```

Set `ANTHROPIC_API_KEY` in `.env` to use the real Claude API. Without it, a `MockLanguageModel` in `src/lib/provider.ts` serves static responses.

## Architecture

### UI Layout

`MainContent` (`src/app/main-content.tsx`) is the root client component. It renders two resizable panels:
- **Left**: `ChatInterface` — chat input/message list
- **Right**: `PreviewFrame` (live preview) or a split `FileTree` + `CodeEditor` (code view), toggled by tabs

### Context Layer

Two React contexts wrap the entire UI:

1. **`FileSystemProvider`** (`src/lib/contexts/file-system-context.tsx`) — owns the `VirtualFileSystem` instance, exposes file CRUD operations, and handles AI tool calls (`str_replace_editor`, `file_manager`) by translating them into VFS mutations.

2. **`ChatProvider`** (`src/lib/contexts/chat-context.tsx`) — wraps Vercel AI SDK's `useChat`, passes the serialized VFS state to the API on every request, and routes incoming tool calls to `FileSystemProvider.handleToolCall`.

### Virtual File System

`VirtualFileSystem` (`src/lib/file-system.ts`) is an in-memory tree. Files are never written to disk. It serializes to/from plain `Record<string, FileNode>` for wire transfer and database storage. The AI operates exclusively on this VFS via two tools:
- `str_replace_editor` — create/view/str_replace/insert operations
- `file_manager` — rename/delete operations

### AI / API Route

`POST /api/chat` (`src/app/api/chat/route.ts`):
1. Receives `messages`, serialized `files`, and optional `projectId`
2. Reconstructs a `VirtualFileSystem` from `files`
3. Calls `streamText` with the two file tools (up to 40 steps)
4. On finish, if authenticated, persists updated messages + VFS state to the `Project` DB record

The model is `claude-haiku-4-5` (`src/lib/provider.ts`). The system prompt (`src/lib/prompts/generation.tsx`) instructs the AI to always create `/App.jsx` as the entry point and use `@/` import aliases.

### Live Preview

`PreviewFrame` (`src/components/preview/PreviewFrame.tsx`) renders an `<iframe>` whose `srcdoc` is rebuilt on every VFS change (`refreshTrigger`). The pipeline:
1. `createImportMap` (`src/lib/transform/jsx-transformer.ts`) — Babel-transforms all `.jsx/.tsx` files to plain JS, creates blob URLs, and builds an ES import map. Third-party packages are auto-resolved via `https://esm.sh/`. Tailwind CSS is injected via CDN.
2. `createPreviewHTML` — wraps the import map + entry point (`/App.jsx`) in an HTML shell with a React error boundary.

The entry point lookup order: `/App.jsx` → `/App.tsx` → `/index.jsx` → `/index.tsx` → `/src/App.jsx` → first `.jsx`/`.tsx` file found.

### Auth

JWT-based, implemented in `src/lib/auth.ts` using `jose`. Tokens are stored as `httpOnly` cookies (`auth-token`, 7-day expiry). Middleware (`src/middleware.ts`) verifies sessions. Passwords hashed with `bcrypt`.

### Database

Prisma + SQLite (`prisma/dev.db`). Two models:
- `User` — email + hashed password
- `Project` — `messages` (JSON string) + `data` (JSON string of serialized VFS), linked to optional `User`

Anonymous users can work without an account; their state is tracked client-side via `src/lib/anon-work-tracker.ts`.

The database schema is defined in the @prisma/schema.prisma file. Reference it anytime you need to understand the structure of data stored in the database

## Code Style

- Use comments sparingly — only for complex logic that isn't self-evident from the code.

### Generated Component Conventions

When the AI generates code into the VFS:
- Entry point must be `/App.jsx` (default export)
- Local imports use `@/` alias (e.g., `@/components/Button`)
- Style with Tailwind CSS classes, not inline styles
- No HTML files — the preview shell is injected by `createPreviewHTML`
