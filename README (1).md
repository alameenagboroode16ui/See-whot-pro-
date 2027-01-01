# Firebase config files for the NATIVE apps (not used by the website)

These two files belong to a **native Android / iPhone app project** (Android Studio, Xcode, Flutter or a Capacitor wrapper). The game you deploy on Render is a website, so it does **not** read them.

| File | Copy it to |
|---|---|
| `android/app/google-services.json` (package `com.laetificator.seewhotpro`) | `android/app/google-services.json` in your Android / Flutter project |
| `ios/Runner/GoogleService-Info.plist` (bundle `com.laetificator.seewhotpro`) | `ios/Runner/GoogleService-Info.plist` (add it to the Xcode target) |

## Not built yet (needs your decision + secrets)
* **Firebase Auth (Email OTP, Google login, Email sign-up)** - changes how accounts work (the game uses Username + Password today) and the Privacy Policy says "no email". It also needs: the *Web app* config from Firebase, SHA-1 / OAuth client for Google login (`oauth_client` is empty in your file), an email-sending service for 6-digit OTP codes.
* **Push notifications (FCM)** - needs the Firebase *service account* private key (secret: put it only in Render > Environment, never in GitHub), a native wrapper (or a web VAPID key) to get each phone's push token, and an always-on server for the 4-hour / 5-hour reminders (a free Render instance sleeps).
* **Google Play Billing / Apple + RevenueCat** - Pro and Ultra are paid with Paystack for now; the product ids `pro_monthly, pro_yearly, ultra_monthly, ultra_yearly` are already defined in `payment_service.js`.

The Firebase keys in these files are public client identifiers, but restrict them in Google Cloud Console (API restrictions + app restrictions).
