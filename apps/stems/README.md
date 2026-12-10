# Stems

A small, static stem player for an album: each track's stems play in sync with waveforms, there is a per-stem mixer (volume, pan, mute, solo, meters), and timestamped comments are shared through Firebase Firestore.

- Run locally: `npx nx emulators stems` (Firebase emulators) together with `npx nx serve stems`, then open http://localhost:4200
- Build: `npx nx build stems --configuration=production`, output in `dist/apps/stems`
- Deploy: `npx nx run stems:deploy` copies the build to `deployment/eflynch.github.io/stems` and pushes it, so it appears at https://evanlyn.ch/stems/

## Tracks and stems

The app plays an album: a list of tracks (songs), each with its own set of stems. Everything is described in `src/assets/stems/album.json`:

```json
{
  "id": "album-dec9",
  "title": "Dec 9 Stems",
  "stems": [{ "id": "bass", "name": "Bass", "color": "#5fb3d9" }],
  "tracks": [{ "id": "jesus", "title": "Jesus", "duration": 198.4, "stems": ["bass", "guitar"] }]
}
```

- Audio files go at `src/assets/stems/<track id>/<stem id>.m4a`, and every stem in a track should start at the same time.
- A track lists only the stems that play in it. Stem names and colours are defined once and shared by all tracks.
- The track ID appears in the URL (`#jesus`), so you can link straight to a track. It also scopes that track's comments, so renaming an ID starts that track's comments over.
- Only the current track's audio is loaded. A track uses about 10 MB of memory per stereo stem-minute.
- Mixer settings are kept per stem, carry across tracks, and are saved in the browser.

### Splitting a long session into tracks

The current stems were bounced as one 40-minute session per instrument. `scripts/split_stems.py` cuts files like that into per-track files. It reads `scripts/album-split.json`, which lists the source WAV for each stem and the start time of each track. It then:

- trims trailing silence;
- leaves out stems that are silent for a whole track;
- writes mono stems as mono;
- encodes AAC (Apple's `aac_at` encoder if available, at 112k stereo / 64k mono);
- rewrites the `tracks` list in `album.json`.

```sh
python3 apps/stems/scripts/split_stems.py \
  --config apps/stems/scripts/album-split.json \
  --src /path/to/wavs \
  --manifest apps/stems/src/assets/stems/album.json
```

If you already have one file per track, skip the script. Put the files in the folders above and write the `tracks` entries yourself.

## Local development with the Firebase emulators

Dev builds (`nx serve`) always talk to the local Auth and Firestore emulators under the `demo-stems` project ID. That needs no Firebase account or config. Production builds use the real config in `src/app/firebase.ts`.

- `npx nx emulators stems` starts the emulators. It needs Java 11 or newer and uses Homebrew's OpenJDK if `java` isn't on your PATH.
- The emulators load `firestore.rules` and reload them when the file changes, so the rules are enforced locally.
- The Emulator UI at http://127.0.0.1:4000 lets you browse and edit comments and anonymous users.
- Data is saved to `apps/stems/.emulator-data/` (gitignored) when the emulators stop, and loaded again the next time they start.
- To test as several people, open the app in different browsers or private windows. Each one gets its own anonymous user.

## Firebase setup for production (one time)

1. Create a project at https://console.firebase.google.com. Analytics is not needed.
2. **Build → Authentication → Sign-in method:** enable **Anonymous**.
3. **Authentication → Settings → Authorized domains:** add `evanlyn.ch`. `localhost` is already there.
4. **Build → Firestore Database:** create a database in production mode.
5. **Firestore → Rules:** paste in `apps/stems/firestore.rules` and publish. With the Firebase CLI you can instead run `firebase deploy --only firestore:rules`.
6. **Project settings → Your apps → Web app:** register an app, then copy its config into `firebaseConfig` in `src/app/firebase.ts`.

The web config is a public identifier, not a secret, so committing it is fine. Access is controlled by the rules:

- Anyone can read comments.
- Signed-in (anonymous) users can create comments under their own UID.
- Only the author can delete a comment, and comments cannot be edited.

Until the config is filled in, the app works without comments and shows a notice in the panel.
