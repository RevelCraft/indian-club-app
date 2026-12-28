# Google Sheets backup: setup

About 5 minutes. A computer is easiest.

1. Go to sheets.new and name the Sheet "Clubs backup".
2. Open **Extensions > Apps Script**.
3. Delete what's in the editor. Paste all of [apps-script/Code.gs](apps-script/Code.gs), then save.
4. Click **Deploy > New deployment**. Click the gear and choose **Web app**.
5. Set **Execute as** to **Me** and **Who has access** to **Anyone**.
6. Click **Deploy**, then **Authorize access**. Google warns that it hasn't verified the app, because it is your own script: choose **Advanced > Go to project (unsafe) > Allow**.
7. Copy the **Web app URL**. It ends in `/exec`.
8. In the Clubs app, open **Settings**, paste the URL and tap **Connect**.

Keep the URL private.

## A new phone

The first phone to connect set a secret key. To get it: open the Sheet, **Extensions > Apps Script > Project Settings > Script properties**, and copy `CLUBS_KEY`.

In the app, paste the URL and tap **Connect**. It asks for the key. Then tap **Restore from backup**.
