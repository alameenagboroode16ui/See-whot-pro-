# Keep every player's login after every update

Render's free plan erases the server's files each time you update or restart.
That would delete all accounts. To stop that, the server can keep a copy in a free Firebase database.

## One-time setup (10 minutes)
1. Go to console.firebase.google.com and create a project (any name).
2. Build > Realtime Database > Create database > pick a location > start in **locked mode**.
3. Copy the database address shown at the top (looks like `https://YOUR-PROJECT-default-rtdb.firebaseio.com`).
4. Project settings (gear icon) > Service accounts > **Database secrets** > Show/Add secret > copy it. Keep it private.
5. On Render: your service > Environment > add two variables:
   - `FIREBASE_DB_URL` = the address from step 3
   - `FIREBASE_SECRET` = the secret from step 4
6. Save. Render restarts. Log shows: "accounts loaded from the permanent database".

After this, players stay registered and can log in and out after every update.
Never put the secret in index.html or on GitHub - only in Render's Environment page.

## Alternative
Render paid plan with a Disk mounted at /data, then set `DATA_DIR` = `/data`.
