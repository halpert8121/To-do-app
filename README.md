# My to-do app

**Try it: https://halpert8121.github.io/To-do-app/**

A Trello-style to-do app. Each user has private boards, with lists and cards inside them.

## Progress

- [x] 1. Starter app
- [x] 2. Database connection
- [x] 3. Sign up, log in and log out
- [x] 4. Boards: create, open, rename and delete, private to each user
- [x] 5. Lists: add, rename and delete
- [x] 6. Cards: add, edit and delete
- [x] 7. Drag and drop, with the order saved
- [x] 8. Card description and due date
- [x] 9. Labels
- [x] 10. Checklist
- [x] 11. Password reset and phone layout
- [x] 12. Put the app online

## Built with

- [React](https://react.dev) and [Vite](https://vite.dev) for the screens
- [Supabase](https://supabase.com) for login and the database

Privacy is enforced by the database: Row Level Security rules let each user read and change only
their own data. The rules are in the [`supabase`](supabase) folder.

## Run it on your computer

You need [Node.js](https://nodejs.org) and a free Supabase project.

1. In the Supabase SQL Editor, run the files in the `supabase` folder in number order.
2. Copy `.env.example` to `.env.local` and fill in your project URL and publishable key.
3. Run `npm install`, then `npm run dev`.
4. Open http://localhost:5173.
