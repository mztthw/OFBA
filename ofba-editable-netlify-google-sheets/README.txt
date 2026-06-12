OFBA EDITABLE NETLIFY SITE

What this version does:
- Login page has blank username/password boxes.
- Login accounts are admin / 1234 and Rays / 1234.
- The dashboard includes the Rays info and slideshow assets.
- You can connect a Google Sheet so stats, lineups, roster, standings, and transactions update without re-uploading the Netlify site.

FILES YOU CARE ABOUT
- index.html: the website.
- settings.js: paste your Google Sheet ID here once.
- templates/ofba-google-sheets-template.xlsx: upload this into Google Sheets to start your editable database.
- data/ofba-data.json: built-in backup data in case the sheet is not connected.

GOOGLE SHEET SETUP
1. Go to Google Drive.
2. Upload templates/ofba-google-sheets-template.xlsx.
3. Open it with Google Sheets.
4. Share it so Anyone with the link can view.
5. In Google Sheets, go File > Share > Publish to web. Turn on automatic republishing if Google shows that option.
6. Copy the Sheet ID from the URL. It is the long chunk between /d/ and /edit.
7. In this site's settings.js, paste that Sheet ID into googleSheetId.

NETLIFY + GITHUB SETUP
Best method: put this site in GitHub, then connect that GitHub repo to Netlify. After that, you edit the Google Sheet for OFBA data.

NETLIFY DIRECT UPLOAD OPTION
You can drag this folder or ZIP to Netlify Drop, but direct-upload sites are annoying to edit later. GitHub is better.

IMPORTANT
This login is for a fun/private-looking league page, not real security. Since it is a static site, the login logic can be viewed in the code by someone determined.
