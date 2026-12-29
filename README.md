# Trudden Household Budget

Private budget app for Nick and Kory. It works like a real app on iPhone (Add to Home Screen) and on a PC (Install in Chrome).

- **Your money info is not in this code.** It lives in the private Google Sheet and only shows up after you sign in with your 6-digit PIN.
- Five wrong PIN tries locks that person. Nick unlocks Kory in the app (More > Locks and PINs). If Nick is locked: open the Sheet, Profiles tab, and clear Nick's **Locked** and **Wrong Tries** cells.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `app.css`, `app.js` | The app screens |
| `config.js` | The link to the Sheet connection, the admin name and phone |
| `manifest.webmanifest`, `sw.js`, `icons/` | What makes it install and open like a real app |
| `backend/Api.gs` | The connection code. It goes in the Sheet: Extensions > Apps Script, as a file named **Api** next to `Budget App Editor.gs` |

## Updating the app

Change the files here, then bump the version number (`?v=` in `index.html`, `CACHE` in `sw.js`, `version` in `config.js`) so phones pick up the new copy.
