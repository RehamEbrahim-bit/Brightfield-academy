# Verification (Dec 5, 2026)
- Schema/routing tests: 44 passed. Local API tests: 18 passed.
- A separate temporary MySQL 8.4 database was created from the unchanged schema. In the browser, all 11 modules passed create, view, edit, search, filter and delete; deleting a linked class was blocked; dashboard showed real counts.
- Desktop and phone layouts were checked without horizontal overflow.
- The user's XAMPP database was not accessed. Run `bun run check:db` locally to test that connection.
