# All-In-One IIUC

An independent English-language Flutter app for Computer Science and Engineering students at International Islamic University Chittagong. Search a course code, open a study sheet or campus service, or play a game with a friend on one phone. No backend, account, sign-in screen or cloud profile is required.

![Flutter phone renders](docs/screens.png)

## Getting started

Use Flutter 3.35.7 with Dart 3.9.2, JDK 21, the Android SDK with API 36, Build Tools 35.0.0 NDK 27.0.12077973 and CMake 3.22.1. Open the extracted project directory in a terminal.

```sh
flutter doctor -v
flutter pub get
flutter analyze --no-pub
flutter test --no-pub
flutter run
```

On Windows PowerShell, create a release-mode build for testers with the following commands.

```powershell
$env:IIUC_PREVIEW = "true"
flutter build apk --release
Remove-Item Env:IIUC_PREVIEW
```

In bash, use `IIUC_PREVIEW=true flutter build apk --release`. The output is `build/app/outputs/flutter-apk/app-release.apk`. Preview builds use the machine's debug certificate and the separate app ID `app.iiuccse.companion.preview`. Previews signed by different machines may require uninstalling the older preview, which removes its local saves. CI runs checks and produces a preview APK on push and pull request.

## Design and architecture

| Directory | Responsibility |
| --- | --- |
| lib/core | Material 3 palettes and typography |
| lib/models | Course and link parsing, catalog validation and shared line-game rules |
| lib/data | Bundled catalog and optional last-known-good HTTPS update |
| lib/services | Provider ChangeNotifier, preferences, bookmarks and study history |
| lib/screens | Dashboard, search, semesters, apps, settings and games |
| lib/widgets | Cards, browser launch and fallback, copyable link reports |
| assets/data | Editable course, YouTube and portal records |
| test | Catalog, persistence, navigation, layout and game tests |

The app bundles Inter, Plus Jakarta Sans and DejaVu Sans chess glyphs. Font licenses are under assets. Course metadata, saved links, the theme, display ID and games work offline. Documents, streaming, fetching uncached favicons and opening portals require connectivity. Continue Studying remembers the last launched resource, without tracking video timestamps. The first Arena visit asks for a local display ID. Tap it again to edit. Chess uses the chess package, including legal moves and promotion. Connect 4 and Tic-Tac-Toe share a directional win checker. Games use same-device pass-and-play. A match ends when the board is closed.

## Updating academic content

Edit `assets/data/iiuc_data.json`. Keep version 1, eight ordered semesters, and nonempty titles with HTTPS destinations. The bundled list follows the semester tables in the [CSE-61 curriculum overview](https://drive.google.com/file/d/1Dk_gaSoVOfqofjjlAkVuxIacEqTzCe2b/view) from [Humaira Afroja’s shared collection](https://drive.google.com/drive/folders/1gHCIXVyA6mC5498hgykMJVTC7kI0QFlw). Its summary counts disagree with some detailed tables. The app uses the detailed rows and preserves CSE-48xy as six elective slots. Confirm actual electives and requirements with the department. MDP-1202 is a supplemental folder. Paired theory and lab courses can share a folder. Later-semester notes and all YouTube lists start empty.

- Add sheets under a course's notes array with title and url. Semester-wide documents belong in the semester syllabus or resources arrays. Top-level syllabus documents are available from all courses.
- For each YouTube card, add title, type (video or playlist), url (full YouTube destination) and thumbnail (HTTPS image URL). Use the original playlist URL to preserve ordering. Each entry has its own bookmark. A missing thumbnail uses the play-button fallback. Test on a phone with and without YouTube installed.
- Apps use title, description, group, url, favicon and pinned. An optional asset path loads a bundled favicon. The Android apps group uses external launch. Other apps request Custom Tabs with browser fallback. The overflow menu provides bookmarks and a copyable broken-link report. Without a configured recipient, reports stay on the clipboard for the student to send.
- Bookmarks use the exact URL. Retain stable URLs when renaming entries. The package ships without a remote endpoint. To enable manual updates, build with `--dart-define=CATALOG_URL=YOUR_DIRECT_HTTPS_JSON_URL` and use Settings → Refresh course catalog. Choose a trusted, access-controlled publishing source serving raw JSON without redirects under 2 MB. The last validated response is saved locally. Retest metadata after edits.

## Release checklist

1. Confirm the production app ID in android/app/build.gradle.kts, rights to use the logo, icons and shared materials, and the intended curriculum with IIUC. Keep the independent-project disclosure visible.
2. Review portal destinations, student access to shared files, YouTube intents and dark mode on physical phones. Test long course titles, large text, fresh install, relaunch, offline startup, weak Wi-Fi, game draws, promotion and bookmarking.
3. Use your own Android upload keystore. Keep it backed up and outside the repository. Create the ignored android/key.properties with storeFile (absolute path, forward slashes on Windows), storePassword, keyAlias and keyPassword, one key=value pair per line. Never publish it. Unset IIUC_PREVIEW. Without the properties file, production output is unsigned.
4. Increment the version and build number in pubspec.yaml. Run `flutter build apk --release` and `flutter build appbundle --release`. Verify the release certificate with apksigner and test through Play internal testing before distribution. Bundle output is under build/app/outputs/bundle/release.
5. Publish an accurate privacy notice and complete store disclosures. Local saves use SharedPreferences. Android backup is disabled. External services receive requests when opened. Google’s favicon service can receive the requested domain and network metadata for icons without bundled copies. No analytics or multiplayer service is configured.
