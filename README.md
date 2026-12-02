# WrapMates Reports

Desktop app (Electron) that shows the WrapMates live report pages for Mark, Christian and Alessandro, with per-person PIN, its own Claude sign-in per person, and automatic updates from this repo's GitHub releases.

## Release a new version
1. Change the code, bump `version` in `package.json`.
2. Commit, then tag and push: `git tag v1.5.1 && git push origin main --tags`.
3. GitHub Actions builds the Windows installer and publishes the release; every installed app updates itself.

## 1.5.0
- Side panel can be collapsed to a thin bar (button at the top); the choice is remembered. Starts collapsed.

## 1.6.0
- "Needs action" dropdown in the side panel: lists the clients in the open report that need something from us, most urgent first (new enquiries, waiting too long, overdue/urgent flags, waiting on us, design needed, promises). Clicking a client opens their card. Done or snoozed clients are left out; the list re-checks every minute and after every reload. In the collapsed panel it shows as a warning icon with the count.

## 1.6.1
- "Needs action" list: each client now has a tick button. It marks the client Done in the report (the same shared Done the card's button uses, for Mark, Christian and Alessandro), so they leave the list and only come back when the client sends a new message. An Undo link shows for 10 seconds.

## 1.6.2
- **Back** now goes one step back inside the report instead of jumping to the home menu: photo → client card → section → menu. Only when there is nothing left to close does it go back to the previous page.
- Photos and files opened from the report open in their own window (Esc closes it), so the report stays exactly where it was.
- After Back, **Reload now** or the hourly refresh, the report reopens where you were: the same section, search, client card, tab and scroll position.

## 1.6.3
- The Mark and Alessandro buttons now open the new shared WrapMates Live app (each on their own view) instead of the old pages, which are no longer updated and showed an orange warning. Christian's button is unchanged.

## 1.7.0
- Two flags in the top bar: the **Brazil flag** translates the open report into Portuguese in one click (and keeps translating new text as you open cards, sections and searches); the **England flag** puts everything back in English. The app's own panel, sign-in and update screens switch too. The chosen flag has an orange frame, and the choice is remembered.
- Translation uses Google Translate; each text is translated once and cached on the computer. Codes, emails, links, prices and numbers are left as they are. Back and reloads still keep your place while Portuguese is on.

## 1.7.1
- Portuguese no longer breaks the client card (the name showed one letter per line): the name column keeps its width, and a card is translated only after the report has finished building it.
- Names and labels stay as they are: Christian, Mark, Alessandro, info@, artwork@, Company, Design, Leads, Xero… (old cached translations are discarded).
- Parts of the report that its own code reads or rewrites by their English text (pins, promised chips, Update now, section headings, progress bar) are left in English so they keep working.
- The app's own screen no longer shifts up with the longer Portuguese texts.

## 1.7.2
- Proper names are never translated: every client, person and company name in the report (and each part of names like "OTHM (Lincoln Madzinga)" or "Rose Bakery – Jane Doe"), capitalised names inside sentences ("Peter Jones", "Smith Plumbing Ltd"), acronyms (OTHM, BMW) and the team / app names. They are sent to Google marked "do not translate", so the sentence around them still reads naturally.
- Trade words fixed: wrap → envelopamento, frosting → jateamento (Google said "envoltório" and "glacê").

## 1.8.0
- The tabs of a client card (Reply, Notes, Media, Visual, Create, Production, Designer, Skills, Timeline, Contact, Parcels, Ask AI) now open in their own window, already on that client and that tab, with the card filling the window and the tab's content at the top: no more scrolling down the card. The report behind stays exactly where it was.
- The window is titled with the client and the tab; Esc or the card's Close closes it. With Portuguese on, the new window is translated too.

## 1.8.1
- Replaces 1.8.0's separate windows: a client card tab (Reply, Notes, Media, Visual, Create, Production, Designer, Skills, Timeline, Contact, Parcels) now opens as a layer over the card, in the same window, with its content at the top and a bar with **← Back to card** (Voltar ao card), the tab's name and the client. Back to card, Esc or the app's Back button close the layer and return to the card. Ask AI keeps its own side panel.

## 1.8.2
- Locked mode for Mark: when Mark signs in, the app goes full screen, stays on top of everything and can't be minimised or closed (Alt+F4 included). It stays locked after Lock, reloads and reopening the app. Only Christian signing in with his PIN ("Not you?" → Christian) unlocks it.
- It only locks when Christian already has a PIN on that computer (so nobody can create one to unlock it), and "Forgot PIN?" for Christian is hidden while locked. Updates can still close and reopen the app.

## 1.9.0
- **Alerts for new clients**: when a new client appears in "Needs action", a sound plays and a Windows notification shows (click it to open the client); the taskbar icon shows how many clients need action and flashes. The bell next to "Needs action" turns the sound and notification off/on.
- **Locked mode** (Mark): the app stays maximised and can't be minimised or closed, but is no longer on top of everything: other programs open in front of it and the taskbar stays visible.

## 1.9.4
- Portuguese: client names in Lincoln's report (and any person added later) are never translated (e.g. "Amigo Food" no longer becomes "Comida Amigo"). Names are now read from every person's report data, and the open client panel's name and title are always protected, even when the company is not known yet. Older saved translations that changed a name are translated again.

## 1.9.3
- Portuguese: company names are never translated (e.g. "Amigos Food" no longer becomes "Comida amigo"). Names now also come from Mark's and Alessandro's lists and the saved company names, "Ltd" / brackets are ignored when matching, and older saved translations that changed a name are translated again.
- Locked mode: the window is checked twice a second and brought back if it was minimised in a way that sends no event (taskbar, Windows+M, Windows+D, Alt+Space).

## 1.9.2
- Reminders set with "Remind me" on a client card show first in "Needs action" when they fall due, with sound and a notification.
- Ctrl+K anywhere in the app opens the client search of the open report.
- The report (WrapMates Live) also gets: "Replies" (ready messages with the client's name; copy or open WhatsApp/email), "Remind me", client search and, on Christian's page, the "Team" panel. Their code is kept in report-addons/.

## 1.9.1
- Only one copy of the app runs at a time: opening it again brings the open window to the front. (A second copy could not read the saved PINs and settings, so it did not lock.)
- New user Lincoln: his own PIN, the same client list as Mark (new enquiries reach Mark, Lincoln and Christian), locked like Mark.
- Work passed with "Pass to…" on a client card shows first in "Needs action" for the person it was passed to, with sound and a notification.
- When Mark is signed in, the side panel shows whether the computer is locked ("Locked") or, if not, why: Christian needs to sign in on that computer once to create his PIN, then Mark signs in again.
